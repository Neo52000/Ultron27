const test = require('node:test'),
  assert = require('node:assert/strict'),
  C = require('../app/core.js');
const txt = (b, o, n) => String.fromCharCode(...b.slice(o, o + n));
test('en-tête WAV conforme : mono, 16 bits, 16 000 Hz', () => {
  const w = C.encodeWav(new Float32Array(16000), 16000);
  const v = new DataView(w.buffer);
  assert.equal(txt(w, 0, 4), 'RIFF');
  assert.equal(txt(w, 8, 8), 'WAVEfmt ');
  assert.equal(txt(w, 36, 4), 'data');
  assert.equal(v.getUint16(20, true), 1);
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 32000);
  assert.equal(w.length, 44 + 32000);
  assert.equal(v.getUint32(4, true), w.length - 8);
});
test('valeurs écrêtées et converties', () => {
  const w = C.encodeWav(Float32Array.from([0, 1, -1, 2, -2, 0.5]), 16000);
  const v = new DataView(w.buffer);
  const s = (i) => v.getInt16(44 + i * 2, true);
  assert.deepEqual([s(0), s(1), s(2), s(3), s(4)], [0, 32767, -32768, 32767, -32768]);
  assert.equal(s(5), Math.round(0.5 * 32767));
});
test('audio vide refusé', () => {
  assert.throws(() => C.encodeWav(new Float32Array(0), 16000));
  assert.throws(() => C.encodeWav(null, 16000));
});
