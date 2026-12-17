// "1. 가\n2. 나" 처럼 번호 붙은 글 붙여넣기 → 번호 두 번 안 찍히고 번호 목록 하나로 (cd test && node pastelist.mjs [webkit])
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';
const ROOT = new URL('../docs/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
}).listen(8798);
const res = []; const check = (n, ok, x = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${x ? ' — ' + x : ''}`); };
const wk = process.argv[2] === 'webkit';
const b = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8798/'); await p.waitForTimeout(500);
const html = () => p.$eval('#editor', e => e.innerHTML);
const paste = t => p.evaluate(t => { const dt = new DataTransfer(); dt.setData('text/plain', t); document.getElementById('editor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, t);
const SONGS = '1. 찬양하세\n2. 땡갓 암프리\n3. 굿바이 예스터데이\n4. No Longer Slaves';
const LIST = /<ol><li>찬양하세<\/li><li>땡갓 암프리<\/li><li>굿바이 예스터데이<\/li><li>No Longer Slaves<\/li><\/ol>/;

// ① 빈 줄에 붙여넣기
await p.tap('#fab'); await p.waitForTimeout(200);
await p.keyboard.type('콘티'); await p.keyboard.press('Enter');
await paste(SONGS); await p.waitForTimeout(100);
let h = await html();
check('빈 줄에 붙이면 번호 목록 1~4, 숫자 글자 없음', LIST.test(h) && !/\d\. /.test(h), h);
await p.keyboard.press('Enter'); await p.keyboard.type('5번곡');
h = await html();
check('붙인 뒤 엔터 치면 5번 칸', /<li>No Longer Slaves<\/li><li>5번곡<\/li><\/ol>/.test(h), h);

// ② 이미 번호 목록 1번 칸(빈 칸)에서 붙여넣기
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await p.keyboard.type('1. 첫곡'); await p.keyboard.press('Enter');
await paste(SONGS); await p.waitForTimeout(100);
h = await html();
check('목록 안에서 붙이면 이어서 2~5번, 숫자 글자 없음', /<ol><li>첫곡<\/li><li>찬양하세<\/li><li>땡갓 암프리<\/li><li>굿바이 예스터데이<\/li><li>No Longer Slaves<\/li><\/ol>/.test(h), h);

// ③ 번호 없는 여러 줄은 예전처럼 문단
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await paste('가나다\n라마바'); await p.waitForTimeout(100);
h = await html();
check('번호 없는 글은 그대로 문단', !/<ol/.test(h) && /가나다/.test(h) && /라마바/.test(h), h);

// ④ 숫자로 시작하는 한 줄(예: "3. 15 금요일")은 글자 그대로
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await paste('2026. 12. 17 수요일'); await p.waitForTimeout(100);
h = await html();
check('한 줄짜리 날짜는 그대로', h.includes('2026. 12. 17 수요일') && !/<ol/.test(h), h);

// ⑤ 머리 줄 + 번호 줄 + 꼬리 줄 섞인 글
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await paste('12/20 콘티\n1. 찬양하세\n2. 땡갓 암프리\n기도로 마무리'); await p.waitForTimeout(100);
h = await html();
check('머리·꼬리 줄은 문단, 가운데만 목록', /^<p>12\/20 콘티<\/p><ol><li>찬양하세<\/li><li>땡갓 암프리<\/li><\/ol><p>기도로 마무리<\/p>$/.test(h), h);
check('페이지 오류 없음', !errs.length, errs.join(' | '));
await b.close(); srv.close();
console.log(res.every(Boolean) ? `\n전부 통과 (${res.length})` : `\n실패 ${res.filter(x => !x).length}/${res.length}`);
process.exit(res.every(Boolean) ? 0 : 1);
