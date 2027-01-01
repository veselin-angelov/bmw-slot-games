'use strict';
/** test_sound.js - the sounds' times, the mix, and sound.js against a pretend car; part of test_slots.js. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.join(__dirname, '..', 'apps', 'slots');
const { Sound, mix, sounds, steady } = require(path.join(A, 'sound')), { score, mark } = require(path.join(A, 'score')), { Round } = require(path.join(A, 'round'));
const E = require(path.join(A, 'engine')), { GAMES, JACKPOTS } = require(path.join(A, 'games'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = () => ({ lines: [], info(x) { this.lines.push(x); }, warn(x) { this.lines.push('warn ' + x); } });

/** the car as others found it: plays only while connected, a player that stopped ignores files until connected anew */
function car(o) {
    const c = Object.assign({ log: [], link: null, state: 'idle', item: null, tick: null, next: 70, most: 0 }, o);
    setInterval(() => {
        if (!c.item || c.state !== 'play') return;
        const el = steady() - c.item.t;
        if (el > c.item.total) { c.state = 'stopped'; c.log.push('ran dry'); return; }
        if (c.tick && el > 0) c.tick({ elapsed: Math.round(el), total: Math.round(c.item.total) });
    }, 50).unref();
    c.signals = {
        watch: async () => ({}),
        proxy: async (i, n) => ({ i, n }),
        onAvailable: async (p, fn) => { if (!c.dead) fn(true); },
        on: async (p, name, fn) => { if (name === 'currentItemTime') c.tick = fn; },
        call: async (p, m, a) => {
            await wait(10);
            if (m === 'connect') { if (c.refuse) return { amError: 'E_NOT_POSSIBLE' }; assert(!c.link); c.link = c.next++; c.state = 'idle'; c.log.push('connect ' + a.sourceID + '>' + a.sinkID); return { mainConnectionID: c.link, amError: 'E_OK' }; }
            if (m === 'disconnect') { assert.strictEqual(a.mainConnectionID, c.link); c.link = null; c.state = 'idle'; c.item = null; c.log.push('disconnect'); return { amError: 'E_OK' }; }
            if (m === 'playFile') {
                const b = fs.readFileSync(a.path); assert.strictEqual(fs.statSync(a.path).mode & 0o444, 0o444); assert.strictEqual(fs.statSync(path.dirname(a.path)).mode & 0o555, 0o555);
                c.log.push('play'); c.wav = b;
                if (c.link && c.state !== 'stopped' && !c.mute) { c.state = 'play'; c.item = { t: steady() + 60, total: (b.length - 44) / 192 }; }
                return { EntError: 'OK' };
            }
            if (m === 'getListMainConnections') return { listConnections: c.link ? [{ mainConnectionID: c.link, sourceID: c.src, sinkID: 1024 }] : [] };
            throw new Error(m);
        },
    };
    return c;
}
const make = (c, o) => { const log = quiet(), dataDir = (o && o.dataDir) || fs.mkdtempSync(path.join(os.tmpdir(), 'snd-')); const s = new Sound(Object.assign({ signals: c.signals, settings: { get: (k) => (k === 'sound' ? c.way || 'over' : 'normal') }, log, dataDir, tmp: fs.mkdtempSync(path.join(os.tmpdir(), 'tmp-')) }, o)); s.allow(true); return s; };

module.exports = async (ok) => {
    await ok('sound: every phase of every game has sounds that exist, in order, the reels\' tune ends as they land', () => {
        const seen = {};
        GAMES.forEach((g, gi) => {
            const rnd = E.seeded(5 + gi);
            for (let k = 0; k < 3000; k++) {
                const res = E.play(g, 200, rnd), R = new Round({ game: g, res, jackpot: k % 50 ? null : { i: k % 4, win: 5, cards: E.cards(k % 4, 4, rnd) }, prev: E.draw(g, rnd), quick: k % 2 }, 0);
                let t = 0, m = null;
                for (let i = 0; i < 4000 && !R.done; i++) {
                    if (mark(R) !== m) {
                        m = mark(R); const ev = score(R); seen[R.phase] = 1; assert(ev.length, R.phase);
                        ev.forEach((e) => { assert(sounds()[e.name], e.name); assert(e.at >= R.t0 - 1 && (e.end === undefined || e.end >= e.at - 1), e.name); });
                        if (R.phase === 'spin') { const r = ev.find((e) => /^reels/.test(e.name)); assert(r.end === R.landed && (r.end - r.at) / 1000 < sounds()[r.name].length / 48000, 'tune long enough'); }
                    }
                    if (R.phase === 'jackpot' && R.flipped.length < R.jackpot.cards.length) R.flip(-1, t);
                    t += 200; R.update(t);
                }
            }
        });
        assert.deepStrictEqual(Object.keys(seen).sort(), ['big', 'free', 'freeEnd', 'hold', 'jackpot', 'more', 'spin']);
    });
    await ok('sound: the mix is a WAV with each sound at its time, never clipped, silence after it', () => {
        const ev = []; for (let i = 0; i < 12; i++) ev.push({ name: 'fanfare', at: 1500, gain: 1, pan: 0 });
        const w = mix(ev, 1000, 1, 2000), d = new Int16Array(w.buffer.slice(w.byteOffset + 44, w.byteOffset + w.length));
        assert.strictEqual(w.toString('ascii', 0, 4) + w.toString('ascii', 8, 12), 'RIFFWAVE'); assert.strictEqual(w.readUInt32LE(40), d.length * 2); assert.strictEqual(w.readUInt32LE(4), w.length - 8);
        const top = (a, b) => d.subarray(a * 96, b * 96).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        assert.strictEqual(top(0, 499), 0); assert(top(500, 600) > 3000); assert(top(0, d.length / 96) <= 32000); assert.strictEqual(top(d.length / 96 - 1990, d.length / 96), 0);
        const one = new Int16Array(mix([{ name: 'stop', at: 0, gain: 1, pan: -1 }], 0, 1, 0).buffer.slice(44)); assert(one.some((v, i) => !(i % 2) && v) && !one.some((v, i) => i % 2 && v), 'left only');
    });
    await ok('sound: one connection for many sounds, never run dry, given back when quiet; off, moving and refusals leave nothing', async () => {
        const c = car(), s = make(c), c2 = car({ way: 'instead' }), s2 = make(c2), c3 = car({ refuse: true }); let told = 0;
        const s3 = make(c3, { onTrouble: () => told++ }), c4 = car({ way: 'off' }), s4 = make(c4), c5 = car({ mute: true }), s5 = make(c5);
        s.one('win1'); s2.one('win1'); s3.one('win1'); s4.one('win1'); s5.one('win1'); await wait(500); s.one('stop'); s.one('coin');
        await wait(600); assert.strictEqual(c.log.filter((x) => /^connect/.test(x)).join(), 'connect 1048>1024'); assert.strictEqual(c.log.filter((x) => x === 'play').length >= 2, true);
        assert.strictEqual(c2.log[0], 'connect 1046>1024'); s2.allow(false); await wait(200); assert.strictEqual(c2.link, null); assert.strictEqual(fs.readdirSync(s2.dir).length, 0);
        s2.one('win1'); await wait(100); assert.strictEqual(c2.link, null, 'not while moving');
        assert(s.sent.ticks > 0 && Math.abs(s.lag.live - 100) < 70, 'lag measured ' + s.lag.live + ' ' + s.sent.ticks); assert.strictEqual(c4.log.length, 0);
        await wait(1500); s3.failedAt = -Infinity; s3.one('win1'); await wait(1500); assert(told === 1 && c3.link === null);
        await wait(2500); assert(c5.link === null && c5.log.indexOf('disconnect') > 0, 'a player that stays silent is let go');
        await wait(4500); assert(c.link && c.log.indexOf('ran dry') < 0, 'kept alive by silence');
        s.heardAt = -Infinity; await wait(800); assert.strictEqual(c.link, null); assert.strictEqual(c.log[c.log.length - 1], 'disconnect'); assert.strictEqual(fs.readdirSync(s.dir).length, 0);
    });
    await ok('sound: what a crash left connected goes, another\'s connection stays', async () => {
        const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snd-')), f = path.join(dataDir, 'sound-link.json'), left = JSON.stringify({ way: 'over', id: 33, source: 1048 });
        fs.writeFileSync(f, left); const c = car({ link: 33, src: 1048 }), s = make(c, { dataDir }); s.one('win1'); await wait(400); assert.deepStrictEqual(c.log.slice(0, 2), ['disconnect', 'connect 1048>1024']); await s.off();
        fs.writeFileSync(f, left); const d = car({ link: 33, src: 266 }), q = make(d, { dataDir }); await q._proxies('over'); assert.strictEqual(d.link, 33);
    });
};
