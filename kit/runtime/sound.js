'use strict';
/**
 * sound.js - an app's own sounds on the car's speakers.
 *
 * iDrive 7 gives apps no sound card, but BMW's media player has channels for apps. It plays a file (playFile) on
 *   over     OapGenericOverlay, over the music
 *   instead  OapGenericMedia, a source of its own: the music stops meanwhile
 * once the AudioManager connected that channel to the front speakers. It plays one file at a time and takes a moment to
 * start, so nothing is played sound by sound: what is to be heard from now on is mixed into one WAV file, and a new one
 * is made when that changes. No root, no service: the app does it itself, as it reads signals.
 *
 *   const { Sound, readWav } = require('./kit/sound');
 *   const sound = new Sound({ signals: ctx.signals, log, dataDir: ctx.dataDir, id: ctx.spec.id,
 *       sounds: { click: readWav(path.join(__dirname, 'click.wav')) },   // or a function that returns them, for later
 *       way: () => settings.get('sound'),                                // 'over', 'instead'; anything else: silent
 *       level: () => 0.75,                                               // 0..1, on top of the car's volume
 *       onTrouble: () => ... });                                         // twice in a row no sound: say so
 *   ui.onVisible((name, on) => sound.allow(on));    // nothing is heard until allowed; not allowed: speakers given back
 *   sound.one('click');                             // now, beside what plays
 *   sound.play([{ name: 'reel', at: t, end: t + 900, drop: true }, { name: 'win', at: t + 900, gain: 0.8, pan: -0.5 }]);
 *                                                   // times as steady(); in place of what has not begun yet
 *
 * Needs the two interfaces of README 6.5 in app.json "signals".
 *
 * What others found out in their cars (README 6.5 says who):
 *   - over: the file first, then the connection. Connected first, the player refused it (ITEM_UNPLAYABLE).
 *   - over: silent while CarPlay plays music, though everything reports success.
 *   - a player that came to its end ignores the next file on the same connection: each file ends in silence and is
 *     followed before that runs out. After a while without a sound the connection goes, and the music is as it was.
 *   - ITEM_UNPLAYABLE before the first tick: a new connection and the same once more often plays.
 *   - just after a disconnect the car may refuse a connect (E_NOT_POSSIBLE).
 * Nothing else of the car's sound is touched: no volume, no other source, only the connection made here is removed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const RATE = 48000, TAIL_MS = 6000, FADE = 0.06;
const AM = 'org.genivi.am.commandinterface.CommandControl', MP = 'de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
const WAYS = { over: { instance: 'OapGenericOverlay', source: 1048, holdMs: 15000, fileFirst: true }, instead: { instance: 'OapGenericMedia', source: 1046, holdMs: 60000 } };
const SINK = 1024;                        // MediaSink_Front
const UNPLAYABLE_WAIT = 2000;

const steady = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function header(bytes, channels) {
    const h = Buffer.alloc(44);
    h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(36 + bytes, 4); h.write('WAVEfmt ', 8, 'ascii'); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2 * channels, 28);
    h.writeUInt16LE(2 * channels, 32); h.writeUInt16LE(16, 34); h.write('data', 36, 'ascii'); h.writeUInt32LE(bytes, 40);
    return h;
}

/** a WAV file (16 bit, any rate, one or two channels) as the sounds are kept: one channel at 48 kHz */
function readWav(file) {
    const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file), bad = (why) => new Error('sound: ' + (Buffer.isBuffer(file) ? 'WAV' : file) + ': ' + why);
    if (b.length < 12 || b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12) !== 'RIFFWAVE') throw bad('not a WAV file');
    let fmt = null, data = null;
    for (let p = 12; p + 8 <= b.length && !data;) {
        const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4), c = b.slice(p + 8, p + 8 + n);
        if (id === 'fmt ' && c.length >= 16) fmt = { tag: c.readUInt16LE(0), ch: c.readUInt16LE(2), rate: c.readUInt32LE(4), bits: c.readUInt16LE(14) };
        if (id === 'data') data = c;
        p += 8 + n + (n & 1);
    }
    if (!fmt || !data) throw bad('no sound in it');
    if ((fmt.tag !== 1 && fmt.tag !== 0xFFFE) || fmt.bits !== 16 || fmt.ch < 1 || fmt.ch > 2 || !fmt.rate) throw bad('16 bit PCM with one or two channels is needed');
    const n = Math.floor(data.length / (2 * fmt.ch)), at = (i) => (fmt.ch === 1 ? data.readInt16LE(2 * i) : (data.readInt16LE(4 * i) + data.readInt16LE(4 * i + 2)) / 2);
    const out = new Int16Array(Math.floor(n * RATE / fmt.rate));
    for (let i = 0; i < out.length; i++) { const x = i * fmt.rate / RATE, k = Math.floor(x), v = at(k); out[i] = Math.round(v + (x - k) * ((k + 1 < n ? at(k + 1) : v) - v)); }
    return out;
}
const endOf = (e, sounds) => Math.min(e.end === undefined ? Infinity : e.end + FADE * 1000, e.at + sounds[e.name].length / RATE * 1000);

/** the events from time t0 on as a WAV file, tailMs of silence after them; sounds = { name: Int16Array, one channel at 48 kHz } */
function mix(events, sounds, t0, level, tailMs) {
    const last = events.reduce((a, e) => Math.max(a, endOf(e, sounds)), t0), n = Math.ceil((last - t0) * RATE / 1000);
    const L = new Float32Array(n), Q = new Float32Array(n);
    events.forEach((e) => {
        const s = sounds[e.name], from = Math.round((e.at - t0) * RATE / 1000), stop = Math.min(n, Math.round((endOf(e, sounds) - t0) * RATE / 1000));
        const cut = e.end !== undefined && stop - from < s.length, fade = FADE * RATE, l = e.gain * Math.min(1, 1 - e.pan), r = e.gain * Math.min(1, 1 + e.pan);
        for (let i = Math.max(0, from); i < stop; i++) {
            let v = s[i - from];
            if (cut && stop - i < fade) v *= (stop - i) / fade;
            if (from < 0 && i < 240) v *= i / 240;                          // taken up in its middle: no click
            L[i] += v * l; Q[i] += v * r;
        }
    });
    const pcm = new Int16Array((n + Math.ceil(tailMs * RATE / 1000)) * 2), K = 24000;
    const soft = (v) => { v *= level; const a = Math.abs(v); return a <= K ? v : (v < 0 ? -1 : 1) * (K + (32000 - K) * (1 - Math.exp(-(a - K) / (32000 - K)))); };
    for (let i = 0; i < n; i++) { pcm[2 * i] = soft(L[i]); pcm[2 * i + 1] = soft(Q[i]); }
    return Buffer.concat([header(pcm.byteLength, 2), Buffer.from(pcm.buffer)]);
}

class Sound {
    /** o: { signals, log, dataDir, id, sounds, way(), level(), onTrouble(), tmp }, see the top */
    constructor(o) {
        this.signals = o.signals; this.log = o.log; this.onTrouble = o.onTrouble;
        this.tmp = o.tmp || (process.platform === 'win32' ? os.tmpdir() : '/tmp');                // (win32: the emulator)
        this.prefix = 'mgu-sound-' + String(o.id || 'app').replace(/[^\w-]/g, '') + '-';
        this._sounds = o.sounds; this._way = o.way || (() => 'instead'); this._level = o.level || (() => 0.75);
        this.events = []; this.again = false; this.link = null; this.players = {}; this.am = null; this.dir = null; this.files = [];
        this.want = false; this.busy = null; this.n = 0; this.failedAt = -Infinity; this.failures = 0;
        this.lag = { live: 120, fresh: 450 };                   // ms from asking for a file to hearing it; measured as it goes
        this.sent = null; this.heardAt = -Infinity; this.allowed = false;
        this.file = path.join(o.dataDir, 'sound-link.json');
        this.timer = setInterval(() => this._keep(), 500);
        if (this.timer.unref) this.timer.unref();
    }
    get sounds() { if (typeof this._sounds === 'function') this._sounds = this._sounds(); return this._sounds; }
    get way() { const w = this._way(); return WAYS[w] ? w : null; }
    get ready() { return this.allowed && !!this.way && steady() - this.failedAt > (this.failures > 1 ? 20000 : 1500); }

    /**
     * What is to be heard from now on: [{ name, at, end, gain, pan, drop }], at and end as steady(), pan -1 left .. 1 right.
     * end: faded out by then. What rings goes on ringing, unless it was given with drop; what had not begun yet is dropped.
     */
    play(events) {
        if (!this.ready) return;
        const t = steady();
        this.events = this.events.filter((e) => e.at <= t && this._end(e) > t && !e.drop)
            .concat(events.map((e) => Object.assign({ gain: 1, pan: 0, isNew: true }, e)).filter((e) => this._end(e) > t));
        this._go();
    }
    /** one sound now, beside the others; loose: only if the speakers are ours already */
    one(name, loose) {
        if (!this.ready || (loose && !this.link)) return;
        const t = steady();
        this.events = this.events.filter((e) => this._end(e) > t).concat({ name, at: t, gain: 1, pan: 0, isNew: true });
        this._go();
    }
    /** may the app be heard at all? (on the screen; a game: parked too) */
    allow(on) {
        if (on === this.allowed) return;
        this.allowed = on;
        if (!on) this.off();
    }
    /** silence now, the speakers kept for what comes next */
    hush() { const some = this.events.length; this.events = []; if (some && this.link && this.ready) { this.want = true; if (!this.busy) this._run(() => this._next()); } }
    off() { this.events = []; this.want = false; return this._run(() => this._release()); }

    _end(e) { return endOf(e, this.sounds); }
    _go() { this.want = true; this.heardAt = steady(); if (!this.busy) this._run(() => this._next()); }
    _run(fn) {
        const p = (this.busy || Promise.resolve()).then(fn).catch((e) => this._trouble(e)).then(() => { if (this.busy === p) { this.busy = null; if (this.want && this.ready) this._run(() => this._next()); } });
        this.busy = p;
        return p;
    }
    async _trouble(e) {
        this.log.warn('sound: ' + (e && e.message || e));
        this.failedAt = steady(); this.events = []; this.want = false; this.again = false;
        await this._release().catch((x) => this.log.warn('sound release: ' + x));
        this.dir = null;                                        // (made anew: /tmp may have been cleaned)
        if (++this.failures === 2 && this.onTrouble) this.onTrouble();
    }
    /** mix what is to come and have it played */
    async _next() {
        if (!this.want || !this.ready) return;
        const way = this.way, fresh = !this.link || this.link.way !== way;
        if (fresh) { await this._release(); await this._proxies(way); await this._unused(way); if (!this.ready) return; }
        this.want = false;
        const asked = steady(), t0 = asked + this.lag[fresh ? 'fresh' : 'live'];
        this.events.forEach((e) => { if (e.isNew) { if (e.at < t0 && t0 - e.at < 700 && !e.end) e.at = t0; e.isNew = false; } });
        this.events = this.events.filter((e) => this._end(e) > t0);
        const end = this.events.reduce((a, e) => Math.max(a, this._end(e)), t0), wav = mix(this.events, this.sounds, t0, Math.max(0, Math.min(1, this._level())), TAIL_MS);
        const file = await this._write(wav);
        if (!this.allowed) return;
        if (fresh && !WAYS[way].fileFirst) { await this._connect(way); if (!this.allowed) return; }
        const sent = this.sent = { way, at: asked, kind: fresh ? 'fresh' : 'live', total: (wav.length - 44) / (RATE * 4) * 1000, ticks: 0, until: 0 };
        sent.until = t0 + sent.total;
        if (this.events.length) this.heardAt = Math.max(this.heardAt, end);
        const r = await this.signals.call(this.players[way], 'playFile', { path: file, languageCode: 7695972 }, 5000);
        if (!r || (r.EntError !== 'OK' && r.EntError !== 0)) throw new Error('playFile ' + JSON.stringify(r));
        if (fresh && WAYS[way].fileFirst) { if (!this.allowed) return; await this._connect(way); }
        if (fresh) this.log.info('sound: playing, ' + way + ' ' + JSON.stringify(r));
    }
    /** the silence nears its end: some more, or, nothing heard for a while, the speakers back to the music */
    _keep() {
        if (!this.link || this.busy) return;
        const t = steady();
        if (this.link.way !== this.way || t - this.heardAt > WAYS[this.link.way].holdMs) { this._run(() => this._release()); return; }
        const s = this.sent;
        if (s && t > Math.max(s.at, s.lastTick || 0) + 3500) { this._run(() => { throw new Error('the player does not start'); }); return; }
        if (s && t > s.until - 2000) { this.want = true; this._run(() => this._next()); }
    }
    async _available(p) {
        await new Promise((res, rej) => {
            const t = setTimeout(() => rej(new Error('the car\'s audio services do not answer')), 4000);
            this.signals.onAvailable(p, (a) => { if (a) { clearTimeout(t); res(); } }).catch(rej);
        });
    }
    async _proxies(way) {
        if (!this.am) {
            const p = await this.signals.proxy(AM, '1');
            await this._available(p); this.am = p;
            await this._leftover();
        }
        if (!this.players[way]) {
            const p = await this.signals.proxy(MP, WAYS[way].instance);
            await this._available(p);
            await this.signals.on(p, 'currentItemTime', (v) => this._tick(way, v), this.log);
            await this.signals.on(p, 'playbackErrorEvent', (v) => this._playerError(way, v), this.log).catch(() => {});
            this.players[way] = p;
        }
    }
    _playerError(way, v) {
        const s = this.sent, what = JSON.stringify(v);
        if (!s || s.way !== way || /NO_ERROR/.test(what)) return;
        // refused before it began: once more on a new connection, with what is still to be heard by then
        if (/ITEM_UNPLAYABLE/.test(what) && !s.ticks && !this.again) {
            this.again = true;
            this.log.info('sound: player: ' + what + ', once more');
            this._run(async () => { await this._release(); await wait(UNPLAYABLE_WAIT); this.want = this.events.some((e) => this._end(e) > steady()); });
            return;
        }
        this._run(() => { throw new Error('player: ' + what); });
    }
    /** where the player is: so many ms after being asked it began */
    _tick(way, v) {
        const s = this.sent;
        if (!s || !v || !this.link || this.link.way !== way || !(v.elapsed > 0)) return;
        s.lastTick = steady(); this.failures = 0; this.again = false;
        if (Math.abs(v.total - s.total) > 60 || s.ticks++) return;
        const lag = steady() - v.elapsed - s.at;
        if (lag > 0 && lag < 2500) this.lag[s.kind] = Math.round(this.lag[s.kind] * 0.5 + lag * 0.5);
        if (s.kind === 'fresh') this.log.info('sound: began after ' + Math.round(lag) + ' ms');
    }
    async _connections() {
        const r = await this.signals.call(this.am, 'getListMainConnections', {}, 3000);
        return (r && Object.keys(r).map((k) => r[k]).find(Array.isArray)) || [];
    }
    /** the channel is one for all apps: another's sound is left alone */
    async _unused(way) {
        const list = await this._connections().catch((e) => { this.log.warn('sound: connections: ' + e); return []; });
        if (list.some((c) => c.sourceID === WAYS[way].source && c.connectionState !== 'CS_DISCONNECTED')) throw new Error(WAYS[way].instance + ' is in use, by another app perhaps');
    }
    async _connect(way) {
        const w = WAYS[way];
        let r;
        for (let i = 0; i < 3; i++) {                                     // just after a disconnect the car may refuse
            r = await this.signals.call(this.am, 'connect', { sourceID: w.source, sinkID: SINK }, 5000);
            if (r && (r.amError === 'E_OK' || r.amError === 0)) break;
            if (!r || r.amError !== 'E_NOT_POSSIBLE') throw new Error('connect ' + JSON.stringify(r));
            await wait(400);
        }
        if (!r || !(r.mainConnectionID > 0)) throw new Error('connect ' + JSON.stringify(r));
        this.link = { way, id: r.mainConnectionID, source: w.source };
        this.log.info('sound: connected ' + JSON.stringify(r));
        try { fs.writeFileSync(this.file, JSON.stringify(this.link)); } catch (e) { /* only for after a crash */ }
    }
    async _release() {
        const l = this.link, s = this.sent;
        this.link = null; this.sent = null;
        // (best effort: a unit without the method still loses the connection below)
        if (s && this.players[s.way]) for (const action of ['PRESS', 'RELEASE']) await this.signals.call(this.players[s.way], 'sendButtonEvent', { button: 'STOP', action }, 3000).catch(() => {});
        if (l) {
            await this.signals.call(this.am, 'disconnect', { mainConnectionID: l.id }, 5000);
            try { fs.unlinkSync(this.file); } catch (e) { /* none */ }
            this.log.info('sound: speakers released');
        }
        this.files.splice(0).forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* gone */ } });
    }
    /** a connection of ours that a crash left behind */
    async _leftover() {
        let l = null;
        try { l = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { return; }
        try {
            const list = await this._connections();
            if (list.some((c) => c.mainConnectionID === l.id && c.sourceID === l.source && c.sinkID === SINK)) await this.signals.call(this.am, 'disconnect', { mainConnectionID: l.id }, 5000);
        } catch (e) { this.log.warn('sound leftover: ' + e); }
        try { fs.unlinkSync(this.file); } catch (e) { /* none */ }
    }
    /** (the player runs as another user: it has to be able to read the file, and can't read the app's own folder) */
    async _write(wav) {
        if (!this.dir) {
            const mine = process.getuid ? process.getuid() : -1;
            fs.readdirSync(this.tmp).filter((d) => d.indexOf(this.prefix) === 0).forEach((d) => {
                const p = path.join(this.tmp, d);
                try { const st = fs.lstatSync(p); if (st.isDirectory() && st.uid === mine) { fs.readdirSync(p).forEach((f) => fs.unlinkSync(path.join(p, f))); fs.rmdirSync(p); } } catch (e) { /* leave it */ }
            });
            this.dir = fs.mkdtempSync(path.join(this.tmp, this.prefix)); fs.chmodSync(this.dir, 0o755);
        }
        const f = path.join(this.dir, 's' + (++this.n) + '.wav');
        await new Promise((res, rej) => fs.writeFile(f, wav, { mode: 0o644 }, (e) => (e ? rej(e) : res())));
        fs.chmodSync(f, 0o644);
        this.files.push(f);
        while (this.files.length > 3) { try { fs.unlinkSync(this.files.shift()); } catch (e) { /* gone */ } }
        return f;
    }
}

module.exports = { Sound, readWav, mix, header, steady, WAYS, RATE };
