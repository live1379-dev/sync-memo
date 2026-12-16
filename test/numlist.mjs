// "1. 글" 엔터 → 번호 목록·되돌리기 한 번에 원래 글자 + 메모 화면 새 메모 버튼 (cd test && node numlist.mjs [webkit])
import { chromium, webkit } from 'playwright-core';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';
const ROOT = new URL('../docs/', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
const srv = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
}).listen(8797);
const res = []; const check = (n, ok, x = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${x ? ' — ' + x : ''}`); };
const wk = process.argv[2] === 'webkit';
const b = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8797/'); await p.waitForTimeout(500);
const html = () => p.$eval('#editor', e => e.innerHTML);
const undo = () => p.tap('#btnUndo');

await p.tap('#fab'); await p.waitForTimeout(200);
check('메모 화면에 새 메모 버튼 보임', await p.isVisible('#btnNewE'));
await p.keyboard.type('제목'); await p.keyboard.press('Enter');
await p.keyboard.type('1. 샤밭메뉴'); await p.keyboard.press('Enter');
let h = await html();
check('엔터 → 번호 목록 2칸', /<ol><li>샤밭메뉴<\/li><li><br><\/li><\/ol>/.test(h), h);
await p.keyboard.type('결혼식'); await p.keyboard.press('Enter'); await p.keyboard.type('하누카');
h = await html();
check('계속 치면 3번까지', /<ol><li>샤밭메뉴<\/li><li>결혼식<\/li><li>하누카<\/li><\/ol>/.test(h), h);
const text = await p.$eval('#editor', e => e.innerText);
check('다른 줄 그대로', text.includes('제목'));

// 되돌리기: 새 메모에서 바로
await p.tap('#btnNewE'); await p.waitForTimeout(300);
check('새 메모 버튼 → 빈 새 메모', (await p.$eval('#editor', e => e.innerText.trim())) === '');
await p.keyboard.type('1. 마라탕'); await p.keyboard.press('Enter');
check('두 번째 메모도 목록', /<ol><li>마라탕<\/li>/.test(await html()), await html());
await undo(); await p.waitForTimeout(100);
h = await html();
check('되돌리기 한 번 → 번호 목록 없이 원래 글자', !h.includes('<ol') && (await p.$eval('#editor', e => e.innerText)).includes('1. 마라탕'), h);
await p.keyboard.type('X');
check('되돌린 뒤 커서가 글 끝', (await p.$eval('#editor', e => e.innerText)).includes('1. 마라탕X'), await html());

// 글 중간에서 엔터·숫자 아닌 줄·3. 시작
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await p.keyboard.type('3. 셋째'); await p.keyboard.press('Enter'); await p.keyboard.type('넷째');
h = await html();
check('3. 으로 시작하면 3부터', /<ol start="3"><li>셋째<\/li><li>넷째<\/li><\/ol>/.test(h), h);
await p.evaluate(() => App._test.saveNow());
check('저장해도 시작 번호 유지', /<ol start="3">/.test(await p.evaluate(() => [...App._test.recs().values()].find(r => (r.html || '').includes('셋째'))?.html || '')));
await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('2024.11 회의');
await p.keyboard.press('Enter');
h = await html();
check('빈 칸에서 엔터 → 목록 끝, 연도 같은 줄은 안 바뀜', !/<li>2024/.test(h) && (h.match(/<ol/g) || []).length === 1, h);
await p.keyboard.type('5. 가운데');
for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowLeft');
await p.keyboard.press('Enter');
h = await html();
check('글 중간 엔터는 그냥 줄바꿈', (h.match(/<ol/g) || []).length === 1, h);

// 탭 = 들여쓰기 (일반 줄)
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await p.keyboard.type('첫 줄'); await p.keyboard.press('Enter'); await p.keyboard.type('들여쓸 줄');
await p.keyboard.press('Tab');
h = await html();
check('일반 줄 탭 → 들여쓰기', /<blockquote class="ind"><p>들여쓸 줄<\/p><\/blockquote>/.test(h) || /<blockquote class="ind">들여쓸 줄<\/blockquote>/.test(h), h);
check('포커스는 편집칸에 그대로', await p.evaluate(() => document.activeElement.id === 'editor'));
const ml = await p.$eval('#editor blockquote', e => getComputedStyle(e).marginLeft + '/' + getComputedStyle(e).borderLeftWidth);
check('인용문(세로줄) 아닌 들여쓰기 모양', ml.startsWith('3') && ml.endsWith('/0px'), ml);
await p.evaluate(() => App._test.saveNow());
const saved = await p.evaluate(() => [...App._test.recs().values()].find(r => (r.html || '').includes('들여쓸 줄'))?.html || '');
check('저장 후에도 들여쓰기 표시 유지', saved.includes('blockquote class="ind"'), saved);
await p.keyboard.press('Shift+Tab');
h = await html();
check('Shift+탭 → 내어쓰기', !h.includes('blockquote') && h.includes('들여쓸 줄'), h);
await p.keyboard.press('Shift+Tab');
check('더 내어쓸 게 없으면 그대로', !(await html()).includes('blockquote'));
// 폰엔 Shift+탭이 없다 — 들여쓴 줄 맨 앞 백스페이스·빈 줄 엔터로 내어쓰기 (오너 2026-11-15)
await p.keyboard.press('Tab'); await p.keyboard.press('Backspace');
h = await html();
check('들여쓴 줄 중간 백스페이스는 글자만 지움', h.includes('blockquote') && h.includes('들여쓸') && !h.includes('들여쓸 줄'), h);
await p.keyboard.type('줄');
await p.evaluate(() => { const t = [...document.querySelectorAll('#editor blockquote')].pop(); const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); const n = w.nextNode(); const r = document.createRange(); r.setStart(n, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
await p.keyboard.press('Backspace');
h = await html();
check('맨 앞 백스페이스 → 내어쓰기(줄 안 합쳐짐)', !h.includes('blockquote') && /첫 줄<\/p><p>들여쓸 줄|첫 줄<\/p>.*들여쓸 줄/.test(h) && !h.includes('첫 줄들여쓸'), h);
const toLineEnd = () => p.evaluate(() => { const t = [...document.querySelectorAll('#editor blockquote, #editor p')].filter(e => e.textContent.includes('들여쓸 줄')).pop(); const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); });
await toLineEnd(); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
await p.evaluate(() => { const t = [...document.querySelectorAll('#editor blockquote')].pop(); const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); const n = w.nextNode(); const r = document.createRange(); r.setStart(n, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
await p.keyboard.press('Backspace');
h = await html();
check('두 단계 들여쓰기 → 백스페이스 한 번에 한 단계만', (h.match(/<blockquote/g) || []).length === 1, h);
await toLineEnd(); await p.keyboard.press('Enter');
h = await html();
check('들여쓴 줄 끝 엔터 → 새 줄도 들여쓰기', /<blockquote class="ind">.*<p><br><\/p><\/blockquote>/.test(h), h);
await p.keyboard.press('Enter');
h = await html();
check('들여쓴 빈 줄 엔터 → 내어쓰기', /<\/blockquote><p><br><\/p>/.test(h) && h.includes('들여쓸 줄'), h);
await p.keyboard.type('밖 줄');
h = await html();
check('내어쓴 줄에 그대로 입력', /<\/blockquote><p>밖 줄<\/p>/.test(h), h);
await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('1. 하나'); await p.keyboard.press('Enter'); await p.keyboard.type('둘'); await p.keyboard.press('Tab');
h = await html();
check('목록 안 탭은 하위 목록', /<li>하나<ol><li>둘<\/li><\/ol><\/li>|<ol><li>하나<\/li><ol><li>둘/.test(h), h);
// 번호 이어 매기기 (오너 2026-12-16): 1. 가운데에 글 한 줄 넣으려고 엔터 두 번 → 아래 번호가 1. 로 돌아가던 문제
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await p.keyboard.type('할 일'); await p.keyboard.press('Enter');
await p.keyboard.type('1. 가'); await p.keyboard.press('Enter'); await p.keyboard.type('나'); await p.keyboard.press('Enter'); await p.keyboard.type('다');
const nums = () => p.$$eval('#editor > ol', ls => ls.map(l => [...l.children].map((li, i) => `${l.start + i}.${li.textContent}`).join(' ')).join(' | '));
await p.evaluate(() => { const li = document.querySelector('#editor ol > li'); const r = document.createRange(); r.setStart(li.firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r); });
await p.keyboard.press('Enter');
check('가운데 엔터 → 새 번호 2, 아래는 3·4', (await nums()) === '1.가 2. 3.나 4.다', await nums());
await p.keyboard.press('Enter');
check('빈 번호에서 엔터 → 목록 끊기, 아래 번호는 2부터 이어서', (await nums()) === '1.가 | 2.나 3.다', await nums());
await p.keyboard.type('가 설명');
check('끊은 자리에 글 한 줄', /<\/ol><p>가 설명<\/p><ol[^>]*data-cont/.test(await html()), await html());
await p.evaluate(() => App._test.saveNow());
const sv = await p.evaluate(() => [...App._test.recs().values()].find(r => (r.html || '').includes('가 설명'))?.html || '');
check('저장해도 이어 매기기 유지', /<ol (start="2" data-cont="1"|data-cont="1" start="2")>/.test(sv), sv);
// 위 목록에 항목을 더 넣어도 아래 번호가 따라간다
await p.evaluate(() => { const li = document.querySelector('#editor ol > li'); const r = document.createRange(); r.setStart(li.firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r); });
await p.keyboard.press('Enter'); await p.keyboard.type('가2');
check('위 목록이 늘면 아래 번호도 밀림', (await nums()) === '1.가 2.가2 | 3.나 4.다', await nums());
// 되돌리기 두 번(글 → 끊기) 하면 원래 한 목록
for (let i = 0; i < 12 && (await nums()).includes('|'); i++) await p.keyboard.press('Meta+z');
check('되돌리면 다시 한 목록 1~', /^1\.가 /.test(await nums()) && !(await nums()).includes('|'), await nums());
// 이미 1. 로 돌아간 옛 메모: 서식 메뉴 '위 번호에 이어서' / '1부터 다시'
await p.tap('#btnNewE'); await p.waitForTimeout(300);
await p.evaluate(() => { const e = document.getElementById('editor'); e.innerHTML = '<p>옛 메모</p><ol><li>하나</li></ol><p>설명</p><ol><li>둘</li><li>셋</li></ol>'; const li = e.querySelectorAll('ol')[1].firstElementChild; const r = document.createRange(); r.setStart(li.firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r); e.dispatchEvent(new InputEvent('input', { inputType: 'insertText' })); });
check('옛 메모: 1. 이 두 개', (await nums()) === '1.하나 | 1.둘 2.셋', await nums());
const fmtBtn = '#toolbar [data-cmd="format"]';
await p.tap(fmtBtn); await p.waitForTimeout(150);
check('서식 메뉴에 번호 칸', await p.isVisible('text=위 번호에 이어서'));
await p.tap('text=위 번호에 이어서'); await p.waitForTimeout(150);
check('위 번호에 이어서 → 2·3', (await nums()) === '1.하나 | 2.둘 3.셋', await nums());
await p.tap(fmtBtn); await p.waitForTimeout(150); await p.tap('text=1부터 다시'); await p.waitForTimeout(150);
check('1부터 다시 → 1·2', (await nums()) === '1.하나 | 1.둘 2.셋', await nums());

// 복사: 줄바꿈 한 줄씩, 화면 색 style 없이 (다크 모드)
await p.emulateMedia({ colorScheme: 'dark' });
await p.tap('#btnNewE'); await p.waitForTimeout(300);
for (const t of ['261108 코어회의', '', '1. 샤밭메뉴']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
await p.keyboard.type('마라탕');
await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('야채볶음밥');
const clip = async type => p.evaluate(type => {
  const ed = document.getElementById('editor'); ed.focus();
  const r = document.createRange(); r.selectNodeContents(ed); getSelection().removeAllRanges(); getSelection().addRange(r);
  const dt = new DataTransfer(); const ev = new ClipboardEvent(type, { clipboardData: dt, bubbles: true, cancelable: true });
  ed.dispatchEvent(ev); return { text: dt.getData('text/plain'), html: dt.getData('text/html'), handled: ev.defaultPrevented, left: ed.innerText.trim() };
}, type);
let c = await clip('copy');
check('복사 글자: 줄바꿈 한 줄씩(빈 줄은 원래 빈 줄만)', c.text === '261108 코어회의\n\n샤밭메뉴\n마라탕\n야채볶음밥', JSON.stringify(c.text));
check('복사 서식: 배경·글자색 style 없음', c.handled && c.html.includes('<ol>') && !/style=/.test(c.html), c.html);
c = await clip('cut');
check('잘라내기: 글자 넣고 메모에서 지움', c.text.startsWith('261108') && c.left === '', JSON.stringify(c.left));
check('페이지 오류 없음', !errs.length, errs.join(' / '));
console.log(`\n${res.filter(Boolean).length}/${res.length} 통과 (${wk ? 'webkit' : 'chrome'})`);
await b.close(); srv.close(); process.exit(res.every(Boolean) ? 0 : 1);
