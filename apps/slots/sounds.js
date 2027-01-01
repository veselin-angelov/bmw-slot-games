'use strict';
/** sounds.js - the games' sounds (sounds.bin, made by tools/make_sounds.js) as kit/sound.js takes them, unpacked when first asked for. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let bank = null;
module.exports = () => {
    if (!bank) {
        const b = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'sounds.bin'))), n = b.readUInt32LE(0), index = JSON.parse(b.toString('utf8', 4, 4 + n));
        const raw = b.slice(4 + n), all = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
        bank = {};
        Object.keys(index).forEach((k) => { bank[k] = all.subarray(index[k][0], index[k][0] + index[k][1]); });
    }
    return bank;
};
