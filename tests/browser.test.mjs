// Plays the real page in Chrome.  node tests/browser.test.mjs [url]   (default: ../index.html)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL_ = process.argv[2] || new URL('../index.html', import.meta.url).href;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.env.SHOTS;                       // optional folder for screenshots
const wait = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;

async function browser(name, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'halmi-test-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=1200,860', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const check = (what, ok, seen) => { ok ? passed++ : failed++; if (!ok) console.log(`FAIL [${name}] ${what}`, seen === undefined ? '' : JSON.stringify(seen)) };
  let ws;
  try {
    let port, page;
    for (let i = 0; i < 100 && !page; i++) { await wait(150); try { port ||= fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page') } catch {} }
    if (!page) throw Error('Chrome did not start');
    ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const waiting = {};
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) return waiting[d.id]?.(d);
      if (d.method === 'Runtime.exceptionThrown') check('page error', false, d.params.exceptionDetails.exception?.description);
      if (d.method === 'Network.loadingFailed' && !d.params.canceled) check('file failed to load', false, d.params.errorText) };
    const cdp = (method, params = {}) => new Promise(r => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })) });
    const ev = async x => { const { result: r } = await cdp('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value };
    const ready = async () => { for (let i = 0; i < 80; i++) { await wait(150); if (await ev(`document.readyState==='complete'&&document.fonts.status==='loaded'&&document.querySelectorAll('#path button').length===12`).catch(() => 0)) return wait(150) } throw Error('page did not load') };
    await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Network.enable'); await cdp('Page.navigate', { url: URL_ }); await ready();
    const h = {
      check, ev, wait,
      text: s => ev(`document.querySelector(${JSON.stringify(s)})?.innerText`),
      saved: () => ev(`JSON.parse(localStorage.getItem('dalkong')||'{}')`),
      reload: async () => { await cdp('Page.reload'); await wait(200); await ready() },
      start: async o => { await ev(`localStorage.setItem('dalkong',${JSON.stringify(JSON.stringify(o))})`); await h.reload() },
      size: async (width, height) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await wait(250) },
      shot: async n => { if (SHOTS) fs.writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).result.data, 'base64')) },
      click: async s => { const p = await ev(`(e=>{if(!e)return null;e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]})(document.querySelector(${JSON.stringify(s)}))`); if (!p) throw Error('nothing to click: ' + s);
        for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 }); await wait(60) },
      // key:'Process' is what a browser reports while a Korean input method is on
      key: async (code, shift) => { const k = { code, key: ['Escape', 'Enter'].includes(code) ? code : 'Process', windowsVirtualKeyCode: { Escape: 27, Enter: 13 }[code] || 229, modifiers: shift ? 8 : 0 }; await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...k }) },
      step: async () => { const [k, s] = await ev(`(()=>{const h=[...document.querySelectorAll('#kb .k.hint')].map(e=>e.dataset.c);return[h.find(x=>!x.startsWith('Shift')),h.length>1]})()`); if (k) await h.key(k, s) },
      done: () => ev(`!document.querySelector('#over').hidden`),
      finish: async () => { for (let i = 0; i < 150 && !await h.done(); i++) await h.step() },
    };
    await run(h);
  } catch (e) { check('stopped early', false, e.message) }
  finally { ws?.close(); const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, wait(4000)]); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }) } catch {} }
}

const lessons = lang => async h => {
  await h.start({ lang });
  for (let i = 1; i <= 12; i++) {
    const before = (await h.saved()).cakes || 0; await h.click(`#path button:nth-child(${i})`); const n = +(await h.text('#score')).split('/')[1]; await h.finish();
    const s = await h.saved(), id = lang[0] + i, room = await h.ev(`document.querySelector('#ttl').textContent`);
    const seen = await h.ev(`[...document.querySelectorAll('.view')].map(u=>u.getAttribute('href')).filter(x=>document.querySelector(x))`);
    h.check(`${lang} room ${i} has three different views`, new Set(seen).size === 3, seen);
    h.check(`${lang} room ${i} finishes`, (await h.text('#over')).includes('퇴원해요'), room);
    h.check(`${lang} room ${i} pays one pill per key`, s.cakes - before === n, [before, s.cakes, n]);
    if (await h.ev(`!document.querySelector('#party').hidden`)) { await h.wait(950); await h.click('#party .go') }
    await h.click('#back');
  }
  const s = await h.saved(); h.check(`${lang} all 12 rooms have 3 stars`, Object.values(s.stars).length === 12 && Object.values(s.stars).every(x => x === 3), s.stars);
  h.check('nothing left unfinished', !Object.keys(s.runs).length, s.runs);
};
const suites = {
  'Korean lessons': lessons('ko'),
  'English lessons': lessons('en'),
  'saving': async h => {
    await h.start({ cakes: 50 }); await h.click('#path button'); for (let i = 0; i < 12; i++) await h.step(); await h.key('Slash');
    const score = await h.text('#score'), track = await h.ev(`document.querySelector('#track').textContent`), n = +score.split('/')[1];
    h.check('each pill is saved at once', (await h.saved()).cakes === 62); await h.reload();
    h.check('home offers to continue', (await h.text('#start')) === '1호실 이어서 하기', await h.text('#start')); await h.shot('resume-home'); await h.click('#start');
    h.check('continues at the same key', (await h.text('#score')) === score && (await h.ev(`document.querySelector('#track').textContent`)) === track);
    await h.finish(); const s = await h.saved(); h.check('no pill counted twice', s.cakes === 50 + n, [s.cakes, n]); h.check('gift is announced', (await h.text('#over')).includes('딸기 머리핀'));
    await h.start({}); await h.click('#path button:nth-child(4)'); for (let i = 0; i < 5; i++) await h.step(); await h.click('#back'); h.check('leaving says it is saved', (await h.text('#over')).includes('저장했어요')); await h.shot('leave');
    await h.click('[data-re]'); h.check('start over', (await h.text('#score')).startsWith('0 ') && !(await h.saved()).runs.k4);
  },
  'celebration and closet': async h => {
    await h.start({ cakes: 495 }); await h.click('#path button'); for (let i = 0; i < 8; i++) await h.step(); await h.reload(); await h.click('#path button'); await h.finish(); await h.wait(100);
    h.check('party at 500 survives closing the page', (await h.text('#party h2'))?.includes('500')); await h.wait(950); await h.click('#party .go'); h.check('party closes', await h.ev(`document.querySelector('#party').hidden`));
    await h.start({ cakes: 1000 }); const n = await h.ev(`document.querySelectorAll('#closet button:not([disabled])').length`); h.check('all outfits open at 1000', n === 8, n);
    for (let i = 1; i <= n; i++) { await h.click(`#closet button:nth-child(${i})`); h.check('outfit ' + i, (await h.text(`#closet button:nth-child(${i})`)).includes('입고 있어요')) }
  },
  'backup code': async h => {
    await h.start({ cakes: 1234, stars: { k1: 3, e5: 1 }, wear: 'trip' }); await h.click('#bkOpen'); const code = await h.ev(`document.querySelector('#bkOut').value`);
    await h.click('#bkCopy'); await h.wait(200); h.check('copy answers', (await h.text('#bkMsg')).includes('복사')); await h.shot('backup');
    const put = async v => { await h.ev(`document.querySelector('#bkIn').value=${JSON.stringify(v)}`); await h.click('#bkLoad'); return h.text('#bkMsg') };
    await h.start({}); await h.click('#bkOpen'); h.check('wrong code refused', (await put(code.slice(0, -1))).includes('맞지 않아요')); h.check('code loads', (await put(code)).includes('1234'));
    const s = await h.saved(); h.check('progress is back', s.cakes === 1234 && s.stars.k1 === 3 && s.stars.e5 === 1 && s.wear === 'trip', s);
  },
  'pill catch': async h => {
    for (const kind of ['letters', 'words']) {
      await h.start({ kind, speed: 'slow' }); await h.click('#bRain'); await h.click('[data-r2]'); let well = false; for (let i = 0; i < 40; i++) { await h.step(); await h.wait(70); well ||= await h.ev(`document.querySelector('#patient').className.includes('well')`) }
      h.check(`${kind}: a patient goes home`, well);
      const n = parseInt(await h.text('#score')), s = await h.saved(); h.check(`${kind} pills are saved as they are caught`, n > 0 && s.cakes === n * (kind === 'words' ? 3 : 1), [n, s.cakes]);
      await h.key('Escape'); h.check('Escape pauses', (await h.text('#over')).includes('잠깐 쉬어요'));
    }
    await h.start({ kind: 'words', speed: 'fast' }); await h.click('#bRain'); await h.click('[data-r2]'); for (let i = 0; i < 100 && !await h.done(); i++) await h.wait(300); h.check('ends after three misses', (await h.text('#over')).includes('최고 기록'));
  },
  'mistakes, Shift, guide, sound': async h => {
    await h.start({ stars: {} }); await h.click('#path button'); await h.key('Slash'); h.check('wrong key does not move on', (await h.text('#score')).startsWith('0 '));
    await h.click('#back'); await h.click('#path button:nth-child(9)'); const [k] = await h.ev(`[...document.querySelectorAll('#kb .k.hint')].map(e=>e.dataset.c).filter(x=>!x.startsWith('Shift'))`); await h.key(k, false); h.check('Shift is required', (await h.text('#score')).startsWith('0 ')); await h.key(k, true); h.check('Shift key accepted', (await h.text('#score')).startsWith('1 '));
    await h.ev(`window.played=0;{const s=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(t){played++;return s.call(this,t)}}`);
    await h.step(); const on = await h.ev('played'); h.check('a correct key makes a sound', on > 0); await h.key('Slash'); h.check('a mistake makes a sound', await h.ev('played') > on);
    await h.click('#snd'); h.check('sound off is saved', (await h.saved()).mute === true); await h.ev('played=0'); await h.step(); await h.key('Slash'); h.check('sound off is silent', await h.ev('played') === 0); await h.reload(); await h.click('#bGuide'); for (let i = 0; i < 5 && await h.ev(`document.querySelector('#play').className==='guide'`); i++) await h.click('#gnext'); h.check('guide leads into room 1', (await h.text('#score')).includes('/'));
  },
  'screen sizes': async h => {
    for (const [w, y] of [[1440, 900], [1200, 773], [1366, 650], [1024, 768], [768, 1024], [390, 844]]) {
      await h.size(w, y); await h.start({ cakes: 1000, stars: { k1: 3 } }); await h.click('#bkOpen');
      h.check(`home fits ${w}`, await h.ev(`document.documentElement.scrollWidth<=innerWidth`)); h.check(`code is fully visible ${w}`, await h.ev(`(e=>e.scrollHeight<=e.clientHeight)(document.querySelector('#bkOut'))`)); await h.shot('home' + w);
      await h.click('#path button:nth-child(2)'); h.check(`lesson fits ${w}x${y}`, await h.ev(`document.documentElement.scrollWidth<=innerWidth&&['#kb','#tip','#card','#score'].every(s=>{const b=document.querySelector(s).getBoundingClientRect();return b.width>0&&b.left>=-1&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1})`)); await h.shot('lesson' + w);
    }
  },
};
const queue = Object.entries(suites), t0 = Date.now();
await Promise.all(Array.from({ length: 4 }, async () => { for (let s; s = queue.shift();) { await browser(...s); console.log('done:', s[0]) } }));
console.log(`${passed} passed, ${failed} failed, ${Math.round((Date.now() - t0) / 1000)}s  (${URL_})`);
process.exit(failed ? 1 : 0);
