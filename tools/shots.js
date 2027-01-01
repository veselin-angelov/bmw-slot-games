#!/usr/bin/env node
'use strict';
/** shots.js outDir - pictures of the app's screens (its page, without the HMI's header) */
const fs = require('fs');
const path = require('path');
const { app, forcer } = require('./harness');
const out = path.resolve(process.argv[2] || 'preview/shots');
fs.mkdirSync(out, { recursive: true });
(async () => {
    let f = null;
    const a = await app({ force: (e) => { f = forcer(e); f.never = true; } }), shot = (n) => a.png(path.join(out, n + '.png'));
    const has = (type) => (r) => r.steps.some((s) => s.type === type);
    shot('01-lobby');
    const go = async (tab, want) => { await a.tab(tab); f.want = want; await a.frame(); await a.press('spin'); await a.frame(); };
    await go(1, (r) => r.steps[0].spread.length && r.win > 1000); await a.run(500); shot('02-spin'); await a.run(2700); shot('03-wild'); await a.run(1500);
    await a.press('pays'); shot('04-pays'); await a.press('close'); await a.press('auto'); shot('05-auto'); await a.press('close');
    await a.press('gamble'); shot('06-gamble'); await a.press('red'); await a.run(500); shot('07-gambled'); await a.run(2500);
    await go(2, (r) => has('free')(r) && r.steps[2].win);
    await a.run(3600); shot('08-landed'); await a.run(1400); shot('09-free'); await a.run(4200); shot('10-freespin');
    await go(3, (r) => r.steps.some((s) => s.fill)); await a.run(4900); shot('11-free'); await a.run(4000); shot('12-book'); await a.press('spin');
    for (let i = 0; i < 60; i++) { await a.press('spin'); await a.run(100); } await a.run(9000); await a.press('pays'); shot('13-pays'); await a.press('close');
    await go(4, (r) => has('hold')(r) && r.steps[1].rounds.length > 5); await a.run(1700); shot('14-coins'); await a.run(600); shot('15-locked'); await a.run(2700); shot('16-respin'); await a.run(12000); shot('17-end');
    await a.press('pays'); shot('18-pays'); await a.press('close');
    await go(1, (r) => r.win > 3000 && r.steps.length === 1); await a.run(5200); shot('19-big'); await a.run(4000);
    f.jackpot = 2; await go(4, (r) => r.steps.length === 1 && r.win === 0); await a.run(3000); shot('20-cards');
    for (let i = 0; i < 12; i++) { if (await a.press('card' + i)) { await a.run(300); if (i === 3) { shot('21-cards'); } } }
    await a.run(3000); shot('22-jackpot'); await a.run(6000);
    await go(5, (r) => has('free')(r) && r.steps.some((x) => x.free && x.mult > 4 && x.win)); await a.run(3600); shot('26-tickets'); await a.run(1400); shot('27-encore');
    await a.run(26000); shot('28-encore'); for (let i = 0; i < 80; i++) { await a.press('spin'); await a.run(100); } await a.run(9000); await a.press('pays'); shot('29-pays'); await a.press('close');
    await a.tab(6); shot('23-wins'); a.speed(30); await a.frame(); shot('24-moving');
    if (a.errors.length) console.log(a.errors);
    const b = await app({ own: false }); await b.clicks.BTN_SPIN(); await b.clicks.BTN_SPIN(); await b.run(3000); b.png(path.join(out, '25-software.png'));
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
