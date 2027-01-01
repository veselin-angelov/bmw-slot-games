'use strict';
/**
 * Jackpot Slots - slot games on play credits, while the car is parked.
 *
 *   Lobby      the four jackpots, the games, the daily bonus
 *   a game     its reels, bet, automatic spins, what it pays, red or black after a win
 *   Wins       the best wins and the jackpots won
 *
 * The rules: games.js. What a spin does: engine.js, all decided and paid as it starts. What is on the screen when: round.js.
 * The credits: bank.js. What is heard: score.js and sound.js. It reads one signal, the speed (kit/parked.js), changes nothing in the car
 * but which sound the speakers play while the games are on, and sends nothing anywhere.
 */
const path = require('path');
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const { withAlpha } = require('./kit/canvas');
const engine = require('./engine');
const { GAMES, JACKPOTS, BETS } = require('./games');
const { Bank, REFILL } = require('./bank');
const { Round } = require('./round');
const { score, mark } = require('./score');
const { Sound } = require('./sound');
const { pic } = require('./art');

const W = 1600, H = 520, GOLD = '#ffd75a', GO = '#2fd27a', RED = '#e8202c';
const TABS = ['Lobby'].concat(GAMES.map((g) => g.tab), ['Wins']);
const WINS = TABS.length - 1;
const AUTO = [10, 25, 50, 100];
const GAMBLES = 5;                       // red or black, at most this often in a row
const LINE_COLORS = ['#ffd75a', '#ff5a5f', '#4fd1ff', '#7dff8a', '#d58cff', '#ffa14a', '#5effe0', '#ff8ad1', '#c8ff5a', '#8aa8ff'];

const steady = () => { const h = process.hrtime(); return h[0] * 1000 + h[1] / 1e6; };     // not moved by the clock being set
const num = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pad = (n) => String(n).padStart(2, '0');
const when = (ms) => { const d = new Date(ms); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const pop = (x) => { x = clamp01(x); return x < 0.6 ? 1.15 * easeOut(x / 0.6) : 1.15 - 0.15 * (x - 0.6) / 0.4; };

mgu.run({
    async start(ctx) {
        const { ui, settings, log, display } = ctx;
        const rnd = engine.secure;
        const bank = new Bank(path.join(ctx.dataDir, 'slots.json'), JACKPOTS, BETS, log);
        const parked = require('./kit/parked').watch(ctx, log);
        // the games stop while the car drives, unless the "Play only while parked" setting is turned off
        const carMoving = () => settings.get('parkedOnly') !== false && parked.moving();

        const sound = new Sound({ signals: ctx.signals, settings, log, dataDir: ctx.dataDir, onTrouble: () => say('No sound from the car: try the other one in Settings, Sound', '#ff8a7a') });
        let shown = true, heard = null;

        let page = 0, round = null, auto = 0, over = null, note = null, wasMoving = false;
        // each game's screen as it was left: its grid, and the last round's wins (shown in turn until the next spin)
        const tables = GAMES.map((g) => ({ grid: engine.draw(g, engine.seeded(7 + g.name.length)), wins: [], coins: null, at: 0, win: 0 }));
        const game = () => (page >= 1 && page <= GAMES.length ? GAMES[page - 1] : null);
        const say = (text, color) => { note = { text, color: color || GOLD, till: steady() + 3500 }; };

        /* ---------- the controller: on the button one wants next, once it is in use ---------- */
        const focus = (key) => { if (display && display.focusKey && display._focus) display._focus({ k: 'tgt:' + key }); };

        /* ---------- what is heard ---------- */
        /** the round goes on or was hurried: its sounds from here on */
        function hear() {
            const m = round && !round.done ? mark(round) : null;
            if (m === heard) return;
            heard = m;
            if (m) sound.play(score(round));
        }

        /* ---------- playing ---------- */
        /** the round shown is over: its screen stays, the next automatic spin follows */
        function settle(t) {
            const T = tables[round.at], s = round.last();
            T.grid = s.shown; T.wins = s.wins; T.coins = s.coins || null; T.win = round.res.win; T.at = t; T.gambled = 0;
            T.holdEnd = round.steps.some((x) => x.type === 'hold') ? round.steps[round.steps.length - 1] : null;
            if (T.holdEnd) { T.wins = []; const all = T.holdEnd.start.slice(); T.holdEnd.rounds.forEach((r) => r.fresh.forEach((x) => all.push(x))); T.held = all; }
            if (round.jackpot || round.res.steps.length > 1) { if (auto && round.jackpot) auto = 0; focus('spin'); }
            round = null;
        }
        /** leave whatever runs: it is paid already, only not watched to the end */
        function stopAll() {
            auto = 0; over = null; heard = null;
            if (round) { round.finish(steady()); settle(steady()); }
            sound.hush();
        }
        function spinNow() {
            const g = game(), t = steady(), at = page - 1, T = tables[at];
            if (!g || round || carMoving()) return;
            over = null;
            if (!bank.take(bank.bet)) {
                auto = 0;
                say(bank.canRefill() ? 'Out of credits: take the free ones' : 'Not enough credits: lower the bet', '#ff8a7a');
                return;
            }
            const res = engine.play(g, bank.bet, rnd);
            bank.pay(res.win);
            const j = engine.jackpot(JACKPOTS, bank.bet, rnd);
            const jackpot = j < 0 ? null : { i: j, win: bank.payJackpot(j), cards: engine.cards(j, JACKPOTS.length, rnd) };
            if (res.steps.length > 1) bank.stats.features++;
            const now = Date.now();
            if (res.win >= bank.bet * 5) bank.note({ at: now, game: g.id, bet: bank.bet, win: res.win });
            if (jackpot) bank.note({ at: now, game: g.id, bet: bank.bet, win: jackpot.win, jackpot: JACKPOTS[j].id });
            if (jackpot || res.win >= bank.bet * 15) bank.save();
            round = new Round({ game: g, at, res, jackpot, prev: T.holdEnd ? engine.draw(g, Math.random) : T.grid, quick: settings.get('speed') === 'quick', auto: auto > 0 }, t);
            heard = null; hear();
            T.holdEnd = null;
        }
        function pressSpin() {
            over = null;
            if (auto) { auto = 0; return render(); }
            if (round && !round.onlyWins(steady())) round.press(steady());
            else if (bank.canRefill() && bank.credits < BETS[0]) refill();
            else { if (round) { round.finish(steady()); settle(steady()); } spinNow(); }
            return render();
        }
        function bet(d) {
            const i = BETS.indexOf(bank.bet) + d;
            if (round || auto || i < 0 || i >= BETS.length) return null;
            bank.bet = BETS[i]; bank.dirty = true;
            return render();
        }
        function refill() { const n = bank.refill(); if (n) { say(num(n) + ' free credits', GO); sound.one('win2'); } return render(); }
        function bonus() { const n = bank.bonus(Date.now(), rnd); if (n) { say('Daily bonus: ' + num(n) + ' credits', GO); sound.one('win3'); } return render(); }
        function startAuto(n) { auto = n; over = null; focus('spin'); spinNow(); if (auto) auto--; return render(); }
        function openOver(kind, key) { over = { kind, at: steady() }; focus(key); return render(); }
        function closeOver() { over = null; focus('spin'); return render(); }
        const canGamble = (T) => settings.get('gamble') !== false && !round && !auto && T.win > 0 && (T.gambled || 0) < GAMBLES && bank.credits >= T.win;
        function openGamble() { const T = tables[page - 1]; if (!canGamble(T)) return null; return openOver('gamble', 'red'); }
        function gamble(red) {
            const T = tables[page - 1];
            if (!over || over.kind !== 'gamble' || !canGamble(T) || (over.shownAt && steady() - over.shownAt < 900)) return null;
            const card = rnd() < 0.5, ok = card === red, stake = T.win;
            bank.credits -= stake;
            bank.stats.won -= stake;
            if (ok) bank.pay(stake * 2);
            bank.dirty = true;
            T.win = ok ? stake * 2 : 0; T.gambled = (T.gambled || 0) + 1;
            over.card = card; over.ok = ok; over.shownAt = steady();
            sound.one('flip'); sound.one(ok ? 'win2' : 'lose');
            if (!ok || T.gambled >= GAMBLES) over.closeAt = steady() + 1800;
            return render();
        }
        function goTo(i, byKnob) {
            if (i !== page) { stopAll(); page = i; over = null; if (game()) sound.one('hello'); }
            if (byKnob !== false && game()) focus('spin');
            return render();
        }

        /* ---------- drawing: parts ---------- */
        let gpu = false, bottom = H;
        const image = (cv, name, x, y, w, h, r) => cv.picture(pic(name), x, y, w, h, r || 0);
        const coinText = (cv, x, y, s, v) => { const z = s * (v >= 10 ? 0.36 : 0.42); cv.text(v + 'x', x, y + z * 0.32, z, '#4a2600', { align: 'center', font: 'bold' }); };
        function backdrop(cv, t, name) {
            // (the software path scales pictures in JavaScript: a plain ground there)
            if (gpu) { image(cv, 'bg_' + name, -80, 20, W + 160, bottom + 30); cv.fillRect(-80, 20, W + 160, bottom + 30, '#00000059'); }
        }
        function box(cv, x, y, w, h, edge) {
            cv.roundRect(x, y, w, h, 12, '#070a11d0');
            cv.strokeRoundRect(x, y, w, h, 12, 2, edge || '#ffffff2e');
        }
        /** the four jackpots in a row */
        function meters(cv, y, h, big) {
            const t = steady(), w = 376;
            JACKPOTS.forEach((j, i) => {
                const k = JACKPOTS.length - 1 - i, x = 24 + k * (w + 16), v = G.smooth('jp' + i, round && round.jackpot && round.jackpot.i === i ? round.jackpot.win : bank.jackpots[i], 6);     // (won, but not shown yet)
                const beat = 0.5 + 0.5 * Math.sin(t / 700 + i * 1.3);
                cv.roundRect(x, y, w, h, 10, '#05070cd8');
                cv.rampRect(x, y, w, h, 10, [withAlpha(j.color, 0.42), withAlpha(j.color, 0.08), withAlpha(j.color, 0.3)]);
                cv.strokeRoundRect(x, y, w, h, 10, 2, withAlpha(j.color, 0.55 + 0.45 * beat));
                if (big) {
                    image(cv, j.gem, x + 14, y + (h - 72) / 2, 72, 72);
                    cv.text(j.name, x + 100, y + 38, 26, j.color, { font: 'bold' });
                    cv.text(num(v), x + 100, y + h - 22, 44, '#ffffff', { font: 'bold' });
                } else {
                    image(cv, j.gem, x + 8, y + (h - 38) / 2, 38, 38);
                    cv.text(j.name, x + 54, y + h / 2 + 8, 22, j.color, { font: 'bold' });
                    cv.text(num(v), x + w - 14, y + h / 2 + 10, 29, '#ffffff', { font: 'bold', align: 'right' });
                }
            });
        }
        /** sparks of gold falling, from t0 on */
        function sparks(cv, t0, n) {
            const t = (steady() - t0) / 1000;
            for (let i = 0; i < n; i++) {
                const p = (t * (0.28 + (i % 7) * 0.05) + i * 0.137) % 1, x = ((i * 397) % 1600) + Math.sin(t * 2 + i) * 30, s = 18 + (i % 5) * 7;
                const sq = Math.abs(Math.cos(t * 4 + i));                // turning
                cv.alpha(p > 0.85 ? (1 - p) / 0.15 : 1);
                image(cv, 'coin', x - s * sq / 2, 30 + p * (bottom + 10), Math.max(3, s * sq), s);
            }
            cv.alpha(1);
        }

        /* ---------- drawing: the reels ---------- */
        /** where they are: cells of w x h from x, y */
        function area(g) { const w = g.cols === 5 ? 188 : 250, y = 110, h = Math.floor((bottom - 50 - y) / 3); return { x: 800 - w * g.cols / 2, y, w, h, W: w * g.cols, H: h * 3 }; }
        function symbol(cv, A, name, c, y, k, coin) {
            const s = (A.h - 6) * (k || 1), cx = A.x + (c + 0.5) * A.w, cy = A.y + y + A.h / 2;
            image(cv, name, cx - s / 2, cy - s / 2, s, s);
            if (coin) coinText(cv, cx, cy, s, coin);
        }
        const hash = (a, b, c) => { let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
        function frameReels(cv, g, A, hot) {
            cv.roundRect(A.x - 10, A.y - 8, A.W + 20, A.H + 16, 14, '#04060af0');
            for (let c = 0; c < g.cols; c++) cv.fillRect(A.x + c * A.w + 2, A.y, A.w - 4, A.H, '#28303f').gradientRect(A.x + c * A.w + 2, A.y, A.w - 4, A.H, [[0, '#0b0f18'], [0.5, '#28303f'], [1, '#0b0f18']]);     // (the ground: no seam in the middle)
            cv.strokeRoundRect(A.x - 10, A.y - 8, A.W + 20, A.H + 16, 14, 4, hot ? GOLD : g.color);
        }
        /** turning reel c: a tape of symbols that ends on the grid */
        function turning(cv, g, A, R, c, t) {
            const strip = engine.stripsOf(g)[c], from = R.age(t), len = R.stops[c] - R.t0, u = clamp01(from / len), n = 6 + Math.round(len / 62);
            const s = n * (1 - Math.pow(1 - u, 1.7)), prev = R.grid, next = R.step.grid;
            const seedN = hash(Math.round(R.t0), c, 1);
            for (let row = -1; row < 4; row++) {
                const i = Math.floor(row - s) + (Number.isInteger(s) ? 0 : 1), y = (i + s) * A.h;
                if (y <= -A.h || y >= A.H) continue;
                const name = i >= 0 && i < 3 ? prev[c][i] : i >= -n && i < -n + 3 ? next[c][i + n] : strip[(seedN + i + 100000) % strip.length];
                symbol(cv, A, name, c, y);
            }
        }
        function still(cv, A, grid, c, coins, dim) {
            for (let r = 0; r < 3; r++) {
                const coin = coins && coins.find((q) => q.c === c && q.r === r);
                if (dim && !dim[c + ',' + r]) cv.alpha(0.35);
                symbol(cv, A, grid[c][r], c, r * A.h, 1, coin && coin.v);
                cv.alpha(1);
            }
        }
        /** a win: its cells lit, its line drawn */
        function drawWin(cv, g, A, grid, w, t) {
            const col = w.line < 0 ? GOLD : LINE_COLORS[w.line % LINE_COLORS.length], beat = 1 + 0.07 * Math.sin(t / 110);
            if (w.line >= 0) {
                const pts = g.lines[w.line].map((r, c) => [A.x + (c + 0.5) * A.w, A.y + (r + 0.5) * A.h]);
                cv.polyline(pts, 10, '#000000a0'); cv.polyline(pts, 5, col);
            }
            w.cells.forEach((q) => {
                const x = A.x + q[0] * A.w + 5, y = A.y + q[1] * A.h + 3;
                cv.roundRect(x, y, A.w - 10, A.h - 6, 10, withAlpha(col, 0.3));
                cv.strokeRoundRect(x, y, A.w - 10, A.h - 6, 10, 4, col);
                symbol(cv, A, w.fill ? w.sym : grid[q[0]][q[1]], q[0], q[1] * A.h, beat);
            });
        }
        const lit = (wins) => { const o = {}; wins.forEach((w) => w.cells.forEach((q) => { o[q[0] + ',' + q[1]] = 1; })); return o; };

        function drawHold(cv, g, A, R, t) {
            const h = R.held(t);
            for (let c = 0; c < g.cols; c++) for (let r = 0; r < 3; r++) {
                const q = h.coins.find((x) => x.c === c && x.r === r), x = A.x + c * A.w, y = A.y + r * A.h;
                cv.strokeRoundRect(x + 6, y + 4, A.w - 12, A.h - 8, 10, 2, '#ffffff30');
                if (q) {
                    const k = q.at ? pop((t - q.at) / 350) : 1;
                    cv.roundRect(x + 6, y + 4, A.w - 12, A.h - 8, 10, '#ffd75a38');
                    symbol(cv, A, 'coin', c, r * A.h, k, k > 0.5 && q.v);
                } else if (h.spinning) {
                    const f = ((t / 260 + c * 0.37 + r * 0.61) % 1);
                    cv.clip(x + 6, y + 4, A.w - 12, A.h - 8).alpha(0.4);
                    symbol(cv, A, 'coin', c, (r + f - 0.5) * A.h, 0.8);
                    cv.alpha(1).noclip();
                }
            }
            return h;
        }

        function drawReels(cv, t, g, T) {
            const A = area(g), R = round;
            frameReels(cv, g, A, R && (R.step && (R.step.free || R.phase === 'hold')));
            if (R && R.phase === 'hold') { const h = drawHold(cv, g, A, R, t); return h.over ? (R.step.full ? 'All nine coins: doubled!  ' : '') + num(R.step.win) + ' credits' : 'Respins left: ' + h.left + '    Coins: ' + h.sum + 'x the bet'; }
            if (!R || R.phase !== 'spin') {
                const grid = R ? R.grid : T.grid;
                if (!R && T.holdEnd) {
                    for (let c = 0; c < g.cols; c++) for (let r = 0; r < 3; r++) { const q = T.held.find((x) => x.c === c && x.r === r); if (q) symbol(cv, A, 'coin', c, r * A.h, 1, q.v); }
                    return null;
                }
                const wins = R ? [] : T.wins, w = wins.length && wins[Math.floor((t - T.at) / 1400) % wins.length];
                for (let c = 0; c < g.cols; c++) still(cv, A, grid, c, R ? null : T.coins, w && lit([w]));
                if (w) { drawWin(cv, g, A, grid, w, t); return (w.line < 0 ? '' : 'Line ' + (w.line + 1) + ':  ') + w.n + ' of a kind pays ' + num(w.pay); }
                return null;
            }
            const s = R.step, changed = t >= R.changeAt, winning = s.win && t >= R.winAt, grid = changed ? s.shown : s.grid;
            cv.clip(A.x, A.y, A.W, A.H);
            for (let c = 0; c < g.cols; c++) {
                if (t < R.stops[c]) {
                    if (R.tease[c] && t > R.stops[c - 1]) cv.roundRect(A.x + c * A.w + 2, A.y, A.w - 4, A.H, 8, withAlpha(GOLD, 0.18 + 0.14 * Math.sin(t / 70)));
                    turning(cv, g, A, R, c, t);
                } else {
                    const since = t - R.stops[c], drop = since < 180 ? Math.sin(since / 180 * Math.PI) * 10 : 0;          // it settles
                    if (winning) still(cv, A, grid, c, s.coins, lit(s.wins));
                    else for (let r = 0; r < 3; r++) { const q = s.coins && s.coins.find((x) => x.c === c && x.r === r); symbol(cv, A, grid[c][r], c, r * A.h + drop, 1, q && q.v); }
                }
            }
            cv.noclip();
            const grow = s.spread.concat(s.fill ? s.fill.cols : []);
            if (changed && !winning) grow.forEach((c) => {
                const f = clamp01((t - R.changeAt) / 450);
                cv.roundRect(A.x + c * A.w + 2, A.y, A.w - 4, A.H, 8, withAlpha(s.fill ? GOLD : g.color, 0.5 * (1 - f)));
                if (s.fill) for (let r = 0; r < 3; r++) symbol(cv, A, s.fill.sym, c, r * A.h, pop(f));
            });
            if (winning) s.wins.forEach((w) => drawWin(cv, g, A, grid, w, t));
            if (s.free) return 'Free spin ' + s.free.k + ' of ' + s.free.n + (s.mult > 1 || g.free.climb ? '    Wins x' + s.mult : '');
            return null;
        }

        /* ---------- drawing: over the reels ---------- */
        function title(cv, text, y, size, color) {
            cv.text(text, 803, y + 4, size, '#000000c0', { align: 'center', font: 'bold' });
            cv.text(text, 800, y, size, color || GOLD, { align: 'center', font: 'bold' });
        }
        function shade(cv, a) { cv.fillRect(-80, 20, W + 160, bottom + 30, withAlpha('#03050a', a)); }
        function rays(cv, y, t) { const s = 760 + 60 * Math.sin(t / 400); cv.alpha(0.55); image(cv, 'rays', 800 - s / 2, y - s / 2, s, s); cv.alpha(1); }

        function drawPhase(cv, g, R, t) {
            const s = R.step, f = R.age(t) / 350, mid = 40 + bottom / 2;
            if (R.phase === 'free') {
                shade(cv, 0.72); rays(cv, mid, t);
                title(cv, s.n + ' FREE SPINS', mid - 60, 84 * pop(f));
                if (s.special) {
                    const z = 150 * pop(f);
                    title(cv, 'This one fills its reels', mid + 4, 32, '#ffffff');
                    image(cv, s.special, 800 - z / 2, mid + 95 - z / 2, z, z);
                } else title(cv, s.climb ? 'Each win raises the multiplier, up to x' + s.climb : 'Every win x' + s.mult, mid + 30, 46, '#ffffff');
            } else if (R.phase === 'more') { shade(cv, 0.6); title(cv, '+' + s.n + ' FREE SPINS', mid + 20, 90 * pop(f)); } else if (R.phase === 'freeEnd') {
                shade(cv, 0.72); rays(cv, mid, t);
                title(cv, 'Free spins won', mid - 50, 42, '#ffffff');
                title(cv, num(s.win * clamp01(R.age(t) / 1100)), mid + 60, 110);
            } else if (R.phase === 'hold' && R.age(t) < R.lockMs) { shade(cv, 0.5); title(cv, 'COINS LOCKED', mid - 10, 84 * pop(f)); title(cv, '3 respins', mid + 50, 40, '#ffffff'); } else if (R.phase === 'big') {
                const x = R.res.win / R.res.bet;
                shade(cv, 0.72); rays(cv, mid, t); sparks(cv, R.t0, 46);
                title(cv, x >= 100 ? 'EPIC WIN' : x >= 40 ? 'MEGA WIN' : 'BIG WIN', mid - 40, 100 * pop(f), x >= 100 ? '#ff8ad1' : x >= 40 ? '#5effe0' : GOLD);
                title(cv, num(R.res.win * clamp01(R.age(t) / 2400)), mid + 80, 110, '#ffffff');
            } else if (R.phase === 'jackpot') drawJackpot(cv, R, t);
        }
        /** the jackpot's cards: turned up until three are alike */
        function drawJackpot(cv, R, t) {
            const J = R.jackpot, all = R.flipped.length >= J.cards.length, j = JACKPOTS[J.i], w = 150, h = Math.floor((bottom - 190) / 2), x0 = 800 - (6 * w + 5 * 18) / 2, y0 = 160;
            shade(cv, 0.86);
            if (all && t - R.flipAt > 700) {
                rays(cv, 40 + bottom / 2, t); sparks(cv, R.flipAt, 60);
                const mid = 40 + bottom / 2, z = 130;
                image(cv, j.gem, 800 - z / 2, mid - 210, z, z);
                title(cv, j.name + ' JACKPOT', mid - 10, 84 * pop((t - R.flipAt - 700) / 350), j.color);
                title(cv, num(J.win * clamp01((t - R.flipAt - 700) / 1800)), mid + 100, 110, '#ffffff');
                return;
            }
            title(cv, 'JACKPOT!  Turn cards until three are alike', 88, 38);
            JACKPOTS.forEach((q, i) => {
                const n = J.cards.slice(0, R.flipped.length).filter((c) => c === i).length, x = 800 + (i - 1.5) * 250;
                cv.text(q.name, x - 66, 138, 24, q.color, { font: 'bold', align: 'center' });
                for (let k = 0; k < 3; k++) { if (k < n) image(cv, q.gem, x + k * 32 - 14, 114, 30, 30); else cv.circle(x + 1 + k * 32, 129, 8, '#ffffff30'); }
            });
            for (let i = 0; i < 12; i++) {
                const x = x0 + (i % 6) * (w + 18), y = y0 + Math.floor(i / 6) * (h + 14), v = R.card(i);
                const turn = v !== null && R.flipped[R.flipped.length - 1] === i ? Math.abs(Math.cos(clamp01((t - R.flipAt) / 260) * Math.PI)) : 1, cw = Math.max(4, w * turn);
                const face = v !== null && (turn === 1 || t - R.flipAt > 130), cx = x + w / 2;
                if (face) {
                    const z = Math.min(w, h) * 0.78;
                    cv.roundRect(cx - cw / 2, y, cw, h, 12, '#f2f5fa');
                    cv.strokeRoundRect(cx - cw / 2, y, cw, h, 12, 5, JACKPOTS[v].color);
                    image(cv, JACKPOTS[v].gem, cx - z * turn / 2, y + (h - z) / 2, Math.max(2, z * turn), z);
                } else {
                    cv.card(cx - cw / 2, y, cw, h, 12, [[0, '#a8101c'], [1, '#4a040a']]);
                    cv.strokeRoundRect(cx - cw / 2, y, cw, h, 12, 4, GOLD);
                    if (turn > 0.5) { cv.strokeRoundRect(cx - cw / 2 + 12, y + 12, cw - 24, h - 24, 8, 2, withAlpha(GOLD, 0.5)); image(cv, 'star', cx - 34, y + h / 2 - 34, 68, 68); }
                    if (cv.own && v === null && !all) cv.target(x, y, w, h, () => { if (round) round.flip(i, steady()); return render(); }, 'card' + i, 12);
                }
            }
        }

        function drawAuto(cv, t) {
            box(cv, 470, 170, 660, 260, GOLD);
            cv.text('Automatic spins', 800, 226, 38, '#ffffff', { align: 'center', font: 'bold' });
            cv.text('They stop at a jackpot, or when you press Stop', 800, 264, 24, t.dim, { align: 'center' });
            AUTO.forEach((n, i) => G.button(cv, t, 500 + i * 153, 290, 141, 64, String(n), () => startAuto(n), { key: 'auto' + n }));
            G.button(cv, t, 690, 368, 220, 48, 'Close', closeOver, { key: 'close' });
        }
        function drawGamble(cv, t, T, now) {
            const y = 118, h = bottom - 50 - y, done = over.closeAt, showing = over.shownAt && (done || now - over.shownAt < 1100);
            box(cv, 400, y, 800, h, GOLD);
            const win = showing && !over.ok ? 'Lost' : num(T.win), cw = 180, ch = h - 130, cx = 800, cy = y + 74;
            cv.text(showing && !over.ok ? 'No luck this time' : 'Red or black?', 800, y + 48, 36, '#ffffff', { align: 'center', font: 'bold' });
            const f = over.shownAt ? clamp01((now - over.shownAt) / 280) : 1, sw = Math.max(4, cw * (showing ? Math.abs(Math.cos(f * Math.PI)) : 1));
            if (showing && f > 0.5) {
                cv.roundRect(cx - sw / 2, cy, sw, ch, 14, '#f2f5fa');
                const z = 130 * sw / cw; image(cv, over.card ? 'heart' : 'spade', cx - z / 2, cy + ch / 2 - 65, z, 130);
                cv.strokeRoundRect(cx - sw / 2, cy, sw, ch, 14, 5, over.ok ? GO : RED);
            } else {
                cv.card(cx - sw / 2, cy, sw, ch, 14, [[0, '#1a3c86'], [1, '#081638']]); cv.strokeRoundRect(cx - sw / 2, cy, sw, ch, 14, 4, GOLD);
                if (sw > 100) image(cv, 'star', cx - 45, cy + ch / 2 - 45, 90, 90);
            }
            const can = canGamble(T) && !showing;
            G.button(cv, t, 424, cy, 250, 110, 'Red', can ? () => gamble(true) : null, { key: 'red', color: '#ff4a55', primary: true, busy: !can });
            G.button(cv, t, 926, cy, 250, 110, 'Black', can ? () => gamble(false) : null, { key: 'black', color: '#aab4c2', primary: true, busy: !can });
            cv.text('Win now', 549, cy + 156, 24, t.dim, { align: 'center' }); cv.text(win, 549, cy + 200, 40, GOLD, { align: 'center', font: 'bold' });
            cv.text('If right', 1051, cy + 156, 24, t.dim, { align: 'center' }); cv.text(can ? num(T.win * 2) : '-', 1051, cy + 200, 40, GO, { align: 'center', font: 'bold' });
            if (!done) G.button(cv, t, 690, y + h - 50, 220, 42, T.gambled ? 'Take the win' : 'Close', closeOver, { key: 'close' });
        }
        function drawPays(cv, t, g) {
            const y = 108, h = bottom - y - 4, names = Object.keys(g.pays), three = g.cols === 3, per = bank.bet / g.lines.length;
            box(cv, 24, y, 1552, h, g.color);
            cv.text('What it pays at a bet of ' + num(bank.bet), 48, y + 38, 30, '#ffffff', { font: 'bold' });
            G.button(cv, t, 1380, y + 10, 176, 44, 'Close', closeOver, { key: 'close', primary: true });
            const list = names.concat(g.scatter && names.indexOf(g.scatter) < 0 ? [g.scatter] : []), cols = 5, cw = 304, rh = Math.floor((h - 58 - 62) / 2);
            list.forEach((n, i) => {
                const x = 44 + (i % cols) * cw, yy = y + 58 + Math.floor(i / cols) * rh, z = Math.min(104, rh - 14), p = g.pays[n];
                image(cv, n, x, yy + (rh - z) / 2, z, z);
                const rows = p ? p.map((v, k) => [k + 2, v * per]).filter((r) => r[1]).reverse() : Object.keys(g.scatterPays).map((k) => [k, g.scatterPays[k] * bank.bet]).reverse();
                const lh = Math.min(30, (rh - 8) / Math.max(1, rows.length)), top = yy + rh / 2 - rows.length * lh / 2;
                rows.forEach((r, k) => { cv.text(r[0] + '', x + z + 14, top + (k + 0.76) * lh, lh * 0.85, t.dim, { font: 'bold' }); cv.text(num(r[1]), x + z + 40, top + (k + 0.76) * lh, lh * 0.85, '#ffffff', { font: 'bold' }); });
            });
            if (three) { const x = 44 + 2 * cw + 30, yy = y + 58 + rh; image(cv, 'coin', x, yy + (rh - 100) / 2, 100, 100); coinText(cv, x + 50, yy + rh / 2, 100, 5); cv.text('Coins pay 1x to 25x the bet, once three', x + 122, yy + rh / 2 - 6, 26, '#ffffff'); cv.text('or more of them lock.', x + 122, yy + rh / 2 + 26, 26, '#ffffff'); }
            cv.text(g.about, 48, y + h - 34, 23, '#ffffff');
            cv.text(g.lines.length + ' lines, from the left. Any spin can win a jackpot: the higher the bet, the likelier.', 48, y + h - 9, 21, t.dim);
        }

        /* ---------- drawing: pages ---------- */
        function drawGame(cv, t, g) {
            const now = steady(), T = tables[page - 1], R = round, live = !over && !(R && R.phase === 'jackpot');
            backdrop(cv, t, g.id);
            meters(cv, 46, 50, false);
            const pays = over && over.kind === 'pays', paying = R && !R.done;
            if (pays) { drawPays(cv, t, g); return; }
            const text = drawReels(cv, now, g, T), A = area(g), left = A.x - 34, rx = A.x + A.W + 34, rw = 1576 - rx, lw = left - 24, y0 = 104, h0 = bottom - 6 - y0;
            const on = (fn) => (live ? fn : null);

            // left: the credits, the bet, the win
            box(cv, 24, y0, lw, h0);
            if (gpu) { const w = lw * (g.name.length > 12 ? 1.04 : 1.2); image(cv, 'logo_' + g.id, 24 + (lw - w) / 2, y0 + 28 - w * 0.075, w, w * 0.15); } else cv.text(g.name, 44, y0 + 42, 32, g.color, { font: 'bold' });
            const cx = 24 + lw / 2, mid = { align: 'center', font: 'bold' }, step = (h0 - 70) / 3;
            const shownCredits = bank.credits - (paying ? R.total : 0);
            cv.text('Credits', cx, y0 + 82, 22, t.dim, mid);
            cv.text(num(shownCredits), cx, y0 + 122, Math.min(42, lw / (num(shownCredits).length * 0.56)), '#ffffff', mid);
            const by = y0 + 70 + step;
            cv.text('Bet', cx, by + 18, 22, t.dim, mid);
            cv.text(num(bank.bet), cx, by + 62, 42, '#ffffff', mid);
            const fixed = !live || paying || auto > 0, bi = BETS.indexOf(bank.bet);
            const wy = y0 + 70 + 2 * step, win = paying ? R.shownWin(now) : T.win;
            cv.text('Win', cx, wy + 18, 22, t.dim, mid);
            cv.text(num(win), cx, wy + 66, Math.min(48, lw / (num(win).length * 0.56)), win ? GOLD : t.dim, mid);

            // right: spin (first: the controller's first button), automatic, red or black, what it pays
            box(cv, rx, y0, rw, h0);
            const bx = rx + 14, bw = rw - 28, bh = 54, gap = 10, sh = h0 - 28 - 3 * (bh + gap);
            const out = !paying && bank.credits < BETS[0], label = auto ? 'Stop (' + auto + ')' : paying && !R.onlyWins(now) ? (R.phase === 'spin' && now < R.landed ? 'Stop' : 'Skip') : out ? 'Free credits' : 'Spin';
            const S = auto ? '#ff8a3c' : GO;
            cv.card(bx, y0 + 14, bw, sh, 18, [[0, withAlpha(S, live ? 0.95 : 0.4)], [1, withAlpha(S, live ? 0.3 : 0.12)]]);
            cv.strokeRoundRect(bx, y0 + 14, bw, sh, 18, 3, withAlpha('#ffffff', live && !paying && !auto ? 0.6 + 0.4 * Math.sin(now / 350) : 0.35));
            cv.text(label.toUpperCase(), bx + bw / 2, y0 + 14 + sh / 2 + 18, Math.min(56, bw / (label.length * 0.62)), '#ffffff', mid);
            if (cv.own && live) cv.target(bx, y0 + 14, bw, sh, pressSpin, 'spin', 18);
            const rowY = (i) => y0 + 14 + sh + gap + i * (bh + gap);
            G.button(cv, t, bx, rowY(0), bw, bh, 'Auto', on(() => openOver('auto', 'auto25')), { key: 'auto', busy: fixed || out });
            const gm = live && canGamble(T);
            G.button(cv, t, bx, rowY(1), bw, bh, 'Red or black', gm ? openGamble : null, { key: 'gamble', busy: !gm, color: gm ? '#ff6a70' : null });
            G.button(cv, t, bx, rowY(2), bw, bh, 'What it pays', on(() => openOver('pays', 'close')), { key: 'pays', busy: fixed });
            G.button(cv, t, 38, by + 22, 56, 50, '-', on(() => bet(-1)), { key: 'less', busy: fixed || bi <= 0 });
            G.button(cv, t, 24 + lw - 70, by + 22, 56, 50, '+', on(() => bet(1)), { key: 'more', busy: fixed || bi >= BETS.length - 1 });
            if (live && !paying && bank.canRefill() && !out) G.button(cv, t, 38, y0 + 134, lw - 28, 34, 'Free credits', refill, { key: 'refill', color: GO });

            // under the reels: what just happened
            const info = note ? note.text : text || (paying ? null : T.at ? (T.win ? 'Won ' + num(T.win) + ' credits' : 'Good luck') : g.lines.length + ' lines. Good luck!');
            if (info) cv.text(info, 800, bottom - 10, 28, note ? note.color : '#ffffff', mid);

            if (R) drawPhase(cv, g, R, now);
            if (over && over.kind === 'auto') { shade(cv, 0.6); drawAuto(cv, t); }
            if (over && over.kind === 'gamble') { shade(cv, 0.6); drawGamble(cv, t, T, now); }
        }

        function drawLobby(cv, t) {
            backdrop(cv, t, 'diamonds');
            meters(cv, 48, 112, true);
            const y = 172, h = bottom - 86 - y, gap = 16, w = Math.floor((1552 - gap * (GAMES.length - 1)) / GAMES.length), faces = { sevens: ['seven', 'wild'], autobahn: ['car', 'awild'], pyramid: ['pharaoh', 'book'], diamonds: ['diamond', 'coin'], idols: ['aya', 'rin'] }, now = steady();
            GAMES.forEach((g, i) => {
                const x = 24 + i * (w + gap), f = faces[g.id], z = Math.min(150, h - 96), k = 1 + 0.03 * Math.sin(now / 600 + i * 1.7);
                cv.roundRect(x, y, w, h, 14, '#0a0e16');
                if (gpu) { image(cv, 'bg_' + g.id, x, y, w, h, 14); image(cv, f[1], x + w - z * 0.8 - 14, y + 34, z * 0.8, z * 0.8); image(cv, f[0], x + 12, y + 10 - z * (k - 1) / 2, z * k, z * k); image(cv, 'logo_' + g.id, x + 4, y + h - 80, w - 8, (w - 8) * 0.15); } else { image(cv, f[0], x + (w - z) / 2, y + 10, z, z); cv.text(g.name, x + w / 2, y + h - 46, 32, g.color, { font: 'bold', align: 'center' }); }
                const what = g.hold ? 'Coins and respins' : g.free ? (g.free.special ? 'Free spins, filling reels' : g.free.climb ? 'Encore: wins up to x' + g.free.climb : 'Free spins, wins x' + g.free.mult) : 'Classic fruits, wild reels';
                cv.text(what, x + w / 2, y + h - 12, 22, '#ffffff', { align: 'center', font: 'bold' });
                cv.strokeRoundRect(x, y, w, h, 14, 3, g.color);
                if (cv.own) cv.target(x, y, w, h, () => goTo(i + 1), 'game' + g.id, 14);
            });
            const by = bottom - 74, wait = bank.bonusIn(Date.now());
            box(cv, 24, by, 1552, 68);
            cv.text('Credits', 48, by + 44, 26, t.dim, { font: 'bold' });
            cv.text(num(bank.credits), 156, by + 47, 38, '#ffffff', { font: 'bold' });
            cv.text(note ? note.text : 'Play money: nothing to buy, nothing paid out', 800, by + 43, 24, note ? note.color : t.dim, { align: 'center', font: note ? 'bold' : 'label' });
            if (bank.canRefill()) G.button(cv, t, 1086, by + 9, 210, 50, 'Free credits', refill, { key: 'refill', primary: true, color: GO });
            G.button(cv, t, 1316, by + 9, 244, 50, wait ? 'Bonus in ' + Math.floor(wait / 3600000) + ':' + pad(Math.floor(wait / 60000) % 60) : 'Daily bonus', bonus, { key: 'bonus', primary: !wait, busy: !!wait, color: wait ? null : GOLD });
        }

        const nameOf = (id) => { const g = GAMES.find((x) => x.id === id); return g ? g.name : id; };
        function drawWins(cv, t) {
            const s = bank.stats, best = bank.wins.filter((w) => !w.jackpot).slice(0, 7), jp = bank.wins.filter((w) => w.jackpot).slice(0, 5);
            G.panel(cv, t, 24, 44, 760, 476, 'Best wins');
            best.forEach((w, i) => {
                const y = 142 + i * 50;
                cv.text(nameOf(w.game), 48, y, 26, t.text, { font: 'bold' });
                cv.text((w.win / w.bet).toFixed(0) + 'x', 450, y, 24, t.dim, { align: 'right' });
                cv.text(num(w.win), 610, y, 28, GOLD, { align: 'right', font: 'bold' });
                cv.text(when(w.at), 760, y, 22, t.dim, { align: 'right' });
            });
            if (!best.length) cv.text('None yet: wins of 5 times the bet and more', 48, 150, 26, t.dim);
            G.panel(cv, t, 808, 44, 768, 300, 'Jackpots won');
            jp.forEach((w, i) => {
                const y = 142 + i * 42, j = JACKPOTS.find((x) => x.id === w.jackpot) || JACKPOTS[0];
                image(cv, j.gem, 832, y - 27, 34, 34);
                cv.text(j.name, 880, y, 26, j.color, { font: 'bold' });
                cv.text(nameOf(w.game), 1010, y, 24, t.dim);
                cv.text(num(w.win), 1400, y, 28, GOLD, { align: 'right', font: 'bold' });
                cv.text(when(w.at), 1552, y, 22, t.dim, { align: 'right' });
            });
            if (!jp.length) cv.text('None yet: any spin can win one', 832, 150, 26, t.dim);
            G.panel(cv, t, 808, 360, 768, 160, 'So far');
            [['Spins', num(s.spins)], ['Features', num(s.features)], ['Bet', num(s.bet)], ['Won', num(s.won)]].forEach((x, i) => {
                cv.text(x[0], 832 + i * 186, 446, 22, t.dim, { font: 'bold' });
                cv.text(x[1], 832 + i * 186, 488, Math.min(32, 170 / (x[1].length * 0.56)), t.text, { font: 'bold' });
            });
        }
        function drawMoving(cv, t) {
            G.panel(cv, t, 24, 44, 1552, 468, 'Parked only');
            cv.text('The games wait while the car moves', 800, 270, 46, t.text, { align: 'center', font: 'bold' });
            cv.text('Stop and park to go on. Your credits and wins are kept.', 800, 330, 30, t.dim, { align: 'center' });
        }

        async function render() {
            const t = ctx.theme(), cv = ctx.canvas(W, H).clear(t.bg), now = steady(), moving = carMoving();
            gpu = !!(display && display.active && display.active('MAIN'));
            bottom = H + (cv.extra || 0);
            sound.allow(shown && !moving);
            if (moving !== wasMoving) { wasMoving = moving; if (moving) { stopAll(); bank.save(); } log.info(moving ? 'moving: games off' : 'parked: games on'); }
            if (note && now > note.till) note = null;
            if (over && over.closeAt && now > over.closeAt) { over = null; focus('spin'); }
            if (moving) drawMoving(cv, t);
            else if (page === 0) drawLobby(cv, t);
            else if (page === WINS) drawWins(cv, t);
            else drawGame(cv, t, game());
            G.frame(cv, t, TABS, page, []);
            await ui.image('MAIN_GFX', cv);
        }
        /** time goes on: the round, then the next automatic spin */
        function advance() {
            const t = steady();
            if (round) {
                const was = round.phase;
                round.update(t);
                if (was !== 'jackpot' && round.phase === 'jackpot') focus('card0');
                if (round.done) settle(t);
            } else if (auto && game() && !over && !carMoving()) {
                const T = tables[page - 1];
                if (t - T.at > (T.win ? 700 : 250)) { spinNow(); if (auto) auto--; }
            }
            hear();
            bank.tick();
        }

        ui.onClick('BTN_PAGE', () => goTo((page + 1) % TABS.length, false));
        ui.onClick('BTN_PREV', () => goTo((page + TABS.length - 1) % TABS.length, false));
        // where the page has no buttons of its own (standard layout, no renderer) the bar has the two needed most
        ui.onClick('BTN_SPIN', () => {
            if (!game()) return goTo(1, false);
            if (round && round.phase === 'jackpot') { round.flip(-1, steady()); round.press(steady()); return render(); }
            return bank.canRefill() && !round ? refill() : pressSpin();
        });
        ui.onClick('BTN_BET', () => (game() ? (bank.bet === BETS[BETS.length - 1] ? bet(1 - BETS.length) : bet(1)) : bonus()));
        ['BTN_SPIN', 'BTN_BET'].forEach((b) => ctx.hideButton(b));
        ctx.onTab((i) => goTo(i));
        // a tap beside the buttons: on the reels it spins or stops them, over a win it goes on
        ctx.onTap((x, y) => {
            const g = game();
            if (!g || over || carMoving()) return null;
            const A = area(g);
            if (round) { if (round.phase !== 'jackpot' || round.flipped.length >= round.jackpot.cards.length) round.press(steady()); return render(); }
            return !auto && x >= A.x && x < A.x + A.W && y >= A.y && y < A.y + A.H ? pressSpin() : null;
        });
        ui.onVisible((name, on) => { if (name !== 'MAIN') return; shown = on; if (!on) { stopAll(); sound.allow(false); bank.save(); } });
        process.on('exit', () => { if (bank.dirty) bank.save(); });
        // the full rate while something turns, a few frames a second for a still page (the return: ms with nothing to draw)
        ctx.loop('MAIN', 6, async () => { advance(); await render(); return round || auto || (over && over.shownAt) ? 0 : page && page < WINS && tables[page - 1].win ? 33 : 66; });
        render().then(() => log.info('first frame done')).catch((e) => log.warn('first render: ' + e));
    },
});
