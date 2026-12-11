/* Novahive — 3D space scene under the 2D interface (three.js r128, local copy).
   Own procedural models: lit planets with textures, atmospheres and rings, a glowing star or a black hole
   with an accretion disk, starfield + nebulae, glowing ships. Orthographic top view keeps taps 1:1 with 2D. */
(function () {
  'use strict';
  const T = window.THREE; if (!T) { window.Space3D = null; return; }
  const store = { get(k, d) { try { const v = localStorage.getItem('novahive3d_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('novahive3d_' + k, JSON.stringify(v)); } catch (e) {} } };
  function guessQ() { const hc = navigator.hardwareConcurrency || 4, dm = navigator.deviceMemory || 4, mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); if (hc <= 2 || dm <= 2) return 0; if (mob && (hc <= 6 || dm <= 4)) return 1; return 2; }
  let R = null, scene, cam, amb, keyL, sunL, bgGrp, orbGrp, plGrp, hzGrp, W = 0, H = 0, DPR = 1, Q = 2, gfx = 'auto', canvasEl = null;
  let bgKey = '', orbKey = '', hzKey = '', last = performance.now();
  const fps = { n: 0, sum: 0, t: 0, done: false, tries: 0 };
  const pm = new Map(); // planet object -> meshes
  // ---------- textures ----------
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.needsUpdate = true; return t; }
  const glowTex = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(0.6, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  const dotTex = canvasTex(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
  function rng(seed) { let s = (seed * 9301 + 49297) % 233280 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  const ptex = {};
  function planetTex(kind, seed) {
    const key = kind + ':' + (seed % 6); if (ptex[key]) return ptex[key];
    const rnd = rng(seed % 6 + kind.length * 13 + 1);
    return (ptex[key] = canvasTex(256, 128, (g, w, h) => {
      if (kind === 'gas') {
        for (let y = 0; y < h; y++) { const v = 170 + Math.sin(y * 0.19 + rnd() * 0.3) * 40 + Math.sin(y * 0.05) * 30 + (rnd() - 0.5) * 10; g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(0, y, w, 1); }
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(w * (0.2 + rnd() * 0.6), h * (0.3 + rnd() * 0.4), 16, 8, 0, 0, 7); g.fill();
      } else if (kind === 'ice') {
        g.fillStyle = '#e8eef4'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(120,150,180,${0.15 + rnd() * 0.25})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(rnd() * w, rnd() * h); g.lineTo(rnd() * w, rnd() * h); g.stroke(); }
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      } else if (kind === 'lava') {
        g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
      } else { // rocky / green
        g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 22; i++) { const v = 120 + rnd() * 120; g.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},0.8)`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 30, 6 + rnd() * 16, rnd() * 3, 0, 7); g.fill(); }
        for (let i = 0; i < 18; i++) { const x = rnd() * w, y = rnd() * h, r = 2 + rnd() * 6; g.fillStyle = 'rgba(70,70,70,0.5)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.6, 0, 7); g.fill(); }
      }
    }));
  }
  const nebTex = canvasTex(256, 256, (g) => { const rnd = rng(5); for (let i = 0; i < 14; i++) { const x = 60 + rnd() * 136, y = 60 + rnd() * 136, r = 30 + rnd() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); } });
  const diskTex = canvasTex(256, 16, (g, w) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,240,255,1)'); gr.addColorStop(0.3, 'rgba(210,140,255,0.8)'); gr.addColorStop(0.7, 'rgba(120,60,220,0.35)'); gr.addColorStop(1, 'rgba(80,30,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, 16); });
  const sunTex = canvasTex(256, 128, (g, w, h) => { const rnd = rng(3); g.fillStyle = '#ffd36a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,${(200 + rnd() * 55) | 0},${(120 + rnd() * 100) | 0},0.5)`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 2 + rnd() * 9, 0, 7); g.fill(); } });
  // ---------- setup ----------
  function init(canvas) {
    canvasEl = canvas; gfx = store.get('gfx', 'auto'); Q = gfx === 'auto' ? guessQ() : Math.max(0, ['low', 'med', 'high'].indexOf(gfx));
    try { R = new T.WebGLRenderer({ canvas, antialias: Q >= 1, alpha: false, powerPreference: 'high-performance' }); } catch (e) { R = null; return false; }
    if (!R.getContext()) { R = null; return false; }
    R.setClearColor(0x050816, 1);
    scene = new T.Scene(); cam = new T.OrthographicCamera(0, 100, 0, -100, 1, 6000); cam.position.set(0, 0, 3000); cam.lookAt(0, 0, 0);
    amb = new T.AmbientLight(0x8090c0, 0.42); keyL = new T.DirectionalLight(0xffffff, 0.35); keyL.position.set(-0.5, 0.6, 1); sunL = new T.PointLight(0xfff0d0, 1.35, 0, 0);
    scene.add(amb, keyL, sunL);
    bgGrp = new T.Group(); orbGrp = new T.Group(); hzGrp = new T.Group(); plGrp = new T.Group(); scene.add(bgGrp, orbGrp, hzGrp, plGrp);
    initUnits();
    return true;
  }
  function setQ(v) { gfx = v; store.set('gfx', v); const nq = v === 'auto' ? guessQ() : Math.max(0, ['low', 'med', 'high'].indexOf(v)); applyQ(nq); fps.done = v !== 'auto'; fps.n = 0; fps.sum = 0; fps.t = 0; fps.tries = 0; }
  function applyQ(nq) { Q = nq; bgKey = ''; orbKey = ''; hzKey = ''; for (const [, o] of pm) disposePlanet(o); pm.clear(); initUnits(); }
  // ---------- background ----------
  function buildBg(gal, hues) {
    while (bgGrp.children.length) { const c = bgGrp.children.pop(); c.geometry && c.geometry.dispose(); }
    const n = [500, 1100, 1800][Q], pos = new Float32Array(n * 3), col = new Float32Array(n * 3), rnd = rng(11 + gal);
    for (let i = 0; i < n; i++) { pos[i * 3] = rnd() * W; pos[i * 3 + 1] = -rnd() * H; pos[i * 3 + 2] = -900; const b = 0.45 + rnd() * 0.55, tint = rnd(); col[i * 3] = b * (tint > 0.8 ? 1 : 0.85); col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b * (tint < 0.3 ? 0.8 : 1); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('color', new T.BufferAttribute(col, 3));
    const stars = new T.Points(sg, new T.PointsMaterial({ size: 2.2 * Math.min(DPR, 2), sizeAttenuation: false, vertexColors: true, map: dotTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    stars.userData.twinkle = true; bgGrp.add(stars);
    const layers = [1, 2, 3][Q], big = Math.max(W, H);
    for (let i = 0; i < layers; i++) {
      const h = (hues && hues[i % hues.length]) || 220, m = new T.MeshBasicMaterial({ map: nebTex, color: new T.Color().setHSL(h / 360, 0.75, 0.55), transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending });
      const s = big * (0.9 + rnd() * 0.6), mesh = new T.Mesh(new T.PlaneGeometry(s, s), m);
      mesh.position.set(rnd() * W, -rnd() * H, -800 + i); mesh.rotation.z = rnd() * 6; mesh.userData.spin = (rnd() - 0.5) * 0.02; bgGrp.add(mesh);
    }
  }
  function buildOrbits(planets, CX, CY, Rr) {
    while (orbGrp.children.length) { const c = orbGrp.children.pop(); c.geometry.dispose(); }
    const set = new Set(planets.map(p => p.orbit.toFixed(3))), mat = new T.LineBasicMaterial({ color: 0x8caaff, transparent: true, opacity: 0.13 });
    for (const o of set) { const pts = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; pts.push(new T.Vector3(CX + Math.cos(a) * +o * Rr, -CY - Math.sin(a) * +o * Rr, -500)); } orbGrp.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), mat)); }
  }
  function buildHazard(hz, CX, CY, Rr, gal) {
    while (hzGrp.children.length) hzGrp.children.pop();
    const hr = hz.r * Rr, seg = [16, 28, 40][Q];
    hzGrp.position.set(CX, -CY, 0);
    if (hz.kind === 'sun') {
      const core = new T.Mesh(new T.SphereGeometry(hr, seg, seg / 2 | 0), new T.MeshBasicMaterial({ map: sunTex, color: 0xffffff })); core.userData.spin = 0.15; hzGrp.add(core);
      for (const [s, c, o] of [[6.5, 0xffc050, 0.8], [12, 0xff7a30, 0.4]]) { const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.set(hr * s, hr * s, 1); sp.userData.pulse = o; hzGrp.add(sp); }
      if (gal === 2) { const s2 = core.clone(); s2.scale.setScalar(0.5); s2.material = new T.MeshBasicMaterial({ map: sunTex, color: 0x9fd8ff }); s2.userData.orbit = hr * 1.6; hzGrp.add(s2); }
      sunL.color.set(0xfff0d0); sunL.intensity = 1.35; amb.intensity = 0.4;
    } else {
      const hole = new T.Mesh(new T.SphereGeometry(hr * 0.75, seg, seg / 2 | 0), new T.MeshBasicMaterial({ color: 0x000000 })); hzGrp.add(hole);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x9a5aff, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending })); glow.scale.set(hr * 4, hr * 4, 1); glow.position.z = -10; glow.userData.pulse = 0.6; hzGrp.add(glow);
      for (let k = 0; k < (Q ? 2 : 1); k++) {
        const ring = new T.Mesh(new T.RingGeometry(hr * (0.85 + k * 0.4), hr * (2.0 + k * 0.6), 64, 1), new T.MeshBasicMaterial({ map: diskTex, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.85 - k * 0.3 }));
        const uv = ring.geometry.attributes.uv, p = ring.geometry.attributes.position; for (let i = 0; i < uv.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, (r - hr * (0.85 + k * 0.4)) / (hr * (1.15 + k * 0.2)), 0.5); }
        ring.rotation.x = 1.1 + k * 0.15; ring.userData.spinZ = 0.6 - k * 0.25; const holder = new T.Group(); holder.add(ring); holder.rotation.z = k * 0.6; hzGrp.add(holder);
      }
      sunL.color.set(0xb68cff); sunL.intensity = 0.8; amb.intensity = 0.72;
    }
    sunL.position.set(CX, -CY, 0);
  }
  // ---------- planets ----------
  function kindOf(p, i) { if (p.crystal) return 'crystal'; const k = ['rock', 'gas', 'ice', 'lava']; return k[(Math.floor(p.orbit * 97) + i * 7) % 4]; }
  function makePlanet(p, i) {
    const kind = kindOf(p, i), seg = [14, 26, 36][Q];
    const geo = kind === 'crystal' ? new T.IcosahedronGeometry(1, Q ? 1 : 0) : new T.SphereGeometry(1, seg, (seg * 0.6) | 0);
    const mat = kind === 'crystal' ? new T.MeshPhongMaterial({ color: 0xbffff0, flatShading: true, shininess: 90, specular: 0x88ffee }) : new T.MeshPhongMaterial({ map: planetTex(kind, i + 3), shininess: kind === 'ice' ? 50 : kind === 'gas' ? 12 : 6, specular: 0x333344 });
    const body = new T.Mesh(geo, mat); body.rotation.x = 0.35 + (i % 3) * 0.12;
    if (kind === 'lava') mat.emissive = new T.Color(0x000000);
    const atm = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending })); atm.position.z = -120;
    const grp = new T.Group(); grp.add(atm, body);
    let ring = null;
    if (kind === 'gas' && Q >= 1) { ring = new T.Mesh(new T.RingGeometry(1.35, 1.95, 48), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = 1.15; ring.rotation.y = 0.25; grp.add(ring); }
    let moon = null;
    if (p.home && Q >= 1) { moon = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshPhongMaterial({ color: 0xcfd4e0 })); grp.add(moon); }
    plGrp.add(grp);
    return { grp, body, atm, ring, moon, mat, kind, col: new T.Color(0x9aa3b8), own: -1, spin: 0.25 + (i % 5) * 0.08 };
  }
  function disposePlanet(o) { plGrp.remove(o.grp); o.body.geometry.dispose(); o.mat.dispose(); o.atm.material.dispose(); if (o.ring) { o.ring.geometry.dispose(); o.ring.material.dispose(); } if (o.moon) { o.moon.geometry.dispose(); o.moon.material.dispose(); } }
  const tmpC = new T.Color();
  function updPlanets(planets, COLORS, t, dt) {
    const seen = new Set();
    planets.forEach((p, i) => {
      let o = pm.get(p); if (!o) { o = makePlanet(p, i); pm.set(p, o); } seen.add(p);
      o.grp.position.set(p.x, -p.y, 0); o.body.scale.setScalar(p.r); o.body.rotation.y += dt * o.spin;
      tmpC.set(COLORS[p.owner] || '#9aa3b8');
      if (o.own !== p.owner) { o.own = p.owner; if (!o.colInit) { o.col.copy(tmpC); o.colInit = true; } }
      o.col.lerp(tmpC, Math.min(1, dt * 6));
      if (o.kind === 'crystal') o.mat.color.copy(o.col).lerp(new T.Color(0xffffff), 0.35); else o.mat.color.copy(o.col).lerp(new T.Color(0xffffff), p.owner ? 0.18 : 0.05);
      if (o.kind === 'lava') o.mat.emissive.copy(o.col).multiplyScalar(0.18);
      if (p.flash > 0) { const f = Math.min(0.7, p.flash); o.mat.emissive.setRGB(f, f, f); } else if (o.kind !== 'lava') o.mat.emissive.setRGB(0, 0, 0);
      o.atm.material.color.copy(o.col); o.atm.material.opacity = p.owner ? 0.62 : 0.22; o.atm.scale.set(p.r * 4.2, p.r * 4.2, 1);
      if (o.ring) { o.ring.scale.setScalar(p.r); o.ring.material.color.copy(o.col).lerp(new T.Color(0xffffff), 0.5); }
      if (o.moon) { const a = t * 0.8 + i; o.moon.scale.setScalar(p.r * 0.2); o.moon.position.set(Math.cos(a) * p.r * 1.7, Math.sin(a) * p.r * 1.1, Math.sin(a) * p.r); }
    });
    for (const [p, o] of pm) if (!seen.has(p)) { disposePlanet(o); pm.delete(p); }
  }
  // ---------- ships ----------
  let ships = null, glowPts = null, shipMax = 0;
  function initUnits() {
    if (ships) { plGrp.remove(ships); ships.geometry.dispose(); ships.material.dispose(); ships = null; }
    if (glowPts) { plGrp.remove(glowPts); glowPts.geometry.dispose(); glowPts.material.dispose(); glowPts = null; }
    shipMax = [1200, 2500, 4000][Q];
    const geo = new T.ConeGeometry(1, 2.6, Q ? 4 : 3); geo.rotateZ(-Math.PI / 2); // nose along +x
    ships = new T.InstancedMesh(geo, new T.MeshPhongMaterial({ color: 0xffffff, shininess: 60, emissive: 0x222222 }), shipMax);
    ships.instanceMatrix.setUsage(T.DynamicDrawUsage); ships.count = 0; ships.frustumCulled = false;
    ships.instanceColor = new T.InstancedBufferAttribute(new Float32Array(shipMax * 3), 3);
    plGrp.add(ships);
    if (Q >= 1) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(shipMax * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(shipMax * 3), 3).setUsage(T.DynamicDrawUsage));
      glowPts = new T.Points(g, new T.PointsMaterial({ size: 9 * Math.min(DPR || 1, 2), sizeAttenuation: false, map: dotTex, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending })); glowPts.frustumCulled = false; plGrp.add(glowPts);
    }
  }
  const M4 = new T.Matrix4(), QQ = new T.Quaternion(), V1 = new T.Vector3(), SC = new T.Vector3(), ZA = new T.Vector3(0, 0, 1), cols = [];
  function updShips(u, COLORS, scale) {
    for (let o = 0; o < 5; o++) cols[o] = new T.Color(COLORS[o]);
    const n = Math.min(u.un, shipMax); const ic = ships.instanceColor.array; const s = 1.6 * scale; SC.set(s, s, s);
    const gp = glowPts ? glowPts.geometry.attributes.position.array : null, gc = glowPts ? glowPts.geometry.attributes.color.array : null;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(-u.uvy[i], u.uvx[i]); QQ.setFromAxisAngle(ZA, a); V1.set(u.ux[i], -u.uy[i], 40); M4.compose(V1, QQ, SC); ships.setMatrixAt(i, M4);
      const c = cols[u.uo[i]] || cols[0]; ic[i * 3] = c.r; ic[i * 3 + 1] = c.g; ic[i * 3 + 2] = c.b;
      if (gp) { gp[i * 3] = u.ux[i]; gp[i * 3 + 1] = -u.uy[i]; gp[i * 3 + 2] = 30; gc[i * 3] = c.r; gc[i * 3 + 1] = c.g; gc[i * 3 + 2] = c.b; }
    }
    ships.count = n; ships.instanceMatrix.needsUpdate = true; ships.instanceColor.needsUpdate = true;
    if (glowPts) { glowPts.geometry.setDrawRange(0, n); glowPts.geometry.attributes.position.needsUpdate = true; glowPts.geometry.attributes.color.needsUpdate = true; }
  }
  // ---------- frame ----------
  function frame(o) {
    if (!R) return false;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (o.w !== W || o.h !== H || o.dpr !== DPR) { W = o.w; H = o.h; DPR = o.dpr; R.setPixelRatio([1, Math.min(DPR, 1.5), Math.min(DPR, 2)][Q]); R.setSize(W, H, false); cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = -H; cam.updateProjectionMatrix(); bgKey = orbKey = hzKey = ''; initUnits(); }
    R.setPixelRatio([1, Math.min(DPR, 1.5), Math.min(DPR, 2)][Q]);
    const bk = o.gal + ':' + W + 'x' + H + ':' + Q; if (bk !== bgKey) { bgKey = bk; buildBg(o.gal, o.hues); }
    const ok = o.planets.map(p => p.orbit.toFixed(3)).join(',') + ':' + o.R.toFixed(1) + ':' + o.CX + ':' + o.CY; if (ok !== orbKey) { orbKey = ok; buildOrbits(o.planets, o.CX, o.CY, o.R); }
    const hk = o.hazard.kind + ':' + o.hazard.r + ':' + o.R.toFixed(1) + ':' + o.CX + ':' + o.CY + ':' + o.gal + ':' + Q; if (hk !== hzKey) { hzKey = hk; buildHazard(o.hazard, o.CX, o.CY, o.R, o.gal); }
    // animate background and hazard
    for (const c of bgGrp.children) { if (c.userData.spin) c.rotation.z += c.userData.spin * dt; if (c.userData.twinkle) c.material.opacity = 0.85 + Math.sin(o.t * 1.3) * 0.12; }
    for (const c of hzGrp.children) {
      if (c.userData.spin) c.rotation.y += c.userData.spin * dt;
      if (c.userData.pulse) c.material.opacity = c.userData.pulse * (0.85 + Math.sin(o.t * 2.2) * 0.15);
      if (c.userData.orbit) { const a = o.t * 0.5; c.position.set(Math.cos(a) * c.userData.orbit, Math.sin(a) * c.userData.orbit, 0); }
      if (c.children && c.children[0] && c.children[0].userData.spinZ) c.children[0].rotation.z += c.children[0].userData.spinZ * dt;
    }
    updPlanets(o.planets, o.COLORS, o.t, dt);
    updShips(o.units, o.COLORS, o.UI || 1);
    R.render(scene, cam);
    // auto quality: measure the first seconds of real play
    if (gfx === 'auto' && !fps.done && o.playing) {
      fps.t += dt; fps.n++; fps.sum += dt;
      if (fps.t > 3) { const f = fps.n / fps.sum; if (f < 45 && Q > 0 && fps.tries < 2) { fps.tries++; applyQ(Q - 1); } else fps.done = true; fps.n = 0; fps.sum = 0; fps.t = 0; }
    }
    return true;
  }
  window.Space3D = { init, frame, setQ, get gfx() { return gfx; }, get q() { return Q; },  blank() { if (R) { R.clear(); } } };
})();
