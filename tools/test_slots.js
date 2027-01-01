#!/usr/bin/env node
'use strict';
/** test_slots.js - the rules, the bank and the app's real screens (harness.js). Runs on the head unit's Node 8 too. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, forcer, realClock } = require('./harness');
const A = path.join(__dirname, '..', 'apps', 'slots');
const E = require(path.join(A, 'engine')), { GAMES, JACKPOTS, BETS } = require(path.join(A, 'games')), { Bank, REFILL } = require(path.join(A, 'bank'));
let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log('ok   ' + name); };
const by = (id) => GAMES.find((g) => g.id === id);
const has = (type) => (r) => r.steps.some((s) => s.type === type);
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bank-')), 'slots.json');

(async () => {
    await ok('games: every symbol has a picture and a pay, every bet divides by the lines, special symbols stand apart', () => {
        const art = fs.readFileSync(path.join(A, 'art.pics')), index = JSON.parse(art.toString('utf8', 12, 12 + art.readUInt32LE(8)));
        GAMES.forEach((g) => {
            assert.strictEqual(g.reels.length, g.cols);
            BETS.forEach((b) => assert.strictEqual(b % g.lines.length, 0));
            g.lines.forEach((l) => assert(l.length === g.cols && l.every((r) => r >= 0 && r < 3)));
            assert.strictEqual(new Set(g.lines.map(String)).size, g.lines.length, g.id + ' lines differ');
            const special = [g.wild, g.scatter, g.coin].filter(Boolean);
            E.stripsOf(g).forEach((s) => s.forEach((x, i) => {
                assert(index[x], x); assert(g.pays[x] || special.indexOf(x) >= 0, x);
                if (special.indexOf(x) >= 0) assert(s[(i + 1) % s.length] !== x && s[(i + 2) % s.length] !== x, g.id + ' ' + x);
            }));
            assert(index['bg_' + g.id] && index['logo_' + g.id]);
        });
        JACKPOTS.forEach((j) => assert(index[j.gem]));
    });
    await ok('lines: a run from the left, wilds stand in, a gap or a scatter ends it', () => {
        const g = by('sevens'), row = (a) => a.map((s) => ['x1', s, 'x2']), pay = (a) => E.lineWins(g, row(a), 1).filter((w) => w.line === 0);
        assert.strictEqual(pay(['seven', 'seven', 'seven', 'seven', 'seven'])[0].pay, g.pays.seven[3]);
        assert.strictEqual(pay(['seven', 'wild', 'seven', 'lemon', 'seven'])[0].pay, g.pays.seven[1]);
        assert.strictEqual(pay(['lemon', 'seven', 'seven', 'seven', 'seven']).length, 0);
        assert.strictEqual(pay(['plum', 'plum', 'star', 'plum', 'plum']).length, 0);
        assert.strictEqual(pay(['cherry', 'cherry', 'lemon', 'lemon', 'lemon'])[0].pay, g.pays.cherry[0]);
        const p = by('pyramid'), q = E.lineWins(p, row(['book', 'book', 'a', 'a', 'eye']), 1).find((w) => w.line === 0);
        assert(q.sym === 'a' && q.n === 4 && q.pay === p.pays.a[2]);
        const d = by('diamonds'), dd = E.lineWins(d, row(['diamond', 'diamond', 'diamond']), 1).find((w) => w.line === 0), ds = E.lineWins(d, row(['diamond', 'diamond', 'cherry']), 1).find((w) => w.line === 0);
        assert(dd.pay === d.pays.diamond[1] && ds.sym === 'cherry' && ds.n === 3);
    });
    await ok('spins: wilds spread over their reel, three books anywhere start free spins, a filling symbol pays every line', () => {
        const g = by('sevens'), s = E.spin(g, 100, E.seeded(1), { grid: [['seven', 'plum', 'plum'], ['lemon', 'lemon', 'wild'], ['seven', 'melon', 'grape'], ['plum', 'plum', 'plum'], ['plum', 'plum', 'plum']] });
        assert.deepStrictEqual(s.spread, [1]); assert.deepStrictEqual(s.shown[1], ['wild', 'wild', 'wild']);
        assert.strictEqual(s.wins.find((w) => w.line === 1).pay, g.pays.seven[1] * 20);
        const p = by('pyramid'), grid = [['pharaoh', 'q', 'j'], ['a', 'k', 'scarab'], ['j', 'pharaoh', 'q'], ['a', 'k', 'scarab'], ['q', 'j', 'pharaoh']];
        const f = E.spin(p, 100, E.seeded(1), { grid, special: 'pharaoh' });
        assert.deepStrictEqual(f.fill.cols, [0, 2, 4]); assert.strictEqual(f.wins.find((w) => w.fill).pay, p.pays.pharaoh[1] * 100);
    });
    await ok('rounds: their sums add up, free spins and respins end', () => {
        GAMES.forEach((g, i) => {
            const rnd = E.seeded(99 + i);
            for (let k = 0; k < 60000; k++) {
                const r = E.play(g, 200, rnd);
                let sum = 0, free = 0, mult = (g.free && g.free.mult) || 1;
                r.steps.forEach((s) => {
                    if (s.type === 'spin') { sum += s.win; if (s.free) { free++; assert.strictEqual(s.mult, mult); if (g.free.climb && s.win) mult = Math.min(g.free.climb, mult + 1); } assert(s.wins.every((w) => w.pay > 0 && Number.isInteger(w.pay))); }
                    if (s.type === 'hold') { sum += s.win; const c = s.start.length + s.rounds.reduce((a, x) => a + x.fresh.length, 0); assert(c <= 9 && s.full === (c === 9)); if (!s.full) assert.strictEqual(s.rounds[s.rounds.length - 1].left, 0); }
                });
                assert.strictEqual(sum, r.win); if (free) assert(free >= 10 && free <= g.free.max);
            }
        });
    });
    await ok('odds: every game gives back 85 to 92 % before the jackpots', () => {
        GAMES.forEach((g, i) => { const rnd = E.seeded(4242 + i); let w = 0; const N = 500000; for (let k = 0; k < N; k++) w += E.play(g, 100, rnd).win; const r = w / N / 100; assert(r > 0.85 && r < 0.925, g.id + ' ' + r); });
        const j = JACKPOTS.reduce((a, x) => a + x.add + x.give, 0); assert(Math.abs(j - 0.07) < 1e-9);
    });
    await ok('jackpots: as often as said, the cards end on the third of the won one', () => {
        const rnd = E.seeded(5), c = [0, 0, 0, 0], N = 2000000;
        for (let i = 0; i < N; i++) { const j = E.jackpot(JACKPOTS, 2000, rnd); if (j >= 0) c[j]++; }
        [0, 1, 2].forEach((i) => { const want = JACKPOTS[i].give * 2000 / JACKPOTS[i].start * N; assert(Math.abs(c[i] - want) < 5 * Math.sqrt(want), i + ': ' + c[i] + ' of ' + want); });
        for (let w = 0; w < 4; w++) for (let i = 0; i < 2000; i++) {
            const k = E.cards(w, 4, rnd), many = [0, 0, 0, 0]; k.forEach((x, at) => { many[x]++; if (at < k.length - 1) assert(many.every((m) => m < 3)); });
            assert(k.length <= 12 && many[w] === 3);
        }
        for (let i = 0; i < 100000; i++) { const x = E.secure(); assert(x >= 0 && x < 1); }
    });
    await ok('bank: kept over a restart, a broken file starts afresh, the bonus once a day, never under zero', () => {
        const f = tmp(), b = new Bank(f, JACKPOTS, BETS);
        assert(b.take(200)); b.pay(500); b.save();
        let c = new Bank(f, JACKPOTS, BETS); assert(c.credits === 50300 && c.stats.spins === 1 && c.jackpots[0] === 2001);
        assert(!c.take(50301) && !c.take(-5) && c.credits === 50300);
        assert.strictEqual(c.refill(), 0); c.credits = 10; assert.strictEqual(c.refill(), REFILL);
        const now = 1.8e12, got = c.bonus(now, () => 0.99); assert(got === 50000 && c.bonus(now + 1000, () => 0) === 0 && c.bonus(now - 5e8, () => 0) === 5000);
        const w = c.payJackpot(0); assert(w === 2001 && c.jackpots[0] === 2000);
        ['{"credits":', '[]', 'null', '{"credits":-5,"bet":7,"jackpots":"x","wins":[1,null],"stats":3}'].forEach((s) => { fs.writeFileSync(f, s); c = new Bank(f, JACKPOTS, BETS); assert(c.credits === 50000 && c.bet === 200 && c.jackpots[3] === 1e6 && !c.wins.length); });
    });

    let f = null;
    const force = (e) => { f = forcer(e); f.never = true; };
    const a = await app({ force, knob: true });
    const cash = () => { a.hide(); return a.saved().credits; };
    await ok('app: a game opens from the lobby with the controller on Spin; a spin is paid as decided', async () => {
        assert(await a.press('gamesevens')); await a.frame();
        assert.strictEqual(a.display.focusKey, 'tgt:spin'); assert.strictEqual(a.keys()[0], 'spin');
        f.want = (r) => r.win === 0; await a.press('spin'); await a.run(4000); assert.strictEqual(cash(), 49800);
        f.want = (r) => r.win > 200 && r.win < 3000; await a.press('spin'); await a.run(5000); const c = cash(); assert(c > 49800);
        await a.press('gamble'); await a.frame(); assert(a.keys().indexOf('spin') < 0 && a.keys().indexOf('red') >= 0);
        const win = c - 49600; await a.press('red'); await a.frame(); const d = cash(); assert(d === c + win || d === c - win); await a.run(3000);
        if (a.keys().indexOf('close') >= 0) await a.press('close');
    });
    await ok('app: every feature of every game plays to its end, and again when left in the middle', async () => {
        const todo = [[1, (r) => r.steps[0].spread.length > 1 && r.win], [2, has('more')], [3, (r) => r.steps.some((s) => s.fill)], [4, (r) => r.steps.some((s) => s.full)], [4, has('hold')], [5, has('more')], [5, (r) => r.steps.some((s) => s.free && s.mult > 4)], [1, (r) => r.win > 20000]];
        for (const x of todo) for (const leave of [false, true]) {
            await a.tab(x[0]); await a.frame();
            const before = cash(); f.want = x[1]; let res = null;
            const play = a.engine.play; a.engine.play = (g, b, r) => (res = play(g, b, r));
            await a.press('spin'); a.engine.play = play;
            if (leave) { await a.run(2600); await a.tab(0); await a.frame(); } else { let t = 0; while (t < 200000 && !(t > 3000 && a.keys().indexOf('auto') >= 0)) { await a.run(1000, 100); t += 1000; } assert(t < 200000, 'ends'); }
            assert.strictEqual(cash(), before - 200 + res.win);
        }
    });
    await ok('app: the jackpot\'s cards by hand, and by themselves when nobody turns them', async () => {
        for (const hand of [true, false]) {
            await a.tab(2); await a.frame(); const before = cash();
            f.want = (r) => r.win === 0 && r.steps.length === 1; f.jackpot = 1; await a.press('spin'); await a.run(4500);
            assert(a.keys().every((k) => /^card/.test(k)) && a.keys().length === 12); assert.strictEqual(a.display.focusKey, 'tgt:card0');
            if (hand) for (let i = 0; i < 12; i++) { await a.press('card' + i); await a.run(100); } else await a.run(26000, 100);
            await a.run(6000, 100); assert(a.keys().indexOf('spin') >= 0, 'back at the reels'); assert(cash() >= before - 200 + 10000);
            assert.strictEqual(a.saved().jackpots[1], 10000);
        }
        assert.strictEqual(a.saved().wins.filter((w) => w.jackpot === 'minor').length, 2);
    });
    await ok('app: automatic spins count down and stop; moving stops everything, parked again it goes on', async () => {
        await a.tab(1); await a.frame(); await a.press('auto'); await a.frame(); const s0 = a.saved().stats.spins;
        await a.press('auto10'); for (let i = 0; i < 90; i++) await a.run(1000, 100); a.hide(); assert.strictEqual(a.saved().stats.spins - s0, 10);
        await a.frame(); await a.press('auto'); await a.frame(); await a.press('auto100'); await a.run(6000); a.speed(20); await a.run(200);
        assert.strictEqual(a.keys().length, 0); const s1 = a.saved().stats.spins; await a.tap(800, 300); await a.clicks.BTN_SPIN(); await a.run(5000); a.hide(); assert.strictEqual(a.saved().stats.spins, s1);
        a.speed(0); await a.run(3000); a.hide(); assert.strictEqual(a.saved().stats.spins, s1); assert(a.keys().indexOf('spin') >= 0);
        await a.tap(800, 300); await a.run(100); a.hide(); assert.strictEqual(a.saved().stats.spins, s1 + 1);
    });
    await ok('app: out of credits, the free ones; no bet over the credits', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slots-')); fs.writeFileSync(path.join(dir, 'slots.json'), JSON.stringify({ credits: 10, bet: 5000 }));
        const b = await app({ force, dataDir: dir }); await b.tab(1); await b.frame(); await b.press('spin'); await b.frame(); b.hide(); assert.strictEqual(b.saved().credits, REFILL + 10);
        fs.writeFileSync(path.join(dir, 'slots.json'), JSON.stringify({ credits: 3000, bet: 5000 }));
        const c = await app({ force, dataDir: dir }); await c.tab(1); await c.frame(); await c.press('spin'); await c.run(500); c.hide(); assert(c.saved().credits === 3000 && c.saved().stats.spins === 0); await c.press('less'); await c.press('spin'); await c.run(100); c.hide(); assert.strictEqual(c.saved().stats.spins, 1);
        a.errors.concat(b.errors, c.errors).forEach((e) => assert.fail(e));
    });
    await ok('app: hammering every button for a long while keeps the books straight', async () => {
        const g = await app({ settings: { speed: 'quick' } }), r = E.seeded(3);
        for (let i = 0; i < 2500; i++) {
            const k = g.keys(); if (k.length && r() < 0.8) await g.press(k[Math.floor(r() * k.length)]); else if (r() < 0.1) await g.tab(Math.floor(r() * 6)); else await g.tap(r() * 1600, r() * 560);
            await g.run(r() * 900, 150);
        }
        g.hide(); const s = g.saved(); assert(s.credits >= 0 && Number.isInteger(s.credits) && s.stats.spins > 100); g.errors.forEach((e) => assert.fail(e));
    });
    await ok('app: the bar\'s Spin and Bet where the page has no buttons', async () => {
        const b = await app({ own: false, force }); await b.clicks.BTN_SPIN(); await b.clicks.BTN_BET(); await b.clicks.BTN_SPIN(); await b.run(5000); b.hide(); assert(b.saved().bet === 400 && b.saved().stats.spins === 1);
        b.errors.forEach((e) => assert.fail(e));
    });
    realClock();
    await require('./test_sound')(ok);
    console.log(n + ' tests passed'); process.exit(0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
