'use strict';
/**
 * bank.js - the credits (play money: nothing can be bought or paid out), the four jackpots, and what was won. Kept in one file.
 *
 * A round is settled in one go as it starts: take(), then its win. The file is written at once for a jackpot, a big win or a
 * bonus, else at most every SAVE_MS and when the screen goes, so ordinary spins do not wear the head unit's memory.
 */
const fs = require('fs');

const START = 50000, REFILL = 20000, LOW = 1000, SAVE_MS = 15000, DAY = 20 * 3600 * 1000;
const good = (v, d) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);

class Bank {
    constructor(file, jackpots, bets, log) {
        this.file = file; this.list = jackpots; this.log = log || { warn() {} };
        this.savedAt = 0; this.dirty = false;
        let d = null;
        try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* first start */ }
        d = d && typeof d === 'object' ? d : {};
        const s = d.stats && typeof d.stats === 'object' ? d.stats : {};
        this.credits = Math.floor(good(d.credits, START));
        this.bet = bets.indexOf(d.bet) >= 0 ? d.bet : 200;
        this.bonusAt = good(d.bonusAt, 0);
        this.jackpots = jackpots.map((j, i) => Math.max(j.start, good(d.jackpots && d.jackpots[i], j.start)));
        this.stats = { spins: good(s.spins, 0), bet: good(s.bet, 0), won: good(s.won, 0), features: good(s.features, 0) };
        this.wins = Array.isArray(d.wins) ? d.wins.filter((w) => w && typeof w.win === 'number' && typeof w.game === 'string').slice(0, 60) : [];
    }
    /** a bet leaves the credits and feeds the jackpots; false: not enough */
    take(bet) {
        if (!(bet > 0) || this.credits < bet) return false;
        this.credits -= bet;
        this.stats.spins++; this.stats.bet += bet;
        this.list.forEach((j, i) => { this.jackpots[i] += bet * j.add; });
        this.dirty = true;
        return true;
    }
    pay(win) { this.credits += win; this.stats.won += win; this.dirty = true; }
    /** jackpot i is won: its credits, and it starts again */
    payJackpot(i) {
        const win = Math.floor(this.jackpots[i]);
        this.jackpots[i] = this.list[i].start;
        this.pay(win);
        return win;
    }
    /** a win for the list of the best ones: { at, game, bet, win, jackpot } */
    note(w) {
        this.wins.push(w);
        this.wins.sort((a, b) => b.win - a.win);
        const jp = this.wins.filter((x) => x.jackpot).slice(0, 30), other = this.wins.filter((x) => !x.jackpot).slice(0, 30);
        this.wins = jp.concat(other).sort((a, b) => b.win - a.win);
        this.dirty = true;
    }
    canRefill() { return this.credits < LOW; }
    refill() { if (!this.canRefill()) return 0; this.credits += REFILL; this.dirty = true; this.save(); return REFILL; }
    /** ms until the next daily bonus, 0: ready (also after the clock was set back) */
    bonusIn(now) { const d = now - this.bonusAt; return d < 0 || d >= DAY ? 0 : DAY - d; }
    bonus(now, rnd) {
        if (this.bonusIn(now)) return 0;
        const n = 5000 * (1 + Math.floor(rnd() * rnd() * 10));       // 5,000 to 50,000, the small ones oftener
        this.credits += n; this.bonusAt = now; this.dirty = true;
        this.save();
        return n;
    }
    data() { return { v: 1, credits: this.credits, bet: this.bet, bonusAt: this.bonusAt, jackpots: this.jackpots, stats: this.stats, wins: this.wins }; }
    /** written whole beside it, then moved over: the car switching off never leaves half a file */
    save() {
        this.dirty = false; this.savedAt = Date.now();
        try { fs.writeFileSync(this.file + '.new', JSON.stringify(this.data())); fs.renameSync(this.file + '.new', this.file); } catch (e) { this.log.warn('save: ' + (e && e.message)); }
    }
    tick() { if (this.dirty && Math.abs(Date.now() - this.savedAt) >= SAVE_MS) this.save(); }
}

module.exports = { Bank, START, REFILL, LOW };
