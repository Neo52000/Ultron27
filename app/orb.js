(function (root) {
  'use strict';
  // Orbe holographique : sphère de points, anneaux, halo. Cinq états, comme un voyant d'assistant.
  const STATES = {
    idle: { label: 'En veille', hue: 190, speed: 0.25, pulse: 0.03, glow: 0.5 },
    listening: { label: 'Écoute', hue: 160, speed: 0.5, pulse: 0.12, glow: 0.8 },
    thinking: { label: 'Réflexion', hue: 275, speed: 1.4, pulse: 0.06, glow: 0.7 },
    speaking: { label: 'Parole', hue: 200, speed: 0.6, pulse: 0.2, glow: 0.9 },
    error: { label: 'Erreur', hue: 5, speed: 0.1, pulse: 0.02, glow: 0.6 },
  };
  function params(state) {
    return STATES[state] || STATES.idle;
  }
  function fibonacciSphere(n) {
    const pts = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = golden * i;
      pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    }
    return pts;
  }
  function rotateY(p, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  }
  function project(p, size, perspective) {
    const d = perspective || 3;
    const k = d / (p[2] + d);
    return {
      x: size / 2 + p[0] * k * size * 0.36,
      y: size / 2 + p[1] * k * size * 0.36,
      depth: (p[2] + 1) / 2,
      k,
    };
  }
  function create(canvas, options) {
    const reduced = !!(options && options.reduced);
    const ctx = canvas.getContext('2d');
    const pts = fibonacciSphere(160);
    let state = 'idle',
      raf = 0,
      running = false;
    function draw(time) {
      const size = canvas.width;
      const prm = params(state);
      const hue = prm.hue;
      const pulse = 1 + Math.sin(time * 4) * prm.pulse;
      const angle = time * prm.speed;
      ctx.clearRect(0, 0, size, size);
      const g = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.05,
        size / 2,
        size / 2,
        size * 0.5,
      );
      g.addColorStop(0, 'hsla(' + hue + ',90%,60%,' + 0.35 * prm.glow * pulse + ')');
      g.addColorStop(1, 'hsla(' + hue + ',90%,50%,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const tilt = angle * (0.6 + i * 0.3) + i * 1.1;
        ctx.strokeStyle = 'hsla(' + hue + ',90%,65%,' + (0.25 + 0.1 * i) * prm.glow + ')';
        ctx.beginPath();
        ctx.ellipse(
          size / 2,
          size / 2,
          size * 0.4 * pulse,
          size * 0.4 * Math.abs(Math.cos(tilt)) * pulse + 2,
          i * 0.9,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      for (const p of pts) {
        const q = project(rotateY(p, angle), size);
        const a = (0.15 + 0.85 * q.depth) * prm.glow;
        ctx.fillStyle = 'hsla(' + hue + ',95%,' + (55 + 25 * q.depth) + '%,' + a + ')';
        ctx.beginPath();
        ctx.arc(q.x, q.y, (0.8 + 1.4 * q.depth) * q.k * (size / 220), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function loop(ts) {
      if (!running) return;
      draw(ts / 1000);
      raf = root.requestAnimationFrame(loop);
    }
    return {
      setState(s) {
        state = STATES[s] ? s : 'idle';
        if (!running || reduced) draw(0);
      },
      getState() {
        return state;
      },
      start() {
        if (reduced) return draw(0);
        if (running) return;
        running = true;
        raf = root.requestAnimationFrame(loop);
      },
      stop() {
        running = false;
        if (raf) root.cancelAnimationFrame(raf);
      },
    };
  }
  const api = { STATES, params, fibonacciSphere, rotateY, project, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UltronOrb = api;
})(globalThis);
