#!/usr/bin/env node
'use strict';
/**
 * make_sounds.js - makes every sound of the games by calculation (no recordings, so nothing to license) and writes
 * apps/slots/sounds.bin: gzip of [u32 length of the index][index JSON { name: [first sample, samples] }][48 kHz mono s16le].
 *   node tools/make_sounds.js [DIR]     also writes each one as DIR/<name>.wav to listen to
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const R = 48000, TAU = Math.PI * 2;
let seed = 12345;
const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const buf = (sec) => new Float32Array(Math.round(sec * R));
/** add a voice: fn(seconds since its start, its phase in turns) * envelope */
function add(b, at, dur, freq, amp, wave, decay, attack) {
    const s = Math.round(at * R), n = Math.min(b.length - s, Math.round(dur * R));
    let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / R, f = typeof freq === 'function' ? freq(t) : freq;
        ph += f / R;
        const env = Math.min(1, t / (attack || 0.003)) * Math.exp(-t * (decay || 0)) * Math.min(1, (n - i) / (0.006 * R));
        b[s + i] += amp * env * wave(ph, t);
    }
}
const sine = (p) => Math.sin(TAU * p);
const bell = (p, t) => Math.sin(TAU * p + 1.6 * Math.exp(-t * 9) * Math.sin(TAU * p * 3.5)) + 0.25 * Math.sin(TAU * p * 2.01) * Math.exp(-t * 6);
const brass = (p, t) => { let v = 0; for (let k = 1; k < 8; k++) v += Math.sin(TAU * p * k) / k * Math.min(1, t * 30 / k); return v * 0.6; };
const square = (p) => (Math.sin(TAU * p) + Math.sin(TAU * p * 3) / 3 + Math.sin(TAU * p * 5) / 5) * 0.8;
const saw = (p) => { let v = 0; for (let k = 1; k < 10; k++) v += Math.sin(TAU * p * k) / k; return v * 0.55; };
const pluck = (p, t) => { let v = 0; for (let k = 1; k < 7; k++) v += Math.sin(TAU * p * k) / k * Math.exp(-t * 5 * k); return v; };
/** noise through a one pole low pass (and high pass) */
function hiss(b, at, dur, amp, low, high, decay, attack) {
    const s = Math.round(at * R), n = Math.min(b.length - s, Math.round(dur * R)); let l = 0, h = 0;
    for (let i = 0; i < n; i++) {
        const t = i / R, f = typeof low === 'function' ? low(t) : low, a = 1 - Math.exp(-TAU * f / R), c = 1 - Math.exp(-TAU * (high || 20) / R);
        l += a * (noise() - l); h += c * (l - h);
        b[s + i] += amp * (l - h) * Math.min(1, t / (attack || 0.002)) * Math.exp(-t * (decay || 0)) * Math.min(1, (n - i) / (0.01 * R));
    }
}
/** a little room */
function room(b, wet) {
    [[0.031, 0.5], [0.047, 0.42], [0.071, 0.34], [0.113, 0.25]].forEach((d) => { const n = Math.round(d[0] * R); for (let i = n; i < b.length; i++) b[i] += b[i - n] * d[1] * wet; });
    return b;
}
const S = {};
const notes = (b, list, step, amp, wave, dur, decay, at) => list.forEach((m, i) => { if (m) [].concat(m).forEach((x) => add(b, (at || 0) + i * step, dur, hz(x), amp, wave, decay)); });

// the reels: a tune for each game over their ticking, long enough for the longest turn (the app fades it out)
function reels(list, wave, amp, decay, bass) {
    const b = buf(5.6), step = 0.1;
    for (let i = 0; i * step < 5.5; i++) {
        const m = list[i % list.length] + (Math.floor(i / list.length) % 2 ? 12 : 0);
        add(b, i * step, 0.3, hz(m), amp, wave, decay);
        if (i % 4 === 0) add(b, i * step, 0.35, hz(bass[Math.floor(i / 8) % bass.length]), 0.3, pluck, 5);
        hiss(b, i * step, 0.03, 0.5, 5200, 1800, 120);
    }
    return room(b, 0.35);
}
S.reels_sevens = reels([60, 64, 67, 72, 67, 64, 62, 65], square, 0.16, 9, [36, 41, 43, 36]);
S.reels_autobahn = reels([57, 64, 69, 64, 60, 67, 72, 67], saw, 0.15, 8, [33, 29, 36, 31]);
S.reels_pyramid = reels([62, 63, 66, 67, 69, 67, 66, 63], pluck, 0.3, 4, [38, 38, 39, 38]);
S.reels_diamonds = reels([72, 76, 78, 79, 83, 79, 78, 76], bell, 0.14, 8, [36, 43, 38, 43]);
S.reels_idols = reels([76, 79, 83, 81, 79, 76, 74, 76, 72, 76, 79, 83, 81, 79, 78, 74], (p, t) => 0.6 * square(p) + 0.5 * bell(p, t), 0.14, 7, [41, 43, 40, 45]);

{ const b = S.start = buf(0.25); hiss(b, 0, 0.05, 1.4, 3000, 500, 90); add(b, 0.03, 0.2, (t) => 200 + 900 * t, 0.35, sine, 10); }
{ const b = S.stop = buf(0.22); add(b, 0, 0.2, (t) => 60 + 130 * Math.exp(-t * 45), 0.95, sine, 20); hiss(b, 0, 0.05, 1.1, 2400, 300, 80); }
[0, 4, 7].forEach((k, i) => { const b = S['scatter' + (i + 1)] = buf(1.1); [0, 12, 19].forEach((o) => add(b, 0.01 * o / 12, 1, hz(76 + k + o), 0.24, bell, 4)); room(b, 0.5); });
{ const b = S.tease = buf(3.6); add(b, 0, 3.6, (t) => 190 * Math.pow(2, t * 0.55), 0.2, (p, t) => saw(p) * (0.55 + 0.45 * Math.sin(TAU * t * (9 + t * 3))), 0, 0.1); for (let t = 0, d = 0.16; t < 3.5; t += d, d = Math.max(0.06, d * 0.95)) add(b, t, 0.08, 90, 0.5, sine, 35); }
{ const b = S.grow = buf(0.7); hiss(b, 0, 0.6, 1.1, (t) => 500 + 9000 * t, 300, 3, 0.15); [0, 7, 12].forEach((o, i) => add(b, 0.1 + i * 0.06, 0.45, hz(67 + o), 0.2, bell, 5)); }
{ const b = S.win1 = buf(0.9); notes(b, [72, 76, 79], 0.08, 0.28, bell, 0.7, 6); room(b, 0.4); }
{ const b = S.win2 = buf(1.5); notes(b, [67, 72, 76, 79, 84], 0.08, 0.28, bell, 1, 4.5); notes(b, [60, 0, 64, 0, 67], 0.08, 0.14, brass, 0.5, 5); room(b, 0.4); }
{ const b = S.win3 = buf(2.2); notes(b, [67, 72, 76, 79, 84, 79, 84, 88, 91], 0.085, 0.26, bell, 1.1, 4); notes(b, [[60, 64], 0, 0, 0, [64, 67], 0, 0, 0, [67, 72, 76]], 0.085, 0.14, brass, 1, 3); room(b, 0.45); }
{ const b = S.coins = buf(3); for (let t = 0, i = 0; t < 2.6; t += 0.055 + 0.03 * Math.abs(noise()), i++) { const f = 2600 + 1700 * Math.abs(noise()); add(b, t, 0.25, f, 0.11, sine, 18); add(b, t, 0.2, f * 1.47, 0.07, sine, 24); } room(b, 0.3); }
{ const b = S.coin = buf(0.7); add(b, 0, 0.1, hz(83), 0.3, square, 12); add(b, 0.07, 0.6, hz(88), 0.32, square, 7); room(b, 0.25); }
{ const b = S.free = buf(2.6); notes(b, [60, 64, 67, 72, 76, 79, 84, 88], 0.09, 0.22, bell, 1.4, 3); notes(b, [[60, 67], 0, 0, 0, [65, 72], 0, [67, 74], 0, [72, 76, 79, 84]], 0.11, 0.17, brass, 1.5, 1.8); hiss(b, 0, 1, 0.5, (t) => 800 + 9000 * t, 600, 1.5, 0.7); room(b, 0.5); }
{ const b = S.fanfare = buf(4.4), c = [[0, [60, 64, 67], 0.16], [0.18, [60, 64, 67], 0.16], [0.36, [60, 64, 67], 0.16], [0.54, [65, 69, 72], 0.5], [1.08, [67, 71, 74], 0.5], [1.62, [72, 76, 79, 84], 2.4]];
    c.forEach((x) => x[1].forEach((m) => { add(b, x[0], x[2] + 0.15, hz(m), 0.17, brass, 0.9, 0.012); add(b, x[0], x[2] + 0.15, hz(m - 12) * 1.003, 0.1, brass, 0.9, 0.012); }));
    for (let i = 0; i < 22; i++) add(b, 1.62 + i * 0.1, 0.5, hz([84, 88, 91, 96][i % 4]), 0.1, bell, 6);
    [0, 0.54, 1.08, 1.62].forEach((t) => { add(b, t, 0.3, (q) => 50 + 90 * Math.exp(-q * 30), 0.6, sine, 9); hiss(b, t, 0.9, 0.5, 9000, 4000, 5); }); room(b, 0.4); }
{ const b = S.alarm = buf(2.4); for (let i = 0; i < 38; i++) { add(b, i * 0.06, 0.3, 1480, 0.2, bell, 13); add(b, i * 0.06 + 0.03, 0.3, 1865, 0.16, bell, 13); } add(b, 0, 2.3, (t) => 220 * Math.pow(2, t / 2.3), 0.14, brass, 0, 0.2); }
{ const b = S.flip = buf(0.25); hiss(b, 0, 0.12, 1.3, (t) => 2500 + 30000 * t, 900, 18, 0.02); add(b, 0.1, 0.1, 320, 0.3, sine, 40); }
[0, 1, 2, 3].forEach((i) => { const b = S['gem' + i] = buf(0.9); [0, 12].forEach((o) => add(b, 0.1, 0.8, hz([67, 72, 76, 84][i] + o), 0.28, bell, 5)); room(b, 0.5); });
{ const b = S.lose = buf(0.8); notes(b, [63, 58, 55], 0.14, 0.24, brass, 0.4, 5); }
{ const b = S.hello = buf(1.1); notes(b, [72, 79, 84], 0.1, 0.18, bell, 0.9, 4); room(b, 0.5); }

const index = {}, parts = [];
let at = 0;
Object.keys(S).forEach((k) => {
    const b = S[k], out = Buffer.alloc(b.length * 2), want = /^reels/.test(k) ? 0.34 : k === 'tease' ? 0.4 : k === 'stop' || k === 'start' ? 0.55 : 0.62;
    let peak = 0; b.forEach((v) => { peak = Math.max(peak, Math.abs(v)); });
    b.forEach((v, i) => out.writeInt16LE(Math.round(v / peak * want * Math.min(1, (b.length - i) / 480) * 32767), i * 2));
    index[k] = [at, b.length]; at += b.length; parts.push(out);
    if (process.argv[2]) { fs.mkdirSync(process.argv[2], { recursive: true }); fs.writeFileSync(path.join(process.argv[2], k + '.wav'), Buffer.concat([require('../apps/slots/sound').header(out.length, 1), out])); }
});
const head = Buffer.from(JSON.stringify(index)), size = Buffer.alloc(4); size.writeUInt32LE(head.length, 0);
const file = zlib.gzipSync(Buffer.concat([size, head].concat(parts)), { level: 9 });
fs.writeFileSync(path.join(__dirname, '..', 'apps', 'slots', 'sounds.bin'), file);
console.log(Object.keys(index).length + ' sounds, ' + (at / R).toFixed(1) + ' s, ' + file.length + ' bytes');
