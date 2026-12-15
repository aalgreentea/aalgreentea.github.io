// Parses the answer-marked HTML (choices "(A/B)", correct one in <mark>) into data/ch6.js
const fs=require('fs');
const src=process.argv[2]||'/workspace/study/physiology/6장_요약_선택형_정답.html';
const out=process.argv[3]||__dirname+'/../data/ch6.js';
const html=fs.readFileSync(src,'utf8');
const OPEN='\u2039', CLOSE='\u203a';
const body=html.split('<div class="sub">')[1].split('<div class="memo">')[0]
  .split('<mark>').join(OPEN).split('</mark>').join(CLOSE);
const secs=[{id:'s1',title:'6.1~6.4',desc:'신경계 개요 · CNS · 척수 · 뇌',items:[]},{id:'s2',title:'6.5~6.8',desc:'반사 · 운동 · 언어 · 말초신경계',items:[]}];
let cur=-1;
const re=/<div class="sec">([^<]*)<\/div>|<div class="q"><span class="n">(\d+)\.<\/span> <span class="t">(.*?)<\/span><\/div>/gs;
let m; const problems=[]; let total=0;
while((m=re.exec(body))){
  if(m[1]!==undefined){cur++;continue;}
  const n=+m[2]; const t=m[3];
  const g=/\(([^()]*?)\)/g; let x; let last=0; const parts=[];
  while((x=g.exec(t))){
    const opts=x[1].split('/');
    const hasMark=x[1].indexOf(OPEN)>=0;
    if(!hasMark) continue;
    if(opts.length!==2){problems.push('Q'+n+' opts '+x[1]);continue;}
    const marks=opts.map(o=>o.indexOf(OPEN)>=0);
    if(marks.filter(Boolean).length!==1){problems.push('Q'+n+' marks '+x[1]);continue;}
    parts.push(t.slice(last,x.index));
    parts.push({o:opts.map(o=>o.split(OPEN).join('').split(CLOSE).join('')),a:marks[0]?0:1});
    last=x.index+x[0].length;
  }
  parts.push(t.slice(last));
  const clean=parts.filter(p=>p!=='').map(p=>typeof p==='string'?p.split(OPEN).join('').split(CLOSE).join(''):p);
  const item={n:n,parts:clean};
  secs[cur].items.push(item); total++;
}
// Q18 particle fix (the source reads "시상는"): minimal reword
const q18=secs[0].items.find(i=>i.n===18);
q18.parts=['사이뇌에서 대뇌겉질로 정보를 전달하는 중계소는 ',{o:['시상','시상하부'],a:0},'이고, 항상성 유지에 필요한 신체 기능을 조절하는 것은 ',{o:['시상','시상하부'],a:1},'이다.'];
// abbreviation notes (full names on first appearance)
const q27=secs[1].items.find(i=>i.n===27);
// Q27's source line nests parentheses (full names), so build it by hand; EEG is the marked answer in the source
if(html.indexOf('<mark>EEG')<0) throw new Error('Q27 EEG mark not found');
q27.parts=['수면 단계는 ',{o:['EEG','ECG'],a:0},'로 추적한다.'];
q27.note='EEG(electroencephalogram, 뇌전도) · ECG(electrocardiogram, 심전도)';
const q4=secs[0].items.find(i=>i.n===4);
// Q4 already spells out CNS(central nervous system) in its own text
const all=secs.flatMap(s=>s.items);
const blanks=all.map(i=>i.parts.filter(p=>typeof p!=='string').length);
console.log('items',total,'sections',secs.map(s=>s.items.length).join('+'),'blanks per item hist',[1,2,3].map(k=>blanks.filter(b=>b===k).length).join('/'),'out of range',blanks.filter(b=>b<1||b>3).length,'problems',problems.length?problems:'none');
const data={id:'ch6',title:'6장 신경계',sections:secs,
  footnote:'6.2 슈반세포는 원래 PNS(peripheral nervous system) 아교세포라 책 표기는 오류로 보임(매옹이 지식 기준)'};
fs.writeFileSync(out,'// 6장 데이터 (parse via tools/gen_ch6.js)\nwindow.CHAPTER_DATA = window.CHAPTER_DATA || {};\nwindow.CHAPTER_DATA.ch6 = '+JSON.stringify(data,null,1)+';\n');
