// Parses an answer-marked chapter HTML ("(A/B)" groups, correct one in <mark>) into data/<id>.js
// usage: node tools/gen_chapter.js <source.html> <chapterId> [out.js]
const fs=require('fs');
const src=process.argv[2], id=process.argv[3];
const out=process.argv[4]||__dirname+'/../data/'+id+'.js';
const CONFIG={
  ch6:{title:'6장 신경계',sections:[{id:'s1',title:'6.1~6.4',desc:'신경계 개요 · CNS · 척수 · 뇌'},{id:'s2',title:'6.5~6.8',desc:'반사 · 운동 · 언어 · 말초신경계'}],
    footnote:'6.2 슈반세포는 PNS(peripheral nervous system)에 분포한다고 강의자료(p8)에 나와 있어서, 책의 "CNS 전체에 슈반세포" 표기는 책 오류로 보고 4번을 강의자료대로 고쳤어. 〔강의자료에 없음〕 표시 문제는 강의자료에서 근거를 못 찾은 책 내용이야.'},
  ch8:{title:'8장 근육생리학',sections:[{id:'s1',title:'8.1~8.3',desc:'골격근 구조 · 힘 발생 기작 · 수축 역학'},{id:'s2',title:'8.4~8.6',desc:'골격근 대사 · 활동 조절 · 평활근과 심근'}],
    footnote:'8.3~8.5(20~37번)는 강의자료(8.1·8.2·8.6만 수록)에 없는 책 내용이라 〔강의자료에 없음〕으로 표시했어. 39번 평활근 수축은 책과 달라서 강의자료를 따랐어.'}
  ,ch10:{title:'10장 호흡계',sections:[{id:'s1',title:'10.1~10.4',desc:'호흡 개관 · 해부 · 환기의 힘 · 호흡 부피'},{id:'s2',title:'10.5~10.7',desc:'허파 순환 · 기체 교환 · 기체 수송'},{id:'s3',title:'10.8~10.10',desc:'환기 중추조절 · 화학수용기 · 산-염기'}],
    footnote:'10.10 pH "7.38과 7.42"는 사진이 살짝 흐려서 읽은 거라 책으로 확인이 필요해(강의자료는 7.4, 범위 7.3–7.42). 〔강의자료에 없음〕 표시 문제는 책 요약에만 있고 강의자료에서 못 찾은 내용이야.'}
  ,ch9:{title:'9장 심장혈관계',sections:[{id:'s1',title:'9.1~9.5',desc:'개요 · 경로 · 심장 구조 · 전기적 활성 · 심장주기'},{id:'s2',title:'9.6~9.8',desc:'심박출량 · 혈관계 · 림프계'},{id:'s3',title:'9.9~9.11',desc:'평균동맥압 · 혈액 성분 · 혈소판과 지혈'}],
    patches:{21:['(탈분극/재분극)시키고','(‹탈분극›/재분극)시키고']},
    footnote:'35~36번은 책의 "전적으로 외인성 조절" 대신 강의자료 기준이야. 사진이 흐려서 확신 없는 곳(9.3 심장막, 9.5 마지막 bullet 3개, 9.2 직렬·병렬 혈류)은 책으로 확인해줘. 〔강의자료에 없음〕 표시 문제는 책에만 있는 내용이야.'}
}[id];
const html=fs.readFileSync(src,'utf8');
const OPEN='\u2039', CLOSE='\u203a';
let body=html.split('<div class="sub">')[1].split('<div class="memo">')[0];
body=body.split('<mark>').join(OPEN).split('</mark>').join(CLOSE);
const secs=CONFIG.sections.map(s=>({id:s.id,title:s.title,desc:s.desc,items:[]}));
let cur=-1;
const re=/<div class="sec">([^<]*)<\/div>|<div class="q"><span class="n">(\d+)\.<\/span> <span class="t">(.*?)<\/span><\/div>/gs;
let m; const problems=[]; let total=0;
while((m=re.exec(body))){
  if(m[1]!==undefined){cur++; if(m[1].trim()!==CONFIG.sections[cur].title) problems.push('section title mismatch '+m[1]); continue;}
  const n=+m[2]; let t=m[3];
  let tag=false;
  const tagRe=/<span class="tag">([^<]*)<\/span>/;
  const tm=tagRe.exec(t);
  if(tm){ tag=tm[1].replace(/[〔〕]/g,'').replace(/^※\s*/,'').trim(); t=t.replace(tagRe,''); }
  if(CONFIG.patches&&CONFIG.patches[n]){ const pt=CONFIG.patches[n]; if(t.indexOf(pt[0])<0) problems.push('Q'+n+' patch target not found'); t=t.replace(pt[0],pt[1]); }
  if(t.indexOf('<')>=0) problems.push('Q'+n+' leftover html '+t);
  // scan for choice groups: "(A/B)" with one <mark>; supports parentheses nested inside a choice, e.g. "(X/Y(abbr))"
  let last=0; const parts=[];
  for(let i=0;i<t.length;i++){
    if(t[i]!=='(') continue;
    let depth=0,j=i,slash=-1,hit=-1;
    for(;j<t.length;j++){
      if(t[j]==='(')depth++;
      else if(t[j]===')'){depth--;if(depth===0){hit=j;break;}}
      else if(t[j]==='/'&&depth===1&&slash<0)slash=j;
    }
    if(hit<0) continue;
    const inner=t.slice(i+1,hit);
    if(inner.indexOf(OPEN)<0||slash<0) continue;   // not a choice group (maybe contains one: keep scanning inside)
    const opts=[t.slice(i+1,slash),t.slice(slash+1,hit)];
    if(opts[1].split('/').length>1 && opts[1].replace(/\([^()]*\)/g,'').indexOf('/')>=0){problems.push('Q'+n+' more than 2 opts '+inner);continue;}
    const marks=opts.map(o=>o.indexOf(OPEN)>=0);
    if(marks.filter(Boolean).length!==1){problems.push('Q'+n+' marks '+inner);continue;}
    parts.push(t.slice(last,i));
    parts.push({o:opts.map(o=>o.split(OPEN).join('').split(CLOSE).join('')),a:marks[0]?0:1});
    last=hit+1; i=hit;
  }
  parts.push(t.slice(last));
  const clean=parts.filter(p=>p!=='').map(p=>typeof p==='string'?p.split(OPEN).join('').split(CLOSE).join(''):p);
  if(clean.some(p=>typeof p==='string'&&(p.indexOf(OPEN)>=0||p.indexOf(CLOSE)>=0))) problems.push('Q'+n+' stray mark');
  const item={n:n,parts:clean}; if(tag) item.tag=tag;
  secs[cur].items.push(item); total++;
}
const all=secs.flatMap(s=>s.items);
const blanks=all.map(i=>i.parts.filter(p=>typeof p!=='string').length);
console.log(id,'items',total,'sections',secs.map(s=>s.items.length).join('+'),'blanks',blanks.reduce((a,b)=>a+b,0),'per-item hist',[1,2,3].map(k=>blanks.filter(b=>b===k).length).join('/'),'out of 1-3:',blanks.filter(b=>b<1||b>3).length,'tagged:',all.filter(i=>i.tag).map(i=>i.n).join(','),'problems',problems.length?problems:'none');
const data={id:id,title:CONFIG.title,sections:secs,footnote:CONFIG.footnote};
// compact serialization: one item per line (keeps files small and diff-friendly)
const J=JSON.stringify;
const ser='{\n"id":'+J(data.id)+',\n"title":'+J(data.title)+',\n"footnote":'+J(data.footnote)+',\n"sections":[\n'+
  data.sections.map(s=>'{"id":'+J(s.id)+',"title":'+J(s.title)+',"desc":'+J(s.desc)+',"items":[\n'+s.items.map(i=>J(i)).join(',\n')+'\n]}').join(',\n')+'\n]\n}';
fs.writeFileSync(out,'// '+CONFIG.title+' 데이터 (generated by tools/gen_chapter.js)\nwindow.CHAPTER_DATA = window.CHAPTER_DATA || {};\nwindow.CHAPTER_DATA.'+id+' = '+ser+';\n');
