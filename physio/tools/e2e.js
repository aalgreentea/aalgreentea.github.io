
const {spawn}=require('child_process');const fs=require('fs');
const CHID=process.argv[4]||'ch6';const url=process.argv[2];const outdir=process.argv[3]||'/tmp/shots';fs.mkdirSync(outdir,{recursive:true});
const ch=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-extensions','--no-proxy-server','--allow-file-access-from-files','--disable-gpu','--remote-debugging-port=9333','--user-data-dir=/tmp/cdp-prof-'+Date.now()+'','--window-size=390,844','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let tabs;for(let i=0;i<40;i++){try{tabs=await (await fetch('http://127.0.0.1:9333/json')).json();if(tabs.length)break}catch(e){}await sleep(250)}
 const page=tabs.find(t=>t.type==='page');
 const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let id=0;const pend={};const errs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id]}if(m.method==='Runtime.exceptionThrown')errs.push(JSON.stringify(m.params.exceptionDetails).slice(0,300));if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push('console.error '+JSON.stringify(m.params.args).slice(0,200))};
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
 const ev=async(expr)=>{const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0,300));return r.result.result.value};
 const shot=async(n)=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(outdir+'/'+n+'.png',Buffer.from(r.result.data,'base64'))};
 await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Runtime.enable');await send('Page.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await send('Page.navigate',{url});await sleep(1500);
 await ev('localStorage.clear()');
 await send('Page.navigate',{url});for(let i=0;i<60&&!(await ev('!!window.__quiz'));i++)await sleep(250);
 await shot('1_home');
 console.log('home cards',await ev('document.querySelectorAll(".card").length'),'disabled',await ev('document.querySelectorAll(".card[disabled]").length'));
 const LBL=CHID.replace('ch','').replace('w','')+'장';
 await ev('Array.from(document.querySelectorAll(".card")).filter(c=>c.textContent.indexOf("'+LBL+'")===0)[0].click()');await sleep(200);
 if(CHID.endsWith('w')){console.log('tabs',await ev('document.querySelectorAll(".tab").length'),'active before',await ev('document.querySelector(".tab.on").textContent'));await ev('document.querySelector(".tab:not(.on)").click()');await sleep(200);console.log('active after',await ev('document.querySelector(".tab.on").textContent'),'h1',await ev('document.querySelector("h1").textContent'));}
 await shot('2_chapter');await ev('window.scrollTo(0,document.body.scrollHeight)');await sleep(100);await shot('2b_foot');
 // full playthrough: strategy -- survival on, answer first-try wrong for first 3 questions, otherwise right
 await ev('window.__quiz.startGame("'+CHID+'",null,{shuffle:true,survival:true})');await sleep(100);
 await shot('3_question');
 let wrongBudget=3, steps=0, wrongDone=0, seenSentence=0;
 const log=[];
 while(true){
  const st=await ev('(function(){var G=window.__quiz.G;if(!G||document.querySelector(".big-acc"))return "end";var nb=document.getElementById("nextBtn");if(nb)return "next";var ch=document.getElementById("choices");if(!ch)return "wait";return "choice"})()');
  if(st==='end')break;
  if(st==='wait'){await sleep(100);continue}
  if(st==='next'){ if(steps===12) await shot('5_sentence'); await ev('document.getElementById("nextBtn").click()');steps++;await sleep(30);continue}
  if(!global.rq && await ev('!!window.__quiz.G.cur.item.ref')){global.rq=1;await shot('ref_q')}
  if(!global.tq && await ev('!!window.__quiz.G.cur.item.tag')){global.tq=1;await shot('tag_q')}
  // choice: decide
  const wantWrong=wrongDone<wrongBudget && await ev('window.__quiz.G.attempts[window.__quiz.G.cur.item.n]===1 && window.__quiz.G.step===0');
  const clicked=await ev('(function(){var G=window.__quiz.G;var p=G.cur.item.parts[G.cur.blanks[G.step]];var want='+(wantWrong?'1':'0')+';var btns=document.querySelectorAll("#choices .choice");for(var i=0;i<btns.length;i++){var side=+btns[i].getAttribute("data-side");if((want&&side!==p.a)||(!want&&side===p.a)){btns[i].click();return true}}return false})()');
  if(wantWrong){wrongDone++; await sleep(150); await shot('4_wrong')}
  await sleep(wantWrong?1400:700);
 }
 await sleep(300);await shot('6_end');
 const s=await ev('JSON.stringify({total:window.__quiz.G.total,missed:window.__quiz.G.missed.length,score:window.__quiz.G.score,best:window.__quiz.G.bestCombo,earned:Object.keys(window.__quiz.G.earned),hearts:window.__quiz.G.hearts,rec:localStorage.getItem("physioQuiz.v1.'+CHID+'")})');
 console.log(s);
 // retry only missed
 await ev('Array.from(document.querySelectorAll(".btn")).filter(b=>b.textContent.indexOf("틀린 것만")>=0)[0].click()');await sleep(200);
 console.log('retry total',await ev('window.__quiz.G.total'), 'isRetry',await ev('window.__quiz.G.isRetry'));
 console.log('errors',errs);
 ws.close();ch.kill();process.exit(0);
})().catch(e=>{console.log('FAIL',e.message);ch.kill();process.exit(1)});
