// อ่านไฟล์ PNG แบบ 8 บิตเป็น RGBA ใช้ในเทสต์เท่านั้น
const zlib = require('zlib'), fs = require('fs');
module.exports = (file) => {
  const b = fs.readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20), n = { 2: 3, 6: 4 }[b[25]], parts = []; if (b[24] !== 8 || !n || b[28]) throw new Error('รองรับแค่ PNG 8 บิต RGB หรือ RGBA');
  for (let i = 8; i < b.length;) { const len = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8); if (t === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + len)); i += len + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = w * n, px = new Uint8Array(row * h), d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const a = x >= n ? px[y * row + x - n] : 0, u = y ? px[(y - 1) * row + x] : 0, c = x >= n && y ? px[(y - 1) * row + x - n] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); px[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f]; } }
  for (let i = 0; i < w * h; i++) { for (let k = 0; k < 3; k++) d[i * 4 + k] = px[i * n + k]; d[i * 4 + 3] = n === 4 ? px[i * n + 3] : 255; } return { d, w, h };
};
