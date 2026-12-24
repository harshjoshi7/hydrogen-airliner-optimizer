// 3D view: the two aircraft side by side at the same scale, with see-through skins so the fuel shows.
// The outline is a sketch built from the sized dimensions (length, diameter, wing, tail, thrust, tank volume).
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const FT = 0.3048, SWEEP = Math.tan(30 * Math.PI / 180), TAPER = 0.3;
export const COLOURS = { LH2: 0x35c8e8, JetA: 0xf2a541 };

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
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    } catch { this.renderer = null; }                    // no WebGL: the page shows a note and keeps its figures
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x11171b);
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 2000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.maxDistance = 600;
    this.controls.minDistance = 25;
    this.controls.addEventListener('change', () => this.draw());
    this.controls.addEventListener('start', () => { this.moved = true; });
    this.scene.add(new THREE.HemisphereLight(0xeaf2f6, 0x6a757c, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-40, 90, 50);
    this.scene.add(sun);
    this.skin = new THREE.MeshStandardMaterial({ color: 0xcfd8dd, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide });
    this.shell = new THREE.MeshStandardMaterial({ color: 0xcfd8dd, roughness: 0.4, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
    this.engine = new THREE.MeshStandardMaterial({ color: 0x7d8a92, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
    this.cabin = new THREE.MeshStandardMaterial({ color: 0x8b98a0, roughness: 0.9 });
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
    const all = Object.values(pair).filter(Boolean);
    if (!all.length) { this.draw(); return; }
    const span = Math.max(...all.map(a => a.span)) * FT, long = Math.max(...all.map(a => a.length)) * FT;
    this.size = { span, long, n: all.length };
    all.forEach((a, i) => {
      const g = this.build(a);
      g.rotation.y = -Math.PI / 2;                                // noses toward the viewer
      g.position.set(((all.length - 1) / 2 - i) * span * 1.06, 0, -a.length * FT / 2);     // first one on the left
      this.planes.add(g);
    });
    if (!this.moved) this.home(); else this.draw();
  }

  home() {
    this.moved = false;
    if (!this.size) return;
    const t = Math.tan(this.camera.fov * Math.PI / 360), w = this.size.n * 1.08 * this.size.span;
    const d = Math.max(w / (2 * t * this.camera.aspect) + 0.12 * this.size.long, 0.5 * this.size.long / t);
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 0.68 * d, -0.73 * d);
    this.controls.update();
    this.draw();
  }

  resize() {
    const box = this.canvas.parentElement, w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    this.renderer?.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.moved) this.home(); else this.draw();
  }

  draw() { this.renderer?.render(this.scene, this.camera); }
}
