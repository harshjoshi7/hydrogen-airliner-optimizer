// 3D view: hydrogen on the left half, kerosene on the right, each turning about itself at the same scale, with see-through
// skins so the fuel shows. One camera draws both; the coloured halves are the page behind a clear canvas.
// The outline is a sketch built from the sized dimensions (length, diameter, wing, tail, thrust, tank volume).
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const FT = 0.3048, SWEEP = Math.tan(30 * Math.PI / 180), TAPER = 0.3;
export const COLOURS = { LH2: 0x1b86c6, JetA: 0xd24e00 };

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

function capsule(x, length, r) {
  const end = Math.min(r / 2, length / 2), p = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; p.push([x + end * (1 - Math.cos(a)), r * Math.sin(a)]); }
  for (let i = 8; i >= 0; i--) { const a = Math.PI / 2 * i / 8; p.push([x + length - end * (1 - Math.cos(a)), r * Math.sin(a)]); }
  return lathe(p);
}

export class AircraftScene {
  constructor(canvas) {
    this.canvas = canvas;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      this.renderer.autoClear = false;
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    } catch { this.renderer = null; }                    // no WebGL: the page shows a note and keeps its figures
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 2000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    canvas.style.touchAction = 'pan-y';                  // a finger moving up or down still scrolls the page
    this.controls.maxDistance = 600;
    this.controls.minDistance = 25;
    this.controls.addEventListener('change', () => this.draw());
    this.controls.addEventListener('start', () => { this.moved = true; });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb0bb, 2.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-40, 90, 50);
    this.scene.add(sun);
    this.skin = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
    this.shell = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide });
    this.engine = new THREE.MeshStandardMaterial({ color: 0x2c4258, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
    this.cabin = new THREE.MeshStandardMaterial({ color: 0x8ea1ae, roughness: 0.9 });
    this.fuel = Object.fromEntries(Object.entries(COLOURS).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })]));
    this.planes = new THREE.Group();
    this.scene.add(this.planes);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  build(a) {
    const g = new THREE.Group(), add = (geo, mat) => g.add(new THREE.Mesh(geo, mat));
    const L = a.length * FT, D = a.D * FT, R = D / 2, S = a.S * FT * FT, b = a.span * FT, foam = a.foam_ft * FT;
    const nose = 1.5 * D, tail = 2.6 * D, hull = [];
    for (let i = 0; i <= 16; i++) hull.push([nose * i / 16, R * Math.sqrt(1 - (1 - i / 16) ** 2)]);
    for (let i = 0; i <= 16; i++) hull.push([L - tail + tail * i / 16, R * (1 - 0.94 * (i / 16) ** 1.9)]);
    add(lathe(hull), this.shell);
    // tanks: 40% of the hydrogen ahead of the cabin and 60% behind
    const inner = R - foam - 0.25 * FT, tanks = a.tank_length * FT;
    const front = 1.05 * D, fwd = 0.4 * tanks, aft = 0.6 * tanks, cabin0 = front + fwd + 0.15 * D;
    const cabin1 = L - 1.75 * D - aft - 0.15 * D;
    if (tanks) {
      add(capsule(front, fwd, inner), this.fuel.LH2);
      add(capsule(cabin1 + 0.15 * D, aft, Math.min(inner, R * 0.93)), this.fuel.LH2);
    }
    const deck = new THREE.BoxGeometry(cabin1 - cabin0, 0.12 * D, 1.55 * R);
    deck.translate((cabin0 + cabin1) / 2, -0.18 * R, 0);
    add(deck, this.cabin);
    if (D > 6.4) { const upper = deck.clone(); upper.translate(0, 0.62 * R, 0); add(upper, this.cabin); }
    // wing
    const root = 2 * S / (b * (1 + TAPER)), low = -0.62 * R, mid = L * 0.47, x0 = mid - 0.25 * root - 0.2 * b * SWEEP;
    const le = y => x0 + 0.25 * root + y * SWEEP - 0.25 * chord(y), chord = y => root * (1 - (1 - TAPER) * 2 * y / b);
    const dihedral = 0.09;
    for (const s of [1, -1]) {
      add(surface([le(0), low, 0, root], [le(b / 2), low + dihedral * b / 2, s * b / 2, chord(b / 2)], 0.1, ''), a.fuel === 'JetA' ? this.shell : this.skin);
      if (a.fuel === 'JetA') {
        const y0 = 0.02 * b, y1 = 0.42 * b;
        add(surface([le(y0) + 0.15 * chord(y0), low + dihedral * y0, s * y0, 0.5 * chord(y0)], [le(y1) + 0.15 * chord(y1), low + dihedral * y1, s * y1, 0.5 * chord(y1)], 0.13, ''), this.fuel.JetA);
      }
      // tailplane, aspect ratio 4.5
      const bh = Math.sqrt(4.5 * a.sh) * FT, ch = 2 * a.sh * FT * FT / (bh * (1 + TAPER));
      add(surface([L - 0.45 * D - ch, 0.25 * R, 0, ch], [L - 0.45 * D - ch + bh / 2 * SWEEP + 0.2 * ch, 0.25 * R + 0.05 * bh, s * bh / 2, TAPER * ch], 0.09, ''), this.skin);
      // engines
      const out = a.engines === 2 ? [0.17] : [0.17, 0.32], T = a.thrust, len = 0.213 * T ** 0.45 * FT, dia = len * 0.33;
      for (const f of out) {
        const y = f * b, x = le(y) - 0.55 * len;
        const pod = lathe([[0, 0.42 * dia], [0.08 * len, 0.5 * dia], [0.45 * len, 0.5 * dia], [len, 0.27 * dia]], 24);
        pod.translate(x, low + dihedral * y - 0.62 * dia, s * y);
        add(pod, this.engine);
      }
    }
    const bv = Math.sqrt(1.6 * a.sv) * FT, cv = 2 * a.sv * FT * FT / (bv * (1 + TAPER));
    add(surface([L - 0.4 * D - cv, 0.45 * R, 0, cv], [L - 0.4 * D - cv + bv * 0.75, 0.45 * R + bv, 0, TAPER * cv], 0.09, 'up'), this.skin);
    return g;
  }

  show(pair) {
    this.planes.traverse(o => o.geometry?.dispose());
    this.planes.clear();
    this.pair = ['LH2', 'JetA'].map(f => {
      if (!pair[f]) return null;
      const g = this.build(pair[f]);
      g.rotation.y = -Math.PI / 2;
      g.position.z = -pair[f].length * FT / 2;                    // turns about its middle; nose away from the viewer
      const holder = new THREE.Group();
      holder.add(g);
      this.planes.add(holder);
      return holder;
    });
    const all = Object.values(pair).filter(Boolean);
    this.size = all.length ? { span: Math.max(...all.map(a => a.span)) * FT, long: Math.max(...all.map(a => a.length)) * FT } : null;
    if (!this.moved) this.home(); else this.draw();
  }

  // The clear space on either side of the result card, or two halves above it on a narrow page
  frames() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    return w > 760 ? { w: Math.max(0.29 * w, (w - 470) / 2), h: 0.8 * h, y: 0.2 * h } : { w: w / 2, h: h - 84, y: 0 };
  }

  home() {
    this.moved = false;
    if (!this.size) return;
    const { w, h } = this.frames(), t = Math.tan(this.camera.fov * Math.PI / 360);
    const d = Math.max(1.12 * this.size.span / (2 * t * w / h), 1.12 * this.size.long / (2 * t)) + 6;
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 0.9 * d, 0.44 * d);
    this.controls.update();
    this.draw();
  }

  resize() {
    const box = this.canvas.parentElement, w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    this.renderer?.setSize(w, h, false);
    const f = this.frames();
    this.camera.aspect = f.w / f.h;
    this.camera.updateProjectionMatrix();
    if (!this.moved) this.home(); else this.draw();
  }

  draw() {
    const r = this.renderer;
    if (!r || !this.pair) return;
    const f = this.frames(), W = this.canvas.clientWidth;
    r.setScissorTest(false);
    r.clear();
    r.setScissorTest(true);
    this.pair.forEach((p, i) => {
      if (!p) return;
      this.pair.forEach(q => { if (q) q.visible = q === p; });
      const x = i ? W - f.w : 0;
      r.setViewport(x, f.y, f.w, f.h);                           // measured from the bottom of the canvas
      r.setScissor(x, f.y, f.w, f.h);
      r.render(this.scene, this.camera);
    });
  }
}
