'use strict';
/**
 * art_idols.js - Neon Idols: the band (four grown-up musicians made up for this game), their things, the city at night.
 * make_art.js calls it with its helpers. Everyone is the same face with their own hair, eyes and clothes around it.
 */
module.exports = ({ lin, rad, sym, bg, ball, words, ribbon, rnd, CHROME, GOLD }) => {
    const both = (s) => s + `<g transform="matrix(-1 0 0 1 160 0)">${s}</g>`;
    let clips = 0;
    /** the eye left of the nose, in its own coordinates; the right one is its mirror with the light on the same side */
    function eye(x, y, o, mirror) {
        const id = 'eye' + (++clips), g = lin([[0, o.eye[0]], [0.5, o.eye[1]], [1, o.eye[2]]]), m = mirror ? -1 : 1;
        const white = 'M-9.5 0.5 C-7 -7 3 -9 8.6 -1 C8 4.5 4.5 7 -0.5 7 C-5.5 7 -8.4 4.4 -9.5 0.5 Z';
        return `<defs>${g[0]}<clipPath id="${id}"><path d="${white}"/></clipPath></defs><g transform="translate(${x} ${y}) scale(${m} 1)">
            <path d="${white}" fill="#fff"/><g clip-path="url(#${id})"><ellipse cx="0.2" cy="0" rx="5.6" ry="7.2" fill="${g[1]}"/><ellipse cx="0.2" cy="-0.4" rx="2.4" ry="3.4" fill="#120a1c"/>
            <path d="M-10 -8 H10 V-3.6 C4 -6.4 -4 -6 -10 -0.6 Z" fill="#2a1638" opacity="0.35"/><circle cx="${-2 * m}" cy="-2.8" r="2" fill="#fff"/><circle cx="${2 * m}" cy="3.4" r="1.1" fill="#fff" opacity="0.85"/></g>
            <path d="M-13.4 -1.8 C-9.4 -2.4 -9 -4 -7 -6 C-2.6 -9.8 5.4 -8.8 9 -1 C4.6 -6.2 -1.6 -7 -5.6 -4 C-7.4 -2.6 -8.4 -0.6 -9.6 1.2 C-10.2 -0.2 -11.4 -1 -13.4 -1.8 Z" fill="${o.lash}"/>
            <path d="M-7.6 4.6 C-5 7.4 2 8 5.8 5.6" stroke="${o.lash}" stroke-width="0.9" fill="none" opacity="0.7"/><path d="M-7.6 -8.6 C-3 -11.8 3.4 -11.4 6.6 -8.4" stroke="#a8604e" stroke-width="0.9" fill="none" opacity="0.6"/></g>`;
    }
    /** a card with a portrait. o: back, hair [light, mid, dark], line, eye, lash, lips, behind / clothes / front / over: svg, tilt */
    function idol(name, o) {
        const b = lin([[0, o.back[0]], [1, o.back[1]]], 0, 0, 0.6, 1), sk = lin([[0, '#ffe9dc'], [0.7, '#ffdcca'], [1, '#f6bfa9']]), h = lin([[0, o.hair[0]], [0.45, o.hair[1]], [1, o.hair[2]]]), hb = lin([[0, o.hair[1]], [1, o.hair[2]]]), e = lin([[0, '#ffffff'], [0.5, o.back[0]], [1, '#ffffff']], 0, 0, 1, 1);
        const H = (d, back) => `<path d="${d}" fill="${back ? hb[1] : h[1]}" stroke="${o.line}" stroke-width="1.5" stroke-linejoin="round"/>`;
        const strand = (d, w, c) => `<path d="${d}" stroke="${c || o.line}" stroke-width="${w || 1.1}" fill="none" stroke-linecap="round" opacity="${c ? 0.75 : 0.55}"/>`;
        const face = `<path d="M71 104 C71 116 70 122 62 128 L80 142 L98 128 C90 122 89 116 89 104 Z" fill="#f4bda6"/><path d="M71 108 C76 117 86 117 89 107 L89 112 C85 121 75 121 71 113 Z" fill="#d88f7c" opacity="0.55"/>
            <path d="M52 62 C51 76 52 86 56 95 C61 104 71 113 80 115 C89 113 99 104 104 95 C108 86 109 76 108 62 C106 40 54 40 52 62 Z" fill="${sk[1]}" stroke="#a8604e" stroke-width="1.1"/>
            ${both(`<ellipse cx="62" cy="91" rx="6" ry="2.6" fill="#ff7d8c" opacity="0.32"/>`)}
            ${eye(67, 80, o)}${eye(93, 80, o, true)}
            ${both(`<path d="M58 66.5 C62 63 69 62.6 74 65.4 C69 64.8 63 65.4 58 66.5 Z" fill="${o.brow || o.hair[2]}" stroke="${o.brow || o.hair[2]}" stroke-width="1"/>`)}
            <path d="M80 88 L78.4 93 C79 94 80.4 94 81.4 93.6" stroke="#c77b67" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            ${o.mouth || `<path d="M72.6 100.4 C75.4 99.8 77.6 98.8 80 99.6 C82.4 98.8 84.6 99.8 87.4 100.4 C85 105.4 75 105.4 72.6 100.4 Z" fill="${o.lips}"/><path d="M72 100.2 C76 101.6 84 101.6 88 100.2" stroke="#7a2336" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M77 103.4 C79 104.2 81 104.2 83 103.4" stroke="#fff" stroke-width="0.9" opacity="0.55" fill="none"/>`}`;
        const id = 'card' + (++clips), t = `rotate(${o.tilt || 0} 80 120)`;
        sym(name, `<defs>${b[0]}${sk[0]}${h[0]}${hb[0]}${e[0]}<clipPath id="${id}"><rect x="6" y="6" width="148" height="148" rx="20"/></clipPath></defs>
            <rect x="6" y="6" width="148" height="148" rx="20" fill="${b[1]}"/><g clip-path="url(#${id})"><circle cx="80" cy="66" r="62" fill="#fff" opacity="0.13"/><path d="M-10 130 L70 -10 H96 L16 170 Z M96 170 L176 20 V60 L120 170 Z" fill="#fff" opacity="0.08"/>
            <g transform="translate(80 84) scale(1.12) translate(-80 -80)"><g transform="${t}">${o.behind(H, strand)}</g>${o.clothes}<g transform="${t}">${face}${o.front(H, strand)}${o.over || ''}</g></g></g>
            <rect x="6" y="6" width="148" height="148" rx="20" fill="none" stroke="${e[1]}" stroke-width="5"/>`);
    }

    /* ---------- the band ---------- */
    const SHEEN = '#ffffff';
    // Aya sings: long rose hair swept to one side, a headset, a black stage jacket with a high collar
    idol('aya', {
        back: ['#ff5fae', '#5a1484'], hair: ['#ffc2dc', '#f5619f', '#a91d66'], line: '#6d0f45', eye: ['#4a1470', '#a03be0', '#ffa8f4'], lash: '#3a1030', lips: '#e2385f', tilt: -5,
        behind: (H, s) => H('M80 20 C44 18 34 50 36 84 C37 108 26 124 20 150 C36 164 56 156 62 138 L98 138 C104 156 126 164 142 150 C132 126 124 110 125 84 C126 48 116 20 80 20 Z', true) + s('M44 84 C46 112 38 130 32 148 M118 84 C118 112 124 130 130 148 M52 104 C52 122 48 138 44 150 M110 104 C111 124 114 138 118 150'),
        clothes: '<path d="M8 170 C10 142 32 132 58 127 L80 140 L102 127 C128 132 150 142 152 170 Z" fill="#1c1428" stroke="#07040c" stroke-width="1.5"/><path d="M58 126 C60 118 64 116 69 117 C72 128 88 128 91 117 C96 116 100 118 102 126 L92 142 H68 Z" fill="#2c2040" stroke="#ff7cc0" stroke-width="1.8"/><path d="M80 130 V170" stroke="#ffd75a" stroke-width="2"/><path d="M24 138 L40 170 M136 138 L120 170" stroke="#ff5fae" stroke-width="4"/><path d="M52 146 l3 6 l6.5 0.8 l-4.8 4.4 l1.3 6.4 l-6 -3.2 l-6 3.2 l1.3 -6.4 l-4.8 -4.4 l6.5 -0.8 Z" fill="#ffd75a"/>',
        front: (H, s) => H('M52 56 C44 80 49 104 42 124 C36 108 36 76 46 50 Z') + H('M108 54 C119 80 112 106 121 126 C128 106 126 74 114 48 Z') + H('M50 90 C42 76 42 44 58 30 C76 16 104 20 113 40 C119 54 118 74 112 92 C110 80 108 70 102 60 C92 58 78 52 70 42 C68 54 60 62 54 68 C51 74 51 82 50 90 Z') + s('M70 42 C78 34 88 30 98 32 M102 60 C100 50 94 42 86 36 M56 60 C54 50 58 40 66 32') + s('M60 38 C68 28 84 24 98 30', 3.6, SHEEN),
        over: '<path d="M51 84 C50 100 58 108 69 107" stroke="#20242c" stroke-width="2.4" fill="none"/><ellipse cx="70" cy="106.6" rx="4" ry="2.8" fill="#20242c" stroke="#8a94a4" stroke-width="0.8"/><path d="M110 92 l1.8 3.8 l4.2 0.5 l-3.1 2.8 l0.8 4.1 l-3.7 -2 l-3.7 2 l0.8 -4.1 l-3.1 -2.8 l4.2 -0.5 Z" fill="#ffd75a" stroke="#a75d05" stroke-width="0.8"/>',
    });
    // Rin plays the guitar: a teal bob, longer on one side, a leather jacket over a roll-neck
    idol('rin', {
        back: ['#22d3c5', '#0b2a6a'], hair: ['#b6fff2', '#1fb7b0', '#07565f'], line: '#04363f', eye: ['#7a3a00', '#f09a1a', '#ffe79a'], lash: '#0b2a30', lips: '#c9485a', tilt: 4,
        mouth: '<path d="M73 101.4 C77 103.4 84 102.6 88 98.8" stroke="#8a2a3c" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M76 105 C79 106.2 82 105.8 84 104.6" stroke="#d9796c" stroke-width="1.3" fill="none" stroke-linecap="round"/>',
        behind: (H) => H('M80 20 C44 18 36 46 38 72 C39 92 38 104 44 114 C56 118 62 112 66 106 L98 106 C104 118 114 126 122 124 C126 106 124 92 123 72 C124 44 114 20 80 20 Z', true),
        clothes: '<path d="M8 170 C10 142 34 133 58 128 L80 138 L102 128 C126 133 150 142 152 170 Z" fill="#23272f" stroke="#08090c" stroke-width="1.5"/><path d="M62 124 C66 117 94 117 98 124 L102 170 H58 Z" fill="#e9eef3" stroke="#8a94a4" stroke-width="1.2"/><path d="M64 124 C72 130 88 130 96 124 M63 129 C72 135 88 135 97 129" stroke="#aab4c2" stroke-width="1.3" fill="none"/><path d="M58 126 L44 142 L54 148 L46 156 L66 172 L64 140 Z M102 126 L116 142 L106 148 L114 156 L94 172 L96 140 Z" fill="#363c48" stroke="#08090c" stroke-width="1.3"/><path d="M20 150 L84 172 L96 172 L24 142 Z" fill="#e8202c" stroke="#6d0008" stroke-width="1"/><g fill="#c3ccd6"><circle cx="50" cy="151" r="1.8"/><circle cx="110" cy="151" r="1.8"/></g>',
        front: (H, s) => H('M52 96 C40 84 40 46 56 32 C74 16 106 20 114 42 C121 62 122 92 117 114 C110 104 108 88 107 74 C104 66 100 60 97 54 C98 62 96 66 92 70 C88 62 84 56 80 50 C80 60 76 66 70 70 C68 64 66 60 65 56 C62 64 56 70 54 76 C52 84 52 90 52 96 Z') + s('M80 50 C80 40 84 32 90 28 M65 56 C64 46 68 36 76 30 M97 54 C98 46 96 38 92 32 M112 70 C114 84 114 96 114 104 M48 60 C46 70 47 80 50 88') + s('M52 46 C58 36 66 32 74 31 M84 31 C94 31 102 36 106 44', 3.6, SHEEN),
        over: '<path d="M99 42 L111 50 M98 48 L112 45" stroke="#ffd75a" stroke-width="2.6" stroke-linecap="round"/><circle cx="53" cy="98" r="2.6" fill="none" stroke="#e9eef3" stroke-width="1.5"/>',
    });
    // Mei is the DJ: violet hair in a high ponytail, a straight fringe, big headphones, a track jacket
    idol('mei', {
        back: ['#8f6bff', '#1a0f52'], hair: ['#d9c6ff', '#7a4ae0', '#331177'], line: '#220a55', eye: ['#06406a', '#1f9be8', '#a8f4ff'], lash: '#1a0f33', lips: '#d8417a', tilt: -3,
        behind: (H, s) => H('M92 22 C112 -6 146 12 146 52 C146 88 134 104 140 138 C122 134 112 112 114 84 C116 58 110 40 92 34 Z', true) + s('M104 20 C126 18 136 40 132 66 C128 92 126 108 132 128 M112 32 C122 46 122 66 120 84') + H('M80 22 C48 20 40 46 42 72 C43 86 46 96 54 102 L106 102 C114 96 117 86 118 72 C120 46 112 20 80 22 Z', true),
        clothes: '<path d="M8 170 C10 142 34 133 58 127 L80 140 L102 127 C126 133 150 142 152 170 Z" fill="#f2f0fa" stroke="#6a5f92" stroke-width="1.5"/><path d="M58 126 C62 116 68 118 70 122 L80 134 L90 122 C92 118 98 116 102 126 L94 144 L80 150 L66 144 Z" fill="#5b36d0" stroke="#220a55" stroke-width="1.4"/><path d="M80 146 V170" stroke="#5b36d0" stroke-width="3"/><path d="M14 152 L30 138 L44 170 H30 Z M146 152 L130 138 L116 170 H130 Z" fill="#36e0ff"/>',
        front: (H, s) => H('M50 92 C43 74 42 48 58 34 C72 22 96 22 106 36 C117 50 117 76 110 92 C109 82 109 74 106 67 L99 70 L95 65 L87 70 L80 66 L73 70 L65 65 L61 70 L54 67 C51 74 51 82 50 92 Z') + s('M73 70 C72 56 74 44 80 36 M87 70 C88 56 88 46 84 36 M61 70 C60 56 64 44 70 36 M99 70 C100 56 98 44 92 36') + s('M56 52 C66 46 94 46 104 52', 3.8, SHEEN),
        over: '<path d="M45 76 C38 14 122 14 115 76" stroke="#12141c" stroke-width="7" fill="none"/><path d="M46 62 C46 20 114 20 114 62" stroke="#36e0ff" stroke-width="1.8" fill="none"/><rect x="36" y="66" width="15" height="28" rx="7" fill="#12141c" stroke="#36e0ff" stroke-width="2.2"/><rect x="109" y="66" width="15" height="28" rx="7" fill="#12141c" stroke="#36e0ff" stroke-width="2.2"/>',
    });
    // Saki drums: copper waves, glasses, a racing jacket
    idol('saki', {
        back: ['#ffae3d', '#8a1a2c'], hair: ['#ffd9a0', '#e0702a', '#7c260c'], line: '#571603', eye: ['#0a4a2a', '#25a862', '#c2ffb0'], lash: '#3a1408', lips: '#cf3a3a', tilt: 3,
        mouth: '<path d="M71.6 99.4 C76 101 84 101 88.4 99.4 C86.4 107.6 73.6 107.6 71.6 99.4 Z" fill="#8a2030"/><path d="M73 100 C77 101.4 83 101.4 87 100 L86 102.4 C82 103.4 78 103.4 74 102.4 Z" fill="#fff"/><path d="M71.6 99.4 C76 101 84 101 88.4 99.4 C86.4 107.6 73.6 107.6 71.6 99.4 Z" fill="none" stroke="#c23b4a" stroke-width="1.3"/>',
        behind: (H, s) => H('M80 18 C46 16 36 40 36 62 C26 76 38 88 30 102 C22 116 34 126 28 142 C42 152 56 144 62 132 L98 132 C104 146 120 152 132 142 C126 126 138 116 130 102 C122 88 134 76 124 62 C124 40 114 16 80 18 Z', true) + s('M44 66 C36 80 46 92 40 106 C34 120 42 128 38 140 M116 66 C124 80 114 92 120 106 C126 120 118 128 122 140'),
        clothes: '<path d="M8 170 C10 142 34 133 58 127 L80 140 L102 127 C126 133 150 142 152 170 Z" fill="#d61f2c" stroke="#5a0510" stroke-width="1.5"/><path d="M60 126 C62 117 68 117 71 120 C74 128 86 128 89 120 C92 117 98 117 100 126 L92 142 H68 Z" fill="#f2f5fa" stroke="#5a0510" stroke-width="1.4"/><path d="M80 134 V170" stroke="#20242c" stroke-width="2.4"/><path d="M26 138 L38 170 H52 L38 134 Z M134 138 L122 170 H108 L122 134 Z" fill="#f2f5fa"/>',
        front: (H, s) => H('M50 96 C38 82 38 46 56 32 C64 24 74 22 82 24 C98 20 114 32 118 48 C122 64 120 82 110 96 C112 84 110 72 104 64 C94 62 86 52 83 40 C78 54 66 62 56 65 C51 74 52 86 50 96 Z') + s('M83 40 C82 34 82 30 82 25 M104 64 C106 52 100 40 92 34 M56 65 C52 54 58 42 68 34') + s('M52 50 C56 40 62 35 70 33 M96 33 C104 37 109 43 111 51', 3.6, SHEEN),
        over: both('<circle cx="67" cy="80.5" r="12.6" fill="#ffffff" fill-opacity="0.1" stroke="#3a2030" stroke-width="1.8"/><path d="M54.6 78 L51 76" stroke="#3a2030" stroke-width="1.8"/>') + '<path d="M79.4 79 Q80 78 80.6 79" stroke="#3a2030" stroke-width="1.8" fill="none"/><path d="M59 75 L64 70 M85 75 L90 70" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>',
    });

    /* ---------- their things ---------- */
    {
        const c = lin(CHROME), p = lin([[0, '#ff9ad0'], [0.5, '#e0348c'], [1, '#6a0d4a']], 0, 0, 1, 0), k = lin([[0, '#4a4f5c'], [0.5, '#171a22'], [1, '#07080c']], 0, 0, 1, 0);
        sym('mic', `<defs>${c[0]}${p[0]}</defs><g transform="rotate(38 80 80)"><path d="M64 66 H96 L89 150 Q80 158 71 150 Z" fill="${p[1]}" stroke="#3a0528" stroke-width="2.5"/><path d="M71 74 L75 146" stroke="#fff" stroke-width="4" opacity="0.5" stroke-linecap="round"/><rect x="76" y="86" width="8" height="18" rx="4" fill="#fff"/><circle cx="80" cy="36" r="31" fill="${c[1]}" stroke="#39414a" stroke-width="2.5"/><path d="M52 24 H108 M49 36 H111 M52 48 H108 M62 11 V61 M74 6 V66 M86 6 V66 M98 11 V61" stroke="#39414a" stroke-width="2.2" opacity="0.7"/><rect x="60" y="58" width="40" height="12" rx="5" fill="#ffd75a" stroke="#7a4300" stroke-width="2"/></g>`);
        const gt = lin([[0, '#7df5ff'], [0.5, '#149ad6'], [1, '#08326e']], 0, 0, 1, 1);
        sym('guitar', `<defs>${gt[0]}${c[0]}</defs><g transform="translate(-6 7) rotate(42 80 80) translate(80 80) scale(0.86) translate(-80 -80)"><path d="M73 -12 H87 V72 H73 Z" fill="#5b3212" stroke="#241203" stroke-width="2"/><path d="M73 2 H87 M73 14 H87 M73 26 H87 M73 38 H87 M73 50 H87" stroke="#e9d9b0" stroke-width="2"/><path d="M69 -32 L90 -36 L92 -10 H70 Z" fill="${gt[1]}" stroke="#04203f" stroke-width="2.5"/><path d="M80 78 C74 66 60 50 48 58 C36 66 48 84 42 98 C30 120 46 156 80 156 C114 156 130 120 118 98 C112 84 120 72 110 66 C100 60 88 66 80 78 Z" fill="${gt[1]}" stroke="#04203f" stroke-width="3" stroke-linejoin="round"/><path d="M92 76 C104 84 96 98 104 110 C110 124 100 140 92 142 L90 100 Z" fill="#f2f5fa" opacity="0.92"/><rect x="66" y="88" width="28" height="9" rx="3" fill="${c[1]}" stroke="#20262d"/><rect x="66" y="106" width="28" height="9" rx="3" fill="${c[1]}" stroke="#20262d"/><rect x="68" y="128" width="24" height="7" rx="2" fill="#20262d"/><path d="M76 -28 V130 M80 -28 V130 M84 -28 V130" stroke="#fff" stroke-width="0.9" opacity="0.85"/><path d="M52 66 C48 76 54 88 50 100" stroke="#fff" stroke-width="5" opacity="0.5" fill="none" stroke-linecap="round"/></g>`);
        const v = lin([[0, '#c9a8ff'], [0.5, '#7a3df0'], [1, '#2a0a78']]);
        sym('record', `<defs>${k[0]}${v[0]}</defs><circle cx="80" cy="80" r="70" fill="${k[1]}" stroke="#6a7080" stroke-width="2.5"/><g fill="none" stroke="#5a6070" stroke-width="1.4"><circle cx="80" cy="80" r="62"/><circle cx="80" cy="80" r="54"/><circle cx="80" cy="80" r="46"/><circle cx="80" cy="80" r="38"/></g><path d="M80 80 L28 34 A70 70 0 0 1 58 14 Z M80 80 L132 126 A70 70 0 0 1 102 146 Z" fill="#fff" opacity="0.2"/><circle cx="80" cy="80" r="28" fill="${v[1]}" stroke="#e3d2ff" stroke-width="2.5"/><path d="M80 60 l5 10.6 l11.6 1.4 l-8.6 7.9 l2.3 11.4 l-10.3 -5.7 l-10.3 5.7 l2.3 -11.4 l-8.6 -7.9 l11.6 -1.4 Z" fill="#ffe27a"/><circle cx="80" cy="80" r="4" fill="#0b0d14"/>`);
        const dr = lin([[0, '#ff9a5a'], [0.3, '#f0322b'], [1, '#7a0508']], 0, 0, 1, 0);
        sym('drum', `<defs>${dr[0]}${c[0]}</defs><path d="M14 66 V112 C14 140 146 140 146 112 V66 Z" fill="${dr[1]}" stroke="#3a0206" stroke-width="2.5"/><g stroke="#e9eef3" stroke-width="5" stroke-linecap="round"><path d="M28 82 V122 M56 90 V130 M104 90 V130 M132 82 V122"/></g><path d="M14 108 C14 136 146 136 146 108 V118 C146 146 14 146 14 118 Z" fill="${c[1]}" stroke="#39414a" stroke-width="1.5"/><ellipse cx="80" cy="66" rx="66" ry="24" fill="#f6f2ea" stroke="#8a94a4" stroke-width="7"/><ellipse cx="80" cy="66" rx="40" ry="13" fill="#e4dccb"/><g stroke="#3a1c05" stroke-width="10" stroke-linecap="round"><path d="M74 62 L14 14 M88 66 L146 10"/></g><g stroke="#ffcf8a" stroke-width="7" stroke-linecap="round"><path d="M74 62 L14 14 M88 66 L146 10"/></g>`);
        const ht = lin([[0, '#ffd0ea'], [0.4, '#ff4fa8'], [1, '#9a0f6a']]);
        sym('iwild', `<defs>${ht[0]}</defs><path d="M80 136 C30 100 8 76 12 46 C16 10 62 6 80 38 C98 6 144 10 148 46 C152 76 130 100 80 136 Z" fill="${ht[1]}" stroke="#fff" stroke-width="5"/><path d="M80 122 C42 94 24 74 26 50 C28 28 56 22 72 44" stroke="#fff" stroke-width="3" opacity="0.55" fill="none" stroke-linecap="round"/><path d="M28 48 C30 32 44 24 56 28" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.8"/><path d="M122 18 l4 11 l11 4 l-11 4 l-4 11 l-4 -11 l-11 -4 l11 -4 Z" fill="#fff"/>${ribbon('WILD', '#8f4bff', '#2a0a78', 86)}`);
        const tk = lin(GOLD, 0, 0, 1, 1);
        sym('ticket', `<defs>${tk[0]}</defs><g transform="rotate(-10 80 74)"><path d="M10 36 H150 V58 A13 13 0 0 0 150 84 V106 H10 V84 A13 13 0 0 0 10 58 Z" fill="${tk[1]}" stroke="#6b3c00" stroke-width="3" stroke-linejoin="round"/><path d="M118 42 V102" stroke="#6b3c00" stroke-width="3" stroke-dasharray="5 5"/><path d="M66 42 l8 18 l20 2.4 l-14.8 13.6 l4 19.6 l-17.2 -9.8 l-17.2 9.8 l4 -19.6 l-14.8 -13.6 l20 -2.4 Z" fill="#e0348c" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></g>${ribbon('ENCORE', '#ff4fa8', '#7a0f5a', 104)}`);
    }

    /* ---------- the city from the roof, blossom and stage lights ---------- */
    {
        const s = lin([[0, '#120636'], [0.5, '#5a1a86'], [0.78, '#e0488c'], [1, '#ff9a6a']]), m = lin([[0, '#fff0b0'], [0.5, '#ff9a8a'], [1, '#ff4fa8']]), b1 = lin([[0, '#fff', 0.34], [1, '#fff', 0]]), fl = lin([[0, '#2a0c52'], [1, '#0a0420']]);
        let far = '', near = '', stars = '', tree = '', petals = '';
        for (let i = 0; i < 70; i++) stars += `<circle cx="${rnd() * 1600}" cy="${rnd() * 220}" r="${0.8 + rnd() * 1.5}" fill="#fff" opacity="${0.3 + rnd() * 0.6}"/>`;
        for (let x = -10; x < 1610;) { const w = 50 + rnd() * 70, h = 60 + rnd() * 130; far += `<rect x="${x}" y="${440 - h}" width="${w + 1}" height="${h}" fill="#6a2590"/>`; x += w; }
        const neon = ['#36e0ff', '#ff5fae', '#ffe27a', '#8f6bff'];
        for (let x = -10; x < 1610;) {
            const w = 70 + rnd() * 80, h = 50 + rnd() * 190, y = 470 - h; near += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1e0a44"/>`;
            for (let yy = y + 10; yy < 460; yy += 17) for (let xx = x + 8; xx < x + w - 10; xx += 14) if (rnd() > 0.5) near += `<rect x="${xx}" y="${yy}" width="7" height="9" fill="${rnd() > 0.4 ? '#ffd27a' : '#ff9ad8'}" opacity="0.7"/>`;
            if (rnd() > 0.45) near += `<rect x="${x + w - 16}" y="${y + 14}" width="12" height="${h * 0.5}" rx="3" fill="${neon[Math.floor(rnd() * 4)]}" opacity="0.9"/>`;
            x += w + 4;
        }
        const flower = (x, y, r, o) => `<g transform="translate(${x} ${y}) rotate(${rnd() * 72}) scale(${r / 10})" opacity="${o}">${[0, 72, 144, 216, 288].map((a) => `<path d="M0 0 C-6 -4 -5 -11 -1.6 -11 L0 -9 L1.6 -11 C5 -11 6 -4 0 0 Z" transform="rotate(${a})" fill="#ffc6e0" stroke="#ff8abf" stroke-width="0.5"/>`).join('')}<circle r="1.8" fill="#e0348c"/></g>`;
        const branch = (pts) => pts.forEach((p) => { for (let i = 0; i < 9; i++) tree += flower(p[0] + rnd() * 90 - 45, p[1] + rnd() * 60 - 30, 10 + rnd() * 9, 0.95); });
        tree = '<path d="M-20 40 C90 60 190 50 330 110 M110 55 C150 90 170 120 240 150 M1620 30 C1500 50 1400 50 1270 104 M1490 50 C1450 90 1430 110 1380 150" stroke="#2a0c24" stroke-width="11" fill="none" stroke-linecap="round"/>';
        branch([[30, 50], [110, 64], [190, 76], [270, 96], [330, 112], [180, 124], [240, 150], [1570, 40], [1490, 58], [1410, 66], [1330, 88], [1270, 106], [1430, 114], [1380, 150]]);
        for (let i = 0; i < 60; i++) petals += `<path d="M0 0 C-6 -4 -5 -11 0 -11 C5 -11 6 -4 0 0 Z" transform="translate(${rnd() * 1600} ${rnd() * 540}) rotate(${rnd() * 360}) scale(${0.7 + rnd() * 0.9})" fill="#ffc6e0" opacity="${0.45 + rnd() * 0.5}"/>`;
        bg('idols', `<defs>${s[0]}${m[0]}${b1[0]}${fl[0]}</defs><rect width="1600" height="560" fill="${s[1]}"/>${stars}<circle cx="800" cy="300" r="190" fill="${m[1]}"/>${far}${near}<path d="M200 0 L420 470 H620 Z M1400 0 L1180 470 H980 Z M520 0 L300 470 H120 Z M1080 0 L1300 470 H1480 Z" fill="${b1[1]}"/><rect y="466" width="1600" height="94" fill="${fl[1]}"/><path d="M0 468 H1600" stroke="#ff5fae" stroke-width="5"/>${tree}${petals}`);
    }
};
