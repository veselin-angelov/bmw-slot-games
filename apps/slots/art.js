'use strict';
/** art.js - the pictures of art.pics (tools/make_art.js makes it): pic(name) for Recorder.picture(), unpacked only when drawn */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { makePicture } = require('./kit/record');

const FILE = path.join(__dirname, 'art.pics');
let index = null, base = 0;
const made = {};
function open() {
    const fd = fs.openSync(FILE, 'r'), head = Buffer.alloc(12);
    fs.readSync(fd, head, 0, 12, 0);
    if (head.toString('latin1', 0, 8) !== 'SLOTART1') throw new Error('art.pics: not the pictures');
    const n = head.readUInt32LE(8), b = Buffer.alloc(n);
    fs.readSync(fd, b, 0, n, 12);
    fs.closeSync(fd);
    index = JSON.parse(b.toString('utf8')); base = 12 + n;
}
function pic(name) {
    if (made[name]) return made[name];
    if (!index) open();
    const e = index[name];
    if (!e) throw new Error('no picture ' + name);
    return (made[name] = makePicture(e[0], e[1], () => {
        const fd = fs.openSync(FILE, 'r'), b = Buffer.alloc(e[3]);
        try { fs.readSync(fd, b, 0, e[3], base + e[2]); } finally { fs.closeSync(fd); }
        return zlib.inflateRawSync(b);
    }));
}
const names = () => { if (!index) open(); return Object.keys(index); };

module.exports = { pic, names };
