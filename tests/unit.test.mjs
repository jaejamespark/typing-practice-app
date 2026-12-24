// Logic tests: run the script from index.html in Node with a stand-in page.  node --test tests/unit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const EXPORTS = 'S,KEYS,REV,KO,LESSONS,WORDS,FAV,WEAR,PATIENTS,JNAME,parts,keysOf,partial,stepsOf,makeCode,loadCode,savedRun,gifts';

function load(saved) {
  const el = () => new Proxy(function () {}, {
    get: (t, k) => k in t ? t[k] : k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? () => [][Symbol.iterator]() : (t[k] = el()),
    set: (t, k, v) => (t[k] = v, true), apply: () => el(),
  });
  const store = saved === undefined ? {} : { dalkong: typeof saved === 'string' ? saved : JSON.stringify(saved) };
  const ctx = {
    document: { querySelector: el, querySelectorAll: () => [], createElement: el, addEventListener() {} },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v } },
    matchMedia: () => ({ matches: false }), addEventListener() {}, requestAnimationFrame() {},
    setTimeout() {}, clearTimeout() {}, scrollTo() {}, performance, queueMicrotask, innerWidth: 1200, navigator: {},
  };
  const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')).trim();
  assert.equal(js.at(-1), '}');
  vm.runInNewContext(`${js.slice(0, -1)};globalThis.app={${EXPORTS}}}`, ctx);
  return { ...ctx.app, store };
}
const plain = x => JSON.parse(JSON.stringify(x));
const app = load();

test('Korean syllables split into the keys that type them', () => {
  const typed = { 한: 'ㅎㅏㄴ', 의: 'ㅇㅡㅣ', 쌍: 'ㅆㅏㅇ', 닭: 'ㄷㅏㄹㄱ', 원: 'ㅇㅜㅓㄴ', 왜: 'ㅇㅗㅐ', 없: 'ㅇㅓㅂㅅ' };
  for (const [c, keys] of Object.entries(typed)) assert.equal(app.keysOf(c).join(''), keys);
});
test('partly typed syllables build up to the finished one', () => {
  assert.deepEqual([1, 2, 3, 4].map(n => app.partial('닭', n)), ['ㄷ', '다', '달', '닭']);
  for (let c = 0xAC00; c <= 0xD7A3; c++) { const s = String.fromCharCode(c); assert.equal(app.partial(s, app.keysOf(s).length), s) }
});
test('every lesson and word can be typed on the keyboard', () => {
  for (const lang of ['ko', 'en']) {
    const texts = [...app.LESSONS[lang].flatMap(l => l.keys ? [...l.keys] : l.words.map(w => w[0])), ...app.WORDS[lang].map(w => w[0]), ...app.FAV[lang].map(w => w[0])];
    for (const t of texts) for (const s of app.stepsOf(t, lang)) assert.ok(app.KEYS[s.code], `${lang}: "${t}" has no key for "${s.ch}"`);
  }
});
test('double consonants need Shift', () => {
  for (const c of 'ㅃㅉㄸㄲㅆㅒㅖ') assert.equal(app.REV.ko[c].shift, true, c);
  for (const c of 'ㅂㅈㄷㄱㅅㅐㅔ') assert.equal(app.REV.ko[c].shift, false, c);
});
test('home-row keys belong to the right fingers', () => {
  const f = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyJ: 6, KeyK: 7, KeyL: 8, Semicolon: 9 };
  for (const [k, v] of Object.entries(f)) assert.equal(app.KEYS[k].f, v, k);
});
test('12 rooms per language with unique ids and a patient each', () => {
  for (const lang of ['ko', 'en']) { assert.equal(app.LESSONS[lang].length, 12); assert.equal(new Set(app.LESSONS[lang].map(l => l.id)).size, 12) }
  assert.equal(app.PATIENTS.length, 12);
});
test('closet gifts get steadily more expensive', () => {
  const costs = Object.values(app.WEAR).map(w => w[1]);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b)); assert.equal(costs[0], 0);
});
test('backup code restores progress on a fresh browser', () => {
  const rich = { cakes: 1234, stars: { k1: 3, k12: 2, e5: 1 }, wear: 'trip', hero: 'bun', best: { 'ko-letters-slow': 41, 'en-words-fast': 7 } };
  const code = load(rich).makeCode(), b = load();
  assert.equal(b.loadCode(` 코드: ${code.toLowerCase().replaceAll('-', '–')}\n`), true);
  const s = JSON.parse(b.store.dalkong);
  for (const k of Object.keys(rich)) assert.deepEqual(s[k], rich[k], k);
  assert.equal(b.makeCode(), code);
});
test('damaged backup codes are refused and change nothing', () => {
  const code = load({ cakes: 1234, stars: { k1: 3 } }).makeCode();
  for (const bad of ['', 'hello', code.slice(0, -1), code.replace('3', '2'), code.replace('HALMI-', 'HALMI-1')]) {
    const b = load({ cakes: 5 }); assert.equal(b.loadCode(bad), false, bad); assert.equal(b.S.cakes, 5);
  }
});
test('an old backup code never lowers newer progress', () => {
  const old = load({ cakes: 100, stars: { k1: 1, k3: 2 }, best: { 'ko-letters-slow': 5 } }).makeCode();
  const b = load({ cakes: 900, stars: { k1: 3 }, best: { 'ko-letters-slow': 50 } }); b.loadCode(old);
  assert.deepEqual([b.S.cakes, plain(b.S.stars), b.S.best['ko-letters-slow']], [900, { k1: 3, k3: 2 }, 50]);
});
test('damaged saves start safely', () => {
  for (const bad of ['{oops', 'null', '7', { cakes: 'abc', stars: null, wear: 'zzz', lang: 'xx', best: 3, speed: 1, runs: 4 }, { cakes: -5, wear: 'ribbon' }]) {
    const { S } = load(bad); assert.deepEqual([S.cakes, S.lang, S.wear, S.speed], [0, 'ko', 'none', 'slow']);
  }
});
test('saves from before unfinished rooms existed still load', () => {
  const { S } = load({ cakes: 640, stars: { k1: 3 }, wear: 'crown' });
  assert.deepEqual([S.cakes, S.seen, S.wear, plain(S.runs)], [640, 640, 'crown', {}]);
});
test('an unfinished room resumes only when it still fits the lesson', () => {
  const run = (id, o) => { const a = load({ runs: { [id]: o } }); return a.savedRun(a.LESSONS.ko.find(l => l.id === id)) };
  assert.equal(run('k4', { w: ['나', '너'], i: 2, miss: 1 }).i, 2);
  for (const o of [null, 3, { w: 'x', i: 1 }, { w: ['없는말'], i: 1 }, { w: ['나'], i: 0 }, { w: ['나'], i: 2 }, { w: ['나'], i: 1.5 }]) assert.equal(run('k4', o), null);
});
