'use strict';
/** test_sound.js - the games' sounds and their times; part of test_slots.js. The way to the speakers: kit/tools/test_sound.js. */
const assert = require('assert');
const cp = require('child_process');
const path = require('path');
const A = path.join(__dirname, '..', 'apps', 'slots'), KIT = path.join(__dirname, '..', 'kit');
const sounds = require(path.join(A, 'sounds')), { mix } = require(path.join(KIT, 'runtime', 'sound'));
const { score, mark } = require(path.join(A, 'score')), { Round } = require(path.join(A, 'round'));
const E = require(path.join(A, 'engine')), { GAMES } = require(path.join(A, 'games'));

module.exports = async (ok) => {
    await ok('sound: every phase of every game has sounds that exist, in order, the reels\' tune ends as they land', () => {
        const seen = {};
        GAMES.forEach((g, gi) => {
            const rnd = E.seeded(5 + gi);
            for (let k = 0; k < 3000; k++) {
                const res = E.play(g, 200, rnd), R = new Round({ game: g, res, jackpot: k % 50 ? null : { i: k % 4, win: 5, cards: E.cards(k % 4, 4, rnd) }, prev: E.draw(g, rnd), quick: k % 2 }, 0);
                let t = 0, m = null;
                for (let i = 0; i < 4000 && !R.done; i++) {
                    if (mark(R) !== m) {
                        m = mark(R); const ev = score(R); seen[R.phase] = 1; assert(ev.length, R.phase);
                        ev.forEach((e) => { assert(sounds()[e.name], e.name); assert(e.at >= R.t0 - 1 && (e.end === undefined || e.end >= e.at - 1), e.name); });
                        if (R.phase === 'spin') { const r = ev.find((e) => /^reels/.test(e.name)); assert(r.end === R.landed && (r.end - r.at) / 1000 < sounds()[r.name].length / 48000, 'tune long enough'); }
                    }
                    if (R.phase === 'jackpot' && R.flipped.length < R.jackpot.cards.length) R.flip(-1, t);
                    t += 200; R.update(t);
                }
            }
        });
        assert.deepStrictEqual(Object.keys(seen).sort(), ['big', 'free', 'freeEnd', 'hold', 'jackpot', 'more', 'spin']);
    });
    await ok('sound: a spin\'s tune is dropped when the next sounds are played, and all of a spin mixes to a WAV', () => {
        const g = GAMES[0], rnd = E.seeded(3), R = new Round({ game: g, res: E.play(g, 200, rnd), jackpot: null, prev: E.draw(g, rnd), quick: false }, 0), ev = score(R);
        assert.deepStrictEqual(ev.filter((e) => e.drop).map((e) => e.name).filter((n) => n !== 'tease'), ['reels_' + g.id]);
        const w = mix(ev, sounds(), 0, 1, 0); assert.strictEqual(w.toString('ascii', 0, 4), 'RIFF'); assert(w.length > 48000 * 4);
    });
    await ok('sound: the kit\'s way to the speakers', () => {
        const r = cp.spawnSync(process.execPath, [path.join(KIT, 'tools', 'test_sound.js')], { encoding: 'utf8' });
        assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    });
};
