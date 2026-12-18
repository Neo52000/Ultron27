const test = require('node:test'),
  assert = require('node:assert/strict'),
  O = require('../app/orb.js');
const norm = (p) => Math.hypot(p[0], p[1], p[2]);
test('cinq états, teintes valides', () => {
  assert.deepEqual(Object.keys(O.STATES), ['idle', 'listening', 'thinking', 'speaking', 'error']);
  for (const s of Object.values(O.STATES)) {
    assert.ok(s.hue >= 0 && s.hue <= 360 && s.speed > 0 && s.glow > 0 && s.glow <= 1 && s.label);
  }
});
test('état inconnu replié sur la veille', () => {
  assert.equal(O.params('nimportequoi'), O.STATES.idle);
  assert.equal(O.params(undefined), O.STATES.idle);
});
test('points répartis sur la sphère unité', () => {
  const pts = O.fibonacciSphere(160);
  assert.equal(pts.length, 160);
  for (const p of pts) assert.ok(Math.abs(norm(p) - 1) < 1e-9);
  assert.equal(O.fibonacciSphere(1).length, 1);
});
test('rotation conserve la norme et revient à l’identique après un tour', () => {
  const p = [0.3, 0.5, Math.sqrt(1 - 0.09 - 0.25)];
  const r = O.rotateY(p, 1.234);
  assert.ok(Math.abs(norm(r) - 1) < 1e-9);
  const back = O.rotateY(p, 2 * Math.PI);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i] - p[i]) < 1e-9);
});
test('projection : le centre reste au centre, le proche est plus grand', () => {
  const c = O.project([0, 0, 0], 220);
  assert.equal(c.x, 110);
  assert.equal(c.y, 110);
  const near = O.project([0, 0, -1], 220).k,
    far = O.project([0, 0, 1], 220).k;
  assert.ok(near > far);
});
test('create : changement d’état et repli', () => {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) =>
        k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => calls.push(k),
      set: () => true,
    },
  );
  const orb = O.create({ width: 220, getContext: () => ctx }, { reduced: true });
  assert.equal(orb.getState(), 'idle');
  orb.setState('thinking');
  assert.equal(orb.getState(), 'thinking');
  orb.setState('xyz');
  assert.equal(orb.getState(), 'idle');
  orb.start();
  assert.ok(calls.length > 100, 'dessine bien un cadre statique');
});
