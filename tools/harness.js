'use strict';
/**
 * harness.js - the app's real main.js on a PC without screen, SDK or build: its clock turned by hand, its buttons pressed by
 * their keys, its frames drawn to PNG in JavaScript. For tools/test_slots.js and tools/shots.js.
 *
 *   const a = await app({ dataDir, force: (engine) => ... });
 *   a.press('spin'); await a.run(3000); await a.png('spin.png'); a.speed(50);
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'slots'), KIT = path.join(ROOT, 'kit', 'runtime');

let clock = 5e6;
const real = process.hrtime;
const load = Module._load;
let run = null;
// the app's ./kit/... are kit/runtime's (build.py copies them together)
Module._load = function (req, parent, main) {
    if (req === './kit/mgu') return { run: (impl) => { run = impl; } };
    if (/^\.\/kit\//.test(req) && parent && parent.filename && parent.filename.indexOf(APP) === 0) return load.call(this, path.join(KIT, req.slice(6)), parent, main);
    return load.apply(this, arguments);
};

async function app(o) {
    o = o || {};
    const dataDir = o.dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'slots-'));
    Object.keys(require.cache).forEach((k) => { if (k.indexOf(APP) === 0) delete require.cache[k]; });
    const engine = require(path.join(APP, 'engine'));
    if (o.force) o.force(engine);
    require(path.join(APP, 'main.js'));
    process.hrtime = (d) => (d ? real(d) : [Math.floor(clock / 1000), Math.floor((clock % 1000) * 1e6)]);
    const { Recorder, play } = require(path.join(KIT, 'record')), { Canvas } = require(path.join(KIT, 'canvas'));
    const spec = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')), values = {}, clicks = {}, vis = [], errors = [];
    spec.settings.forEach((s) => { values[s.key] = s.default; });
    if (!o.car) values.sound = 'off';                        // (its player runs by the real clock)
    Object.assign(values, o.settings);
    const own = o.own !== false, S = { last: null, tab: null, tap: null, loop: null, feed: null, rest: 0 };
    const display = { active: () => own, focusKey: o.knob ? 'tab:0' : null, _focus(p) { this.focusKey = p.k; } };
    const ctx = {
        settings: { get: (k) => values[k], set: (k, v) => { values[k] = v; } }, dataDir, display,
        log: { info() {}, debug() {}, warn: (x) => errors.push('warn ' + x), error: (x) => errors.push('error ' + x) },
        theme: () => require(path.join(KIT, 'themes')).theme(values.theme),
        canvas(w, h) { const cv = new Recorder(w, h, { textScale: 1.164 }); cv.own = own; cv.extra = own ? 49 : 0; if (own) cv.chrome = {}; return cv; },
        signals: Object.assign({ watch: async (i, n, h) => { S.feed = h; return {}; }, proxy: async () => { throw new Error('no car'); } }, o.car),
        onTab(fn) { S.tab = fn; }, onTap(fn) { S.tap = fn; }, hideButton() {},
        loop(n, fps, fn) { S.loop = fn; return { stop() {}, kick() {} }; },
        ui: { image: async (n, cv) => { S.last = cv; }, onClick: (n, fn) => { clicks[n] = fn; }, onVisible: (fn) => vis.push(fn), isVisible: () => true },
    };
    await run.start(ctx);
    const frame = async () => { S.rest = await S.loop(); };
    await frame();
    return {
        dataDir, errors, clicks, display, values, frame, engine,
        keys: () => S.last.targets.map((q) => q.key),
        /** press the button (or card) of this key; false: not there now */
        press(key) { const q = S.last.targets.find((x) => x.key === key); if (!q) return false; return Promise.resolve(q.run()).then(() => true); },
        tab: (i) => Promise.resolve(S.tab(i)),
        tap: (x, y) => Promise.resolve(S.tap(x, y)),
        hide: () => vis.forEach((fn) => fn('MAIN', false)),
        speed: (kmh) => S.feed.statusCarSpeed2({ speedVehicleCentreOfGravity: kmh / 0.015625 }),
        /** ms go by, a frame every step ms */
        async run(ms, step) { step = step || 50; for (let x = 0; x < ms; x += step) { clock += step; await frame(); } },
        saved: () => JSON.parse(fs.readFileSync(path.join(dataDir, 'slots.json'), 'utf8')),
        targets: () => S.last.targets, cv: () => S.last,
        png(file) { const c = new Canvas(1600, own ? 569 : 520); play(S.last.words(), c); fs.writeFileSync(file, c.png()); },
    };
}
/** make the next play() a round for which want(round) holds, or jackpot() win i */
function forcer(engine) {
    const play = engine.play, jackpot = engine.jackpot;
    const f = { want: null, jackpot: null };
    engine.play = (g, bet, rnd) => {
        const w = f.want; f.want = null;
        for (let i = 0; w && i < 3e6; i++) { const r = play(g, bet, rnd); if (w(r)) return r; }
        return play(g, bet, rnd);
    };
    engine.jackpot = (l, b, r) => { const j = f.jackpot; f.jackpot = null; return j === null ? (f.never ? -1 : jackpot(l, b, r)) : j; };
    return f;
}
/** the real clock again (kit/sound.js against a pretend car runs by it) */
const realClock = () => { process.hrtime = real; };
module.exports = { app, forcer, realClock };
