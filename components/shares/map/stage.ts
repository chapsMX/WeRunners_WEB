// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/stage.ts).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export interface Inset { top: number; right: number; bottom: number; left: number }
export interface Label { el: HTMLElement; at: THREE.Vector3 }

/** A canvas, a camera and a layer of HTML labels. Draws only when something changed. */
export class Stage {
  host: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 3000);
  controls: OrbitControls;
  /** On a phone the finger scrolls the page, so the map doesn't take it. */
  readonly touch = matchMedia('(pointer: coarse)').matches;
  layer = document.createElement('div');
  labels: Label[] = [];
  inset: Inset = { top: 0, right: 0, bottom: 0, left: 0 };
  w = 1; h = 1;
  /** While true the scene moves the camera itself and the controls stay out. */
  protected flying = false;
  private raf = 0; private last = 0; private seen: ResizeObserver; protected dead = false;

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.layer.className = 'stage-labels';
    host.append(this.renderer.domElement, this.layer);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: !calm(), dampingFactor: 0.09, maxPolarAngle: 1.45, zoomSpeed: 0.7 });
    if (this.touch) { this.controls.enabled = false; this.renderer.domElement.style.touchAction = 'auto'; }
    this.controls.addEventListener('change', () => this.wake());
    this.seen = new ResizeObserver(() => this.resize());
    this.seen.observe(host);
  }

  private resize() {
    const r = this.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.w = r.width; this.h = r.height;
    this.renderer.setSize(r.width, r.height);
    this.onResize();
    this.wake();
  }
  protected onResize() { this.camera.aspect = this.w / this.h; this.offset(); }
  /** Shifts the picture so its centre sits in the space the panels leave free. */
  offset() {
    const { top, right, bottom, left } = this.inset;
    this.camera.setViewOffset(this.w, this.h, (right - left) / 2, (bottom - top) / 2, this.w, this.h);
    this.camera.updateProjectionMatrix();
  }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame((n) => this.tick(n)); }
  private tick(now: number) {
    this.raf = 0;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000 || 0.016));
    this.last = now;
    const more = this.frame(dt, now);
    if (!this.flying) this.controls.update();
    this.draw();
    const v = new THREE.Vector3();
    for (const { el, at } of this.labels) {
      v.copy(at).project(this.camera);
      const x = ((v.x + 1) / 2) * this.w;
      // Place names stay out from under the panels.
      el.hidden = v.z > 1 || ((el.classList.contains('place') || el.classList.contains('tag-peak')) && (x < this.inset.left + 60 || x > this.w - this.inset.right - 60));
      el.style.transform = `translate(${x}px, ${((1 - v.y) / 2) * this.h}px)`;
    }
    if (more) this.wake();
  }
  protected draw() { this.renderer.render(this.scene, this.camera); }
  /** Return true to keep animating. */
  protected frame(_dt: number, _now: number): boolean { return false; }

  label(text: string, at: THREE.Vector3, cls = '') {
    const el = document.createElement('span'), inner = document.createElement('b');
    el.className = `stage-label ${cls}`; inner.textContent = text; el.append(inner);
    this.layer.append(el);
    const l = { el, at };
    this.labels.push(l);
    return l;
  }
  dropLabels(which: (l: Label) => boolean) { this.labels = this.labels.filter((l) => { const drop = which(l); if (drop) l.el.remove(); return !drop; }); }
  clearLabels() { this.labels.forEach((l) => l.el.remove()); this.labels = []; }

  /** Moves the camera back along `dir` until every point fits inside the free space. */
  fit(points: THREE.Vector3[], dir: THREE.Vector3, target = new THREE.Vector3(), pad = 1.08) {
    const { top, right, bottom, left } = this.inset, kx = Math.max(0.2, (this.w - left - right) / this.w), ky = Math.max(0.2, (this.h - top - bottom) / this.h);
    const cam = this.camera.clone();
    cam.clearViewOffset(); cam.aspect = this.w / this.h; cam.updateProjectionMatrix();
    const n = dir.clone().normalize(), v = new THREE.Vector3(), view = new THREE.Vector3();
    let lo = 1, hi = 1500;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2;
      cam.position.copy(target).addScaledVector(n, d); cam.lookAt(target); cam.updateMatrixWorld();
      const ok = points.every((p) => { view.copy(p).applyMatrix4(cam.matrixWorldInverse); v.copy(p).project(cam); return view.z < 0 && Math.abs(v.x) * pad < kx && Math.abs(v.y) * pad < ky; });
      if (ok) hi = d; else lo = d;
    }
    return target.clone().addScaledVector(n, hi);
  }

  /** Like `fit`, but also slides the target until the points sit in the middle: perspective makes the near half bigger. */
  fitCentered(points: THREE.Vector3[], dir: THREE.Vector3, pad = 1.08) {
    const target = new THREE.Vector3(), cam = this.camera.clone(), v = new THREE.Vector3(), right = new THREE.Vector3(dir.z, 0, -dir.x).normalize(), ahead = new THREE.Vector3(-dir.x, 0, -dir.z).normalize(), tilt = dir.clone().normalize().y;
    let position = target.clone();
    for (let i = 0; i < 6; i++) {
      position = this.fit(points, dir, target, pad);
      cam.clearViewOffset(); cam.aspect = this.w / this.h; cam.position.copy(position); cam.lookAt(target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const xs: number[] = [], ys: number[] = [];
      for (const p of points) { v.copy(p).project(cam); xs.push(v.x); ys.push(v.y); }
      const half = position.distanceTo(target) * Math.tan((cam.fov * Math.PI) / 360), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (i < 5) target.addScaledVector(right, mx * half * cam.aspect * 0.8).addScaledVector(ahead, ((my * half) / Math.max(0.3, tilt)) * 0.8);
    }
    return { position, target };
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf); this.seen.disconnect(); this.controls.dispose();
    disposeTree(this.scene);
    this.renderer.dispose(); this.renderer.forceContextLoss();
    this.renderer.domElement.remove(); this.layer.remove();
  }
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o: THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] }) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); }
  });
}
let gl: boolean | null = null;
export function hasWebGL() {
  if (gl == null) { const c = document.createElement('canvas').getContext('webgl2'); gl = !!c; c?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return gl;
}
