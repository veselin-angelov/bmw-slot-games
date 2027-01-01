'use strict';
/**
 * engine.js - what a spin does, all of it decided the moment it starts: play() returns the whole round (the spin, its
 * free spins or respins, each step's wins) and main.js only shows it. So a round is paid even if the car switches off
 * in the middle of it.
 *
 * rnd: () => [0, 1). The app's is crypto's (secure), the tests' a seeded one.
 */
const crypto = require('crypto');

const POOL = 4096;
let pool = null, at = POOL;
/** 0 <= x < 1 from the system's random generator, 48 bits */
function secure() {
    if (at + 6 > POOL) { pool = crypto.randomBytes(POOL); at = 0; }
    const v = pool.readUIntBE(at, 6);
    at += 6;
    return v / 281474976710656;
}
/** a repeatable one, for laying out the strips and for tests (mulberry32) */
function seeded(a) {
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = (n, rnd) => Math.floor(rnd() * n);

/** A reel's strip from its counts: shuffled the same way every time, no symbol beside itself where it can be helped. */
function strip(counts, seed) {
    const rnd = seeded(seed), out = [], spaced = ['star', 'light', 'book', 'wild', 'awild', 'coin', 'iwild', 'ticket'];
    Object.keys(counts).forEach((s) => { for (let i = 0; i < counts[s]; i++) out.push(s); });
    const n = out.length;
    for (let i = n - 1; i > 0; i--) { const j = pick(i + 1, rnd), x = out[i]; out[i] = out[j]; out[j] = x; }
    const bad = (i) => {
        const s = out[i], far = spaced.indexOf(s) >= 0 ? 2 : 1;          // special ones: one in the window at most
        for (let d = 1; d <= far; d++) if (out[(i + d) % n] === s || out[(i - d + n) % n] === s) return true;
        return false;
    };
    for (let round = 0; round < 50; round++) {
        let clean = true;
        for (let i = 0; i < n; i++) {
            if (!bad(i)) continue;
            clean = false;
            const j = pick(n, rnd), x = out[i]; out[i] = out[j]; out[j] = x;
        }
        if (clean) break;
    }
    return out;
}
const strips = {};
function stripsOf(g) {
    if (!strips[g.id]) strips[g.id] = g.reels.map((r, i) => strip(r, 1000 + i * 77 + g.id.length * 13));
    return strips[g.id];
}

/** The symbols shown: grid[col][row] */
function draw(g, rnd) {
    return stripsOf(g).map((s) => { const p = pick(s.length, rnd); return [s[p], s[(p + 1) % s.length], s[(p + 2) % s.length]]; });
}

/** Line wins on grid: [{ line, sym, n, pay, cells: [[col, row]] }], pay in credits */
function lineWins(g, grid, perLine) {
    const out = [];
    for (let l = 0; l < g.lines.length; l++) {
        const rows = g.lines[l];
        let sym = null, n = 0, wilds = 0, lead = true;
        for (let c = 0; c < g.cols; c++) {
            const s = grid[c][rows[c]];
            if (s === g.wild) { if (lead) wilds++; n++; continue; }
            if (!g.pays[s]) break;                       // a scatter or a coin ends the line
            lead = false;
            if (sym === null) sym = s;
            if (s !== sym) break;
            n++;
        }
        let best = sym && n >= 2 ? g.pays[sym][n - 2] || 0 : 0, bs = sym, bn = n;
        // the wild's own pay where it has one, and where it is worth more
        const own = g.pays[g.wild] && wilds >= 2 ? g.pays[g.wild][wilds - 2] || 0 : 0;
        if (own > best) { best = own; bs = g.wild; bn = wilds; }
        // wilds all the way: the best symbol they can stand for
        if (!sym && n >= 2 && !own) {
            Object.keys(g.pays).forEach((k) => { const p = g.pays[k][n - 2] || 0; if (p > best) { best = p; bs = k; bn = n; } });
        }
        if (best) out.push({ line: l, sym: bs, n: bn, pay: best * perLine, cells: rows.slice(0, bn).map((r, c) => [c, r]) });
    }
    return out;
}
const cellsOf = (grid, sym) => {
    const out = [];
    grid.forEach((col, c) => col.forEach((s, r) => { if (s === sym) out.push([c, r]); }));
    return out;
};

/** One spin of the reels: { type: 'spin', grid, shown, spread, wins, win, scatters } (shown: after wilds spread) */
function spin(g, bet, rnd, o) {
    o = o || {};
    const grid = o.grid || draw(g, rnd), perLine = bet / g.lines.length, mult = o.mult || 1;
    const spread = [];
    let shown = grid;
    if (g.expand) {
        grid.forEach((col, c) => { if (col.indexOf(g.wild) >= 0) spread.push(c); });
        if (spread.length) shown = grid.map((col, c) => (spread.indexOf(c) >= 0 ? [g.wild, g.wild, g.wild] : col));
    }
    let wins = lineWins(g, shown, perLine);
    const scatters = g.scatter ? cellsOf(grid, g.scatter) : [];
    const sp = g.scatterPays && g.scatterPays[Math.min(5, scatters.length)];
    if (sp) wins.push({ line: -1, sym: g.scatter, n: scatters.length, pay: sp * bet, cells: scatters });
    // the free spins' own symbol: on enough reels it fills them and pays on every line, side by side or not
    let fill = null;
    if (o.special) {
        const cols = [];
        grid.forEach((col, c) => { if (col.indexOf(o.special) >= 0) cols.push(c); });
        const p = cols.length >= 2 ? g.pays[o.special][cols.length - 2] || 0 : 0;
        if (p) {
            const cells = [];
            cols.forEach((c) => [0, 1, 2].forEach((r) => cells.push([c, r])));
            fill = { cols, sym: o.special, win: { line: -1, sym: o.special, n: cols.length, pay: p * perLine * g.lines.length, cells, fill: true } };
            wins.push(fill.win);
        }
    }
    if (mult > 1) wins = wins.map((w) => Object.assign({}, w, { pay: w.pay * mult }));
    if (fill) fill = { cols: fill.cols, sym: fill.sym };
    return { type: 'spin', grid, shown, spread, fill, wins, win: wins.reduce((a, w) => a + w.pay, 0), scatters, mult };
}

function coinValue(h, rnd) {
    const sum = h.values.reduce((a, v) => a + v[1], 0);
    let x = rnd() * sum;
    for (const v of h.values) { x -= v[1]; if (x < 0) return v[0]; }
    return h.values[0][0];
}

/** Coins locked, three respins, three again with each new one: { type: 'hold', start, rounds, coins, full, win } */
function hold(g, bet, cells, coins, rnd) {
    const h = g.hold, have = {}, rounds = [];
    cells.forEach((c, i) => { have[c[0] + ',' + c[1]] = coins[i]; });
    let left = h.spins;
    const start = cells.map((c, i) => ({ c: c[0], r: c[1], v: coins[i] }));
    while (left > 0 && Object.keys(have).length < g.cols * 3) {
        const fresh = [];
        for (let c = 0; c < g.cols; c++) for (let r = 0; r < 3; r++) {
            if (have[c + ',' + r] || rnd() >= h.chance) continue;
            const v = coinValue(h, rnd);
            have[c + ',' + r] = v; fresh.push({ c, r, v });
        }
        left = fresh.length ? h.spins : left - 1;
        rounds.push({ fresh, left });
    }
    const all = Object.keys(have), full = all.length === g.cols * 3, sum = all.reduce((a, k) => a + have[k], 0);
    return { type: 'hold', start, rounds, full, sum, win: sum * bet * (full ? 2 : 1) };
}

/**
 * A whole round at `bet`: { steps, win }. Steps in order: 'spin' (free: { k, n } in free spins), 'free' (they start:
 * n, mult, climb, special), 'more' (n added), 'hold'.
 */
function play(g, bet, rnd) {
    const first = spin(g, bet, rnd), steps = [first];
    let win = first.win;
    if (g.coin) {
        // every coin shown has its value, also when they are too few
        const cells = cellsOf(first.grid, g.coin), coins = cells.map(() => coinValue(g.hold, rnd));
        first.coins = cells.map((c, i) => ({ c: c[0], r: c[1], v: coins[i] }));
        if (cells.length >= g.hold.need) { const h = hold(g, bet, cells, coins, rnd); steps.push(h); win += h.win; }
    }
    if (g.free && first.scatters.length >= 3) {
        const f = g.free, names = Object.keys(g.pays);
        const special = f.special ? names[pick(names.length, rnd)] : null;
        steps.push({ type: 'free', n: f.spins, mult: f.mult || 1, climb: f.climb || 0, special });
        let n = f.spins, sum = 0, mult = f.mult || 1;
        for (let k = 1; k <= n; k++) {
            const s = spin(g, bet, rnd, { mult, special });
            sum += s.win;
            if (f.climb && s.win && mult < f.climb) mult++;            // an encore: louder with each win
            s.free = { k, n, sum };
            steps.push(s);
            if (s.scatters.length >= 3 && n < f.max) { const add = Math.min(f.spins, f.max - n); n += add; steps.push({ type: 'more', n: add, total: n }); }
        }
        steps.push({ type: 'freeEnd', win: sum, n });
        win += sum;
    }
    return { game: g.id, bet, steps, win };
}

/** Which jackpot a bet wins: an index or -1 (the biggest first) */
function jackpot(list, bet, rnd) {
    for (let i = list.length - 1; i >= 0; i--) if (rnd() < list[i].give * bet / list[i].start) return i;
    return -1;
}
/** The order the cards of the jackpot game turn up in: three of the won one, the third last; of the others two at most */
function cards(win, kinds, rnd) {
    const before = [win, win];
    for (let i = 0; i < kinds; i++) if (i !== win) for (let k = pick(3, rnd); k > 0; k--) before.push(i);
    for (let i = before.length - 1; i > 0; i--) { const j = pick(i + 1, rnd), x = before[i]; before[i] = before[j]; before[j] = x; }
    return before.concat([win]);
}

module.exports = { secure, seeded, pick, strip, stripsOf, draw, lineWins, spin, hold, play, jackpot, cards };
