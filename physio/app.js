(function(){
'use strict';
var app = document.getElementById('app');
var CH = window.CHAPTERS || [];
var DATA = window.CHAPTER_DATA || {};
var MCQ_SETS = window.MCQ_SETS || [];
var MCQ_DATA = window.MCQ_DATA || {};
var MODEL_SETS = window.MODEL_SETS || [];
var MODEL_DATA = window.MODEL_DATA || {};
var homeMode = 'blank'; // 'blank' | 'mcq' | 'model'
var ACH = [
  {id:'combo5',  icon:'🔥', name:'콤보 5',        desc:'연속 5번 맞히기'},
  {id:'combo10', icon:'⚡', name:'콤보 10',       desc:'연속 10번 맞히기'},
  {id:'nomiss',  icon:'🎯', name:'노미스 클리어', desc:'한 번도 안 틀리고 끝내기'},
  {id:'conquer', icon:'💪', name:'오답 전부 정복', desc:'틀린 문제를 다시 풀어서 전부 맞히기'},
  {id:'perfect', icon:'👑', name:'완벽 클리어',   desc:'생존 모드 ON + 노미스 + 하트 3개 그대로'}
];
var G = null;      // 진행 중인 게임 상태
var lastOpts = {}; // 장별 마지막 옵션(섞기/생존)

// ---------- 유틸 ----------
function el(tag, attrs, kids){
  var e = document.createElement(tag);
  if(attrs){ for(var k in attrs){
    if(k==='class') e.className = attrs[k];
    else if(k==='text') e.textContent = attrs[k];
    else if(k.indexOf('on')===0) e.addEventListener(k.slice(2), attrs[k]);
    else if(attrs[k]===true) e.setAttribute(k,'');
    else if(attrs[k]!==false && attrs[k]!=null) e.setAttribute(k, attrs[k]);
  }}
  (kids||[]).forEach(function(c){ if(c==null) return; e.appendChild(typeof c==='string'?document.createTextNode(c):c); });
  return e;
}
function shuffle(a){ a=a.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
function clear(){ app.innerHTML=''; window.scrollTo(0,0); }
function toast(html){
  var box=document.getElementById('toasts');
  var t=el('div',{class:'toast'}); t.innerHTML=html; box.appendChild(t);
  setTimeout(function(){ if(t.parentNode) t.parentNode.removeChild(t); }, 2200);
}
function chData(id){ return DATA[id]; }
function chMeta(id){ for(var i=0;i<CH.length;i++) if(CH[i].id===id||CH[i].wrong===id) return CH[i]; return null; }
function setName(id){ var m=chMeta(id); return (m&&m.wrong===id)?'과제':'요약 문제'; }
function footNode(d){
  var f=document.createDocumentFragment();
  if(d.footnote){
    if(typeof d.footnote==='string') f.appendChild(el('p',{class:'foot',text:'※ '+d.footnote}));
    else { var box=el('div',{class:'foot'},[el('b',{text:'※ 과제 답안과 강의자료가 다른 곳'})]); d.footnote.forEach(function(t){ box.appendChild(el('p',{class:'foot-line',text:t})); }); f.appendChild(box); }
  }
  if(d.footHtml){ var h=el('div',{class:'foot'}); h.innerHTML=d.footHtml; f.appendChild(h); }
  return f;
}

// ---------- 기록 (localStorage) ----------
function recKey(id){ return 'physioQuiz.v1.'+id; }
function loadRec(id){
  var d={plays:0,bestAcc:null,bestCombo:0,bestScore:0,ach:{}};
  try{ var s=localStorage.getItem(recKey(id)); if(s){ var o=JSON.parse(s); for(var k in o) d[k]=o[k]; } }catch(e){}
  return d;
}
function saveRec(id,r){ try{ localStorage.setItem(recKey(id), JSON.stringify(r)); }catch(e){} }

// ---------- 화면: 홈 ----------
function showHome(){
  G=null; clear();
  app.appendChild(el('div',{class:'emoji',text:'🧠'}));
  app.appendChild(el('h1',{text:'인체생리학 퀴즈'}));
  var subTxt = homeMode==='mcq'
    ? 'LMS 원본 과제 — 발문 + 보기 그대로 풀어보자!'
    : (homeMode==='model'
      ? '모범답안 포인트 — OX · 객관식으로 복습!'
      : '장을 골라서 빈칸을 맞혀보자! 틀린 건 맞힐 때까지 다시 나와 😼');
  app.appendChild(el('p',{class:'sub',text: subTxt}));
  var tabs=el('div',{class:'tabs home-tabs home-tabs-3'});
  [['blank','빈칸 퀴즈','요약 · 과제 A/B'],['mcq','원본 과제','5지선다 원문'],['model','복습 OX·객관식','모범답안']].forEach(function(t){
    tabs.appendChild(el('button',{
      class:'tab'+(homeMode===t[0]?' on':''),
      onclick:function(){ if(homeMode!==t[0]){ homeMode=t[0]; showHome(); } }
    },[t[1], el('small',{text: t[2]})]));
  });
  app.appendChild(tabs);
  if(homeMode==='mcq'){ showHomeMcq(); return; }
  if(homeMode==='model'){ showHomeModel(); return; }
  var grid=el('div',{class:'grid'});
  CH.forEach(function(c){
    var ok = c.ready && chData(c.id);
    var d = ok ? chData(c.id) : null;
    var n = d ? d.sections.reduce(function(a,s){return a+s.items.length;},0) : 0;
    var r = ok ? loadRec(c.id) : null;
    var wd = c.wrong ? chData(c.wrong) : null;
    var wn = wd ? wd.sections.reduce(function(a,s){return a+s.items.length;},0) : 0;
    var small = ok ? (c.title+' · 요약 '+n+(wd?' · 과제 '+wn:'')) : '준비 중';
    var kids=[ el('div',{class:'big',text:c.label}), el('div',{class:'small',text:small}) ];
    if(ok && r.plays>0) kids.push(el('span',{class:'badge',text:'최고 콤보 '+r.bestCombo}));
    if(!ok) kids.push(el('span',{class:'badge',text:'🔒 준비 중'}));
    grid.appendChild(el('button',{class:'card',disabled:!ok,onclick:ok?function(){showChapter(c.id);}:null},kids));
  });
  app.appendChild(grid);
  app.appendChild(el('p',{class:'foot',text:'기록은 이 기기 브라우저에만 저장돼.'}));
}
function showHomeMcq(){
  var grid=el('div',{class:'grid'});
  MCQ_SETS.forEach(function(s){
    var d=MCQ_DATA[s.id]; if(!d) return;
    var r=loadMcqRec(s.id);
    var kids=[ el('div',{class:'big',text:s.label}), el('div',{class:'small',text:(d.items.length)+'문제 · 원본'}) ];
    if(r.plays>0) kids.push(el('span',{class:'badge',text:'최고 '+ (r.bestAcc==null?'-':r.bestAcc+'%')}));
    grid.appendChild(el('button',{class:'card',onclick:function(){ showMcqSet(s.id); }},kids));
  });
  app.appendChild(grid);
  app.appendChild(el('p',{class:'foot',text:'원본은 LMS 발문·보기 그대로야. 기록 키는 빈칸 퀴즈와 따로 저장돼.'}));
}

// ---------- 화면: 장 메뉴 ----------
function showChapter(id){
  G=null; clear();
  var d=chData(id), m=chMeta(id), r=loadRec(id);
  var o=lastOpts[id]||{shuffle:true,survival:false};
  app.appendChild(el('button',{class:'back',text:'← 홈으로',onclick:showHome}));
  app.appendChild(el('h1',{text:m.label+(m.title?' '+m.title:'')}));
  if(m.wrong && chData(m.wrong) && chData(m.id)){
    var tabs=el('div',{class:'tabs'});
    [[m.id,'요약 문제'],[m.wrong,'과제']].forEach(function(t){
      var cnt=chData(t[0]).sections.reduce(function(a,s){return a+s.items.length;},0);
      tabs.appendChild(el('button',{class:'tab'+(t[0]===id?' on':''),onclick:function(){ if(t[0]!==id) showChapter(t[0]); }},[t[1],el('small',{text:cnt+'문제'})]));
    });
    app.appendChild(tabs);
  } else if(id===m.wrong) app.appendChild(el('p',{class:'sub',text:'과제'}));
  var st=el('div',{class:'panel'},[ el('div',{class:'stat'},[
    el('span',{text:'플레이'}), el('b',{text:String(r.plays)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(r.bestCombo)}),
    el('span',{text:'최고 첫시도 정확도'}), el('b',{text:r.bestAcc==null?'-':r.bestAcc+'%'}),
    el('span',{text:'최고 점수'}), el('b',{text:String(r.bestScore)})
  ]), el('div',{style:'margin-top:10px;font-size:22px',text:ACH.map(function(a){return r.ach[a.id]?a.icon:'🔒';}).join(' ')}) ]);
  app.appendChild(st);
  var cbS=el('input',{type:'checkbox'}); cbS.checked=o.shuffle;
  var cbH=el('input',{type:'checkbox'}); cbH.checked=o.survival;
  app.appendChild(el('div',{class:'panel'},[
    el('label',{class:'toggle'},[cbS,el('span',{},['순서 섞기'])]),
    el('label',{class:'toggle'},[cbH,el('span',{},['생존 모드 ❤️❤️❤️',el('small',{text:'틀리면 하트가 줄어. 0개여도 끝까지 풀 수 있어!'})])])
  ]));
  function opts(){ var v={shuffle:cbS.checked,survival:cbH.checked}; lastOpts[id]=v; return v; }
  var total=d.sections.reduce(function(a,s){return a+s.items.length;},0);
  app.appendChild(el('button',{class:'btn primary',onclick:function(){ startGame(id,null,opts()); }},['전체 한 판',el('small',{text:total+'문제'})]));
  d.sections.forEach(function(s){
    app.appendChild(el('button',{class:'btn blue',onclick:function(){ startGame(id,s.id,opts()); }},[s.title+' 만',el('small',{text:(s.desc?s.desc+' · ':'')+s.items.length+'문제'})]));
  });
  app.appendChild(footNode(d));
}

// ---------- 게임 ----------
function startGame(id, secId, o, onlyItems, label){
  var d=chData(id), items=[];
  if(onlyItems) items=onlyItems.slice();
  else d.sections.forEach(function(s){ if(!secId || s.id===secId) items=items.concat(s.items); });
  if(o.shuffle) items=shuffle(items);
  G={ id:id, secId:secId, opts:o, isRetry:!!onlyItems, label:label||'',
      queue:items.slice(), total:items.length, score:0, combo:0, bestCombo:0,
      hearts:3, minHearts:3, firstTry:{}, missed:[], attempts:{}, earned:{}, cur:null, step:0, locked:false, run:0 };
  nextQuestion();
}
function nextQuestion(){
  if(!G.queue.length) return showEnd();
  var it=G.queue.shift();
  var blanks=[]; it.parts.forEach(function(p,i){ if(typeof p!=='string') blanks.push(i); });
  var order=blanks.map(function(){ return Math.random()<0.5?[0,1]:[1,0]; });
  G.attempts[it.n]=(G.attempts[it.n]||0)+1;
  G.cur={item:it, blanks:blanks, order:order, filled:[], missedNow:false, retry:G.attempts[it.n]>1};
  G.step=0; G.locked=false;
  renderPlay();
}
function heartsText(){ var s=''; for(var i=0;i<3;i++) s+= i<G.hearts?'❤️':'🖤'; return s; }
function sentenceNode(final){
  var c=G.cur, wrap=document.createDocumentFragment();
  c.item.parts.forEach(function(p,i){
    if(typeof p==='string'){ wrap.appendChild(document.createTextNode(p)); return; }
    var bi=c.blanks.indexOf(i), f=c.filled[bi];
    if(final){ wrap.appendChild(el('mark',{text:p.o[p.a]})); return; }
    if(f) wrap.appendChild(el('span',{class:'blank '+(f.ok?'ok':'bad'),text:p.o[p.a]}));
    else if(bi===G.step) wrap.appendChild(el('span',{class:'blank cur',text:'？'}));
    else wrap.appendChild(el('span',{class:'blank',text:'\u00a0'}));
  });
  return wrap;
}
function renderPlay(extra){
  clear();
  var c=G.cur, doneCount=G.total-G.queue.length-1;
  app.appendChild(el('div',{class:'row between'},[
    el('button',{class:'back',text:'← 그만하기',onclick:function(){ if(confirm('그만할까? 이번 판 기록은 저장 안 돼.')) showChapter(G.id); }}),
    el('span',{class:'pill',text:(G.isRetry?'오답 복습 · ':'')+'남은 '+(G.queue.length+1)+'문제'})
  ]));
  var hud=el('div',{class:'hud'},[
    el('span',{class:'pill',id:'scorePill',text:'점수 '+G.score}),
    el('span',{class:'pill combo',id:'comboPill',text:'🔥 콤보 '+G.combo}),
    el('span',{class:'pill',text:'최고 '+G.bestCombo})
  ]);
  if(G.opts.survival) hud.appendChild(el('span',{class:'pill hearts',text:heartsText()}));
  app.appendChild(hud);
  var pct=Math.round(100*(G.total-G.queue.length-1)/Math.max(1,G.total));
  var bar=el('div',{class:'bar'},[el('i',{style:'width:'+pct+'%'})]); app.appendChild(bar);
  if(G.opts.survival && G.hearts===0) app.appendChild(el('div',{class:'warn',text:'하트 0개… 그래도 끝까지 풀 수 있어! 💪'}));
  var qb=el('div',{class:'qbox'+(extra==='ok'?' flash-ok':extra==='bad'?' flash-bad':'')});
  var qn=el('div',{class:'qno',text:'Q'+c.item.n}); if(c.item.ref) qn.appendChild(el('span',{class:'ref-tag',text:c.item.ref}));
  if(c.item.tag) qn.appendChild(el('span',{class:'retry-tag',style:'background:#eceff1',text:c.item.tag}));
  if(c.retry) qn.appendChild(el('span',{class:'retry-tag',text:'다시 나온 문제'}));
  qb.appendChild(qn);
  qb.appendChild(sentenceNode(G.step>=c.blanks.length));
  app.appendChild(qb);
  if(c.item.note) app.appendChild(el('div',{class:'note',text:'📝 '+c.item.note}));
  if(G.step<c.blanks.length){
    var p=c.item.parts[c.blanks[G.step]], ord=c.order[G.step];
    var box=el('div',{class:'choices',id:'choices'});
    ord.forEach(function(side){
      var b=el('button',{class:'choice',text:p.o[side],'data-side':String(side),onclick:function(){ onChoice(side,b); }});
      box.appendChild(b);
    });
    app.appendChild(box);
    app.appendChild(el('p',{class:'sub',style:'margin-top:12px;text-align:center',text:'빈칸 '+(G.step+1)+' / '+c.blanks.length}));
  } else {
    app.appendChild(el('p',{class:'result '+(c.missedNow?'bad':'ok'),text:c.missedNow?'아쉬워! 이 문제는 나중에 다시 나와 🔁':'다 맞혔어! 👏'}));
    app.appendChild(el('button',{class:'btn primary',id:'nextBtn',text:G.queue.length?'다음':'결과 보기',onclick:nextQuestion}));
  }
}
function onChoice(side,btn){
  if(G.locked) return; G.locked=true;
  var c=G.cur, p=c.item.parts[c.blanks[G.step]], right=(side===p.a);
  var all=document.querySelectorAll('#choices .choice');
  Array.prototype.forEach.call(all,function(b){ b.disabled=true; });
  if(right){
    btn.classList.add('right');
    G.combo++; if(G.combo>G.bestCombo) G.bestCombo=G.combo;
    G.score+=10+Math.min(G.combo,10);
    c.filled[G.step]={ok:true};
    if(G.combo===5) earn('combo5');
    if(G.combo===10) earn('combo10');
  } else {
    btn.classList.add('wrong');
    Array.prototype.forEach.call(all,function(b){ if(+b.getAttribute('data-side')===p.a) b.classList.add('reveal'); });
    G.combo=0; c.missedNow=true; c.filled[G.step]={ok:false};
    if(G.opts.survival && G.hearts>0){ G.hearts--; if(G.hearts<G.minHearts) G.minHearts=G.hearts; }
    if(G.firstTry[c.item.n]===undefined) G.firstTry[c.item.n]=false;
    if(navigator.vibrate){ try{ navigator.vibrate(60); }catch(e){} }
  }
  var sp=document.getElementById('scorePill'); if(sp) sp.textContent='점수 '+G.score;
  var cp=document.getElementById('comboPill'); if(cp) cp.textContent='🔥 콤보 '+G.combo;
  setTimeout(function(){
    G.step++;
    if(G.step>=c.blanks.length){
      if(c.missedNow){ G.queue.push(c.item); if(G.missed.indexOf(c.item)<0) G.missed.push(c.item); }
      else if(G.firstTry[c.item.n]===undefined) G.firstTry[c.item.n]=true;
    }
    G.locked=false;
    renderPlay(right?'ok':'bad');
  }, right?650:1300);
}
function earn(id){
  if(G.earned[id]) return; G.earned[id]=true;
  var a=ACH.filter(function(x){return x.id===id;})[0];
  toast(a.icon+' 업적! <b>'+a.name+'</b>');
}

// ---------- 결과 ----------
function showEnd(){
  var d=chData(G.id), m=chMeta(G.id);
  var first=0; for(var k in G.firstTry) if(G.firstTry[k]) first++;
  var acc=Math.round(100*first/Math.max(1,G.total));
  var noMiss=G.missed.length===0;
  if(noMiss) earn('nomiss'); else earn('conquer');
  if(noMiss && G.opts.survival && G.minHearts===3) earn('perfect');
  var r=loadRec(G.id);
  r.plays++;
  if(G.bestCombo>r.bestCombo) r.bestCombo=G.bestCombo;
  if(G.score>r.bestScore && !G.isRetry) r.bestScore=G.score;
  if(!G.isRetry && (r.bestAcc==null || acc>r.bestAcc)) r.bestAcc=acc;
  for(var a in G.earned) r.ach[a]=true;
  saveRec(G.id,r);
  clear();
  app.appendChild(el('div',{class:'emoji',text:acc===100?'🏆':acc>=70?'😸':'🐱'}));
  app.appendChild(el('h1',{text:G.isRetry?'오답 복습 끝!':'클리어!'}));
  app.appendChild(el('p',{class:'sub',text:m.label+' '+(m.title||'')+' · '+setName(G.id)+(G.secId?' · '+d.sections.filter(function(s){return s.id===G.secId;})[0].title:' · 전체')+(G.opts.survival?' · 생존 모드':'')}));
  app.appendChild(el('div',{class:'panel',style:'text-align:center'},[
    el('div',{text:'첫 시도 정확도'}),
    el('div',{class:'big-acc',text:acc+'%'}),
    el('div',{class:'sub',text:G.total+'문제 중 '+first+'문제를 한 번에 맞혔어'})
  ]));
  app.appendChild(el('div',{class:'panel'},[el('div',{class:'stat'},[
    el('span',{text:'점수'}), el('b',{text:String(G.score)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(G.bestCombo)}),
    el('span',{text:'틀린 문제'}), el('b',{text:G.missed.length+'개'}),
    G.opts.survival?el('span',{text:'남은 하트'}):null, G.opts.survival?el('b',{text:heartsText()}):null
  ])]));
  var ap=el('div',{class:'panel'},[el('h2',{text:'업적'})]);
  ACH.forEach(function(a){
    var got=!!G.earned[a.id];
    ap.appendChild(el('div',{class:'ach'+(got?'':' locked')},[el('span',{class:'ic',text:a.icon}),el('div',{},[el('b',{text:a.name+(got?' ✓':'')}),el('small',{text:a.desc})])]));
  });
  app.appendChild(ap);
  if(G.missed.length){
    var mp=el('div',{class:'panel'},[el('h2',{text:'틀린 문제 (정답 문장)'})]);
    G.missed.slice().sort(function(a,b){return a.n-b.n;}).forEach(function(it){
      var line=el('div',{class:'miss'},[el('span',{class:'mn',text:'Q'+it.n+'. '})]);
      it.parts.forEach(function(p){ line.appendChild(typeof p==='string'?document.createTextNode(p):el('mark',{text:p.o[p.a]})); });
      if(it.ref) line.appendChild(el('span',{class:'ref-tag',text:it.ref}));
      if(it.tag) line.appendChild(el('span',{class:'retry-tag',style:'background:#eceff1',text:it.tag}));
      if(it.note) line.appendChild(el('div',{class:'note',style:'margin:6px 0 0',text:'📝 '+it.note}));
      mp.appendChild(line);
    });
    app.appendChild(mp);
    var missedItems=G.missed.slice(), id=G.id, o=G.opts;
    app.appendChild(el('button',{class:'btn primary',text:'틀린 것만 다시 ('+missedItems.length+'문제)',onclick:function(){ startGame(id,null,o,missedItems,'오답'); }}));
  }
  var id2=G.id, sec=G.secId, o2=G.opts;
  if(!G.isRetry) app.appendChild(el('button',{class:'btn blue',text:'같은 설정으로 한 판 더',onclick:function(){ startGame(id2,sec,o2); }}));
  app.appendChild(el('button',{class:'btn',text:'장 메뉴로',onclick:function(){ showChapter(id2); }}));
  app.appendChild(el('button',{class:'btn ghost',text:'홈으로',onclick:showHome}));
  app.appendChild(footNode(d));
}

// 테스트용 훅 (기능에는 영향 없음)
window.__quiz = { get G(){return G;}, showHome:showHome, showChapter:showChapter, startGame:startGame };

// ---------- 모범답안 복습 (OX · 객관식) ----------
function modelRecKey(id){ return 'physioModel.v1.'+id; }
function loadModelRec(id){
  var d={plays:0,bestAcc:null,bestCombo:0,bestScore:0};
  try{ var s=localStorage.getItem(modelRecKey(id)); if(s){ var o=JSON.parse(s); for(var k in o) d[k]=o[k]; } }catch(e){}
  return d;
}
function saveModelRec(id,r){ try{ localStorage.setItem(modelRecKey(id), JSON.stringify(r)); }catch(e){} }

function showHomeModel(){
  var grid=el('div',{class:'grid'});
  MODEL_SETS.forEach(function(s){
    var d=MODEL_DATA[s.id]; if(!d) return;
    var r=loadModelRec(s.id);
    var tf=0, mc=0; d.items.forEach(function(it){ if(it.type==='tf') tf++; else mc++; });
    var kids=[ el('div',{class:'big',text:s.label}), el('div',{class:'small',text:(s.title||'')+' · '+d.items.length+'문제 (OX '+tf+' · 객관 '+mc+')'}) ];
    if(r.plays>0) kids.push(el('span',{class:'badge',text:'최고 '+ (r.bestAcc==null?'-':r.bestAcc+'%')}));
    grid.appendChild(el('button',{class:'card',onclick:function(){ showModelSet(s.id); }},kids));
  });
  app.appendChild(grid);
  app.appendChild(el('p',{class:'foot',text:'모범답안·핵심 키워드 기반 OX/객관식. 기록 키는 빈칸·원본과 따로 저장돼.'}));
}

function showModelSet(id){
  G=null; clear();
  var d=MODEL_DATA[id]; if(!d){ showHome(); return; }
  var r=loadModelRec(id);
  var o=lastOpts['model:'+id]||{shuffle:true};
  app.appendChild(el('button',{class:'back',text:'← 홈으로',onclick:function(){ homeMode='model'; showHome(); }}));
  app.appendChild(el('h1',{text:d.label+' 복습'}));
  app.appendChild(el('p',{class:'sub',text:(d.title||'')+' · 모범답안 OX·객관식 · '+d.items.length+'문제'}));
  app.appendChild(el('div',{class:'panel'},[ el('div',{class:'stat'},[
    el('span',{text:'플레이'}), el('b',{text:String(r.plays)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(r.bestCombo)}),
    el('span',{text:'최고 첫시도 정확도'}), el('b',{text:r.bestAcc==null?'-':r.bestAcc+'%'}),
    el('span',{text:'최고 점수'}), el('b',{text:String(r.bestScore)})
  ])]));
  var cbS=el('input',{type:'checkbox'}); cbS.checked=o.shuffle;
  app.appendChild(el('div',{class:'panel'},[
    el('label',{class:'toggle'},[cbS,el('span',{},['순서 섞기'])])
  ]));
  app.appendChild(el('button',{class:'btn primary',onclick:function(){
    lastOpts['model:'+id]={shuffle:cbS.checked};
    startModel(id, cbS.checked);
  }},['전체 한 판',el('small',{text:d.items.length+'문제'})]));
}

function startModel(id, doShuffle, onlyItems, isRetry){
  var d=MODEL_DATA[id];
  var items = onlyItems ? onlyItems.slice() : d.items.slice();
  if(doShuffle) items=shuffle(items);
  G={ mode:'model', id:id, opts:{shuffle:!!doShuffle}, isRetry:!!isRetry,
      queue:items.slice(), total:items.length, score:0, combo:0, bestCombo:0,
      firstTry:{}, missed:[], attempts:{}, locked:false, cur:null, answeredN:0 };
  nextModel();
}
function nextModel(){
  if(!G.queue.length) return showModelEnd();
  var it=G.queue.shift();
  G.attempts[it.n]=(G.attempts[it.n]||0)+1;
  var order=[];
  if(it.type==='mcq'){ for(var i=0;i<it.o.length;i++) order.push(i); }
  G.cur={item:it, order:order, missedNow:false, retry:G.attempts[it.n]>1};
  G.locked=false;
  renderModel();
}
function renderModel(){
  clear();
  var c=G.cur, it=c.item, d=MODEL_DATA[G.id];
  var answered = G.total - G.queue.length - 1;
  if(answered<0) answered=0;
  app.appendChild(el('div',{class:'hud'},[
    el('span',{class:'pill',text:(answered+1)+' / '+G.total}),
    el('span',{class:'pill',id:'scorePill',text:'점수 '+G.score}),
    el('span',{class:'pill combo',id:'comboPill',text:'🔥 콤보 '+G.combo})
  ]));
  var pct=Math.round(100*answered/Math.max(1,G.total));
  var bar=el('div',{class:'bar'},[el('i')]); bar.firstChild.style.width=pct+'%';
  app.appendChild(bar);
  var qbox=el('div',{class:'qbox'});
  var head=el('div',{class:'qno',text:d.label+' · 문제 '+it.n});
  if(it.src) head.appendChild(el('span',{class:'ref-tag',text:it.src}));
  if(it.tag) head.appendChild(el('span',{class:'retry-tag',style:'background:#eceff1',text:it.tag}));
  if(c.retry) head.appendChild(el('span',{class:'retry-tag',text:'다시'}));
  qbox.appendChild(head);
  qbox.appendChild(el('div',{class:'stem-mcq',text:it.stem}));
  app.appendChild(qbox);
  var choices=el('div',{class:'choices'});
  if(it.type==='tf'){
    choices.className='choices tf-choices';
    [['O', true],['X', false]].forEach(function(pair){
      choices.appendChild(el('button',{
        class:'choice mcq-choice tf-btn',
        'data-tf': pair[1] ? '1' : '0',
        onclick:function(ev){ pickModelTf(ev.currentTarget.getAttribute('data-tf')==='1', ev.currentTarget); }
      },[pair[0]]));
    });
  } else {
    c.order.forEach(function(oi, displayIdx){
      var label=(displayIdx+1)+'. '+it.o[oi];
      choices.appendChild(el('button',{
        class:'choice mcq-choice',
        'data-idx':String(oi),
        onclick:function(ev){ pickModelMcq(+ev.currentTarget.getAttribute('data-idx'), ev.currentTarget); }
      },[label]));
    });
  }
  app.appendChild(choices);
  app.appendChild(el('button',{class:'btn ghost',onclick:function(){ if(confirm('그만두고 홈으로 갈까?')){ homeMode='model'; showHome(); } }},['그만두기']));
}
function modelExplainNode(it, right){
  var box=el('div',{class:'explain '+(right?'ok':'bad')});
  box.appendChild(el('div',{class:'explain-h',text: right ? '맞았어!' : '정답 해설'}));
  if(it.type==='tf'){
    box.appendChild(el('div',{text: '정답: '+(it.a ? 'O' : 'X')}));
  } else {
    box.appendChild(el('div',{text: '정답: '+(it.a+1)+'. '+it.o[it.a]}));
  }
  if(it.explain) box.appendChild(el('div',{class:'explain-b',text:it.explain}));
  if(it.src) box.appendChild(el('div',{class:'explain-src',text:it.src+(it.tag?' · '+it.tag:'')}));
  return box;
}
function afterModelGrade(right){
  var c=G.cur, it=c.item;
  var sp=document.getElementById('scorePill'); if(sp) sp.textContent='점수 '+G.score;
  var cp=document.getElementById('comboPill'); if(cp) cp.textContent='🔥 콤보 '+G.combo;
  app.appendChild(modelExplainNode(it, right));
  var nextLabel = (!G.queue.length && !c.missedNow) ? '결과 보기' : '다음';
  app.appendChild(el('button',{class:'btn primary',onclick:function(){
    if(c.missedNow){ G.queue.push(it); if(G.missed.indexOf(it)<0) G.missed.push(it); }
    G.answeredN = (G.answeredN||0)+1;
    nextModel();
  }},[nextLabel]));
}
function pickModelTf(ans, btn){
  if(G.locked) return; G.locked=true;
  var c=G.cur, it=c.item, right=(ans===!!it.a);
  var all=document.querySelectorAll('.tf-btn');
  Array.prototype.forEach.call(all, function(b){ b.disabled=true; });
  if(right){
    btn.classList.add('right');
    G.combo++; if(G.combo>G.bestCombo) G.bestCombo=G.combo;
    G.score+=10+Math.min(G.combo,10);
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=!c.retry;
  } else {
    btn.classList.add('wrong');
    Array.prototype.forEach.call(all, function(b){
      if((b.getAttribute('data-tf')==='1')===!!it.a) b.classList.add('reveal');
    });
    G.combo=0; c.missedNow=true;
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=false;
    if(navigator.vibrate){ try{ navigator.vibrate(60); }catch(e){} }
  }
  afterModelGrade(right);
}
function pickModelMcq(idx, btn){
  if(G.locked) return; G.locked=true;
  var c=G.cur, it=c.item, right=(idx===it.a);
  var all=document.querySelectorAll('.mcq-choice');
  Array.prototype.forEach.call(all, function(b){ b.disabled=true; });
  if(right){
    btn.classList.add('right');
    G.combo++; if(G.combo>G.bestCombo) G.bestCombo=G.combo;
    G.score+=10+Math.min(G.combo,10);
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=!c.retry;
  } else {
    btn.classList.add('wrong');
    Array.prototype.forEach.call(all, function(b){
      if(+b.getAttribute('data-idx')===it.a) b.classList.add('reveal');
    });
    G.combo=0; c.missedNow=true;
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=false;
    if(navigator.vibrate){ try{ navigator.vibrate(60); }catch(e){} }
  }
  afterModelGrade(right);
}
function showModelEnd(){
  var d=MODEL_DATA[G.id];
  var first=0; for(var k in G.firstTry) if(G.firstTry[k]) first++;
  var acc=Math.round(100*first/Math.max(1,G.total));
  var r=loadModelRec(G.id);
  r.plays++;
  if(G.bestCombo>r.bestCombo) r.bestCombo=G.bestCombo;
  if(G.score>r.bestScore && !G.isRetry) r.bestScore=G.score;
  if(!G.isRetry && (r.bestAcc==null || acc>r.bestAcc)) r.bestAcc=acc;
  saveModelRec(G.id,r);
  clear();
  app.appendChild(el('div',{class:'emoji',text:acc===100?'🏆':acc>=70?'😸':'🐱'}));
  app.appendChild(el('h1',{text:G.isRetry?'오답 복습 끝!':'클리어!'}));
  app.appendChild(el('p',{class:'sub',text:d.label+' 복습'+(G.isRetry?' · 오답 복습':' · 전체')}));
  app.appendChild(el('div',{class:'panel',style:'text-align:center'},[
    el('div',{text:'첫 시도 정확도'}),
    el('div',{class:'big-acc',text:acc+'%'}),
    el('div',{class:'sub',text:G.total+'문제 중 '+first+'문제를 한 번에 맞혔어'})
  ]));
  app.appendChild(el('div',{class:'panel'},[el('div',{class:'stat'},[
    el('span',{text:'점수'}), el('b',{text:String(G.score)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(G.bestCombo)}),
    el('span',{text:'틀린 문제'}), el('b',{text:G.missed.length+'개'})
  ])]));
  if(G.missed.length){
    var mp=el('div',{class:'panel'},[el('h2',{text:'틀린 문제 (정답)'})]);
    G.missed.slice().sort(function(a,b){return a.n-b.n;}).forEach(function(it){
      var ans = it.type==='tf' ? (it.a?'O':'X') : ((it.a+1)+'. '+it.o[it.a]);
      mp.appendChild(el('div',{class:'miss'},[
        el('div',{class:'mn',text:'Q'+it.n+'. '}),
        el('div',{text:it.stem}),
        el('div',{class:'miss-ans',text:'→ '+ans})
      ]));
    });
    app.appendChild(mp);
    app.appendChild(el('button',{class:'btn primary',onclick:function(){
      startModel(G.id, true, G.missed.slice(), true);
    }},['틀린 것만 다시']));
  }
  app.appendChild(el('button',{class:'btn blue',onclick:function(){ showModelSet(G.id); }},['세트 메뉴']));
  app.appendChild(el('button',{class:'btn ghost',onclick:function(){ homeMode='model'; showHome(); }},['홈으로']));
}

// ---------- 원본 과제 (MCQ) ----------
function mcqRecKey(id){ return 'physioMcq.v1.'+id; }
function loadMcqRec(id){
  var d={plays:0,bestAcc:null,bestCombo:0,bestScore:0};
  try{ var s=localStorage.getItem(mcqRecKey(id)); if(s){ var o=JSON.parse(s); for(var k in o) d[k]=o[k]; } }catch(e){}
  return d;
}
function saveMcqRec(id,r){ try{ localStorage.setItem(mcqRecKey(id), JSON.stringify(r)); }catch(e){} }

var MCQ_CATS = [
  'assets/cats/cat1.jpg','assets/cats/cat2.jpg','assets/cats/cat3.jpg',
  'assets/cats/cat4.jpg','assets/cats/cat5.jpg','assets/cats/cat6.jpg'
];
var MCQ_CAT_LINES = [
  '5문제 돌파! 고양이 타임 🐱',
  '잘하고 있어. 잠깐 숨 고르기!',
  '보상 고양이 도착!',
  '여기까지 온 너, 귀여워… 아니 대단해',
  '고양이도 응원하는 중',
  '조금만 더! 고양이랑 숨 돌리자'
];

function showMcqSet(id){
  G=null; clear();
  var d=MCQ_DATA[id]; if(!d){ showHome(); return; }
  var r=loadMcqRec(id);
  var o=lastOpts['mcq:'+id]||{shuffle:true};
  app.appendChild(el('button',{class:'back',text:'← 홈으로',onclick:function(){ homeMode='mcq'; showHome(); }}));
  app.appendChild(el('h1',{text:d.label+' 원본'}));
  app.appendChild(el('p',{class:'sub',text:'LMS 발문 + 보기 전체 · '+d.items.length+'문제'}));
  app.appendChild(el('div',{class:'panel'},[ el('div',{class:'stat'},[
    el('span',{text:'플레이'}), el('b',{text:String(r.plays)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(r.bestCombo)}),
    el('span',{text:'최고 첫시도 정확도'}), el('b',{text:r.bestAcc==null?'-':r.bestAcc+'%'}),
    el('span',{text:'최고 점수'}), el('b',{text:String(r.bestScore)})
  ])]));
  var cbS=el('input',{type:'checkbox'}); cbS.checked=o.shuffle;
  app.appendChild(el('div',{class:'panel'},[
    el('label',{class:'toggle'},[cbS,el('span',{},['순서 섞기'])])
  ]));
  app.appendChild(el('button',{class:'btn primary',onclick:function(){
    lastOpts['mcq:'+id]={shuffle:cbS.checked};
    startMcq(id, cbS.checked);
  }},['전체 한 판',el('small',{text:d.items.length+'문제'})]));
}

function startMcq(id, doShuffle, onlyItems, isRetry){
  var d=MCQ_DATA[id];
  var items = onlyItems ? onlyItems.slice() : d.items.slice();
  if(doShuffle) items=shuffle(items);
  G={ mode:'mcq', id:id, opts:{shuffle:!!doShuffle}, isRetry:!!isRetry,
      queue:items.slice(), total:items.length, score:0, combo:0, bestCombo:0,
      firstTry:{}, missed:[], attempts:{}, locked:false, cur:null, answeredN:0 };
  nextMcq();
}
function nextMcq(){
  if(!G.queue.length) return showMcqEnd();
  var it=G.queue.shift();
  G.attempts[it.n]=(G.attempts[it.n]||0)+1;
  var order=[]; for(var i=0;i<it.o.length;i++) order.push(i);
  G.cur={item:it, order:order, missedNow:false, retry:G.attempts[it.n]>1};
  G.locked=false;
  renderMcq();
}
function renderMcq(){
  clear();
  var c=G.cur, it=c.item, d=MCQ_DATA[G.id];
  var answered = G.total - G.queue.length - 1;
  if(answered<0) answered=0;
  app.appendChild(el('div',{class:'hud'},[
    el('span',{class:'pill',text:(answered+1)+' / '+G.total}),
    el('span',{class:'pill',id:'scorePill',text:'점수 '+G.score}),
    el('span',{class:'pill combo',id:'comboPill',text:'🔥 콤보 '+G.combo})
  ]));
  var pct=Math.round(100*answered/Math.max(1,G.total));
  var bar=el('div',{class:'bar'},[el('i')]); bar.firstChild.style.width=pct+'%';
  app.appendChild(bar);
  var qbox=el('div',{class:'qbox'});
  var head=el('div',{class:'qno',text:d.label+' · 문제 '+it.n});
  if(c.retry) head.appendChild(el('span',{class:'retry-tag',text:'다시'}));
  qbox.appendChild(head);
  qbox.appendChild(el('div',{class:'stem-mcq',text:it.stem}));
  app.appendChild(qbox);
  var choices=el('div',{class:'choices'});
  c.order.forEach(function(oi, displayIdx){
    var label=(displayIdx+1)+'. '+it.o[oi];
    choices.appendChild(el('button',{
      class:'choice mcq-choice',
      'data-idx':String(oi),
      onclick:function(ev){ pickMcq(+ev.currentTarget.getAttribute('data-idx'), ev.currentTarget); }
    },[label]));
  });
  app.appendChild(choices);
  app.appendChild(el('button',{class:'btn ghost',onclick:function(){ if(confirm('그만두고 홈으로 갈까?')){ homeMode='mcq'; showHome(); } }},['그만두기']));
}
function pickMcq(idx, btn){
  if(G.locked) return; G.locked=true;
  var c=G.cur, it=c.item, right=(idx===it.a);
  var all=document.querySelectorAll('.mcq-choice');
  Array.prototype.forEach.call(all, function(b){ b.disabled=true; });
  if(right){
    btn.classList.add('right');
    G.combo++; if(G.combo>G.bestCombo) G.bestCombo=G.combo;
    G.score+=10+Math.min(G.combo,10);
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=!c.retry;
  } else {
    btn.classList.add('wrong');
    Array.prototype.forEach.call(all, function(b){
      if(+b.getAttribute('data-idx')===it.a) b.classList.add('reveal');
    });
    G.combo=0; c.missedNow=true;
    if(G.firstTry[it.n]===undefined) G.firstTry[it.n]=false;
    if(navigator.vibrate){ try{ navigator.vibrate(60); }catch(e){} }
  }
  var sp=document.getElementById('scorePill'); if(sp) sp.textContent='점수 '+G.score;
  var cp=document.getElementById('comboPill'); if(cp) cp.textContent='🔥 콤보 '+G.combo;
  setTimeout(function(){
    if(c.missedNow){ G.queue.push(it); if(G.missed.indexOf(it)<0) G.missed.push(it); }
    afterMcqAnswer();
  }, right?650:1400);
}
function afterMcqAnswer(){
  G.answeredN = (G.answeredN||0)+1;
  if(!G.queue.length) return showMcqEnd();
  // 원본 과제만: 5문제마다 고양이 휴식
  if(G.answeredN % 5 === 0) return showMcqCatBreak();
  nextMcq();
}
function showMcqCatBreak(){
  clear();
  var n = G.answeredN;
  var idx = (Math.floor(n/5)-1) % MCQ_CATS.length;
  if(idx<0) idx=0;
  var line = MCQ_CAT_LINES[idx % MCQ_CAT_LINES.length];
  var wrap = el('div',{class:'cat-break'});
  wrap.appendChild(el('div',{class:'pill',text:n+'문제 완료 · 남은 '+G.queue.length}));
  wrap.appendChild(el('div',{class:'cheer',text:line}));
  var img = el('img',{src:MCQ_CATS[idx], alt:'귀여운 고양이', loading:'eager'});
  wrap.appendChild(img);
  wrap.appendChild(el('p',{class:'sub',text:'잠깐 보고 이어서 가자'}));
  app.appendChild(wrap);
  app.appendChild(el('button',{class:'btn primary',onclick:function(){ nextMcq(); }},['이어서 풀기']));
  app.appendChild(el('button',{class:'btn ghost',onclick:function(){ if(confirm('그만두고 홈으로 갈까?')){ homeMode='mcq'; showHome(); } }},['그만두기']));
}
function showMcqEnd(){
  var d=MCQ_DATA[G.id];
  var first=0; for(var k in G.firstTry) if(G.firstTry[k]) first++;
  var acc=Math.round(100*first/Math.max(1,G.total));
  var r=loadMcqRec(G.id);
  r.plays++;
  if(G.bestCombo>r.bestCombo) r.bestCombo=G.bestCombo;
  if(G.score>r.bestScore && !G.isRetry) r.bestScore=G.score;
  if(!G.isRetry && (r.bestAcc==null || acc>r.bestAcc)) r.bestAcc=acc;
  saveMcqRec(G.id,r);
  clear();
  app.appendChild(el('div',{class:'emoji',text:acc===100?'🏆':acc>=70?'😸':'🐱'}));
  app.appendChild(el('h1',{text:G.isRetry?'오답 복습 끝!':'클리어!'}));
  app.appendChild(el('p',{class:'sub',text:d.label+' 원본'+(G.isRetry?' · 오답 복습':' · 전체')}));
  app.appendChild(el('div',{class:'panel',style:'text-align:center'},[
    el('div',{text:'첫 시도 정확도'}),
    el('div',{class:'big-acc',text:acc+'%'}),
    el('div',{class:'sub',text:G.total+'문제 중 '+first+'문제를 한 번에 맞혔어'})
  ]));
  app.appendChild(el('div',{class:'panel'},[el('div',{class:'stat'},[
    el('span',{text:'점수'}), el('b',{text:String(G.score)}),
    el('span',{text:'최고 콤보'}), el('b',{text:String(G.bestCombo)}),
    el('span',{text:'틀린 문제'}), el('b',{text:G.missed.length+'개'})
  ])]));
  if(G.missed.length){
    var mp=el('div',{class:'panel'},[el('h2',{text:'틀린 문제 (정답)'})]);
    G.missed.slice().sort(function(a,b){return a.n-b.n;}).forEach(function(it){
      mp.appendChild(el('div',{class:'miss'},[
        el('div',{class:'mn',text:'Q'+it.n+'. '}),
        el('div',{text:it.stem}),
        el('div',{class:'miss-ans',text:'→ '+(it.a+1)+'. '+it.o[it.a]})
      ]));
    });
    app.appendChild(mp);
    app.appendChild(el('button',{class:'btn primary',onclick:function(){
      startMcq(G.id, true, G.missed.slice(), true);
    }},['틀린 것만 다시']));
  }
  app.appendChild(el('button',{class:'btn blue',onclick:function(){ showMcqSet(G.id); }},['세트 메뉴']));
  app.appendChild(el('button',{class:'btn ghost',onclick:function(){ homeMode='mcq'; showHome(); }},['홈으로']));
}

showHome();
})();
