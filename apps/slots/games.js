'use strict';
/**
 * games.js - the slot games: their reels, what each symbol pays and their feature. Rules only, no drawing.
 *
 * pays: a line's pay for 2, 3, 4 and 5 of a kind from the left (3-reel games: 3), times the bet per line. A line win pays its
 * best symbol only. scatterPays: times the whole bet, anywhere on the screen.
 * reels: how often each symbol is on each reel's strip. The strips are laid out from these, always the same way
 * (engine.js strip), so the odds are fixed. tools/odds.js measures what each game gives back; run it after any change here.
 */
const ROWS3 = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2]];
const LINES20 = ROWS3.concat([
    [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0],
    [2, 1, 1, 1, 2], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
    [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 0, 2, 0, 0], [2, 2, 0, 2, 2], [0, 2, 0, 2, 0],
]);
const LINES3 = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];

const GAMES = [
    {
        id: 'sevens', name: 'Hot Sevens', tab: 'Hot Sevens', cols: 5, lines: ROWS3, color: '#ff5a1f',
        about: 'The flame is wild on the three middle reels and spreads over its whole reel. Stars pay anywhere.',
        wild: 'wild', expand: true, scatter: 'star',
        pays: {
            seven: [5, 25, 150, 1000], melon: [0, 16, 60, 250], grape: [0, 16, 60, 250], plum: [0, 9, 20, 100],
            orange: [0, 9, 20, 100], lemon: [0, 5, 12, 50], cherry: [1, 5, 12, 50],
        },
        scatterPays: { 3: 2, 4: 20, 5: 100 },
        reels: [
            { seven: 2, melon: 3, grape: 3, plum: 5, orange: 5, lemon: 6, cherry: 6, star: 1 },
            { seven: 2, melon: 3, grape: 3, plum: 5, orange: 5, lemon: 6, cherry: 6, star: 1, wild: 1 },
            { seven: 2, melon: 3, grape: 3, plum: 5, orange: 5, lemon: 6, cherry: 6, star: 1, wild: 1 },
            { seven: 2, melon: 3, grape: 3, plum: 5, orange: 5, lemon: 6, cherry: 6, star: 1, wild: 1 },
            { seven: 2, melon: 3, grape: 3, plum: 5, orange: 5, lemon: 6, cherry: 6, star: 1 },
        ],
    },
    {
        id: 'autobahn', name: 'Autobahn Nights', tab: 'Autobahn', cols: 5, lines: LINES20, color: '#3d9bff',
        about: 'Three or more lights start 10 free spins with every win tripled. More lights in them add 10.',
        wild: 'awild', scatter: 'light',
        free: { spins: 10, mult: 3, max: 50 },
        pays: {
            car: [5, 50, 200, 1000], helmet: [0, 40, 100, 500], key: [0, 30, 80, 300], wheel: [0, 20, 75, 200],
            a: [0, 10, 40, 125], k: [0, 10, 40, 125], q: [0, 5, 25, 100], j: [0, 5, 25, 100],
        },
        scatterPays: { 3: 2, 4: 10, 5: 100 },
        reels: [
            { car: 2, helmet: 3, key: 3, wheel: 4, a: 5, k: 5, q: 6, j: 6, light: 1 },
            { car: 2, helmet: 3, key: 3, wheel: 4, a: 5, k: 5, q: 5, j: 5, light: 2, awild: 1 },
            { car: 2, helmet: 3, key: 3, wheel: 4, a: 5, k: 5, q: 5, j: 5, light: 2, awild: 1 },
            { car: 2, helmet: 3, key: 3, wheel: 4, a: 5, k: 5, q: 5, j: 5, light: 2, awild: 1 },
            { car: 2, helmet: 3, key: 3, wheel: 4, a: 5, k: 5, q: 6, j: 6, light: 1 },
        ],
    },
    {
        id: 'pyramid', name: 'Golden Pyramid', tab: 'Pyramid', cols: 5, lines: LINES20.slice(0, 10), color: '#ffb52e',
        about: 'The book is wild. Three books start 10 free spins, where one symbol fills its reels and pays anywhere.',
        wild: 'book', scatter: 'book',
        free: { spins: 10, special: true, max: 50 },
        pays: {
            pharaoh: [5, 50, 500, 2500], eye: [3, 30, 200, 1000], scarab: [2, 15, 60, 400], ankh: [2, 15, 60, 400],
            a: [0, 4, 20, 80], k: [0, 4, 20, 80], q: [0, 3, 12, 50], j: [0, 3, 12, 50],
        },
        scatterPays: { 3: 2, 4: 20, 5: 200 },
        reels: [
            { pharaoh: 1, eye: 2, scarab: 3, ankh: 3, a: 5, k: 5, q: 6, j: 6, book: 1 },
            { pharaoh: 1, eye: 2, scarab: 3, ankh: 3, a: 5, k: 5, q: 6, j: 6, book: 1 },
            { pharaoh: 1, eye: 2, scarab: 3, ankh: 3, a: 5, k: 5, q: 6, j: 6, book: 1 },
            { pharaoh: 1, eye: 2, scarab: 3, ankh: 3, a: 5, k: 5, q: 6, j: 6, book: 1 },
            { pharaoh: 1, eye: 2, scarab: 3, ankh: 3, a: 5, k: 5, q: 6, j: 6, book: 1 },
        ],
    },
    {
        id: 'diamonds', name: 'Diamond Rush', tab: 'Diamonds', cols: 3, lines: LINES3, color: '#43e0d0',
        about: 'Three or more coins lock and start 3 respins. Each new coin locks too and gives 3 more. All nine: doubled.',
        wild: 'diamond', coin: 'coin',
        hold: { need: 3, spins: 3, chance: 0.068, values: [[1, 50], [2, 25], [3, 12], [5, 8], [10, 4], [25, 1]] },
        pays: {
            diamond: [0, 250], seven: [0, 77], bell: [0, 25], clover: [0, 14], shoe: [0, 10], bar: [0, 6], cherry: [0, 4],
        },
        reels: [
            { diamond: 1, seven: 2, bell: 3, clover: 4, shoe: 4, bar: 5, cherry: 5, coin: 3 },
            { diamond: 1, seven: 2, bell: 3, clover: 4, shoe: 4, bar: 5, cherry: 5, coin: 3 },
            { diamond: 1, seven: 2, bell: 3, clover: 4, shoe: 4, bar: 5, cherry: 5, coin: 3 },
        ],
    },
    {
        id: 'idols', name: 'Neon Idols', tab: 'Idols', cols: 5, lines: LINES20, color: '#ff5fae',
        about: 'Three or more tickets start an encore of 10 free spins: each one that wins raises the multiplier, up to x10.',
        wild: 'iwild', scatter: 'ticket',
        free: { spins: 10, climb: 10, max: 50 },        // the first at x1, one more after each that wins
        pays: {
            aya: [5, 50, 200, 1000], rin: [0, 35, 100, 500], mei: [0, 25, 75, 300], saki: [0, 18, 60, 200],
            mic: [0, 8, 30, 125], guitar: [0, 8, 30, 125], record: [0, 5, 20, 80], drum: [0, 5, 20, 80],
        },
        scatterPays: { 3: 2, 4: 10, 5: 100 },
        reels: [
            { aya: 2, rin: 3, mei: 3, saki: 4, mic: 5, guitar: 5, record: 6, drum: 6, ticket: 1 },
            { aya: 2, rin: 3, mei: 3, saki: 4, mic: 5, guitar: 5, record: 5, drum: 5, ticket: 2, iwild: 1 },
            { aya: 2, rin: 3, mei: 3, saki: 4, mic: 5, guitar: 5, record: 5, drum: 5, ticket: 2, iwild: 1 },
            { aya: 2, rin: 3, mei: 3, saki: 4, mic: 5, guitar: 5, record: 5, drum: 5, ticket: 2, iwild: 1 },
            { aya: 2, rin: 3, mei: 3, saki: 4, mic: 5, guitar: 5, record: 6, drum: 6, ticket: 1 },
        ],
    },
];

/**
 * The jackpots, the same four in every game: each bet adds `add` of itself to them, and wins one with the chance
 * give * bet / start - so the higher the bet, the likelier, and what they give back stays the same.
 */
const JACKPOTS = [
    { id: 'mini', name: 'MINI', start: 2000, add: 0.005, give: 0.02, color: '#36c275', gem: 'gem_green' },
    { id: 'minor', name: 'MINOR', start: 10000, add: 0.004, give: 0.015, color: '#3d9bff', gem: 'gem_blue' },
    { id: 'major', name: 'MAJOR', start: 100000, add: 0.003, give: 0.0125, color: '#b45cff', gem: 'gem_violet' },
    { id: 'grand', name: 'GRAND', start: 1000000, add: 0.003, give: 0.0075, color: '#ffb52e', gem: 'gem_gold' },
];

/** whole bets: every one divides by each game's number of lines */
const BETS = [20, 40, 100, 200, 400, 1000, 2000, 5000];

module.exports = { GAMES, JACKPOTS, BETS };
