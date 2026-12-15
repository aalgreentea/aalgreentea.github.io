// LMS 원본 과제(오답정리.html) → data/mcq.js
// usage: node tools/gen_mcq.js
const fs = require('fs');
const path = require('path');

const SRC_DIR = process.argv[2] || '/workspace/study/physiology';
const OUT = path.join(__dirname, '../data/mcq.js');

const FILES = [
  { id: 'hw06', label: '과제06', file: '과제06_오답정리.html' },
  { id: 'hw07', label: '과제07', file: '과제07_오답정리.html' },
  { id: 'hw08', label: '과제08', file: '과제08_오답정리.html' },
  { id: 'hw08b', label: '과제08-2', file: '과제08-2_오답정리.html' },
  { id: 'hw09', label: '과제09', file: '과제09_오답정리.html' },
  { id: 'hw10', label: '과제10', file: '과제10_오답정리.html' }
];

function stripTags(s) {
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  s = s.replace(/[ \t]+/g, ' ').replace(/\n+/g, '\n').trim();
  return s;
}

function parseHtml(html) {
  const starts = [];
  const re = /<div class="q(?:\s|")/g;
  let m;
  while ((m = re.exec(html))) starts.push(m.index);
  const qs = [];
  for (let i = 0; i < starts.length; i++) {
    const st = starts[i];
    let depth = 0, j = st, end = -1;
    while (j < html.length) {
      if (html.startsWith('<div', j)) { depth++; j = html.indexOf('>', j) + 1; continue; }
      if (html.startsWith('</div>', j)) {
        depth--; j += 6;
        if (depth === 0) { end = j; break; }
        continue;
      }
      j++;
    }
    if (end < 0) continue;
    const block = html.slice(st, end);
    const numM = block.match(/<span class="num"[^>]*>\s*문제\s*(\d+)\s*<\/span>/);
    const stemM = block.match(/<div class="stem"[^>]*>([\s\S]*?)<\/div>/);
    const optM = block.match(/<ol class="opt"[^>]*>([\s\S]*?)<\/ol>/);
    if (!numM || !stemM || !optM) {
      console.warn('skip block (missing parts) near', st);
      continue;
    }
    const opts = [];
    let ans = null;
    const liRe = /<li([^>]*)>([\s\S]*?)<\/li>/g;
    let li;
    while ((li = liRe.exec(optM[1]))) {
      let body = li[2].replace(/<span class="n"[^>]*>[\s\S]*?<\/span>/, '');
      const text = stripTags(body);
      const idx = opts.length;
      opts.push(text);
      if (/\bans\b/.test(li[1])) ans = idx;
    }
    if (ans == null || opts.length < 2) {
      console.warn('skip Q' + numM[1] + ' (ans/opts)', { ans, nopts: opts.length });
      continue;
    }
    qs.push({ n: +numM[1], stem: stripTags(stemM[1]), o: opts, a: ans });
  }
  return qs;
}

function esc(s) {
  return JSON.stringify(s);
}

const sets = [];
for (const f of FILES) {
  const html = fs.readFileSync(path.join(SRC_DIR, f.file), 'utf8');
  const items = parseHtml(html);
  console.log(f.label + ': ' + items.length + '문항');
  sets.push({ id: f.id, label: f.label, title: f.label + ' 원본', items: items });
}

let out = '// LMS 원본 과제 (5지선다). tools/gen_mcq.js 로 생성.\n';
out += 'window.MCQ_SETS = window.MCQ_SETS || [];\n';
out += 'window.MCQ_DATA = window.MCQ_DATA || {};\n';
for (const s of sets) {
  out += 'window.MCQ_DATA.' + s.id + ' = ' + JSON.stringify({
    id: s.id, label: s.label, title: s.title, items: s.items
  }, null, 0) + ';\n';
  out += 'window.MCQ_SETS.push({ id: ' + esc(s.id) + ', label: ' + esc(s.label) + ', title: ' + esc(s.title) + ', n: ' + s.items.length + ' });\n';
}
fs.writeFileSync(OUT, out);
console.log('wrote', OUT);
