'use strict';
// kit/runtime/sound.js against a pretend car that behaves as others found theirs to (README 6.5): the order of file and
// connection per channel, one connection kept alive by silence, given back when quiet or not allowed, a refused file
// once more, another app's sound and connection left alone, and the mix itself. Also hu-stub.js's stand-in.
//   node kit/tools/test_sound.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Sound, readWav, mix, steady } = require('../runtime/sound');
const EventEmitter = require('events');
const { liveSound } = require('./hu-stub');

let failed = 0, count = 0;
const ok = (c, what) => { count++; if (!c) { failed++; console.log('FAIL ' + what); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), n));
const tone = (ms, v) => new Int16Array(48 * ms).fill(v);
const SOUNDS = { click: tone(50, 8000), long: tone(3000, 8000) };
const samples = (w) => new Int16Array(w.buffer.slice(w.byteOffset + 44, w.byteOffset + w.length));

/** o: unplayable (so many files refused), refuse (connects), mute, other (a source another app has connected) */
function car(o) {
    const c = Object.assign({ log: [], links: [], item: null, early: null, ended: false, ids: 70, way: 'instead', unplayable: 0 }, o);
    if (c.other) c.links.push({ mainConnectionID: 9, sourceID: c.other, sinkID: 1024, connectionState: 'CS_CONNECTED' });
    const begin = (b) => { if (!c.mute) c.item = { t: steady() + 60, total: (b.length - 44) / 192 }; };
    const error = (event) => setTimeout(() => c.error && c.error({ event }), 20);
    setInterval(() => {
        if (!c.item) return;
        const el = steady() - c.item.t;
        if (el > c.item.total) { c.item = null; c.ended = true; c.log.push('ran dry'); return; }
        if (el > 0) c.tick({ elapsed: Math.round(el), total: Math.round(c.item.total) });
    }, 50).unref();
    c.signals = {
        proxy: async (i, n) => ({ i, n }),
        onAvailable: async (p, fn) => { if (!c.dead) fn(true); },
        on: async (p, name, fn) => { if (name === 'currentItemTime') c.tick = fn; else c.error = fn; },
        call: async (p, m, a) => {
            await wait(10);
            const mine = c.links.find((l) => l.mainConnectionID >= 70);
            if (m === 'getListMainConnections') return { amError: 'E_OK', listConnections: c.links };
            if (m === 'connect') {
                if (c.refuse) { c.log.push('refused'); if (c.refuse-- > 0) return { amError: 'E_NOT_POSSIBLE' }; }
                const l = { mainConnectionID: c.ids++, sourceID: a.sourceID, sinkID: a.sinkID, connectionState: 'CS_CONNECTED' };
                c.links.push(l); c.ended = false; c.log.push('connect ' + a.sourceID + '>' + a.sinkID);
                if (c.early) { begin(c.early); c.early = null; c.fed = true; }
                return { mainConnectionID: l.mainConnectionID, amError: 'E_OK' };
            }
            if (m === 'disconnect') { c.links = c.links.filter((l) => l.mainConnectionID !== a.mainConnectionID); c.item = null; c.fed = false; c.log.push('disconnect ' + a.mainConnectionID); return { amError: 'E_OK' }; }
            if (m === 'sendButtonEvent') { if (c.noButton) throw new Error('no such method'); c.item = null; if (a.action === 'PRESS') c.log.push(a.button); return { EntError: 'OK' }; }
            if (m === 'playFile') {
                // the player is another user: it must be able to read the file
                ok((fs.statSync(a.path).mode & 0o444) === 0o444 && (fs.statSync(path.dirname(a.path)).mode & 0o555) === 0o555 || process.platform === 'win32', 'the file is readable for all');
                c.log.push('play'); c.wav = fs.readFileSync(a.path);
                if (c.unplayable > 0) { c.unplayable--; error('ITEM_UNPLAYABLE'); } else if (!mine) c.early = c.wav;
                else if (p.n === 'OapGenericOverlay' && !c.fed) error('ITEM_UNPLAYABLE');
                else if (!c.ended) begin(c.wav);
                return { EntError: 'OK' };
            }
            throw new Error(m);
        },
    };
    c.lines = []; c.dataDir = c.dataDir || tmp('snd-'); c.told = 0;
    const put = (x) => c.lines.push(String(x));
    c.sound = new Sound({ signals: c.signals, log: { info: put, warn: put }, dataDir: c.dataDir, id: 'x/y', tmp: tmp('tmp-'),
        sounds: () => SOUNDS, way: () => c.way, level: () => 1, onTrouble: () => c.told++ });
    c.sound.allow(true);
    return c;
}
const files = (c) => (c.sound.dir ? fs.readdirSync(c.sound.dir).length : 0);

const TESTS = {
    async wavs() {
        const wav = (rate, ch, v) => { const d = Buffer.alloc(v.length * 2); v.forEach((x, i) => d.writeInt16LE(x, 2 * i)); const h = Buffer.alloc(44);
            h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22);
            h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2 * ch, 28); h.writeUInt16LE(2 * ch, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); return Buffer.concat([h, d]); };
        ok(Array.from(readWav(wav(24000, 1, [0, 100, 200]))).join() === '0,50,100,150,200,200', 'a WAV at half the rate is filled in between');
        ok(Array.from(readWav(wav(48000, 2, [100, 200, -100, -300]))).join() === '150,-200', 'two channels become one');
        for (const b of [Buffer.from('hello'), wav(48000, 3, [1, 2, 3])]) { let e = null; try { readWav(b); } catch (x) { e = x; } ok(e && /sound:/.test(e.message), 'not a WAV it can use: said so'); }
    },
    async mixes() {
        const many = []; for (let i = 0; i < 12; i++) many.push({ name: 'click', at: 1500, gain: 1, pan: 0 });
        const w = mix(many, SOUNDS, 1000, 1, 2000), d = samples(w), top = (a, b) => d.subarray(a * 96, b * 96).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        ok(w.readUInt32LE(40) === d.length * 2 && w.readUInt32LE(4) === w.length - 8, 'the WAV\'s sizes');
        ok(top(0, 499) === 0 && top(500, 550) > 24000 && top(0, 2550) <= 32000 && top(551, 2550) === 0, 'at its time, never clipped, silence after it');
        const left = samples(mix([{ name: 'click', at: 0, gain: 1, pan: -1 }], SOUNDS, 0, 1, 0));
        ok(left.some((v, i) => !(i % 2) && v) && !left.some((v, i) => i % 2 && v), 'pan -1: left only');
        ok(samples(mix([{ name: 'long', at: 0, end: 500, gain: 1, pan: 0 }], SOUNDS, 0, 1, 0)).length === 2 * 48 * 560, 'end: faded out 60 ms after it');
    },
    async order() {
        const a = car({ way: 'instead' }), b = car({ way: 'over' });
        a.sound.one('click'); b.sound.one('click'); await wait(700);
        ok(a.log.slice(0, 2).join() === 'connect 1046>1024,play' && a.item, 'instead: connected, then the file: ' + a.log);
        ok(b.log.slice(0, 2).join() === 'play,connect 1048>1024' && b.item, 'over: the file, then connected: ' + b.log);
        ok(a.sound.sent.ticks > 0 && b.sound.sent.ticks > 0 && !a.told && !b.told, 'both play');
        b.sound.one('click'); await wait(300);
        ok(b.log.filter((x) => /^connect/.test(x)).length === 1 && b.log.filter((x) => x === 'play').length === 2, 'the next one on the same connection');
        b.way = 'off'; await wait(900);
        ok(!b.links.length && b.log.slice(-2).join() === 'STOP,disconnect 70', 'switched off: stopped and given back');
    },
    async kept() {
        const c = car(); c.sound.one('click'); await wait(6500);
        ok(c.links.length === 1 && c.log.indexOf('ran dry') < 0 && c.log.filter((x) => x === 'play').length >= 2, 'kept alive by silence: ' + c.log);
        c.sound.heardAt = -Infinity; await wait(800);
        ok(!c.links.length && files(c) === 0, 'quiet for a while: given back, no files left');
    },
    async allowed() {
        const c = car({ noButton: true }); c.sound.one('long'); await wait(300); c.sound.allow(false); await wait(200);
        ok(!c.links.length && files(c) === 0, 'not allowed: given back at once, also without the STOP button');
        c.sound.one('click'); await wait(200); ok(!c.links.length, 'not allowed: silent');
    },
    async drop() {
        const c = car(), t = steady();
        c.sound.play([{ name: 'long', at: t, drop: true }, { name: 'long', at: t, gain: 0.5 }, { name: 'click', at: t + 2000 }]); await wait(700);
        c.sound.play([{ name: 'click', at: steady() + 500 }]);
        ok(c.sound.events.map((e) => e.name + (e.gain)).join() === 'long0.5,click1', 'play(): what rings stays but for drop, what had not begun goes');
    },
    async refusals() {
        const a = car({ refuse: 1 }), b = car({ unplayable: 1 }), d = car({ unplayable: 9 }), e = car({ mute: true }), f = car({ dead: true });
        a.sound.one('long'); b.sound.one('long'); d.sound.one('long'); e.sound.one('long'); f.sound.one('click'); await wait(3200);
        ok(a.item && a.log[0] === 'refused', 'a connect refused once is asked again');
        ok(b.item && !b.told && b.lines.some((x) => /once more/.test(x)), 'a file refused before it began: once more, it plays');
        ok(!d.links.length && d.log.filter((x) => x === 'play').length === 2, 'refused again: let go');
        await wait(1600); d.sound.one('long'); await wait(3000);
        ok(d.told === 1, 'twice no sound: told once');
        ok(!e.links.length && e.lines.some((x) => /does not start/.test(x)), 'a player that stays silent is let go');
        ok(f.lines.some((x) => /do not answer/.test(x)), 'no audio services: said in the log');
    },
    async cleaned() {
        const c = car(); c.sound.one('click'); await wait(300);
        fs.readdirSync(c.sound.dir).forEach((f) => fs.unlinkSync(path.join(c.sound.dir, f))); fs.rmdirSync(c.sound.dir);
        c.sound.one('click'); await wait(1700); c.sound.one('click'); await wait(300);
        ok(c.item && c.links.length === 1, 'its folder in /tmp cleaned away: the next sound plays again: ' + c.lines);
    },
    async others() {
        const a = car({ way: 'over', other: 1048 }); a.sound.one('click'); await wait(300);
        ok(a.links.length === 1 && !a.log.length && a.lines.some((x) => /in use/.test(x)), 'a channel another app uses is left alone: ' + a.log);
        const b = car({ other: 266 }); b.sound.one('click'); await wait(300); await b.sound.off();
        ok(b.links.length === 1 && b.links[0].sourceID === 266, 'the music\'s connection stays');
        const left = (c) => fs.writeFileSync(path.join(c.dataDir, 'sound-link.json'), JSON.stringify({ way: 'over', id: 9, source: 1048 }));
        const c = car({ way: 'over', other: 1048 }); left(c); c.sound.one('click'); await wait(400);
        ok(c.log.slice(0, 2).join() === 'disconnect 9,play', 'what a crash left connected goes: ' + c.log);
        const d = car({ way: 'over', other: 266 }); left(d); d.sound.one('click'); await wait(400);
        ok(d.links.some((l) => l.sourceID === 266), 'the same number given to another since: stays');
    },
    async emulator() {
        for (const way of ['over', 'instead']) {
const hu = new EventEmitter(), signals = liveSound(hu, () => Promise.reject(new Error('not there')));
            const heard = []; hu.on('audio', (a) => { heard.push(a.stop ? 'stop' : 'play'); if (!a.stop) hu.audioStarted(a.n, 0); });
            const lines = [], put = (x) => lines.push(String(x));
            const s = new Sound({ signals, log: { info: put, warn: put }, dataDir: tmp('snd-'), id: 'x', tmp: tmp('tmp-'), sounds: SOUNDS, way: () => way });
            s.allow(true); s.one('click'); await wait(700);
            ok(heard.join() === 'play' && s.sent && s.sent.ticks > 0, 'the emulator plays ' + way + ': ' + heard + ' ' + lines);
            await s.off(); ok(heard.join() === 'play,stop', 'and stops');
        }
    },
};
// (they wait for a player most of the time: side by side)
Promise.all(Object.keys(TESTS).map((k) => TESTS[k]().catch((e) => ok(false, k + ': ' + (e && e.stack || e))))).then(() => {
    console.log(failed ? failed + ' of ' + count + ' failed' : 'sound: ' + count + ' checks passed');
    process.exit(failed ? 1 : 0);
});
