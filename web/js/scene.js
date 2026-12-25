// 3D view: the hydrogen aircraft and the kerosene aircraft at the same scale, flying above the clouds.
// Each can turn see-through so that the fuel shows. The outline is a sketch built from the sized dimensions
// (length, diameter, wing, tail, thrust, tank volume). Metres; the noses point along -x.
import * as THREE from 'three';

const FT = 0.3048, SWEEP = Math.tan(30 * Math.PI / 180), TAPER = 0.3, RAD = Math.PI / 180;
const SUN = new THREE.Vector3(-0.35, 0.62, 0.70).normalize(), DECK = 1500, HEIGHT = 11000;
export const COLOURS = { LH2: 0x0a86e8, JetA: 0xf07a00 };

// Daytime sky over scattered cloud, drawn on a dome: each pixel looks up where its line of sight meets the layer
const SKY = `
  varying vec3 dir; uniform vec3 sun; uniform vec3 at; uniform float deck; uniform sampler2D noise; uniform float plain;
  vec3 air(vec3 d) {
    float y = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
    vec3 c = mix(vec3(0.80, 0.91, 0.98), vec3(0.36, 0.64, 0.93), smoothstep(0.0, 0.45, y)); c = mix(c, vec3(0.10, 0.34, 0.76), smoothstep(0.35, 1.0, y));
    return c + vec3(1.0, 0.96, 0.88) * (0.25 * pow(s, 10.0) + 0.6 * pow(s, 200.0));
  }
  float cloud(vec2 p) {
    float n = 0.0, a = 0.5; mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 6; i++) { n += a * texture2D(noise, p).r; p = m * p * 2.07 + 0.13; a *= 0.5; }
    return n;
  }
  void main() {
    vec3 d = normalize(dir), c = air(d);
    if (d.y < -0.002 && plain < 0.5) {
      float gap = max(at.y - deck, 60.0) / -d.y; vec2 p = (at.xz + d.xz * gap) / 90000.0;
      float n = cloud(p), lit = n - cloud(p + sun.xz * 0.004), body = smoothstep(0.50, 0.66, n);
      vec3 sea = vec3(0.07, 0.26, 0.52);
      vec3 top = mix(vec3(0.60, 0.74, 0.90), vec3(1.0), clamp(0.6 + lit * 5.0, 0.0, 1.0));
      vec3 low = mix(sea, top, body);
      c = mix(low, air(normalize(vec3(d.x, 0.004, d.z))), 1.0 - exp(-gap / 42000.0));
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

// Thin tapered surface. root and tip: [x of leading edge, y, z, chord]
function surface(root, tip, thickness, mirror) {
  const N = 14, pos = [], idx = [];
  for (const [x, y, z, c] of [root, tip]) for (let i = 0; i < 2 * N; i++) {
    const a = Math.PI * i / N, s = 0.5 * (1 + Math.cos(a)), t = thickness * c * 2.6 * Math.sqrt(s) * (1 - s) * Math.sign(Math.sin(a) || 1) * 0.5;
    pos.push(x + s * c, mirror === 'up' ? y : y + t, mirror === 'up' ? z + t : z);
  }
  for (let i = 0; i < 2 * N; i++) { const j = (i + 1) % (2 * N); idx.push(i, j, 2 * N + i, j, 2 * N + j, 2 * N + i); }
  for (let i = 1; i < 2 * N - 1; i++) idx.push(2 * N, 2 * N + i, 2 * N + i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Body of revolution along x. profile: [x, radius] pairs
function lathe(profile, segments = 40) {
  const g = new THREE.LatheGeometry(profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-3), x)), segments);
  g.rotateZ(-Math.PI / 2);
  return g;
}

// Fuselage through sections: [x, height of the middle, half height, half width (the same if left out)]
function hull(sections) {
  const N = 48, pos = [], idx = [];
  for (const [x, y, r, w = r] of sections) for (let i = 0; i < N; i++) { const a = 2 * Math.PI * i / N; pos.push(x, y + r * Math.sin(a), w * Math.cos(a)); }
  for (let s = 0; s < sections.length - 1; s++) for (let i = 0; i < N; i++) { const a = s * N + i, b = s * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class AircraftScene {
  constructor(canvas) {
    this.canvas = canvas;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = THREE.NeutralToneMapping;
    } catch { this.renderer = null; }                    // no WebGL: the page shows a note and keeps its figures
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 3000);
    const sun = new THREE.DirectionalLight(0xfff4e2, 2.6); sun.position.copy(SUN).multiplyScalar(200); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.15;
    Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 50, far: 350 }); this.scene.add(sun);
    this.buildSky();
    const paint = (color, more) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.15, side: THREE.DoubleSide, ...more });
    this.kit = ['LH2', 'JetA'].map(f => ({ body: paint(0xffffff, { transparent: true }), wing: paint(0xf4f7fa, { transparent: true }), tail: paint(COLOURS[f]), dark: paint(0x14202e, { roughness: 0.12 }), lip: paint(0xc9d2da, { metalness: 0.9, roughness: 0.2 }), glass: paint(0x5f86a8, { roughness: 0.05, metalness: 0.75 }), window: paint(0x1a2b3f, { transparent: true, roughness: 0.1 }),
      seat: new THREE.MeshStandardMaterial({ color: 0x9fb2c4, roughness: 0.9 }), fuel: new THREE.MeshPhysicalMaterial({ color: COLOURS[f], roughness: 0.25, clearcoat: 1, emissive: COLOURS[f], emissiveIntensity: 0.18 }) }));
    this.holders = [0, 1].map(() => { const h = new THREE.Group(); this.scene.add(h); return h; });
    this.t = 0;
  }

  buildSky() {
    const N = 128, px = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N * 4; i++) px[i] = 255 * Math.random();
    const noise = new THREE.DataTexture(px, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.magFilter = THREE.LinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true;
    const mat = this.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { sun: { value: SUN }, at: { value: new THREE.Vector3(0, HEIGHT, 0) }, deck: { value: DECK }, noise: { value: noise }, plain: { value: 0 } },
      vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }', fragmentShader: SKY });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat); dome.frustumCulled = false; dome.renderOrder = -10; this.scene.add(dome);
    if (!this.renderer) return;
    const pm = new THREE.PMREMGenerator(this.renderer), room = new THREE.Scene(); room.add(new THREE.Mesh(dome.geometry, mat));
    this.scene.environment = pm.fromScene(room, 0.02).texture; this.scene.environmentIntensity = 0.95;
  }

  build(a, k) {
    const g = new THREE.Group(), m = this.kit[k], add = (geo, mat, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = shadow; g.add(o); return o; };
    const L = a.length * FT, D = a.D * FT, R = D / 2, S = a.S * FT * FT, b = a.span * FT, foam = a.foam_ft * FT, ease = t => t * t * (3 - 2 * t);
    // Nose: the crown rises gently from a low tip and the chin curves away sooner, as on wide-body airliners
    const nose = 1.5 * D, tail = 3 * D, body = [], cone = [], TIP = -0.3 * R, curve = (u, p, q) => (1 - (1 - Math.min(1, u)) ** p) ** q;
    const front3 = x => { const u = x / nose, top = TIP + (R - TIP) * curve(u, 2.15, 0.68), low = TIP - (R + TIP) * curve(u, 2.8, 0.56); return [x, (top + low) / 2, Math.max(0.01, (top - low) / 2), Math.max(0.01, R * curve(u, 2.3, 0.56))]; };
    for (let i = 0; i <= 32; i++) body.push(front3(nose * (i / 32) ** 2));
    const at = t => [L - tail + tail * t, 0.78 * R * ease(t) * t, R * (1 - 0.92 * t ** 1.7)], section = x => x < nose ? front3(x) : at(Math.max(0, (x - L + tail) / tail));
    for (let i = 0; i <= 12; i++) body.push(at(0.62 * i / 12)); for (let i = 0; i <= 12; i++) cone.push(at(0.62 + 0.38 * i / 12));
    const skin = add(hull(body), m.body); skin.renderOrder = 2; add(hull(cone), m.tail);
    // cockpit windows: a dark mask with three panes a side. Corners: [part of the nose length, degrees above the side]
    const patch = (c, off) => { const n = 10, pos = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = i / n, q = j / n, mix = k => (c[0][k] * (1 - p) + c[1][k] * p) * (1 - q) + (c[3][k] * (1 - p) + c[2][k] * p) * q, [x, y, h, w] = front3(nose * mix(0)), a = mix(1) * RAD; pos.push(x - off * 0.5, y + (h + off) * Math.sin(a), (w + off) * Math.cos(a)); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); return o; };
    const PANES = [[[0.165, 88.5], [0.205, 52], [0.315, 58], [0.285, 88.5]], [[0.215, 49], [0.29, 33], [0.385, 43], [0.325, 55]], [[0.305, 30.5], [0.375, 24], [0.43, 36], [0.395, 41]]];
    const flip = c => c.map(([u, a]) => [u, 180 - a]);
    for (const side of [c => c, flip]) { for (const c of PANES) add(patch(side(c), 0.035), m.glass, false).renderOrder = 4;
      for (const c of [[[0.15, 90], [0.195, 48], [0.33, 55], [0.3, 90]], [[0.195, 48], [0.28, 30], [0.4, 42], [0.33, 55]], [[0.28, 30], [0.385, 20], [0.455, 36], [0.4, 42]]]) add(patch(side(c), 0.02), m.dark, false).renderOrder = 3; }
    // tanks: 40% of the hydrogen ahead of the cabin and 60% behind
    const inner = R - foam - 0.25 * FT, tanks = a.tank_length * FT, front = 1.3 * D, fwd = 0.4 * tanks, aft = 0.6 * tanks, cabin0 = front + fwd + 0.15 * D, cabin1 = L - 1.75 * D - aft - 0.15 * D;
    if (tanks) for (const [x0, len] of [[front, fwd], [cabin1 + 0.15 * D, aft]]) {                                  // each tank follows the skin, with the foam between them
      const cap = Math.min(inner / 2, len / 2), secs = []; for (let i = 0; i <= 40; i++) { const x = x0 + len * (0.5 - 0.5 * Math.cos(Math.PI * i / 40)), e = Math.min(x - x0, x0 + len - x), [, y, h] = section(x); secs.push([x, y, Math.max(0.02, (h - R + inner) * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, e / cap)) ** 2)))]); }
      add(hull(secs), m.fuel, false); }
    const decks = D > 6.4 ? [-0.18, 0.44] : [-0.18];
    for (const y of decks) { const f = new THREE.BoxGeometry(cabin1 - cabin0, 0.05 * D, 1.6 * R * (y > 0 ? 0.85 : 1)); f.translate((cabin0 + cabin1) / 2, (y - 0.06) * R, 0); add(f, m.seat, false);
      const n = Math.floor((cabin1 - cabin0) / 0.85), rows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.24 * R, 1.35 * R * (y > 0 ? 0.85 : 1)), m.seat, n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) rows.setMatrixAt(i, M.makeTranslation(cabin0 + 0.6 + i * 0.85, (y + 0.1) * R, 0)); g.add(rows);
      // cabin windows
      const h = (y + 0.36) * R, w = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.38, 0.06), m.window, 2 * n), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), lean = Math.asin(h / R);
      for (let i = 0; i < 2 * n; i++) { const s = i % 2 ? 1 : -1; M.compose(new THREE.Vector3(cabin0 + 0.6 + (i >> 1) * 0.85, h, s * R * Math.cos(lean)), q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s * lean), one); w.setMatrixAt(i, M); } w.renderOrder = 3; g.add(w); }
    // wing
    const root = 2 * S / (b * (1 + TAPER)), low = -0.62 * R, mid = L * 0.47, x0 = mid - 0.25 * root - 0.2 * b * SWEEP, le = y => x0 + 0.25 * root + y * SWEEP - 0.25 * chord(y), chord = y => root * (1 - (1 - TAPER) * 2 * y / b), dihedral = 0.09;
    const fairing = []; for (let i = 0; i <= 16; i++) { const t = i / 16; fairing.push([le(0) - 0.1 * root + 1.25 * root * t, low - 0.05 * R, 0.01 + 0.6 * R * Math.sqrt(Math.sin(Math.PI * t))]); } add(hull(fairing), m.wing);
    for (const s of [1, -1]) {
      const tip = le(b / 2), up = low + dihedral * b / 2, ct = chord(b / 2);
      add(surface([le(0), low, 0, root], [tip, up, s * b / 2, ct], 0.1, ''), m.wing);
      add(surface([tip, up, s * b / 2, ct], [tip + 1.1 * ct, up + 0.045 * b, s * b * 0.512, 0.35 * ct], 0.07, ''), m.tail);
      if (a.fuel === 'JetA') { const y0 = 0.02 * b, y1 = 0.42 * b; add(surface([le(y0) + 0.15 * chord(y0), low + dihedral * y0, s * y0, 0.5 * chord(y0)], [le(y1) + 0.15 * chord(y1), low + dihedral * y1, s * y1, 0.5 * chord(y1)], 0.13, ''), m.fuel, false); }
      const bh = Math.sqrt(4.5 * a.sh) * FT, ch = 2 * a.sh * FT * FT / (bh * (1 + TAPER));                        // tailplane, aspect ratio 4.5
      add(surface([L - 0.45 * D - ch, 0.5 * R, 0, ch], [L - 0.45 * D - ch + bh / 2 * SWEEP + 0.2 * ch, 0.5 * R + 0.05 * bh, s * bh / 2, TAPER * ch], 0.09, ''), m.wing);
      const out = Math.round(a.engines) === 2 ? [0.17] : [0.17, 0.32], len = 0.213 * a.thrust ** 0.45 * FT, dia = len * 0.42;
      for (const f of out) {
        const y = f * b, x = le(y) - 0.62 * len, put = o => o.translate(x, low + dihedral * y - 0.66 * dia, s * y);
        add(put(lathe([[0.05 * len, 0.4 * dia], [0, 0.44 * dia], [0.03 * len, 0.48 * dia]], 40)), m.lip); add(put(lathe([[0.03 * len, 0.48 * dia], [0.3 * len, 0.53 * dia], [0.75 * len, 0.42 * dia], [0.76 * len, 0.34 * dia]], 40)), m.wing);
        add(put(lathe([[0.1 * len, 0], [0.18 * len, 0.1 * dia], [0.19 * len, 0.42 * dia]], 32)), m.dark); add(put(lathe([[0.7 * len, 0.27 * dia], [1.02 * len, 0.15 * dia], [1.12 * len, 0]], 24)), m.dark);
        const py = new THREE.BoxGeometry(0.75 * len, 0.45 * dia, 0.09 * dia); py.translate(x + 0.65 * len, low + dihedral * y - 0.12 * dia, s * y); add(py, m.wing);
      }
    }
    const bv = Math.sqrt(1.6 * a.sv) * FT, cv = 2 * a.sv * FT * FT / (bv * (1 + TAPER));
    add(surface([L - 0.55 * D - cv, 0.6 * R, 0, cv], [L - 0.55 * D - cv + bv * 0.75, 0.6 * R + bv, 0, TAPER * cv], 0.09, 'up'), m.tail);
    return g;
  }

  // new sizes for both aircraft; a missing one is left out
  set(pair) {
    this.holders.forEach((h, k) => {
      h.traverse(o => { o.geometry?.dispose(); o.dispose?.(); }); h.clear();
      const a = [pair.LH2, pair.JetA][k]; if (!a) return;
      const g = this.build(a, k); g.position.x = -a.length * FT / 2; h.add(g);
    });
    const all = Object.values(pair).filter(Boolean);
    this.fit = all.length ? { span: Math.max(...all.map(a => a.span)) * FT, long: Math.max(...all.map(a => a.length)) * FT } : { span: 60, long: 60 };
  }

  // v: az, el (degrees, seen from), wide, tall (what must fit, m, across and down), ox, oy (shift, half screens), open (see-through), k (kerosene aircraft in view), gap (distance between them, spans)
  show(v, now, calm) {
    const { holders: [h, j], kit, fit } = this; if (!fit) return;
    const sway = calm ? 0 : 1, z = v.gap * fit.span * 1.06;
    h.position.set(0, sway * 0.35 * Math.sin(now / 1700), z / 2 * v.k); j.position.set(0, sway * 0.35 * Math.sin(now / 1900 + 2), -z / 2 - (1 - v.k) * fit.span * 3);
    h.rotation.x = sway * 0.012 * Math.sin(now / 2300); j.rotation.x = sway * 0.012 * Math.sin(now / 2600 + 1); j.visible = v.k > 0.01;
    for (const m of kit) { m.body.opacity = 1 - 0.66 * v.open; m.window.opacity = 1 - 0.7 * v.open; m.body.depthWrite = v.open < 0.05; }
    kit[1].wing.opacity = 1 - 0.6 * v.open * v.k; kit[1].wing.depthWrite = v.open * v.k < 0.05;
    const c = this.camera, a = v.az * RAD, e = Math.min(v.el, 89.5) * RAD, t = Math.tan(c.fov * RAD / 2), d = Math.max(v.wide / (2 * t * c.aspect), v.tall / (2 * t));
    c.position.set(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d); c.lookAt(0, 0, 0);
    c.setViewOffset(this.W, this.H, -v.ox * this.W / 2, v.oy * this.H / 2, this.W, this.H);
    this.sky.uniforms.at.value.x = calm ? 0 : -now * 0.5;
    c.updateMatrixWorld(); this.renderer?.render(this.scene, c);
  }

  size(w, h) { this.W = w; this.H = h; this.renderer?.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
}
