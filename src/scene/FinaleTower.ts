import * as THREE from 'three';

export interface FinaleCameraPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

interface Arc { attr: THREE.BufferAttribute; pos: Float32Array; }
interface SpinRing { mesh: THREE.Mesh; axis: THREE.Vector3; speed: number; }

const CX = 0, CZ = -22;
const INNER_R = 12.5, OUTER_R = 17.5;
const INNER_COUNT = 26, OUTER_COUNT = 32;
const INNER_LEVELS = 12, OUTER_LEVELS = 10;
const LEVEL_SPAN = 38, TOWER_MIN = -32, TOWER_MAX = 34;
const ARC_COUNT = 8, ARC_POINTS = 16, ARC_INTERVAL = 0.05, ARC_START_R = 1.8;
const PARTICLE_COUNT = 900, MIN_CAM_Z = -4.5, GAP_COS = 0.86;

function pixelTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return tex;
}

function makeOfficeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  if (g !== null) {
    g.fillStyle = '#050d12'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#0e1e26'; g.fillRect(5, 5, 54, 54);
    g.strokeStyle = '#38e8d8'; g.lineWidth = 3; g.strokeRect(2.5, 2.5, 59, 59);
    g.strokeStyle = 'rgba(80,240,255,0.5)'; g.lineWidth = 1; g.strokeRect(8.5, 8.5, 47, 47);
    g.fillStyle = '#16252c'; g.fillRect(7, 45, 50, 5);
    g.fillStyle = '#2ff0d0'; g.fillRect(7, 45, 50, 1);
    g.fillStyle = '#0a2b1d'; g.fillRect(37, 27, 19, 15);
    g.fillStyle = '#5aff9a'; g.fillRect(40, 30, 13, 2); g.fillRect(40, 34, 9, 2); g.fillRect(40, 38, 11, 2);
    g.fillStyle = '#02070a'; g.beginPath(); g.arc(24, 26, 5.5, 0, Math.PI * 2); g.fill(); g.fillRect(16, 31, 17, 14);
    g.fillStyle = '#0b171d'; g.fillRect(13, 33, 4, 12);
  }
  return pixelTexture(c);
}

function makeShaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  if (g !== null) {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#03070a'); grad.addColorStop(0.5, '#08161d'); grad.addColorStop(1, '#010405');
    g.fillStyle = grad; g.fillRect(0, 0, 32, 128);
    for (let y = 0; y < 128; y += 4) {
      g.fillStyle = y % 8 === 0 ? 'rgba(48,150,160,0.18)' : 'rgba(8,32,40,0.5)'; g.fillRect(0, y, 32, 2);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(130,225,235,0.22)'; g.fillRect((i * 7) % 32, (i * 13) % 128, 1, 3);
    }
  }
  return pixelTexture(c);
}

function makeCoreTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  if (g !== null) {
    g.fillStyle = '#0b1318'; g.fillRect(0, 0, 32, 64);
    for (let x = 0; x < 32; x += 2) {
      const v = 20 + ((x * 11) % 26);
      g.fillStyle = `rgb(${v},${v + 12},${v + 16})`; g.fillRect(x, 0, 2, 64);
    }
    for (let y = 0; y < 64; y += 8) { g.fillStyle = 'rgba(70,215,225,0.4)'; g.fillRect(0, y, 32, 1); }
  }
  return pixelTexture(c);
}

export class FinaleTower {
  public readonly group: THREE.Group;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly instancedMeshes: THREE.InstancedMesh[] = [];
  private readonly spinRings: SpinRing[] = [];
  private readonly arcs: Arc[] = [];
  private plasmaMat!: THREE.MeshBasicMaterial; private plasmaGlowMat!: THREE.MeshBasicMaterial;
  private particlePos!: Float32Array; private particleSpeed!: Float32Array; private particleAttr!: THREE.BufferAttribute;
  private actIndex = 0; private prevActIndex = 0;
  private actBlend = 1; private actTime = 0; private arcTimer = 0;
  private readonly spinQuat = new THREE.Quaternion();
  private readonly poseCur: FinaleCameraPose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60 };
  private readonly posePrev: FinaleCameraPose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60 };
  private readonly poseOut: FinaleCameraPose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60 };

  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.buildShaft(); this.buildTower(); this.buildOffices();
    this.buildArcs(); this.buildParticles();
  }

  private buildShaft(): void {
    const shaftTex = this.trackTex(makeShaftTexture());
    shaftTex.wrapS = THREE.RepeatWrapping; shaftTex.repeat.set(3, 1);
    const shaftGeo = this.trackGeo(new THREE.CylinderGeometry(26, 26, 100, 32, 1, true));
    const shaftMat = this.trackMat(new THREE.MeshBasicMaterial({ map: shaftTex, side: THREE.BackSide, fog: false }));
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(CX, 0, CZ);
    this.group.add(shaft);
    const torusGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.045, 6, 56));
    const metalMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x16262e, fog: false }));
    const glowMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0x2fe6d4, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    for (let i = 0; i < 7; i++) {
      for (let k = 0; k < 2; k++) {
        const ring = new THREE.Mesh(torusGeo, (i + k) % 2 === 0 ? glowMat : metalMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(CX, -18 + i * 6 + (k === 0 ? -1.1 : 1.1), CZ);
        ring.scale.setScalar(k === 0 ? INNER_R + 0.6 : OUTER_R + 0.7);
        this.group.add(ring);
      }
    }
  }

  private buildTower(): void {
    const h = TOWER_MAX - TOWER_MIN;
    const midY = (TOWER_MAX + TOWER_MIN) / 2;
    const coreTex = this.trackTex(makeCoreTexture());
    coreTex.wrapS = THREE.RepeatWrapping; coreTex.wrapT = THREE.RepeatWrapping; coreTex.repeat.set(2, 6);
    const core = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.75, 1.75, h, 20)),
      this.trackMat(new THREE.MeshBasicMaterial({ map: coreTex, fog: false })),
    );
    core.position.set(CX, midY, CZ);
    this.group.add(core);
    this.plasmaMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xbdfbff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.plasmaGlowMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0x2fd8ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    const plasma = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.9, 0.9, h - 2, 12)), this.plasmaMat);
    const glow = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.5, 1.5, h - 2, 12)), this.plasmaGlowMat);
    plasma.position.set(CX, midY, CZ); glow.position.set(CX, midY, CZ);
    this.group.add(plasma, glow);
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.05, 5, 40));
    const matA = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0x8ff8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    const matB = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0x2ba8c8, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(ringGeo, i % 2 === 0 ? matA : matB);
      mesh.position.set(CX, -24 + i * 6, CZ);
      mesh.rotation.set(Math.PI / 2 * (i % 2 === 0 ? 1 : 0.8), i * 0.7, 0);
      mesh.scale.setScalar(i % 3 === 0 ? 4.2 : 2.9);
      this.group.add(mesh);
      const axis = new THREE.Vector3(Math.cos(i * 1.7), 0.6, Math.sin(i * 1.7)).normalize();
      this.spinRings.push({ mesh, axis, speed: 0.5 + (i % 4) * 0.22 });
    }
  }

  private buildOffices(): void {
    const geo = this.trackGeo(new THREE.PlaneGeometry(1.75, 2.1));
    const mat = this.trackMat(new THREE.MeshBasicMaterial({ map: this.trackTex(makeOfficeTexture()), side: THREE.DoubleSide, fog: false }));
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const rings: Array<[number, number, number]> = [
      [INNER_R, INNER_COUNT, INNER_LEVELS],
      [OUTER_R, OUTER_COUNT, OUTER_LEVELS],
    ];
    for (const [radius, count, levels] of rings) {
      const mesh = new THREE.InstancedMesh(geo, mat, count * levels);
      let idx = 0;
      for (let l = 0; l < levels; l++) {
        const y = -LEVEL_SPAN / 2 + (l / (levels - 1)) * LEVEL_SPAN;
        for (let j = 0; j < count; j++) {
          const a = (j / count) * Math.PI * 2 + (l % 2) * (Math.PI / count);
          if (Math.cos(a) > GAP_COS) continue;
          dummy.position.set(CX + Math.sin(a) * radius, y, CZ + Math.cos(a) * radius);
          dummy.lookAt(CX, y, CZ); dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          color.setScalar(0.7 + ((j * 7 + l * 13) % 5) * 0.1); mesh.setColorAt(idx, color);
          idx++;
        }
      }
      mesh.count = idx;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      this.instancedMeshes.push(mesh);
      this.group.add(mesh);
    }
  }

  private buildArcs(): void {
    const mat = this.trackMat(new THREE.LineBasicMaterial({
      color: 0xe6ffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    for (let i = 0; i < ARC_COUNT; i++) {
      const pos = new Float32Array(ARC_POINTS * 3);
      const attr = new THREE.BufferAttribute(pos, 3);
      const geo = this.trackGeo(new THREE.BufferGeometry());
      geo.setAttribute('position', attr);
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.group.add(line);
      const arc: Arc = { attr, pos };
      this.arcs.push(arc); this.regenArc(arc);
    }
  }

  private buildParticles(): void {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    const spd = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 6.5;
      pos[i * 3] = CX + Math.cos(a) * r;
      pos[i * 3 + 1] = TOWER_MIN + Math.random() * (TOWER_MAX - TOWER_MIN);
      pos[i * 3 + 2] = CZ + Math.sin(a) * r;
      spd[i] = 4.5 + Math.random() * 8.5;
    }
    this.particlePos = pos;
    this.particleSpeed = spd;
    this.particleAttr = new THREE.BufferAttribute(pos, 3);
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', this.particleAttr);
    const mat = this.trackMat(new THREE.PointsMaterial({
      color: 0x7ef6ff,
      size: 0.24,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
  }

  private regenArc(arc: Arc): void {
    const pos = arc.pos;
    const isRadial = Math.random() < 0.35;
    const baseAngle = Math.random() * Math.PI * 2;
    const yStart = isRadial
      ? -12 + Math.random() * 24
      : TOWER_MIN + Math.random() * 14;
    const yEnd = isRadial
      ? yStart + (Math.random() - 0.5) * 6
      : yStart + 18 + Math.random() * 24;
    const rEnd = isRadial ? INNER_R - 0.8 : ARC_START_R + 1.4 + Math.random() * 2.2;
    const twist = (Math.random() - 0.5) * 3.4;

    for (let i = 0; i < ARC_POINTS; i++) {
      const t = i / (ARC_POINTS - 1);
      const jitter = Math.sin(t * Math.PI) * (isRadial ? 1.1 : 1.45);
      const ang = baseAngle + twist * t;
      const r = ARC_START_R + (rEnd - ARC_START_R) * t;
      pos[i * 3] = CX + Math.cos(ang) * r + (Math.random() - 0.5) * jitter;
      pos[i * 3 + 1] = yStart + (yEnd - yStart) * t + (Math.random() - 0.5) * jitter * 0.6;
      pos[i * 3 + 2] = CZ + Math.sin(ang) * r + (Math.random() - 0.5) * jitter;
    }
    arc.attr.needsUpdate = true;
  }

  public setAct(actIndex: number): void {
    const clamped = Math.max(0, Math.min(4, Math.floor(actIndex)));
    if (clamped === this.actIndex) return;
    this.prevActIndex = this.actIndex;
    this.actIndex = clamped;
    this.actBlend = 0;
    this.actTime = 0;
  }

  public update(dt: number, elapsed: number): void {
    if (!this.group.visible) return;
    this.actTime += dt;
    this.actBlend = Math.min(1, this.actBlend + dt * 0.55);

    const pulse = 0.78 + Math.sin(elapsed * 9.5) * 0.14 + Math.sin(elapsed * 23.0) * 0.08;
    this.plasmaMat.opacity = Math.min(1, Math.max(0.55, pulse));
    this.plasmaGlowMat.opacity = 0.2 + Math.abs(Math.sin(elapsed * 4.2)) * 0.18;

    for (const sr of this.spinRings) {
      this.spinQuat.setFromAxisAngle(sr.axis, sr.speed * dt);
      sr.mesh.quaternion.premultiply(this.spinQuat);
    }

    this.arcTimer += dt;
    if (this.arcTimer >= ARC_INTERVAL) {
      this.arcTimer = 0;
      for (const arc of this.arcs) {
        this.regenArc(arc);
      }
    }

    const pos = this.particlePos;
    const spd = this.particleSpeed;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      let y = pos[i * 3 + 1] + spd[i] * dt;
      if (y > TOWER_MAX) y = TOWER_MIN;
      pos[i * 3 + 1] = y;
    }
    this.particleAttr.needsUpdate = true;
  }

  private evalActPose(act: number, elapsed: number, wallOpen: number, out: FinaleCameraPose): void {
    const push = wallOpen * 2.6;
    const sway = Math.sin(elapsed * 0.28);
    const lift = Math.cos(elapsed * 0.21);

    switch (act) {
      case 0:
        out.pos.set(sway * 0.35, 1.58 + wallOpen * 0.12, Math.max(MIN_CAM_Z, 0.95 - push * 0.55));
        out.look.set(0, 1.8 + wallOpen * 1.1, CZ);
        out.fov = 62 - wallOpen * 3;
        break;
      case 1:
        out.pos.set(sway * 0.85, 1.75 + lift * 0.18, Math.max(MIN_CAM_Z, -0.8 - wallOpen * 1.4));
        out.look.set(sway * 2.2, 3.2 + lift * 1.2, CZ);
        out.fov = 54;
        break;
      case 2:
        // 局部放大特写：聚焦右侧一圈发光环形办公室与伏案人影
        out.pos.set(0.65 + sway * 0.35, 1.72, Math.max(MIN_CAM_Z, -2.35));
        out.look.set(9.2, 2.2 + Math.sin(elapsed * 0.35) * 1.6, CZ + 2.8);
        out.fov = 34;
        break;
      case 3:
        // 缓慢转向中心电流巨塔与电弧特写
        out.pos.set(-0.55 + sway * 0.4, 1.65, Math.max(MIN_CAM_Z, -2.45));
        out.look.set(0, 0.8 + Math.sin(elapsed * 0.4) * 3.5, CZ);
        out.fov = 40;
        break;
      default:
        // 第五幕：缓退广角俯瞰深渊与千层环形矩阵
        out.pos.set(sway * 0.5, 1.88, Math.max(MIN_CAM_Z, -1.2));
        out.look.set(0, 1.1, CZ);
        out.fov = 66;
        break;
    }
  }

  public getCameraPose(elapsed: number, wallOpenProgress: number): FinaleCameraPose {
    const w = Math.max(0, Math.min(1, wallOpenProgress));
    this.evalActPose(this.prevActIndex, elapsed, w, this.posePrev);
    this.evalActPose(this.actIndex, elapsed, w, this.poseCur);
    const t = this.actBlend * this.actBlend * (3 - 2 * this.actBlend);
    this.poseOut.pos.lerpVectors(this.posePrev.pos, this.poseCur.pos, t);
    this.poseOut.look.lerpVectors(this.posePrev.look, this.poseCur.look, t);
    this.poseOut.fov = this.posePrev.fov + (this.poseCur.fov - this.posePrev.fov) * t;
    return this.poseOut;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  public dispose(): void {
    for (const im of this.instancedMeshes) im.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.instancedMeshes.length = 0;
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.spinRings.length = 0;
    this.arcs.length = 0;
  }
}