import * as THREE from 'three';
import { FinaleCells } from './FinaleCells';

export interface FinaleCameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

const CX = 0, CZ = -22;
const TOWER_BASE = -38, TOWER_TOP = 42;
const TOWER_H = TOWER_TOP - TOWER_BASE;
const TOWER_MID = (TOWER_TOP + TOWER_BASE) * 0.5;
const CONDUIT_COUNT = 22, PARTICLES_PER_CONDUIT = 3;
const ARC_COUNT = 6, ARC_SEGMENTS = 12;
const ACT_BLEND = 1.8;

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3(), _mid = new THREE.Vector3();
const _pA = new THREE.Vector3(), _lA = new THREE.Vector3();
const _pB = new THREE.Vector3(), _lB = new THREE.Vector3();

interface StreamLayer { tex: THREE.CanvasTexture; speed: number; }
interface Conduit { curve: THREE.CatmullRomCurve3; offsets: number[]; }
interface ArcState { pts: THREE.Vector3[]; life: number; age: number; thick: number; }

function get2D(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('FinaleTower: 2D canvas context unavailable');
  return ctx;
}

/** Cubic Hermite (zero end tangents) for silky camera transitions. */
function hermite(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export class FinaleTower {
  public readonly group = new THREE.Group();
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly cells: FinaleCells;
  private readonly boxGeo: THREE.BoxGeometry;
  private readonly darkMat: THREE.MeshBasicMaterial;
  private readonly midMat: THREE.MeshBasicMaterial;
  private readonly streamLayers: StreamLayer[] = [];
  private readonly conduits: Conduit[] = [];
  private readonly arcs: ArcState[] = [];
  private readonly arcDummy = new THREE.Object3D();

  private scanRing!: THREE.Mesh;
  private scanHalo!: THREE.Mesh;
  private scanMat!: THREE.MeshBasicMaterial;
  private scanHaloMat!: THREE.MeshBasicMaterial;
  private entropyGeo!: THREE.BufferGeometry;
  private entropyPos!: Float32Array;
  private entropyAttr!: THREE.BufferAttribute;
  private arcMesh!: THREE.InstancedMesh;
  private arcMat!: THREE.MeshBasicMaterial;

  private flash = 0;
  private act = 0;
  private prevAct = 0;
  private blendT = 1;

  constructor() {
    this.boxGeo = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.darkMat = this.mat(0x111613);
    this.midMat = this.mat(0x232c25);

    this.cells = new FinaleCells(CX, CZ);
    this.group.add(this.cells.group);

    this.buildTower();
    this.buildScanner();
    this.buildConduits();
    this.buildArcs();
    this.updateArcs(0);
  }

  private buildTower(): void {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.18;
      const outer = new THREE.Mesh(this.boxGeo, i % 2 === 0 ? this.darkMat : this.midMat);
      outer.position.set(CX + Math.sin(a) * 2.5, TOWER_MID, CZ + Math.cos(a) * 2.5);
      outer.scale.set(0.62, TOWER_H, 0.62);
      this.group.add(outer);
      const inner = new THREE.Mesh(this.boxGeo, this.darkMat);
      inner.position.set(CX + Math.sin(a + 0.4) * 1.9, TOWER_MID, CZ + Math.cos(a + 0.4) * 1.9);
      inner.scale.set(0.28, TOWER_H, 0.28);
      this.group.add(inner);
    }

    const ringGeo = this.track(new THREE.TorusGeometry(2.74, 0.2, 4, 16));
    for (let i = 0; i < 11; i++) {
      const ring = new THREE.Mesh(ringGeo, this.midMat);
      ring.position.set(CX, -35 + i * 7.4, CZ);
      ring.rotation.x = Math.PI / 2;
      this.group.add(ring);
    }

    const cores: ReadonlyArray<[number, number, number, number, number]> = [
      [1.5, 10, 0.55, 0.95, 0xa8fff2],
      [2.0, 5, -0.38, 0.5, 0x54d9c8],
    ];
    for (const [r, repY, speed, opacity, color] of cores) {
      const tex = this.createStreamTexture();
      tex.repeat.set(2, repY);
      this.streamLayers.push({ tex, speed });
      const mat = this.track(new THREE.MeshBasicMaterial({
        map: tex, color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false, toneMapped: false,
      }));
      const core = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(r, r, TOWER_H, 12, 1, true)),
        mat,
      );
      core.position.set(CX, TOWER_MID, CZ);
      core.renderOrder = 2;
      this.group.add(core);
    }
  }

  private buildScanner(): void {
    this.scanMat = this.mat(0xff2b38);
    this.scanRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(3.35, 0.32, 6, 36)),
      this.scanMat,
    );
    this.scanRing.rotation.x = Math.PI / 2;
    this.scanRing.position.set(CX, 0, CZ);
    this.group.add(this.scanRing);

    this.scanHaloMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xff2b38, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.scanHalo = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(3.35, 1.0, 6, 28)),
      this.scanHaloMat,
    );
    this.scanHalo.rotation.x = Math.PI / 2;
    this.scanHalo.position.set(CX, 0, CZ);
    this.scanHalo.renderOrder = 1;
    this.group.add(this.scanHalo);
  }

  private buildConduits(): void {
    const pipeMat = this.mat(0x0c100e);
    const total = CONDUIT_COUNT * PARTICLES_PER_CONDUIT;
    this.entropyPos = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const cyan = new THREE.Color(0.35, 0.95, 0.88);
    const warm = new THREE.Color(0.72, 1.0, 0.4);

    for (let i = 0; i < CONDUIT_COUNT; i++) {
      // Leave the +Z opening (entry to the player's block) free of pipes.
      const a = 0.55 + (i / (CONDUIT_COUNT - 1)) * (Math.PI * 2 - 1.1);
      const y0 = -11 + ((i * 5) % 21);
      const y1 = THREE.MathUtils.clamp(y0 * 0.5, -15, 15);
      const sx = Math.sin(a), sz = Math.cos(a);
      const pts = [
        new THREE.Vector3(CX + sx * 13.4, y0, CZ + sz * 13.4),
        new THREE.Vector3(CX + sx * 10.2, y0 - 1.7, CZ + sz * 10.2),
        new THREE.Vector3(CX + sx * 5.8, y1 - 2.2, CZ + sz * 5.8),
        new THREE.Vector3(CX + sx * 2.7, y1, CZ + sz * 2.7),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      this.group.add(new THREE.Mesh(
        this.track(new THREE.TubeGeometry(curve, 20, 0.34, 6, false)),
        pipeMat,
      ));

      const offsets: number[] = [];
      for (let k = 0; k < PARTICLES_PER_CONDUIT; k++) {
        offsets.push((k / PARTICLES_PER_CONDUIT + i * 0.137) % 1);
        const idx = (i * PARTICLES_PER_CONDUIT + k) * 3;
        const c = k % 2 === 0 ? cyan : warm;
        colors[idx] = c.r; colors[idx + 1] = c.g; colors[idx + 2] = c.b;
      }
      this.conduits.push({ curve, offsets });
    }

    this.entropyGeo = this.track(new THREE.BufferGeometry());
    this.entropyAttr = new THREE.BufferAttribute(this.entropyPos, 3);
    this.entropyGeo.setAttribute('position', this.entropyAttr);
    this.entropyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pMat = this.track(new THREE.PointsMaterial({
      size: 0.55, sizeAttenuation: true, vertexColors: true,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    }));
    pMat.fog = false;
    const points = new THREE.Points(this.entropyGeo, pMat);
    points.frustumCulled = false;
    this.group.add(points);
    this.updateEntropy(0);
  }

  private buildArcs(): void {
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    this.arcMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xd6fbff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.arcMesh = this.track(new THREE.InstancedMesh(geo, this.arcMat, ARC_COUNT * ARC_SEGMENTS));
    this.arcMesh.frustumCulled = false;
    this.arcMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.arcMesh);

    for (let i = 0; i < ARC_COUNT; i++) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= ARC_SEGMENTS; s++) pts.push(new THREE.Vector3());
      const arc: ArcState = { pts, life: 0.12, age: 0, thick: 0.18 };
      this.arcs.push(arc);
      this.resetArc(arc, false);
      arc.age = Math.random() * arc.life;
    }
  }

  private resetArc(arc: ArcState, triggerFlash: boolean): void {
    const ta = Math.random() * Math.PI * 2;
    const ay = -15 + Math.random() * 36;
    const a = _v0.set(CX + Math.sin(ta) * 2.65, ay, CZ + Math.cos(ta) * 2.65);
    const conduit = this.conduits[Math.floor(Math.random() * this.conduits.length)];
    if (conduit === undefined) return;
    const b = conduit.curve.getPointAt(0.12 + Math.random() * 0.55, _v2);

    _dir.copy(b).sub(a);
    const len = _dir.length();
    _dir.multiplyScalar(1 / Math.max(len, 1e-4));
    _v1.crossVectors(_dir, Math.abs(_dir.y) > 0.92 ? X_AXIS : Y_AXIS).normalize();
    _v3.crossVectors(_dir, _v1).normalize();
    const amp = Math.max(0.65, len * 0.15);

    for (let s = 0; s <= ARC_SEGMENTS; s++) {
      const k = s / ARC_SEGMENTS;
      const env = Math.sin(Math.PI * k);
      const p = arc.pts[s];
      p.copy(a).lerp(b, k);
      p.addScaledVector(_v1, (Math.random() - 0.5) * 2 * amp * env);
      p.addScaledVector(_v3, (Math.random() - 0.5) * 2 * amp * env);
    }
    arc.thick = 0.14 + Math.random() * 0.1;
    arc.life = 0.08 + Math.random() * 0.16;
    arc.age = 0;
    if (triggerFlash) this.flash = Math.max(this.flash, 0.65 + Math.random() * 0.35);
  }

  private updateEntropy(elapsed: number): void {
    const arr = this.entropyPos;
    let idx = 0;
    for (const conduit of this.conduits) {
      for (const off of conduit.offsets) {
        const t = (off + elapsed * 0.28) % 1;
        conduit.curve.getPointAt(t, _v0);
        arr[idx] = _v0.x;
        arr[idx + 1] = _v0.y;
        arr[idx + 2] = _v0.z;
        idx += 3;
      }
    }
    this.entropyAttr.needsUpdate = true;
  }

  private updateArcs(dt: number): void {
    const dummy = this.arcDummy;
    for (let i = 0; i < ARC_COUNT; i++) {
      const arc = this.arcs[i];
      if (arc === undefined) continue;
      arc.age += dt;
      if (arc.age >= arc.life) this.resetArc(arc, true);
      const th = arc.thick;
      for (let s = 0; s < ARC_SEGMENTS; s++) {
        const p0 = arc.pts[s], p1 = arc.pts[s + 1];
        _mid.copy(p0).add(p1).multiplyScalar(0.5);
        _dir.copy(p1).sub(p0);
        const segLen = _dir.length();
        _dir.multiplyScalar(1 / Math.max(segLen, 1e-4));
        const flick = 0.95 + Math.random() * 0.1;
        dummy.position.copy(_mid);
        dummy.position.x += (Math.random() - 0.5) * 0.06;
        dummy.position.y += (Math.random() - 0.5) * 0.06;
        dummy.position.z += (Math.random() - 0.5) * 0.06;
        dummy.quaternion.setFromUnitVectors(Z_AXIS, _dir);
        dummy.scale.set(th * flick, th * flick, segLen * 1.02);
        dummy.updateMatrix();
        this.arcMesh.setMatrixAt(i * ARC_SEGMENTS + s, dummy.matrix);
      }
    }
    this.arcMesh.instanceMatrix.needsUpdate = true;
  }

  public setAct(actIndex: number): void {
    const next = Math.max(0, Math.min(4, Math.floor(actIndex)));
    if (next === this.act) return;
    this.prevAct = this.act;
    this.act = next;
    this.blendT = 0;
  }

  public update(dt: number, elapsed: number): void {
    this.cells.update(dt, elapsed);
    if (this.blendT < 1) this.blendT = Math.min(1, this.blendT + dt / ACT_BLEND);

    const scanT = 0.5 - 0.5 * Math.cos(elapsed * 0.75);
    const scanY = -18 + scanT * 40;
    this.scanRing.position.y = scanY;
    this.scanHalo.position.y = scanY;
    this.scanHaloMat.opacity = 0.1 + 0.1 * scanT + 0.05 * Math.sin(elapsed * 3.4);
    this.scanMat.color.setRGB(1.0, 0.17 + 0.08 * Math.sin(elapsed * 2.2), 0.22);

    for (const layer of this.streamLayers) layer.tex.offset.y += layer.speed * dt;
    this.updateEntropy(elapsed);
    this.updateArcs(dt);

    this.flash = Math.max(0, this.flash - dt * 7.8);
    const f = this.flash;
    this.arcMat.color.setRGB(0.7 + 0.3 * f, 0.92 + 0.08 * f, 1.0);
  }

  public getFlashIntensity(): number {
    return this.flash;
  }

  public getCameraPose(elapsed: number, wallOpenProgress: number): FinaleCameraPose {
    const s = hermite(this.blendT);
    const fovA = this.actPose(this.prevAct, wallOpenProgress, _pA, _lA);
    const fovB = this.actPose(this.act, wallOpenProgress, _pB, _lB);
    const pos = _pA.clone().lerp(_pB, s);
    const look = _lA.clone().lerp(_lB, s);
    const fov = THREE.MathUtils.lerp(fovA, fovB, s);

    pos.x += Math.sin(elapsed * 0.63) * 0.03;
    pos.y += Math.sin(elapsed * 0.81 + 1.1) * 0.02;
    look.y += Math.sin(elapsed * 0.57 + 0.4) * 0.07;
    return { pos, look, fov };
  }

  private actPose(
    act: number,
    wallOpenProgress: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): number {
    const w = THREE.MathUtils.clamp(wallOpenProgress, 0, 1);
    switch (act) {
      case 0: {
        const k = hermite(w);
        outPos.set(0, 1.6, 0.8).lerp(_v0.set(0, 1.7, -3.2), k);
        outLook.set(0, 2.4, -22).lerp(_v0.set(0, -3.2, -14), k * k);
        return THREE.MathUtils.lerp(64, 58, k);
      }
      case 1:
        outPos.set(3.4, 1.55, -9.2);
        outLook.set(4.72, 1.55, -2.65);
        return 50;
      case 2:
        outPos.set(-2.4, -1.2, -10.5);
        outLook.set(0, 6.5, -22);
        return 54;
      case 3:
        outPos.set(1.2, 2.6, -13.5);
        outLook.set(0, 1.6, -2.5);
        return 64;
      default:
        outPos.set(0, 1.58, 0.2);
        outLook.set(0, 1.8, -22);
        return 62;
    }
  }

  private createStreamTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = get2D(canvas);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 34; i++) {
      const x = Math.floor(Math.random() * 16) * 4;
      const y = Math.floor(Math.random() * 16) * 4;
      const h = 4 + Math.floor(Math.random() * 3) * 4;
      const r = Math.random();
      ctx.fillStyle = r > 0.78 ? '#ffffff' : r > 0.4 ? '#8cffee' : '#1d8f92';
      ctx.fillRect(x, y, 3, Math.min(h, 64 - y));
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.track(tex);
  }

  private mat(color: number): THREE.MeshBasicMaterial {
    return this.track(new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  public dispose(): void {
    this.cells.dispose();
    this.group.clear();
    for (const item of this.disposables) item.dispose();
    this.disposables.length = 0;
    this.conduits.length = 0;
    this.arcs.length = 0;
    this.streamLayers.length = 0;
  }
}
