#!/usr/bin/env node
'use strict';
/**
 * make_art.js [--sheet out.png] - the games' pictures: drawn here as SVG, rendered with Chromium (playwright) and packed into
 * apps/slots/art.pics, which is committed: building or installing the app needs none of this.
 *
 * art.pics: 'SLOTART1', u32 length of the index, the index (JSON: name -> [w, h, offset, bytes]), then each picture's
 * premultiplied RGBA, deflated.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
let pw;
try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }

const OUT = path.join(__dirname, '..', 'apps', 'slots', 'art.pics');
const art = {};                     // name -> [w, h, svg inner, viewBox]
let ids = 0;
const uid = () => 'g' + (++ids);
/** gradients: [def, 'url(#id)'] */
const lin = (stops, x1, y1, x2, y2) => { const id = uid(); return [`<linearGradient id="${id}" x1="${x1 || 0}" y1="${y1 || 0}" x2="${x2 === undefined ? 0 : x2}" y2="${y2 === undefined ? 1 : y2}">${stops.map((s) => `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] === undefined ? '' : ` stop-opacity="${s[2]}"`}/>`).join('')}</linearGradient>`, `url(#${id})`]; };
const rad = (stops, cx, cy, r) => { const id = uid(); return [`<radialGradient id="${id}" cx="${cx === undefined ? 0.36 : cx}" cy="${cy === undefined ? 0.3 : cy}" r="${r || 0.8}">${stops.map((s) => `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] === undefined ? '' : ` stop-opacity="${s[2]}"`}/>`).join('')}</radialGradient>`, `url(#${id})`]; };
const SHADOW = '<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.6"/></filter>';
const sym = (name, body) => { art[name] = [168, 168, `<defs>${SHADOW}</defs><g filter="url(#sh)">${body}</g>`, '0 0 160 160']; };
const GOLD = [[0, '#fff6c8'], [0.25, '#ffd75a'], [0.55, '#e59a12'], [0.8, '#a75d05'], [1, '#ffcf55']];
const CHROME = [[0, '#ffffff'], [0.3, '#c3ccd6'], [0.52, '#5d6874'], [0.56, '#2f3740'], [0.8, '#9aa6b2'], [1, '#e9eef3']];
const gloss = (d, o) => `<path d="${d}" fill="#fff" opacity="${o || 0.45}"/>`;
const ball = (cx, cy, r, c) => { const g = rad([[0, c[0]], [0.45, c[1]], [1, c[2]]]); return `<defs>${g[0]}</defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="${g[1]}"/><ellipse cx="${cx - r * 0.32}" cy="${cy - r * 0.42}" rx="${r * 0.3}" ry="${r * 0.18}" fill="#fff" opacity="0.6" transform="rotate(-30 ${cx - r * 0.32} ${cy - r * 0.42})"/>`; };
const leaf = (x, y, rot, s) => { const g = lin([[0, '#a6ef6a'], [1, '#1f8a2c']]); return `<defs>${g[0]}</defs><g transform="translate(${x} ${y}) rotate(${rot}) scale(${s || 1})"><path d="M0 0 C14 -20 40 -20 56 -4 C40 14 14 14 0 0 Z" fill="${g[1]}" stroke="#14601f" stroke-width="1.5"/><path d="M4 -1 Q28 -8 50 -4" stroke="#d9ffb0" stroke-width="1.6" fill="none" opacity="0.7"/></g>`; };
const words = (s, x, y, size, fill, stroke, sw, extra) => `<text x="${x}" y="${y}" font-family="Inter Display, Inter, DejaVu Sans" font-weight="900" font-size="${size}" text-anchor="middle" fill="${fill}" stroke="${stroke || 'none'}" stroke-width="${sw || 0}" paint-order="stroke" stroke-linejoin="round" ${extra || ''}>${s}</text>`;
/** a ribbon with a word over the lower part of a symbol */
const ribbon = (s, c1, c2, y) => { const g = lin([[0, c1], [1, c2]]), t = lin(GOLD); y = y || 108; return `<defs>${g[0]}${t[0]}</defs><path d="M4 ${y + 8} L20 ${y} H140 L156 ${y + 8} L148 ${y + 20} L156 ${y + 36} H4 L12 ${y + 20} Z" fill="${g[1]}" stroke="${t[1]}" stroke-width="3"/>${words(s, 80, y + 29, 28, '#fff', '#00000088', 4, 'letter-spacing="2"')}`; };

/* ---------- fruit ---------- */
{
    const st = lin([[0, '#7bc043'], [1, '#2e6b1c']]);
    sym('cherry', `<defs>${st[0]}</defs><path d="M52 98 C58 60 82 34 112 22 M108 104 C112 70 114 44 112 22" stroke="${st[1]}" stroke-width="7" fill="none" stroke-linecap="round"/>${leaf(110, 24, 160, 1.15)}${ball(48, 108, 32, ['#ff9a9a', '#e81224', '#6d0010'])}${ball(108, 114, 32, ['#ff9a9a', '#e81224', '#6d0010'])}`);
    const l = rad([[0, '#fffbc4'], [0.4, '#ffe22e'], [1, '#c78a00']]);
    sym('lemon', `<defs>${l[0]}</defs>${leaf(96, 34, -20, 0.9)}<path d="M18 94 C20 82 28 78 32 68 C46 34 100 26 124 52 C132 62 136 62 144 62 C150 68 148 78 140 84 C130 122 76 146 40 122 C30 114 20 108 18 94 Z" fill="${l[1]}" stroke="#a87400" stroke-width="2"/><path d="M48 68 C62 48 90 44 106 52" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity="0.65"/><g fill="#b98500" opacity="0.35"><circle cx="70" cy="96" r="2.4"/><circle cx="92" cy="86" r="2.4"/><circle cx="84" cy="110" r="2.4"/><circle cx="112" cy="92" r="2.4"/><circle cx="56" cy="110" r="2.4"/></g>`);
    sym('orange', `${leaf(82, 34, -28, 1)}${ball(80, 90, 56, ['#ffd9a0', '#ff8a12', '#b84300'])}<path d="M72 38 Q80 44 90 38 L84 46 L92 52 L80 49 L70 54 L75 45 Z" fill="#2e6b1c"/><g fill="#a33a00" opacity="0.3"><circle cx="60" cy="104" r="2.6"/><circle cx="82" cy="116" r="2.6"/><circle cx="104" cy="98" r="2.6"/><circle cx="92" cy="80" r="2.6"/><circle cx="72" cy="86" r="2.6"/><circle cx="110" cy="116" r="2.6"/></g>`);
    const p = rad([[0, '#d9b0ff'], [0.4, '#7b2fd0'], [1, '#2a0757']]);
    sym('plum', `<defs>${p[0]}</defs><path d="M82 36 C82 24 88 16 98 12" stroke="#5a3a17" stroke-width="7" fill="none" stroke-linecap="round"/>${leaf(88, 28, 10, 0.95)}<path d="M82 36 C40 26 16 62 24 98 C32 134 66 148 90 142 C126 136 144 104 134 72 C126 44 104 34 82 36 Z" fill="${p[1]}"/><path d="M84 38 C64 66 62 108 82 142" stroke="#220444" stroke-width="4" fill="none" opacity="0.55"/><path d="M38 76 C42 60 52 52 62 50" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity="0.55"/>`);
    let gr = '';
    [[46, 60], [74, 56], [102, 60], [34, 82], [60, 82], [88, 82], [114, 82], [48, 104], [74, 106], [100, 104], [62, 126], [88, 126], [75, 144]].forEach((q) => { gr += ball(q[0], q[1], 16.5, ['#c9b3ff', '#5b3fd6', '#1c0f63']); });
    sym('grape', `<path d="M76 46 C76 30 82 20 92 12" stroke="#5a3a17" stroke-width="7" fill="none" stroke-linecap="round"/>${leaf(82, 34, 6, 1.1)}${leaf(74, 36, 190, 0.8)}<g transform="translate(4 2)">${gr}</g>`);
    const m = lin([[0, '#ff7a7a'], [0.6, '#f0243c'], [1, '#c00d2a']]), rind = lin([[0, '#4fc04a'], [1, '#0e5c1f']]);
    sym('melon', `<defs>${m[0]}${rind[0]}</defs><g transform="rotate(-14 80 80)"><path d="M10 58 A70 74 0 0 0 150 58 Z" fill="${rind[1]}"/><path d="M19 58 A61 65 0 0 0 141 58 Z" fill="#e9ffd2"/><path d="M26 58 A54 57 0 0 0 134 58 Z" fill="${m[1]}"/><g fill="#1c0a08"><ellipse cx="52" cy="76" rx="4" ry="6.5"/><ellipse cx="78" cy="74" rx="4" ry="6.5"/><ellipse cx="106" cy="76" rx="4" ry="6.5"/><ellipse cx="66" cy="94" rx="4" ry="6.5"/><ellipse cx="93" cy="94" rx="4" ry="6.5"/></g><path d="M30 62 H130" stroke="#fff" stroke-width="4" opacity="0.4"/></g>`);
    const s = lin([[0, '#ffb3a8'], [0.2, '#ff3b30'], [0.55, '#d3000f'], [1, '#6d0008']]), e = lin(GOLD);
    sym('seven', `<defs>${s[0]}${e[0]}</defs><path d="M26 22 H138 V48 C112 76 94 104 90 142 H50 C54 108 70 80 94 58 H52 L46 70 H26 Z" fill="${s[1]}" stroke="${e[1]}" stroke-width="7" stroke-linejoin="round"/>${gloss('M33 29 H131 V38 H33 Z', 0.5)}`);
    const sg = lin(GOLD);
    sym('star', `<defs>${sg[0]}</defs><path d="M80 10 L101 56 L151 61 L113 95 L124 145 L80 119 L36 145 L47 95 L9 61 L59 56 Z" fill="${sg[1]}" stroke="#7a4300" stroke-width="3" stroke-linejoin="round"/><path d="M80 10 L80 86 L59 56 Z M151 61 L80 86 L113 95 Z M36 145 L80 86 L80 119 Z M9 61 L80 86 L47 95 Z M101 56 L80 86 L80 10 Z" fill="#fff" opacity="0.22"/>`);
    const f = lin([[0, '#fff3a0'], [0.4, '#ffb01f'], [0.75, '#ff4a12'], [1, '#a80a00']]), f2 = lin([[0, '#ffffff'], [0.5, '#fff09a'], [1, '#ffb01f']]);
    sym('wild', `<defs>${f[0]}${f2[0]}</defs><path d="M84 4 C94 32 126 46 128 88 C130 124 108 146 80 146 C50 146 28 126 30 92 C31 70 46 62 48 40 C60 48 64 56 66 66 C78 50 86 30 84 4 Z" fill="${f[1]}" stroke="#7a0a00" stroke-width="2.5"/><path d="M82 62 C90 82 106 88 104 112 C102 130 92 138 79 138 C64 138 54 126 56 110 C58 98 66 94 68 84 C74 88 76 90 78 94 C82 84 84 74 82 62 Z" fill="${f2[1]}" opacity="0.92"/>${ribbon('WILD', '#ff3b30', '#8a0008')}`);
}
/* ---------- card letters ---------- */
[['a', 'A', ['#ffb3ad', '#f0322b', '#7a0508']], ['k', 'K', ['#ffe9a3', '#f0a416', '#7d4a00']], ['q', 'Q', ['#e3baff', '#9a3df0', '#3f0b78']], ['j', 'J', ['#b4dcff', '#2f86f0', '#0a3278']]].forEach((x) => {
    const g = lin([[0, x[2][0]], [0.45, x[2][1]], [1, x[2][2]]]), e = lin(CHROME);
    sym(x[0], `<defs>${g[0]}${e[0]}</defs>${words(x[1], 80, 126, 132, g[1], e[1], 9)}`);
});
/* ---------- the road ---------- */
{
    const c = lin(CHROME), ty = rad([[0, '#4a4f57'], [0.75, '#1a1c20'], [1, '#050506']], 0.5, 0.5, 0.5);
    let sp = '';
    for (let i = 0; i < 5; i++) sp += `<g transform="rotate(${i * 72} 80 80)"><path d="M74 72 L62 34 Q80 26 98 34 L86 72 Z" fill="${c[1]}" stroke="#2b3138" stroke-width="1.5"/><path d="M78 70 L73 36 H87 L82 70 Z" fill="#14171b" opacity="0.75"/></g>`;
    sym('wheel', `<defs>${c[0]}${ty[0]}</defs><circle cx="80" cy="80" r="70" fill="${ty[1]}"/><circle cx="80" cy="80" r="66" fill="none" stroke="#5a616b" stroke-width="2" stroke-dasharray="7 5"/><circle cx="80" cy="80" r="51" fill="#0b0d10" stroke="${c[1]}" stroke-width="6"/><circle cx="80" cy="80" r="40" fill="#5b626b" opacity="0.5"/><path d="M46 60 A40 40 0 0 1 66 43 L72 56 A26 26 0 0 0 58 67 Z" fill="#ef2b2d"/>${sp}<circle cx="80" cy="80" r="13" fill="${c[1]}" stroke="#2b3138" stroke-width="2"/><circle cx="80" cy="80" r="6" fill="#ef2b2d"/>`);
    const k = lin([[0, '#454b55'], [0.5, '#1b1e23'], [1, '#08090b']]);
    sym('key', `<defs>${k[0]}${c[0]}</defs><g transform="rotate(38 80 80)"><path d="M72 88 H88 V142 L80 150 L72 142 Z" fill="${c[1]}" stroke="#39414a" stroke-width="2"/><path d="M80 94 V140" stroke="#39414a" stroke-width="3"/><path d="M88 104 l7 5 l-7 5 M88 120 l6 5 l-6 5" fill="${c[1]}" stroke="#39414a"/><rect x="50" y="6" width="60" height="90" rx="22" fill="${k[1]}" stroke="${c[1]}" stroke-width="4"/><circle cx="80" cy="14" r="5" fill="none" stroke="#c3ccd6" stroke-width="3"/><g fill="none" stroke="#dfe6ee" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><rect x="72" y="36" width="16" height="12" rx="2.5" fill="#dfe6ee"/><path d="M75 36 v-4 a5 5 0 0 1 10 0 v4"/><path d="M68 62 h24" stroke="#3d9bff"/><path d="M71 76 h18" stroke="#ef2b2d"/></g></g>`);
    const h = rad([[0, '#ffffff'], [0.45, '#dfe5ec'], [1, '#6e7985']]), v = lin([[0, '#5fd0ff'], [0.4, '#1558b8'], [0.7, '#0a1d4a'], [1, '#c04cdc']], 0, 0, 1, 1);
    sym('helmet', `<defs>${h[0]}${v[0]}</defs><path d="M16 92 C10 44 44 14 86 16 C126 18 150 50 146 92 L142 118 C140 128 134 132 124 132 H64 C50 132 44 124 40 118 L22 112 C18 108 17 100 16 92 Z" fill="${h[1]}" stroke="#4b545e" stroke-width="2.5"/><path d="M60 18 C48 40 46 60 46 84 L58 86 C58 60 62 38 76 16 Z" fill="#81c4ff"/><path d="M80 16 C68 38 64 60 64 86 L76 88 C76 60 80 40 94 17 Z" fill="#16588e"/><path d="M98 17 C86 38 82 60 82 60 L95 58 C96 48 100 34 110 20 Z" fill="#e7222e"/><path d="M76 56 C98 48 128 50 147 62 C150 78 148 92 143 100 C120 106 94 104 76 98 C68 90 68 66 76 56 Z" fill="${v[1]}" stroke="#20262d" stroke-width="5"/>${gloss('M84 62 C100 56 122 57 138 65 L136 73 C120 66 100 66 84 72 Z', 0.5)}<path d="M92 116 h34 M96 124 h26" stroke="#59636e" stroke-width="4" stroke-linecap="round"/>`);
    const b = lin([[0, '#6fb8ff'], [0.4, '#1669d8'], [1, '#062a66']]), w = lin([[0, '#0e1a28'], [0.5, '#5b87b0'], [1, '#101c2a']], 0, 0, 1, 1), li = rad([[0, '#ffffff'], [0.5, '#d9f2ff'], [1, '#6ac6ff']], 0.5, 0.5, 0.6);
    sym('car', `<defs>${b[0]}${w[0]}${li[0]}${c[0]}</defs><ellipse cx="80" cy="130" rx="70" ry="9" fill="#000" opacity="0.5"/><path d="M20 112 h24 v20 q0 6 -6 6 h-12 q-6 0 -6 -6 Z M116 112 h24 v20 q0 6 -6 6 h-12 q-6 0 -6 -6 Z" fill="#0c0d10"/><path d="M40 60 C46 38 54 32 80 32 C106 32 114 38 120 60 L142 74 C152 82 152 96 150 120 C130 126 30 126 10 120 C8 96 8 82 18 74 Z" fill="${b[1]}" stroke="#041a42" stroke-width="2.5"/><path d="M46 62 C50 45 57 40 80 40 C103 40 110 45 114 62 C94 67 66 67 46 62 Z" fill="${w[1]}"/><path d="M24 76 C50 70 110 70 136 76" stroke="#a9d6ff" stroke-width="3" fill="none" opacity="0.7"/><path d="M14 84 L46 90 L42 101 L16 99 Z M146 84 L114 90 L118 101 L144 99 Z" fill="${li[1]}" stroke="#0a2a5a" stroke-width="2"/><path d="M52 92 H108 L102 114 H58 Z" fill="#07090c" stroke="${c[1]}" stroke-width="3"/><path d="M57 99 H103 M59 106 H101" stroke="#59636e" stroke-width="2"/><path d="M12 72 l-8 -6 l12 -4 l6 8 Z M148 72 l8 -6 l-12 -4 l-6 8 Z" fill="#1669d8"/><path d="M20 108 h24 M116 108 h24" stroke="#ef2b2d" stroke-width="4"/>`);
    const s = lin([[0, '#4fa8ff'], [1, '#0b3c8c']]);
    sym('awild', `<defs>${s[0]}</defs><rect x="14" y="8" width="132" height="112" rx="16" fill="${s[1]}" stroke="#fff" stroke-width="6"/><path d="M58 108 L72 22 M102 108 L88 22" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M80 24 V40 M80 50 V68 M80 80 V104" stroke="#fff" stroke-width="6"/><path d="M34 50 H126 M44 42 V62 M116 42 V62" stroke="#fff" stroke-width="7" stroke-linecap="round"/>${ribbon('WILD', '#ef2b2d', '#7a0508')}`);
    const x = lin([[0, '#3a4048'], [1, '#0d0f12']]);
    sym('light', `<defs>${x[0]}</defs><rect x="48" y="4" width="64" height="124" rx="20" fill="${x[1]}" stroke="#7a8590" stroke-width="3"/>${ball(80, 28, 16, ['#ffc4bd', '#f0231b', '#6a0000'])}${ball(80, 64, 16, ['#fff3b8', '#ffb800', '#7d4a00'])}${ball(80, 100, 16, ['#d9ffd9', '#1fd15a', '#00521c'])}${ribbon('FREE', '#1fae52', '#05481d')}`);
}
/* ---------- the desert ---------- */
{
    const g = lin(GOLD), lp = lin([[0, '#5fb4ff'], [0.5, '#1450c0'], [1, '#07205c']]);
    let stripes = '';
    for (let i = 0; i < 6; i++) stripes += `<path d="M${34 - i * 3} ${46 + i * 15} h${22 - i} M${126 + i * 3} ${46 + i * 15} h-${22 - i}" stroke="${lp[1]}" stroke-width="7"/>`;
    sym('pharaoh', `<defs>${g[0]}${lp[0]}</defs><path d="M80 10 C112 10 126 26 130 50 L148 134 H108 L104 96 H56 L52 134 H12 L30 50 C34 26 48 10 80 10 Z" fill="${g[1]}" stroke="#6b3c00" stroke-width="2.5"/>${stripes.replace(/url\(#g\d+\)/g, '#1450c0')}<path d="M50 48 C52 34 108 34 110 48 C114 78 104 112 80 116 C56 112 46 78 50 48 Z" fill="#ffcf6b" stroke="#8a5200" stroke-width="2"/><path d="M50 46 C58 32 102 32 110 46 L110 38 C100 24 60 24 50 38 Z" fill="#1450c0"/><path d="M58 64 q9 -8 18 0 q-9 6 -18 0 Z M84 64 q9 -8 18 0 q-9 6 -18 0 Z" fill="#fff" stroke="#10131a" stroke-width="3"/><circle cx="67" cy="64" r="3.4" fill="#10131a"/><circle cx="93" cy="64" r="3.4" fill="#10131a"/><path d="M80 66 l-5 18 h10 Z" fill="#d99326"/><path d="M69 95 q11 7 22 0" stroke="#a5341f" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M74 114 h12 l-2 32 h-8 Z" fill="#1450c0" stroke="${g[1]}" stroke-width="3"/><path d="M80 30 C70 18 76 4 80 2 C84 4 90 18 80 30 Z" fill="#1fd15a" stroke="#6b3c00" stroke-width="2"/>`);
    sym('eye', `<defs>${g[0]}${lp[0]}</defs><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#5e3400" stroke-width="17"><path d="M12 72 C40 36 108 34 148 76 C112 104 46 102 12 72 Z M16 48 C48 14 112 16 146 50 M66 98 L58 138 M96 98 C104 126 128 138 136 124 C140 112 126 108 122 116"/></g><g stroke="${g[1]}" stroke-width="11"><path d="M12 72 C40 36 108 34 148 76 C112 104 46 102 12 72 Z M16 48 C48 14 112 16 146 50"/></g><g stroke="#ffbf3a" stroke-width="11"><path d="M66 98 L58 138 M96 98 C104 126 128 138 136 124 C140 112 126 108 122 116"/></g></g><path d="M22 72 C46 46 104 44 136 76 C108 94 52 94 22 72 Z" fill="#fdf6e0"/><circle cx="80" cy="69" r="20" fill="${lp[1]}"/><circle cx="80" cy="69" r="9" fill="#06080c"/><circle cx="73" cy="62" r="5" fill="#fff"/>`);
    const t = rad([[0, '#b8fff0'], [0.4, '#13b59a'], [1, '#024238']]);
    sym('scarab', `<defs>${g[0]}${t[0]}</defs><g stroke="${g[1]}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M44 70 L20 56 L18 38 M40 92 L14 94 M46 114 L24 130 L26 146 M116 70 L140 56 L142 38 M120 92 L146 94 M114 114 L136 130 L134 146"/></g><path d="M56 34 C58 12 102 12 104 34 L108 48 H52 Z" fill="${g[1]}" stroke="#6b3c00" stroke-width="2"/><ellipse cx="80" cy="94" rx="42" ry="52" fill="${t[1]}" stroke="${g[1]}" stroke-width="6"/><path d="M42 74 C56 62 104 62 118 74 M80 66 V144" stroke="${g[1]}" stroke-width="5" fill="none"/><circle cx="80" cy="16" r="11" fill="#ff5a3c" stroke="${g[1]}" stroke-width="4"/>${gloss('M52 86 C52 78 60 72 70 72 V80 C62 82 58 90 57 100 Z', 0.4)}`);
    sym('ankh', `<defs>${g[0]}</defs><path d="M80 8 C108 8 120 34 104 56 L94 70 H138 V94 H94 L100 150 H60 L66 94 H22 V70 H66 L56 56 C40 34 52 8 80 8 Z M80 26 C66 26 64 40 72 52 L80 64 L88 52 C96 40 94 26 80 26 Z" fill="${g[1]}" fill-rule="evenodd" stroke="#6b3c00" stroke-width="3"/><circle cx="80" cy="82" r="10" fill="#e8202c" stroke="#6b3c00" stroke-width="2"/><circle cx="34" cy="82" r="6" fill="#1a7cff"/><circle cx="126" cy="82" r="6" fill="#1a7cff"/><circle cx="80" cy="132" r="7" fill="#1a7cff"/>`);
    const bk = lin([[0, '#c2553a'], [0.5, '#7d1f14'], [1, '#3d0805']], 0, 0, 1, 1);
    sym('book', `<defs>${g[0]}${bk[0]}</defs><path d="M30 14 H124 Q132 14 132 22 V130 H38 Q26 130 26 118 V20 Q26 14 30 14 Z" fill="#f6e2b0" stroke="#6b3c00" stroke-width="2"/><path d="M26 118 Q26 108 38 108 H126 V14 H34 Q26 14 26 24 Z" fill="${bk[1]}" stroke="${g[1]}" stroke-width="5"/><path d="M40 24 h76 v74 h-76 Z" fill="none" stroke="${g[1]}" stroke-width="3"/><path d="M78 30 L106 78 H50 Z" fill="${g[1]}" stroke="#6b3c00" stroke-width="2"/><path d="M78 30 L84 78 H50 Z" fill="#fff" opacity="0.25"/><circle cx="78" cy="62" r="8" fill="#18c2ff" stroke="#6b3c00" stroke-width="2"/>${ribbon('WILD', '#c98612', '#5e3400')}`);
}
/* ---------- the diamonds ---------- */
{
    const g = lin(GOLD), cy = lin([[0, '#e8ffff'], [0.5, '#4ce0ee'], [1, '#0a6fa8']]);
    const gem = (a, b, c, d) => `<path d="M42 26 H118 L152 64 L80 146 L8 64 Z" fill="${b}"/><path d="M42 26 L56 64 H8 Z" fill="${a}"/><path d="M42 26 H118 L104 64 H56 Z" fill="#fff" opacity="0.55"/><path d="M118 26 L152 64 H104 Z" fill="${c}"/><path d="M8 64 H56 L80 146 Z" fill="${c}"/><path d="M56 64 H104 L80 146 Z" fill="${a}" opacity="0.75"/><path d="M104 64 H152 L80 146 Z" fill="${d}"/><path d="M42 26 H118 L152 64 L80 146 L8 64 Z M8 64 H152 M42 26 L56 64 L80 146 L104 64 L118 26" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" opacity="0.75"/>`;
    sym('diamond', `<defs>${cy[0]}</defs>${gem('#c9fbff', '#4ce0ee', '#1fb4dc', '#0a6fa8')}<path d="M126 6 l5 13 l13 5 l-13 5 l-5 13 l-5 -13 l-13 -5 l13 -5 Z" fill="#fff"/>`);
    sym('gem_green', gem('#c6ffd9', '#36d67c', '#16a052', '#066030'));
    sym('gem_blue', gem('#c6e4ff', '#3d9bff', '#1a66cc', '#0a3478'));
    sym('gem_violet', gem('#eccfff', '#b45cff', '#7f28cc', '#430c78'));
    sym('gem_gold', gem('#fff3c0', '#ffc23a', '#d98a08', '#8a4b00'));
    sym('bell', `<defs>${g[0]}</defs><circle cx="80" cy="132" r="14" fill="#8a5200"/><circle cx="80" cy="16" r="9" fill="none" stroke="${g[1]}" stroke-width="6"/><path d="M80 22 C112 22 118 50 120 80 C121 100 130 108 142 118 V128 H18 V118 C30 108 39 100 40 80 C42 50 48 22 80 22 Z" fill="${g[1]}" stroke="#6b3c00" stroke-width="2.5"/><path d="M30 114 H130" stroke="#8a5200" stroke-width="4"/>${gloss('M56 44 C50 62 52 86 46 104 H58 C60 84 58 62 66 38 Z', 0.55)}`);
    const cl = rad([[0, '#c8ff9a'], [0.45, '#2fbf3f'], [1, '#07561a']]);
    const lf = 'M80 78 C50 82 18 72 22 46 C24 28 46 22 56 36 C50 16 78 4 90 22 C98 38 88 60 80 78 Z';
    sym('clover', `<defs>${cl[0]}</defs><path d="M80 78 C84 108 96 130 112 146" stroke="#1c7a2b" stroke-width="9" fill="none" stroke-linecap="round"/>${[0, 90, 180, 270].map((a) => `<path d="${lf}" transform="rotate(${a} 80 78) translate(8 7) scale(0.9)" fill="${cl[1]}" stroke="#07561a" stroke-width="2"/>`).join('')}`);
    const ho = lin(CHROME);
    sym('shoe', `<defs>${ho[0]}</defs><path d="M30 142 L22 124 C2 60 34 12 80 12 C126 12 158 60 138 124 L130 142 L102 134 L108 116 C120 74 106 46 80 46 C54 46 40 74 52 116 L58 134 Z" fill="${ho[1]}" stroke="#39414a" stroke-width="3" stroke-linejoin="round"/><g fill="#14171b"><circle cx="36" cy="106" r="5"/><circle cx="32" cy="74" r="5"/><circle cx="50" cy="42" r="5"/><circle cx="80" cy="29" r="5"/><circle cx="110" cy="42" r="5"/><circle cx="128" cy="74" r="5"/><circle cx="124" cy="106" r="5"/></g>`);
    const ba = lin([[0, '#3a3f49'], [0.5, '#0c0e12'], [1, '#2a2e36']]);
    sym('bar', `<defs>${ba[0]}${g[0]}</defs>${[14, 58, 102].map((y) => `<rect x="12" y="${y}" width="136" height="40" rx="9" fill="${ba[1]}" stroke="${g[1]}" stroke-width="4.5"/>${words('BAR', 80, y + 31, 31, g[1], 'none', 0, 'letter-spacing="7"')}`).join('')}`);
    const cn = rad([[0, '#fff9d6'], [0.4, '#ffd75a'], [0.8, '#d98a08'], [1, '#8a4b00']]);
    sym('coin', `<defs>${cn[0]}${g[0]}</defs><circle cx="80" cy="80" r="70" fill="#8a4b00"/><circle cx="80" cy="78" r="69" fill="${cn[1]}"/><circle cx="80" cy="78" r="58" fill="none" stroke="#8a4b00" stroke-width="3" opacity="0.7"/><circle cx="80" cy="78" r="63.5" fill="none" stroke="#fff3b8" stroke-width="4" stroke-dasharray="3 9"/><path d="M28 60 A56 56 0 0 1 80 24" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.7"/>`);
}
/* ---------- extras ---------- */
sym('spade', '<path d="M80 12 C96 44 142 62 142 98 C142 124 108 130 90 112 C92 130 98 140 108 148 H52 C62 140 68 130 70 112 C52 130 18 124 18 98 C18 62 64 44 80 12 Z" fill="#15181d" stroke="#59636e" stroke-width="3"/>');
sym('heart', '<path d="M80 142 C34 108 14 82 18 52 C22 18 66 14 80 46 C94 14 138 18 142 52 C146 82 126 108 80 142 Z" fill="#e8202c" stroke="#7a0508" stroke-width="3"/><path d="M34 52 C36 38 46 32 56 34" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.6"/>');
{
    const a = rad([[0, '#ffffff', 1], [0.25, '#ffffff', 0.55], [1, '#ffffff', 0]], 0.5, 0.5, 0.5);
    art.glow = [128, 128, `<defs>${a[0]}</defs><rect width="160" height="160" fill="${a[1]}"/>`, '0 0 160 160'];
    let r = '';
    for (let i = 0; i < 18; i++) r += `<path d="M256 256 L${256 + 256 * Math.sin((i * 20 - 4) * Math.PI / 180)} ${256 - 256 * Math.cos((i * 20 - 4) * Math.PI / 180)} L${256 + 256 * Math.sin((i * 20 + 4) * Math.PI / 180)} ${256 - 256 * Math.cos((i * 20 + 4) * Math.PI / 180)} Z"/>`;
    const m = rad([[0, '#fff', 1], [0.5, '#fff', 0.5], [1, '#fff', 0]], 0.5, 0.5, 0.5);
    art.rays = [512, 512, `<defs>${m[0]}<mask id="mm"><rect width="512" height="512" fill="${m[1]}"/></mask></defs><g fill="#ffd75a" mask="url(#mm)">${r}</g>`, '0 0 512 512'];
}
/* ---------- names ---------- */
[['sevens', 'HOT SEVENS', [[0, '#fff3a0'], [0.45, '#ffb01f'], [1, '#ff2a12']], '#5e0a00'], ['autobahn', 'AUTOBAHN NIGHTS', [[0, '#ffffff'], [0.45, '#81c4ff'], [1, '#1669d8']], '#04163a'],
    ['pyramid', 'GOLDEN PYRAMID', GOLD, '#4a2600'], ['diamonds', 'DIAMOND RUSH', [[0, '#ffffff'], [0.45, '#8ff3f0'], [1, '#12a0b8']], '#03323c'],
    ['idols', 'NEON IDOLS', [[0, '#ffffff'], [0.45, '#ff9ad8'], [1, '#c02fe0']], '#33064e']].forEach((n) => {
    const g = lin(n[2]);
    art['logo_' + n[0]] = [640, 96, `<defs>${SHADOW}${g[0]}</defs><g filter="url(#sh)">${words(n[1], 320, 68, n[1].length > 14 ? 58 : 64, g[1], n[3], 10, 'letter-spacing="1" font-style="italic"')}</g>`, '0 0 640 96'];
});
/* ---------- backgrounds, 1600 x 560 of the page ---------- */
const rnd = (() => { let s = 11; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
const bg = (name, body) => { art['bg_' + name] = [1000, 350, body, '0 0 1600 560']; };
{
    const s = lin([[0, '#2a0508'], [0.6, '#7a1206'], [1, '#d8480c']]), gl = rad([[0, '#ffb01f', 0.75], [1, '#ff4a12', 0]], 0.5, 1, 0.9);
    let fl = '';
    [['#a8200a', 210, 0.55], ['#e2560e', 140, 0.6], ['#ffab2a', 76, 0.6]].forEach((l) => {
        let d = 'M-20 580', x = -20;
        while (x < 1640) { const w = 60 + rnd() * 70, h = l[1] * (0.45 + rnd() * 0.75); d += ` C${x + w * 0.2} ${560 - h * 0.3} ${x + w * 0.35} ${560 - h * 0.6} ${x + w * 0.62} ${560 - h} C${x + w * 0.6} ${560 - h * 0.55} ${x + w * 0.8} ${560 - h * 0.3} ${x + w} 556`; x += w; }
        fl += `<path d="${d} V600 H-20 Z" fill="${l[0]}" opacity="${l[2]}"/>`;
    });
    bg('sevens', `<defs>${s[0]}${gl[0]}</defs><rect width="1600" height="560" fill="${s[1]}"/><rect width="1600" height="560" fill="${gl[1]}"/>${fl}`);
    const n = lin([[0, '#02040c'], [0.55, '#0b1c46'], [0.72, '#3b2a78'], [1, '#04060a']]);
    let sky = '', far = '';
    for (let i = 0; i < 90; i++) sky += `<circle cx="${rnd() * 1600}" cy="${rnd() * 280}" r="${0.8 + rnd() * 1.6}" fill="#fff" opacity="${0.3 + rnd() * 0.6}"/>`;
    for (let x = -10; x < 1600;) { const w = 40 + rnd() * 60, h = 50 + rnd() * 150; far += `<rect x="${x}" y="${390 - h}" width="${w}" height="${h}" fill="#060b1c"/>`; for (let yy = 398 - h; yy < 380; yy += 16) for (let xx = x + 7; xx < x + w - 8; xx += 13) if (rnd() > 0.55) far += `<rect x="${xx}" y="${yy}" width="6" height="8" fill="${rnd() > 0.5 ? '#ffd27a' : '#8fd0ff'}" opacity="0.75"/>`; x += w + 3; }
    let tr = '';
    [[-700, '#ff2a2a'], [-520, '#ff5a3c'], [-330, '#ff2a2a'], [330, '#dff1ff'], [520, '#ffffff'], [700, '#bfe2ff']].forEach((q) => { tr += `<path d="M800 386 Q${800 + q[0] * 0.35} 430 ${800 + q[0] * 1.35} 570" stroke="${q[1]}" stroke-width="7" fill="none" opacity="0.8"/><path d="M800 386 Q${800 + q[0] * 0.35} 430 ${800 + q[0] * 1.35} 570" stroke="${q[1]}" stroke-width="22" fill="none" opacity="0.18"/>`; });
    bg('autobahn', `<defs>${n[0]}</defs><rect width="1600" height="560" fill="${n[1]}"/>${sky}${far}<path d="M790 386 H810 L1900 570 H-300 Z" fill="#0c0f15"/><path d="M800 390 L800 560" stroke="#fff" stroke-width="7" stroke-dasharray="26 22" opacity="0.7"/>${tr}`);
    const d = lin([[0, '#2b1048'], [0.35, '#a03a4a'], [0.62, '#ffab4a'], [1, '#8a4a12']]), pl = lin([[0, '#ffd98a'], [1, '#b06a1c']]), pr = lin([[0, '#a05c1c'], [1, '#532a08']]), sun = rad([[0, '#fff6d0', 1], [0.25, '#ffd98a', 0.9], [1, '#ffab4a', 0]], 0.5, 0.5, 0.5);
    const py = (x, y, w, h) => `<path d="M${x} ${y - h} L${x - w} ${y} H${x + w * 0.25} Z" fill="${pl[1]}"/><path d="M${x} ${y - h} L${x + w * 0.25} ${y} H${x + w} Z" fill="${pr[1]}"/>`;
    bg('pyramid', `<defs>${d[0]}${pl[0]}${pr[0]}${sun[0]}</defs><rect width="1600" height="560" fill="${d[1]}"/><circle cx="1130" cy="280" r="250" fill="${sun[1]}"/>${py(1360, 420, 230, 190)}${py(250, 430, 330, 290)}${py(760, 420, 170, 130)}<path d="M0 420 C300 380 520 440 820 414 C1100 392 1360 440 1600 410 V560 H0 Z" fill="#c8813a"/><path d="M0 480 C340 430 700 510 1000 470 C1280 440 1440 480 1600 466 V560 H0 Z" fill="#8a4f1c"/>`);
    const v = rad([[0, '#0fa3a8'], [0.5, '#0a3f66'], [1, '#050a24']], 0.5, 0.45, 0.75);
    let cr = '';
    for (let i = 0; i < 34; i++) { const x = rnd() * 1600, y = rnd() * 560, k = 20 + rnd() * 90, a = 0.05 + rnd() * 0.13; cr += `<g transform="translate(${x} ${y}) rotate(${rnd() * 60 - 30}) scale(${k / 100})" opacity="${a}"><path d="M-40 -50 H40 L74 -12 L0 72 L-74 -12 Z" fill="#9ffcff"/><path d="M-40 -50 L-24 -12 L0 72 L24 -12 L40 -50 M-74 -12 H74" stroke="#fff" stroke-width="4" fill="none"/></g>`; }
    bg('diamonds', `<defs>${v[0]}</defs><rect width="1600" height="560" fill="${v[1]}"/>${cr}`);
}

/* ---------- the band ---------- */
require('./art_idols')({ lin, rad, sym, bg, ball, words, ribbon, rnd, CHROME, GOLD });

(async () => {
    const b = await pw.chromium.launch(), pg = await b.newPage();
    const parts = [], index = {};
    let off = 0, raw = 0;
    const sheet = [];
    for (const name of Object.keys(art)) {
        const [w, h, inner, vb] = art[name];
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="none">${inner}</svg>`;
        const res = await pg.evaluate(async ([s, W, H]) => {
            const im = new Image();
            await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('bad svg')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); });
            const c = document.createElement('canvas'); c.width = W; c.height = H;
            const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H);
            const d = x.getImageData(0, 0, W, H).data;
            let o = '';
            for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; o += String.fromCharCode(Math.round(d[i] * a), Math.round(d[i + 1] * a), Math.round(d[i + 2] * a), d[i + 3]); }
            return btoa(o);
        }, [svg, w, h]);
        const px = Buffer.from(res, 'base64'), z = zlib.deflateRawSync(px, { level: 9 });
        index[name] = [w, h, off, z.length]; parts.push(z); off += z.length; raw += px.length;
        sheet.push(`<div style="display:inline-block;margin:6px;color:#fff;font:12px sans-serif">${svg}<br>${name}</div>`);
    }
    const ix = Buffer.from(JSON.stringify(index)), head = Buffer.alloc(12);
    head.write('SLOTART1', 0, 'latin1'); head.writeUInt32LE(ix.length, 8);
    fs.writeFileSync(OUT, Buffer.concat([head, ix].concat(parts)));
    console.log(Object.keys(art).length + ' pictures, ' + (raw / 1e6).toFixed(1) + ' MB as ' + ((off + ix.length) / 1e6).toFixed(2) + ' MB');
    const i = process.argv.indexOf('--sheet');
    if (i > 0) { await pg.setViewportSize({ width: 1900, height: 1000 }); await pg.setContent('<body style="background:#1a2030;margin:0">' + sheet.join('') + '</body>'); await pg.screenshot({ path: process.argv[i + 1], fullPage: true }); }
    await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
