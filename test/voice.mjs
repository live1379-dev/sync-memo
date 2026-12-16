// 음성입력(삼성 키보드)처럼 조합(IME composition) 중인 글을 앱이 건드리지 않는지 (cd test && node voice.mjs)
// 삼성 음성입력은 말하는 동안 문장을 '조합 중' 글자로 계속 바꿔 넣는다(setComposingText). 그사이 앱이 편집칸을 다시 그리거나
// 커서를 옮기면 키보드가 기억하는 글과 화면 글이 어긋나 글자가 거꾸로·두 번 들어간다(2026-12-16 02:42 메모).
import { chromium } from 'playwright-core';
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
const b = await chromium.launch({ channel: 'chrome' });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
// 조합 중에 편집칸 innerHTML 을 다시 쓰거나 커서를 옮기면 기록
await ctx.addInitScript(() => {
  window.__comp = false; window.__hits = [];
  const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { get: d.get, set(v) { if (this.id === 'editor' && window.__comp) window.__hits.push('innerHTML'); d.set.call(this, v); } });
  for (const k of ['addRange', 'removeAllRanges', 'collapse', 'collapseToEnd', 'setBaseAndExtent']) {
    const f = Selection.prototype[k];
    Selection.prototype[k] = function (...a) { if (window.__comp) window.__hits.push('selection.' + k); return f.apply(this, a); };
  }
  document.addEventListener('compositionstart', () => { window.__comp = true; }, true);
  document.addEventListener('compositionend', () => { window.__comp = false; }, true);
});
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8798/'); await p.waitForTimeout(500);
const cdp = await ctx.newCDPSession(p);
const compose = t => cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length });
const commit = t => cdp.send('Input.insertText', { text: t });
const hits = () => p.evaluate(() => window.__hits.splice(0));
const text = () => p.$eval('#editor', e => e.innerText.replace(/\n+/g, '|'));
// 말 한 마디: 조합 글자를 낱말씩 늘려 가다 확정
async function speak(sentence, gap = 120) {
  const w = sentence.split(' ');
  for (let i = 1; i <= w.length; i++) { await compose(w.slice(0, i).join(' ')); await p.waitForTimeout(gap); }
  return sentence;
}
const curRec = () => p.evaluate(() => { const r = [...App._test.recs().values()].filter(r => r.kind === 'note' && !r.purged).sort((a, b) => b.createdAt - a.createdAt)[0]; return { key: r.key, html: r.html, u: r.updatedAt }; });

await p.tap('#fab'); await p.waitForTimeout(300);

// ① 혼자 말하기: 말하다 쉬는 동안(저장 0.35초·4초) 조합 글자가 남아 있어도 편집칸을 안 건드린다
await speak('내일 셀리더방에 AI 특강 수요일 마감이라고 올려야 하고');
await p.waitForTimeout(1200); // 말 쉬는 사이 저장이 돈다 — 조합은 아직 열려 있음
await speak('내일 셀리더방에 AI 특강 수요일 마감이라고 올려야 하고 목요일에 카톡방 만들어야 돼.');
await commit('내일 셀리더방에 AI 특강 수요일 마감이라고 올려야 하고 목요일에 카톡방 만들어야 돼.');
await p.waitForTimeout(500);
let h = await hits();
check('혼자 말할 때 조합 중 편집칸 다시 그리기·커서 이동 없음', !h.length, h.join(','));
check('글자 그대로', (await text()) === '내일 셀리더방에 AI 특강 수요일 마감이라고 올려야 하고 목요일에 카톡방 만들어야 돼.', await text());

// ② 말하는 중(조합 중) 다른 기기·동기화가 이 메모를 새 버전으로 바꿔 놓음 → 4초 넘게 쉬어도 조합이 끝날 때까지 다시 그리지 않는다
await commit(' ');
await speak('다음 주가 24시간 세션이라서');
const r = await curRec();
await p.evaluate(async ({ key }) => {
  const d = await DB.get(key);
  await DB.put({ ...d, html: d.html + '<p>맥에서 덧붙인 줄</p>', updatedAt: d.updatedAt + 5, _dirty: false }); // 말하는 사이 맥에서 고친 판이 들어옴
  await App.onRemoteChange();
}, r);
await p.waitForTimeout(4800); // 말 쉬는 사이 4초 지남 — 조합 글자는 아직 밑줄 상태
await p.evaluate(() => App.onRemoteChange()); // 다음 받기(10초 주기)
h = await hits();
check('조합 중 원격 반영(4초 뒤)에도 편집칸 안 건드림', !h.length, h.join(','));
await speak('다음 주가 24시간 세션이라서 2주 전에 신청폼 만들어서 배포해야 돼.');
await commit('다음 주가 24시간 세션이라서 2주 전에 신청폼 만들어서 배포해야 돼.');
await p.waitForTimeout(600);
h = await hits();
check('확정까지 조합 중 편집칸 안 건드림', !h.length, h.join(','));
const t2 = await text();
check('글자 순서·중복 없음', t2.startsWith('내일 셀리더방에 AI 특강 수요일 마감이라고 올려야 하고 목요일에 카톡방 만들어야 돼. 다음 주가 24시간 세션이라서 2주 전에 신청폼 만들어서 배포해야 돼.'), t2);

// ③ 조합이 끝나면 미뤄 둔 원격 반영은 저장·병합으로 처리된다 (내용이 사라지지 않음)
await p.waitForTimeout(4500); await p.evaluate(() => App.onRemoteChange()); await p.waitForTimeout(300);
await p.evaluate(() => App._test.saveNow());
const fin = await curRec();
check('저장본에 말한 글 전부 + 맥에서 덧붙인 줄도', fin.html.includes('목요일에 카톡방') && fin.html.includes('신청폼 만들어서 배포해야 돼.') && fin.html.includes('맥에서 덧붙인 줄'), fin.html);
check('조합 끝난 뒤엔 화면에도 합친 글', (await text()).includes('맥에서 덧붙인 줄'), await text());

check('페이지 오류 없음', !errs.length, errs.join(' | '));
const ok = res.filter(Boolean).length;
console.log(`\n${ok}/${res.length}`);
await b.close(); srv.close();
process.exit(ok === res.length ? 0 : 1);
