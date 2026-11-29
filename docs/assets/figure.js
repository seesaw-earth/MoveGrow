// MoveGrow — the drawn baby figure on the site's plates.
// A chronophotograph: the bones in the app's skeleton mint, earlier poses left behind as faint exposures, and the
// hands and feet tracing their paths in the app's limb colours (left side solid, right side dotted, as in the app,
// so that nothing depends on colour alone). It is drawn, not filmed: no real baby, no video, no network.
// <canvas data-figure> animates; <canvas data-figure="still"> (and every canvas when the reader prefers reduced
// motion) shows one still, multiple-exposure frame.
(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dark = window.matchMedia('(prefers-color-scheme: dark)');

  // The baby lies on her back, seen from above with her head at the top, so her left side is on the viewer's right.
  const d = (a) => [Math.sin(a), Math.cos(a)];                 // 0 = down the page, +π/2 = towards her left
  const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const smooth = (x) => x * x * (3 - 2 * x);

  // Body units: a baby's proportions — a big head, a short trunk, short limbs. At rest the legs are bent with the
  // knees out (as babies lie); a kick stretches them. The arms rest in a W, hands near the head, and wave.
  function pose(t) {
    const p = { head: [0.04 * Math.sin(t * 0.55 + 1), -0.8], neck: [0, -0.5], chest: [0, -0.4], pelvis: [0, 0.3] };
    for (const s of [1, -1]) {
      const side = s > 0 ? 'L' : 'R';
      const sh = [0.25 * s, -0.38];
      const pa = t * 1.2 + (s > 0 ? 0 : 2.1) + 0.7 * Math.sin(t * 0.37 + s);
      const a1 = s * (1.45 + 0.42 * Math.sin(pa));
      const el = add(sh, d(a1), 0.32);
      const a2 = a1 + s * (1.05 + 0.6 * Math.sin(pa * 1.3 + 1.1));
      p['sh' + side] = sh; p['el' + side] = el; p['wr' + side] = add(el, d(a2), 0.28);
      const hip = [0.17 * s, 0.3];
      const pl = t * 2.1 + (s > 0 ? 0 : Math.PI * 0.85) + 0.8 * Math.sin(t * 0.29 + s * 0.7);
      const e = smooth((Math.sin(pl) + 1) / 2) * (0.55 + 0.45 * Math.sin(t * 0.23 + s));
      const b1 = s * (0.62 - 0.42 * e);
      const kn = add(hip, d(b1), 0.38 * (0.52 + 0.48 * e));
      const b2 = b1 - s * (1.15 - 1.0 * e);
      p['hip' + side] = hip; p['kn' + side] = kn; p['an' + side] = add(kn, d(b2), 0.34 * (0.8 + 0.2 * e));
    }
    // A slow sway of the whole body.
    const r = 0.05 * Math.sin(t * 0.7) + 0.02 * Math.sin(t * 1.9);
    const c = Math.cos(r), sn = Math.sin(r), py = 0;
    for (const key in p) {
      const [x, y] = p[key];
      p[key] = [x * c - (y - py) * sn, x * sn + (y - py) * c + py];
    }
    return p;
  }

  const BONES = [['shL', 'elL'], ['elL', 'wrL'], ['shR', 'elR'], ['elR', 'wrR'], ['hipL', 'knL'], ['knL', 'anL'], ['hipR', 'knR'], ['knR', 'anR'], ['neck', 'chest']];
  const TRUNK = ['shL', 'shR', 'hipR', 'hipL'];
  const ENDS = [['wrL', '--left-arm', false], ['wrR', '--right-arm', true], ['anL', '--left-leg', false], ['anR', '--right-leg', true]];
  const TRAIL = 2.6;     // seconds of path kept behind each hand and foot
  const GHOST = 0.42;    // seconds between exposures
  const GHOSTS = 6;

  function figure(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = canvas.dataset.figure === 'still';
    let w = 0, h = 0, dpr = 1, colours = {}, t = 2.4, last = 0, running = false, visible = true;
    let trails = ENDS.map(() => []), ghosts = [], nextGhost = 0;

    const read = () => {
      const cs = getComputedStyle(canvas);
      colours = { bone: cs.getPropertyValue('--mint').trim() || '#BFE0AE', ink: cs.getPropertyValue('--plate-ink').trim() || '#EEF3EC',
        head: cs.getPropertyValue('--blush').trim() || '#E59C98' };
      for (const [, v] of ENDS) colours[v] = cs.getPropertyValue(v).trim();
    };
    // A caption laid over the bottom of the plate (the legend) is kept clear of the figure.
    const caption = canvas.parentElement && canvas.parentElement.querySelector('figcaption');
    let below = 0;
    const size = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(r.width * dpr)); h = Math.max(1, Math.round(r.height * dpr));
      below = caption ? caption.getBoundingClientRect().height * dpr : 0;
      canvas.width = w; canvas.height = h;
    };
    // The figure spans about 2 × 2.1 body units (more while it kicks), its middle just above the origin.
    const frame = () => {
      const room = Math.max(1, h - below);
      const s = Math.min(w / 2.2, room / 2.45);
      return { s, x: w / 2, y: room / 2 + 0.06 * s };
    };
    const at = (f, q) => [f.x + q[0] * f.s, f.y + q[1] * f.s];

    function record(time) {
      const p = pose(time);
      ENDS.forEach(([key], i) => { trails[i].push([p[key][0], p[key][1], time]); });
      return p;
    }
    function forget(time) {
      trails = trails.map((tr) => tr.filter((q) => time - q[2] <= TRAIL));
      ghosts = ghosts.filter((g) => time - g.time <= GHOST * GHOSTS);
    }

    // The trunk as a soft rounded shape between shoulders and hips; the limbs as bones; the head as a circle.
    function trunk(f, p) {
      const q = TRUNK.map((k) => at(f, p[k]));
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      ctx.beginPath();
      const m0 = mid(q[3], q[0]); ctx.moveTo(m0[0], m0[1]);
      for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], m = mid(a, b); ctx.quadraticCurveTo(a[0], a[1], m[0], m[1]); }
      ctx.closePath();
    }
    function bones(f, p, width, alpha, fill) {
      ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.strokeStyle = colours.bone;
      trunk(f, p);
      if (fill) { ctx.fillStyle = colours.bone; ctx.globalAlpha = alpha * 0.12; ctx.fill(); ctx.globalAlpha = alpha; }
      ctx.stroke();
      ctx.beginPath();
      for (const [a, b] of BONES) { const A = at(f, p[a]), B = at(f, p[b]); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
      ctx.stroke();
      const H = at(f, p.head);
      ctx.beginPath(); ctx.arc(H[0], H[1], 0.27 * f.s, 0, Math.PI * 2); ctx.stroke();
    }

    function draw(time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const f = frame();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      // Earlier exposures, oldest faintest.
      ghosts.forEach((g) => {
        const age = (time - g.time) / (GHOST * GHOSTS);
        bones(f, g.p, 1.4 * dpr, 0.34 * (1 - age), false);
      });

      // The paths of the hands and feet.
      ENDS.forEach(([, v, dotted], i) => {
        const tr = trails[i];
        ctx.strokeStyle = ctx.fillStyle = colours[v];
        for (let j = 1; j < tr.length; j++) {
          const age = (time - tr[j][2]) / TRAIL;
          const a = Math.pow(Math.max(0, 1 - age), 1.6);
          const B = at(f, tr[j]);
          if (dotted) {
            if (j % 3) continue;
            ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(B[0], B[1], 2.2 * dpr, 0, Math.PI * 2); ctx.fill();
          } else {
            const A = at(f, tr[j - 1]);
            ctx.globalAlpha = a; ctx.lineWidth = 3 * dpr;
            ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
          }
        }
      });

      // The figure now.
      const p = pose(time);
      const H = at(f, p.head);
      ctx.globalAlpha = 0.78; ctx.fillStyle = colours.head;
      ctx.beginPath(); ctx.arc(H[0], H[1], 0.27 * f.s, 0, Math.PI * 2); ctx.fill();
      bones(f, p, 3.2 * dpr, 1, true);
      ctx.fillStyle = colours.ink; ctx.globalAlpha = 0.9;
      for (const key of ['shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR']) {
        const q = at(f, p[key]); ctx.beginPath(); ctx.arc(q[0], q[1], 2.6 * dpr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const [key, v] of ENDS) {
        const q = at(f, p[key]); ctx.fillStyle = colours[v];
        ctx.beginPath(); ctx.arc(q[0], q[1], 4.2 * dpr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // One still frame: the last couple of seconds before `t`, worked out at once.
    function still_() {
      trails = ENDS.map(() => []); ghosts = [];
      const from = t - Math.max(TRAIL, GHOST * GHOSTS);
      for (let u = from; u <= t; u += 1 / 60) record(u);
      for (let g = GHOSTS; g >= 1; g--) ghosts.push({ time: t - g * GHOST, p: pose(t - g * GHOST) });
      forget(t);
      draw(t);
    }

    function tick(now) {
      if (!running) return;
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now; t += dt;
      record(t);
      if (t >= nextGhost) { ghosts.push({ time: t, p: pose(t) }); nextGhost = t + GHOST; }
      forget(t);
      draw(t);
      requestAnimationFrame(tick);
    }

    const animates = () => !still && !reduced.matches;
    function update() {
      const go = animates() && visible && !document.hidden;
      if (go && !running) { running = true; last = 0; requestAnimationFrame(tick); }
      if (!go) { running = false; if (!animates()) still_(); }
    }

    read(); size();
    if (animates()) { trails = ENDS.map(() => []); ghosts = []; nextGhost = t; } else still_();
    update();

    new ResizeObserver(() => { size(); if (!running) still_(); }).observe(canvas);
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; update(); }).observe(canvas);
    document.addEventListener('visibilitychange', update);
    reduced.addEventListener('change', update);
    dark.addEventListener('change', () => { read(); if (!running) still_(); });
  }

  document.querySelectorAll('canvas[data-figure]').forEach(figure);
})();
