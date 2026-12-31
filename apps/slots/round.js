'use strict';
/**
 * round.js - a round being shown: engine.js decided it and bank.js paid it already, this says what is on the screen at time t.
 *
 * phase: 'spin' (reels turn, stop one by one, spread, wins), 'free', 'more', 'freeEnd', 'hold', 'big', 'jackpot', 'done'.
 * press(t) hurries on: turning reels stop, anything else is over. The jackpot's cards wait for flip(i), or turn up by
 * themselves after a while.
 */
const FAST = 0.45, IDLE_MS = 12000, FLIP_MS = 700;

class Round {
    /** o: { game, res (engine.play), jackpot: null | { i, win, cards }, prev: grid before, quick, auto } */
    constructor(o, t) {
        Object.assign(this, o);
        this.i = -1; this.sum = 0; this.steps = o.res.steps; this.grid = o.prev;
        this.k = o.quick ? FAST : 1;
        this.total = o.res.win + (o.jackpot ? o.jackpot.win : 0);
        this.flipped = []; this.flipAt = 0;
        this._next(t);
    }
    get step() { return this.steps[this.i]; }
    get done() { return this.phase === 'done'; }
    age(t) { return t - this.t0; }
    _next(t) {
        const was = this.step;
        if (was) { if (was.type === 'spin') { this.sum += was.win; this.grid = was.shown; } else if (was.type === 'hold') this.sum += was.win; }
        this.i++; this.t0 = t;
        const s = this.step;
        if (s) {
            this.phase = s.type;
            if (s.type === 'spin') this._reels(t, s);
            else if (s.type === 'hold') { this.lockMs = 1100 * this.k; this.beat = Math.max(420, 800 * this.k); this.end = t + this.lockMs + s.rounds.length * this.beat + 1800; } else this.end = t + (s.type === 'more' ? 1500 : s.type === 'free' ? 2600 : 2400);
            return;
        }
        if (this.phase !== 'big' && this.phase !== 'jackpot' && this.res.win >= this.res.bet * 15) { this.phase = 'big'; this.end = t + 4200; return; }
        if (this.jackpot && this.phase !== 'jackpot') { this.phase = 'jackpot'; this.end = Infinity; this.flipAt = t; return; }
        this.phase = 'done';
    }
    _reels(t, s) {
        const n = s.grid.length, k = this.k;
        this.stops = []; this.tease = [];
        // two of what starts the feature already: the reels left turn longer
        const g = this.game, need = 3, key = g.scatter || g.coin;
        let at = t + 750 * k, seen = 0;
        for (let c = 0; c < n; c++) {
            const slow = g.cols === 5 && g.free && seen === need - 1 && c > 0;
            this.tease.push(slow);
            at += c ? (slow ? 1100 : 230) * k : 0;
            this.stops.push(at);
            seen += s.grid[c].filter((x) => x === key).length;
        }
        this._after(s);
    }
    _after(s) {
        this.landed = this.stops[this.stops.length - 1];
        this.changeAt = this.landed + 160;                                 // wilds spread, the free spins' symbol fills
        this.winAt = this.changeAt + (s.spread.length || s.fill ? 520 : 0);
        this.end = this.winAt + (s.win ? (s.free ? 1250 : 900) * Math.max(0.7, this.k) : s.free ? 260 : 40);
    }
    update(t) {
        if (this.phase === 'jackpot') {
            const J = this.jackpot;
            if (this.flipped.length < J.cards.length && t - this.flipAt > (this.auto ? 900 : this.flipped.length && this.idle ? 900 : IDLE_MS)) { this.idle = true; this.flip(-1, t); }
            if (this.flipped.length >= J.cards.length && t - this.flipAt > 4500) this._next(t);
            return;
        }
        for (let guard = 0; guard < 4 && !this.done && t >= this.end; guard++) this._next(t);
    }
    press(t) {
        if (this.done) return;
        if (this.phase === 'jackpot') { if (this.flipped.length >= this.jackpot.cards.length) { if (t - this.flipAt > FLIP_MS) this._next(t); } return; }
        if (this.phase === 'spin' && t < this.landed) { this.stops = this.stops.map((x, c) => Math.min(x, t + 90 + c * 45)); this._after(this.step); return; }
        this._next(t);
    }
    /** turn up card i (-1: any one left) */
    flip(i, t) {
        const J = this.jackpot;
        if (this.phase !== 'jackpot' || this.flipped.length >= J.cards.length) return false;
        if (i < 0) for (i = 0; this.flipped.indexOf(i) >= 0; i = (i + 5) % 12) { /* one still down */ }
        if (this.flipped.indexOf(i) >= 0) return false;
        this.flipped.push(i); this.flipAt = t;
        return true;
    }
    /** what card i shows: a jackpot's index, null face down */
    card(i) { const k = this.flipped.indexOf(i); return k < 0 ? null : this.jackpot.cards[k]; }
    /** the win counted up so far */
    shownWin(t) {
        const s = this.step;
        if (this.phase === 'done') return this.res.win;
        if (this.phase === 'spin' && s.win && t > this.winAt) return this.sum + Math.round(s.win * Math.min(1, (t - this.winAt) / 500));
        return Math.min(this.sum, this.res.win);
    }
    /** nothing left to come but the wins of the last spin, lit: the next spin can start */
    onlyWins(t) { return this.phase === 'spin' && t >= this.winAt && this.i === this.steps.length - 1 && !this.jackpot && this.res.win < this.res.bet * 15; }
    /** straight to the end (another page, the car moves) */
    finish(t) { for (let n = 0; n < 500 && !this.done; n++) { if (this.phase === 'jackpot') this.phase = 'done'; else this._next(t); } }
    /** the grid it ends with */
    last() { const s = this.steps.filter((x) => x.type === 'spin'); return s[s.length - 1]; }
    /** the hold game at t: { coins: [{ c, r, v, at }], left, round, sum, over } */
    held(t) {
        const s = this.step, n = Math.floor((t - this.t0 - this.lockMs) / this.beat), out = s.start.map((x) => Object.assign({ at: 0 }, x));
        let left = this.game.hold.spins;
        for (let i = 0; i < Math.min(n, s.rounds.length); i++) {
            left = s.rounds[i].left;
            s.rounds[i].fresh.forEach((x) => out.push(Object.assign({ at: this.t0 + this.lockMs + (i + 1) * this.beat }, x)));
        }
        return { coins: out, left, spinning: t - this.t0 > this.lockMs && n < s.rounds.length, sum: out.reduce((a, x) => a + x.v, 0), over: n >= s.rounds.length };
    }
}

module.exports = { Round };
