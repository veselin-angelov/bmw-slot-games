#!/usr/bin/env node
'use strict';
/** odds.js [million spins per game] - what each game gives back, by playing it: base spins, feature, how often each comes */
const path = require('path');
const A = path.join(__dirname, '..', 'apps', 'slots');
const E = require(path.join(A, 'engine')), { GAMES, JACKPOTS } = require(path.join(A, 'games'));
const N = Math.round((Number(process.argv[2]) || 2) * 1e6), BET = 100;
const pc = (x) => (x * 100).toFixed(2) + '%';
const jp = JACKPOTS.reduce((a, j) => a + j.add + j.give, 0);
GAMES.forEach((g, gi) => {
    const rnd = E.seeded(4242 + gi);
    let base = 0, feat = 0, hits = 0, feats = 0, sq = 0, max = 0, big = 0;
    for (let i = 0; i < N; i++) {
        const r = E.play(g, BET, rnd), b = r.steps[0].win;
        base += b; feat += r.win - b;
        if (r.win) hits++;
        if (r.steps.length > 1) feats++;
        if (r.win > max) max = r.win;
        if (r.win >= BET * 15) big++;
        sq += (r.win / BET) * (r.win / BET);
    }
    const m = (base + feat) / N / BET, sd = Math.sqrt(sq / N - m * m);
    console.log(g.name.padEnd(16), 'returns', pc(m), '(+/-' + pc(2 * sd / Math.sqrt(N)) + ')', 'base', pc(base / N / BET), 'feature', pc(feat / N / BET),
        '| a win every', (N / hits).toFixed(1), '| feature every', feats ? Math.round(N / feats) : '-', '| 15x+ every', big ? Math.round(N / big) : '-', '| best', Math.round(max / BET) + 'x', '| with jackpots', pc(m + jp));
});
