'use strict';
/**
 * sound.js - the games' sound on the car's speakers.
 *
 * iDrive 7 gives apps no sound card, but BMW's own media player has channels for apps: it plays a file (playFile) on
 *   over     OapGenericOverlay, over the music, as an announcement does
 *   instead  OapGenericMedia, a source of its own: the music stops meanwhile
 * once the AudioManager connected that channel to the front speakers. It plays one file at a time and takes a moment to
 * start, so nothing is played sound by sound: round.js knows its times beforehand, so all that is to come is mixed into
 * one file, and a new one is made when something changes (reels stopped by hand, a card turned).
 * What others found out in their cars (README.md, "Sound"): a player that came to its end ignores the next file on the
 * same connection, so each file ends in silence and is followed before that runs out; after a while without a sound the
 * connection goes, and the music is as it was.
 * Nothing else of the car's sound is touched: no volume, no other source, only the connection made here is removed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const RATE = 48000, TAIL_MS = 6000, FADE = 0.06;
const AM = 'org.genivi.am.commandinterface.CommandControl', MP = 'de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
const WAYS = { over: { instance: 'OapGenericOverlay', source: 1048, holdMs: 15000 }, instead: { instance: 'OapGenericMedia', source: 1046, holdMs: 60000 } };
const SINK = 1024;                        // MediaSink_Front
const PREFIX = 'jackpot-slots-';
const LEVEL = { quiet: 0.45, normal: 0.75, loud: 1 };

const steady = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function header(bytes, channels) {
    const h = Buffer.alloc(44);
    h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(36 + bytes, 4); h.write('WAVEfmt ', 8, 'ascii'); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2 * channels, 28);
    h.writeUInt16LE(2 * channels, 32); h.writeUInt16LE(16, 34); h.write('data', 36, 'ascii'); h.writeUInt32LE(bytes, 40);
    return h;
}

let bank = null;
function sounds() {
    if (!bank) {
        const b = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'sounds.bin'))), n = b.readUInt32LE(0), index = JSON.parse(b.toString('utf8', 4, 4 + n));
        const raw = b.slice(4 + n), all = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
        bank = {};
        Object.keys(index).forEach((k) => { bank[k] = all.subarray(index[k][0], index[k][0] + index[k][1]); });
    }
    return bank;
}
const endOf = (e) => Math.min(e.end === undefined ? Infinity : e.end + FADE * 1000, e.at + sounds()[e.name].length / RATE * 1000);

/** the events from time t0 on as a WAV file, tailMs of silence after them */
function mix(events, t0, level, tailMs) {
    const last = events.reduce((a, e) => Math.max(a, endOf(e)), t0), n = Math.ceil((last - t0) * RATE / 1000);
    const L = new Float32Array(n), Q = new Float32Array(n);
    events.forEach((e) => {
        const s = sounds()[e.name], from = Math.round((e.at - t0) * RATE / 1000), stop = Math.min(n, Math.round((endOf(e) - t0) * RATE / 1000));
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
    /** o: { signals, settings, log, dataDir, onTrouble(), tmp } */
    constructor(o) {
        Object.assign(this, { tmp: process.platform === 'win32' ? os.tmpdir() : '/tmp' }, o);     // (win32: the emulator)
        this.events = []; this.link = null; this.players = {}; this.am = null; this.dir = null; this.files = [];
        this.want = false; this.busy = null; this.n = 0; this.failedAt = -Infinity; this.failures = 0;
        this.lag = { live: 120, fresh: 450 };                   // ms from asking for a file to hearing it; measured as it goes
        this.sent = null; this.heardAt = -Infinity; this.allowed = false;
        this.file = path.join(o.dataDir, 'sound-link.json');
        this.timer = setInterval(() => this._keep(), 500);
        if (this.timer.unref) this.timer.unref();
    }
    get way() { return WAYS[this.settings.get('sound')] ? this.settings.get('sound') : null; }
    get ready() { return this.allowed && !!this.way && steady() - this.failedAt > (this.failures > 1 ? 20000 : 1500); }

    /** what is to be heard from now on: what rings goes on ringing, what had not begun yet is dropped */
    play(events) {
        if (!this.ready) return;
        const t = steady();
        this.events = this.events.filter((e) => e.at <= t && endOf(e) > t && e.name.indexOf('reels_') && e.name !== 'tease')
            .concat(events.map((e) => Object.assign({ gain: 1, pan: 0, isNew: true }, e)).filter((e) => endOf(e) > t));
        this._go();
    }
    /** one sound now, beside the others; loose: only if the speakers are ours already */
    one(name, loose) {
        if (!this.ready || (loose && !this.link)) return;
        const t = steady();
        this.events = this.events.filter((e) => endOf(e) > t).concat({ name, at: t, gain: 1, pan: 0, isNew: true });
        this._go();
    }
    /** may the games be heard at all? (on the screen, parked) */
    allow(on) {
        if (on === this.allowed) return;
        this.allowed = on;
        if (!on) this.off();
    }
    /** silence now, the speakers kept for what comes next */
    hush() { const some = this.events.length; this.events = []; if (some && this.link && this.ready) { this.want = true; if (!this.busy) this._run(() => this._next()); } }
    off() { this.events = []; this.want = false; return this._run(() => this._release()); }

    _go() { this.want = true; this.heardAt = steady(); if (!this.busy) this._run(() => this._next()); }
    _run(fn) {
        const p = (this.busy || Promise.resolve()).then(fn).catch((e) => this._trouble(e)).then(() => { if (this.busy === p) { this.busy = null; if (this.want && this.ready) this._run(() => this._next()); } });
        this.busy = p;
        return p;
    }
    async _trouble(e) {
        this.log.warn('sound: ' + (e && e.message || e));
        this.failedAt = steady(); this.events = []; this.want = false;
        await this._release().catch((x) => this.log.warn('sound release: ' + x));
        if (++this.failures === 2 && this.onTrouble) this.onTrouble();
    }
    /** mix what is to come and have it played */
    async _next() {
        if (!this.want || !this.ready) return;
        const way = this.way, fresh = !this.link || this.link.way !== way;
        if (fresh) { await this._release(); await this._proxies(way); if (!this.ready) return; }
        this.want = false;
        const asked = steady(), t0 = asked + this.lag[fresh ? 'fresh' : 'live'];
        this.events.forEach((e) => { if (e.isNew) { if (e.at < t0 && t0 - e.at < 700 && !e.end) e.at = t0; e.isNew = false; } });
        this.events = this.events.filter((e) => endOf(e) > t0);
        const end = this.events.reduce((a, e) => Math.max(a, endOf(e)), t0), wav = mix(this.events, t0, LEVEL[this.settings.get('soundLevel')] || LEVEL.normal, TAIL_MS);
        const file = await this._write(wav);
        if (!this.allowed) return;
        if (fresh) await this._connect(way);
        if (!this.allowed) return;
        const sent = this.sent = { at: asked, kind: fresh ? 'fresh' : 'live', total: (wav.length - 44) / (RATE * 4) * 1000, ticks: 0, until: 0 };
        sent.until = t0 + sent.total;
        if (this.events.length) this.heardAt = Math.max(this.heardAt, end);
        const r = await this.signals.call(this.players[way], 'playFile', { path: file, languageCode: 7695972 }, 5000);
        if (!r || (r.EntError !== 'OK' && r.EntError !== 0)) throw new Error('playFile ' + JSON.stringify(r));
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
            await this.signals.on(p, 'playbackErrorEvent', (v) => { if (this.link && this.link.way === way) this._run(() => { throw new Error('player: ' + JSON.stringify(v)); }); }, this.log).catch(() => {});
            this.players[way] = p;
        }
    }
    /** where the player is: so many ms after being asked it began */
    _tick(way, v) {
        const s = this.sent;
        if (!s || !v || !this.link || this.link.way !== way || !(v.elapsed > 0)) return;
        s.lastTick = steady(); this.failures = 0;
        if (Math.abs(v.total - s.total) > 60 || s.ticks++) return;
        const lag = steady() - v.elapsed - s.at;
        if (lag > 0 && lag < 2500) this.lag[s.kind] = Math.round(this.lag[s.kind] * 0.5 + lag * 0.5);
        if (s.kind === 'fresh') this.log.info('sound: began after ' + Math.round(lag) + ' ms');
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
        const l = this.link;
        this.link = null; this.sent = null;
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
            const r = await this.signals.call(this.am, 'getListMainConnections', {}, 3000), list = (r && Object.keys(r).map((k) => r[k]).find(Array.isArray)) || [];
            if (list.some((c) => c.mainConnectionID === l.id && c.sourceID === l.source && c.sinkID === SINK)) await this.signals.call(this.am, 'disconnect', { mainConnectionID: l.id }, 5000);
        } catch (e) { this.log.warn('sound leftover: ' + e); }
        try { fs.unlinkSync(this.file); } catch (e) { /* none */ }
    }
    /** (the player runs as another user: it has to be able to read the file, and can't read the app's own folder) */
    async _write(wav) {
        if (!this.dir) {
            const mine = process.getuid ? process.getuid() : -1;
            fs.readdirSync(this.tmp).filter((d) => d.indexOf(PREFIX) === 0).forEach((d) => {
                const p = path.join(this.tmp, d);
                try { const st = fs.lstatSync(p); if (st.isDirectory() && st.uid === mine) { fs.readdirSync(p).forEach((f) => fs.unlinkSync(path.join(p, f))); fs.rmdirSync(p); } } catch (e) { /* leave it */ }
            });
            this.dir = fs.mkdtempSync(path.join(this.tmp, PREFIX)); fs.chmodSync(this.dir, 0o755);
        }
        const f = path.join(this.dir, 's' + (++this.n) + '.wav');
        await new Promise((res, rej) => fs.writeFile(f, wav, { mode: 0o644 }, (e) => (e ? rej(e) : res())));
        fs.chmodSync(f, 0o644);
        this.files.push(f);
        while (this.files.length > 3) { try { fs.unlinkSync(this.files.shift()); } catch (e) { /* gone */ } }
        return f;
    }
}

module.exports = { Sound, mix, sounds, header, steady, WAYS };
