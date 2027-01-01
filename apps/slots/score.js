'use strict';
/**
 * score.js - which sound belongs to what round.js shows, and when: [{ name, at, end, gain, pan, drop }], times as round.js's.
 * (end: faded out by then; pan: -1 left .. 1 right; drop: gone when the next ones are played)
 */
const TIER = (x) => (x >= 8 ? 'win3' : x >= 2 ? 'win2' : 'win1');

function score(R) {
    const s = R.step, out = [], g = R.game;
    const add = (name, at, o) => out.push(Object.assign({ name, at, gain: 1, pan: 0 }, o));
    if (R.phase === 'spin') {
        const n = R.stops.length, key = g.scatter || g.coin;
        let seen = 0;
        add('start', R.t0, { gain: 0.8 });
        add('reels_' + g.id, R.t0 + 40, { end: R.landed, drop: true });
        R.stops.forEach((at, c) => {
            const pan = (c / (n - 1) - 0.5) * 0.9, here = s.grid[c].filter((x) => x === key).length;
            add('stop', at, { pan });
            if (R.tease[c] && R.stops[c - 1] < at - 300) add('tease', R.stops[c - 1], { end: at, gain: 0.9, drop: true });
            if (here) { seen += here; add(g.coin ? 'coin' : 'scatter' + Math.min(3, seen), at + 30, { pan, gain: 0.85 }); }
        });
        if (s.spread.length || s.fill) add('grow', R.changeAt);
        if (s.win) {
            const x = s.win / R.res.bet;
            add(TIER(x), R.winAt);
            if (x >= 2) add('coins', R.winAt + 80, { end: R.winAt + (x >= 8 ? 1700 : 900), gain: 0.5 });
        }
    } else if (R.phase === 'free' || R.phase === 'more') add('free', R.t0);
    else if (R.phase === 'freeEnd') { add(s.win ? 'win3' : 'win1', R.t0); if (s.win) add('coins', R.t0, { end: R.t0 + 1200, gain: 0.55 }); } else if (R.phase === 'hold') {
        add('free', R.t0, { end: R.t0 + R.lockMs + 500, gain: 0.8 });
        s.rounds.forEach((r, i) => {
            const at = R.t0 + R.lockMs + (i + 1) * R.beat;
            r.fresh.forEach((q, k) => add('coin', at + k * 70, { pan: (q.c / (g.cols - 1) - 0.5) * 0.9 }));
            if (!r.fresh.length) add('stop', at, { gain: 0.6 });
        });
        add('win3', R.t0 + R.lockMs + s.rounds.length * R.beat + 250);
    } else if (R.phase === 'big') { add('fanfare', R.t0); add('coins', R.t0 + 200, { end: R.t0 + 2500, gain: 0.5 }); } else if (R.phase === 'jackpot') {
        const J = R.jackpot, n = R.flipped.length;
        if (!n) add('alarm', R.t0);
        else { add('flip', R.flipAt); add('gem' + J.cards[n - 1], R.flipAt, { gain: 0.8 }); }
        if (n >= J.cards.length) { add('fanfare', R.flipAt + 700); add('coins', R.flipAt + 800, { end: R.flipAt + 3600, gain: 0.6 }); }
    }
    return out;
}
/** changes when what is to be heard does: the next phase, reels stopped by hand, a card turned */
const mark = (R) => [R.i, R.phase, R.landed, R.flipped.length].join();

module.exports = { score, mark };
