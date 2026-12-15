// Parses the homework wrong-answer HTML into data/ch{6,8,9,10}w.js
// usage: node tools/gen_wrong.js [source.html] [md dir]
const fs=require('fs');
const SRC=process.argv[2]||'/workspace/study/physiology/오답/과제오답_선택형_정답.html';
const MDDIR=process.argv[3]||'/workspace/study/physiology/오답';
const OUTDIR=__dirname+'/../data/';
const OPEN='\u2039', CLOSE='\u203a';
const html=fs.readFileSync(SRC,'utf8');
const problems=[];
const sets={};   // id -> {id,title,sections:[]}
let cur=null, sec=null;
const lines=html.split('\n');
let calcLines=null;
for(let li=0;li<lines.length;li++){
  const line=lines[li];
  let m;
  if((m=line.match(/^<div class="chap[^"]*">(\d+)장 · ([^<]*)<\/div>/))){
    const id='ch'+m[1]+'w';
    cur=sets[id]={id:id,title:m[1]+'장 과제',sections:[],defaultTitle:m[2].trim().replace(/\s*오답$/,'')};
    sec=null; continue;
  }
  if((m=line.match(/^<div class="sec">([^<]*)<\/div>/))){
    sec={id:'s'+(cur.sections.length+1),title:m[1].trim(),items:[]}; cur.sections.push(sec); continue;
  }
  if(line.indexOf('<div class="memo"><div class="h">계산 메모')===0){ calcLines=[line]; continue; }
  if(calcLines){ calcLines.push(line); if(line.indexOf('</div>')===0||/^<\/div><div class="memo">/.test(line)){ cur.calc=calcLines; calcLines=null; } continue; }
  if(!(m=line.match(/^<div class="q"><span class="n">(\d+)\.<\/span> <span class="t">(.*)<\/span><\/div>$/))) continue;
  if(!sec){ sec={id:'s'+(cur.sections.length+1),title:cur.defaultTitle,items:[]}; cur.sections.push(sec); }
  const n=+m[1]; let t=m[2];
  let tag=null, ref=null;
  let x1=/<span class="tag">([^<]*)<\/span>/.exec(t); if(x1){ tag=x1[1].replace(/[〔〕]/g,'').trim(); t=t.replace(x1[0],''); }
  let x2=/<span class="ref">([^<]*)<\/span>/.exec(t); if(x2){ ref=x2[1].trim(); t=t.replace(x2[0],''); }
  t=t.split('<mark>').join(OPEN).split('</mark>').join(CLOSE);
  if(t.indexOf('<')>=0) problems.push(cur.id+' Q'+n+' leftover html '+t);
  t=t.split('&lt;').join('<').split('&gt;').join('>').split('&quot;').join('"').split('&#39;').join("'").split('&amp;').join('&');
  const parts=[]; let last=0;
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
    if(inner.indexOf(OPEN)<0||slash<0) continue;
    const opts=[t.slice(i+1,slash),t.slice(slash+1,hit)];
    if(opts[1].replace(/\([^()]*\)/g,'').indexOf('/')>=0){problems.push(cur.id+' Q'+n+' more than 2 opts '+inner);continue;}
    const marks=opts.map(o=>o.indexOf(OPEN)>=0);
    if(marks.filter(Boolean).length!==1){problems.push(cur.id+' Q'+n+' marks '+inner);continue;}
    parts.push(t.slice(last,i));
    parts.push({o:opts.map(o=>o.split(OPEN).join('').split(CLOSE).join('')),a:marks[0]?0:1});
    last=hit+1; i=hit;
  }
  parts.push(t.slice(last));
  const clean=parts.filter(p=>p!=='').map(p=>typeof p==='string'?p.split(OPEN).join('').split(CLOSE).join(''):p);
  if(clean.some(p=>typeof p==='string'&&(p.indexOf(OPEN)>=0||p.indexOf(CLOSE)>=0))) problems.push(cur.id+' Q'+n+' stray mark');
  const item={n:n,parts:clean}; if(ref) item.ref=ref; if(tag) item.tag=tag;
  sec.items.push(item);
}
const J=JSON.stringify; let grand=0, grandItems=0;
for(const id of Object.keys(sets)){
  const s=sets[id]; const ch=id.replace('ch','').replace('w','');
  // footnote lines: bullets under "답안(오답정리)과 강의자료가 다른 곳" in the md
  const md=fs.readFileSync(MDDIR+'/오답_'+ch+'장.md','utf8').split('\n');
  const fn=[]; let on=false;
  for(const l of md){ if(l.indexOf('**답안(오답정리)과 강의자료가 다른 곳**')===0){on=true;continue;} if(on&&l.indexOf('**')===0)break; if(on&&l.indexOf('- ')===0)fn.push(l.slice(2).trim()); }
  let footHtml=null;
  if(s.calc){ const raw=s.calc.join('\n'); footHtml=raw.replace(/^<div class="memo">/,'').replace(/<div class="h">/,'<div class="h">').replace(/\n<\/div>(<div class="memo">.*)?$/s,''); }
  const all=s.sections.flatMap(x=>x.items);
  const blanks=all.reduce((a,i)=>a+i.parts.filter(p=>typeof p!=='string').length,0);
  const bad=all.filter(i=>{const b=i.parts.filter(p=>typeof p!=='string').length;return b<1||b>3;}).map(i=>i.n);
  grand+=blanks; grandItems+=all.length;
  console.log(id,'items',all.length,'sections',s.sections.map(x=>x.items.length).join('+'),'blanks',blanks,'blank count outside 1-3:',bad.join(',')||'none','tags:',all.filter(i=>i.tag).map(i=>i.n).join(',')||'-','footnote lines',fn.length,'calc',!!footHtml);
  const data={id:id,title:s.title,footnote:fn,footHtml:footHtml,sections:s.sections};
  const ser='{\n"id":'+J(data.id)+',\n"title":'+J(data.title)+',\n"footnote":'+J(data.footnote)+',\n"footHtml":'+J(data.footHtml)+',\n"sections":[\n'+
    data.sections.map(x=>'{"id":'+J(x.id)+',"title":'+J(x.title)+',"items":[\n'+x.items.map(i=>J(i)).join(',\n')+'\n]}').join(',\n')+'\n]\n}';
  fs.writeFileSync(OUTDIR+id+'.js','// '+s.title+' 데이터 (generated by tools/gen_wrong.js)\nwindow.CHAPTER_DATA = window.CHAPTER_DATA || {};\nwindow.CHAPTER_DATA.'+id+' = '+ser+';\n');
}
console.log('TOTAL items',grandItems,'blanks',grand,'problems',problems.length?problems:'none');
