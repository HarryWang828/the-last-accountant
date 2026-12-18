import * as THREE from 'three';

interface NearMats {
  frame: THREE.Material;
  wall: THREE.Material;
  floor: THREE.Material;
  light: THREE.Material;
  desk: THREE.Material;
  edge: THREE.Material;
  crt: THREE.Material;
  screen: THREE.Material;
  black: THREE.Material;
  plant: THREE.Material;
  pot: THREE.Material;
  labelGeo: THREE.PlaneGeometry;
}

interface AlertSlot {
  index: number;
  t: number;
}

const CELL_PERIOD = 1.1;
const ARM_DOWN = 0.65;
const ARM_UP = -1.0;
const HEAD_DOWN = -0.45;
const HEAD_UP = -0.22;

function get2D(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('FinaleCells: 2D canvas context unavailable');
  return ctx;
}

export class FinaleCells {
  public readonly group = new THREE.Group();
  private readonly boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly actors: Array<{ arm: THREE.Object3D; head: THREE.Object3D }> = [];
  private readonly alerts: AlertSlot[] = [];
  private readonly farWhite = new THREE.Color(0xffffff);
  private readonly farAlert = new THREE.Color(0xff1f33);
  private readonly farMesh: THREE.InstancedMesh;
  private readonly farCount: number;
  private readonly obsMat: THREE.MeshBasicMaterial;

  constructor(centerX: number, centerZ: number) {
    this.track(this.boxGeo);

    const mats: NearMats = {
      frame: this.mat({ color: 0x151814 }),
      wall: this.mat({ color: 0x274435 }),
      floor: this.mat({ color: 0x0d1510 }),
      light: this.mat({ color: 0xf2e59c }),
      desk: this.mat({ color: 0x3b2a19 }),
      edge: this.mat({ color: 0xb09a52 }),
      crt: this.mat({ color: 0x070c09 }),
      screen: this.mat({ color: 0x4aff73 }),
      black: this.mat({ color: 0x010202 }),
      plant: this.mat({ color: 0x3fa84a }),
      pot: this.mat({ color: 0x5a3d23 }),
      labelGeo: this.track(new THREE.PlaneGeometry(1.6, 0.4)),
    };

    const nearCells: ReadonlyArray<{ x: number; y: number; z: number; id: string }> = [
      { x: -6.0, y: 0, z: -2.2, id: '7740' },
      { x: 6.0, y: 0, z: -2.2, id: '7742' },
      { x: -5.8, y: 3.6, z: -2.4, id: '7640' },
      { x: 5.8, y: 3.6, z: -2.4, id: '7642' },
      { x: -5.8, y: -3.6, z: -2.4, id: '7840' },
      { x: 5.8, y: -3.6, z: -2.4, id: '7842' },
    ];
    for (const cell of nearCells) this.addCell(mats, cell.x, cell.y, cell.z, cell.id);

    this.obsMat = this.mat({ color: 0xff1f33 });
    const signTex = this.createTextTexture('CELL-7741', '#12130d', '#f4e9a6');
    const signMat = this.mat({ map: signTex });
    const signGeo = this.track(new THREE.PlaneGeometry(2.4, 0.6));
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.3, -2.9);
    sign.rotation.y = Math.PI;
    this.group.add(sign);

    const obsLight = new THREE.Mesh(this.boxGeo, this.obsMat);
    obsLight.position.set(0, 3.82, -2.98);
    obsLight.scale.set(0.22, 0.22, 0.22);
    this.group.add(obsLight);

    const farTex = this.createFarTexture();
    const farMat = this.mat({ map: farTex, side: THREE.DoubleSide });
    const farGeo = this.track(new THREE.PlaneGeometry(3, 3));
    const cells: Array<{ x: number; y: number; z: number; rot: number; sx: number }> = [];

    const addRing = (radius: number, count: number, layers: number): void => {
      const half = Math.floor(layers / 2);
      const sx = ((Math.PI * 2 * radius) / count / 3) * 1.02;
      for (let layer = -half; layer <= half; layer++) {
        const y = 1.5 + layer * 3;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          // 在主角房间与近景 6 间 3D 隔间所在正面扇区留出宽阔干净开口，避免双层重影穿模
          if (Math.cos(a) > 0.72 && Math.abs(y - 1.5) < 6.4) continue;
          cells.push({
            x: centerX + Math.sin(a) * radius,
            y,
            z: centerZ + Math.cos(a) * radius,
            rot: a + Math.PI,
            sx,
          });
        }
      }
    };
    // 统一单层通天环形蜂巢矩阵，清晰无双层穿模
    addRing(15.2, 32, 15);

    const farMesh = new THREE.InstancedMesh(farGeo, farMat, cells.length);
    farMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.rot, 0);
      dummy.scale.set(c.sx, 1, 1);
      dummy.updateMatrix();
      farMesh.setMatrixAt(i, dummy.matrix);
      farMesh.setColorAt(i, this.farWhite);
    }
    farMesh.instanceMatrix.needsUpdate = true;

    this.farMesh = farMesh;
    this.farCount = cells.length;
    this.track(farMesh);
    this.group.add(farMesh);

    for (let i = 0; i < 4; i++) {
      let idx = Math.floor(Math.random() * this.farCount);
      for (let attempt = 0; attempt < 8; attempt++) {
        let taken = false;
        for (const slot of this.alerts) {
          if (slot.index === idx) {
            taken = true;
            break;
          }
        }
        if (!taken) break;
        idx = (idx + 1) % this.farCount;
      }
      this.alerts.push({ index: idx, t: 0.15 + Math.random() * 0.5 });
      farMesh.setColorAt(idx, this.farAlert);
    }
    if (farMesh.instanceColor !== null) farMesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number, elapsed: number): void {
    const p = (elapsed % CELL_PERIOD) / CELL_PERIOD;
    let lift: number;
    if (p < 0.68) {
      const k = p / 0.68;
      lift = k * k * (3 - 2 * k);
    } else if (p < 0.8) {
      const k = (p - 0.68) / 0.12;
      lift = 1 - k * k;
    } else {
      lift = 0;
    }

    const armAngle = THREE.MathUtils.lerp(ARM_DOWN, ARM_UP, lift);
    const headAngle = THREE.MathUtils.lerp(HEAD_DOWN, HEAD_UP, lift);
    for (const actor of this.actors) {
      actor.arm.rotation.x = armAngle;
      actor.head.rotation.x = headAngle;
    }

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.4);
    this.obsMat.color.setRGB(0.45 + 0.55 * pulse, 0.02 + 0.05 * pulse, 0.03 + 0.06 * pulse);

    const expired: AlertSlot[] = [];
    for (const slot of this.alerts) {
      slot.t -= dt;
      if (slot.t <= 0) {
        this.farMesh.setColorAt(slot.index, this.farWhite);
        expired.push(slot);
      }
    }

    let dirty = false;
    for (const slot of expired) {
      const old = slot.index;
      let next = Math.floor(Math.random() * this.farCount);
      for (let attempt = 0; attempt < 8; attempt++) {
        let taken = next === old;
        if (!taken) {
          for (const other of this.alerts) {
            if (other.t > 0 && other.index === next) {
              taken = true;
              break;
            }
          }
        }
        if (!taken) break;
        next = (next + 1) % this.farCount;
      }
      slot.index = next;
      slot.t = 0.12 + Math.random() * 0.52;
      this.farMesh.setColorAt(next, this.farAlert);
      dirty = true;
    }

    if (dirty && this.farMesh.instanceColor !== null) {
      this.farMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.group.clear();
    for (const item of this.disposables) item.dispose();
    this.disposables.length = 0;
    this.actors.length = 0;
    this.alerts.length = 0;
  }

  private addCell(res: NearMats, x: number, y: number, z: number, id: string): void {
    const W = 3.2;
    const H = 2.9;
    const D = 2.6;
    const T = 0.16;
    const root = new THREE.Group();
    root.position.set(x, y, z);
    // 旋转 180° 让隔间开口面向深渊（-Z），与 CELL-7741 保持完全同向
    root.rotation.y = Math.PI;
    this.group.add(root);

    this.addBox(root, res.frame, T, H, D, -W / 2 + T / 2, H / 2, 0);
    this.addBox(root, res.frame, T, H, D, W / 2 - T / 2, H / 2, 0);
    this.addBox(root, res.frame, W, T, D, 0, T / 2, 0);
    this.addBox(root, res.frame, W, T, D, 0, H - T / 2, 0);
    this.addBox(root, res.frame, W, H, T, 0, H / 2, -D / 2 + T / 2);

    const innerW = W - T * 2;
    const innerH = H - T * 2;
    this.addBox(root, res.wall, 0.05, innerH - 0.04, D - 0.25, -innerW / 2 + 0.025, H / 2, 0.05);
    this.addBox(root, res.wall, 0.05, innerH - 0.04, D - 0.25, innerW / 2 - 0.025, H / 2, 0.05);
    this.addBox(root, res.wall, innerW - 0.04, innerH - 0.04, 0.05, 0, H / 2, -D / 2 + T + 0.025);
    this.addBox(root, res.floor, innerW, 0.05, D - 0.3, 0, T + 0.025, 0.1);

    this.addBox(root, res.light, 1.9, 0.06, 0.28, 0, H - T - 0.07, 0.1);

    this.addBox(root, res.desk, 2.15, 0.09, 0.95, 0.05, 0.74, -0.62);
    this.addBox(root, res.edge, 2.15, 0.05, 0.05, 0.05, 0.745, -0.14);
    this.addBox(root, res.desk, 0.1, 0.64, 0.1, -0.85, 0.4, -0.92);
    this.addBox(root, res.desk, 0.1, 0.64, 0.1, 0.95, 0.4, -0.92);

    this.addBox(root, res.crt, 0.72, 0.58, 0.42, -0.68, 1.05, -0.78);
    this.addBox(root, res.screen, 0.56, 0.42, 0.05, -0.68, 1.05, -0.54);

    this.addBox(root, res.pot, 0.24, 0.2, 0.24, 0.95, 0.89, -0.34);
    this.addBox(root, res.plant, 0.16, 0.3, 0.16, 0.95, 1.14, -0.34);
    this.addBox(root, res.plant, 0.3, 0.12, 0.12, 0.95, 1.08, -0.34);

    this.addBox(root, res.black, 0.54, 0.5, 0.42, 0.1, 0.38, 0.42);
    this.addBox(root, res.black, 0.64, 0.7, 0.42, 0.1, 0.98, 0.34);
    this.addBox(root, res.black, 0.9, 0.26, 0.4, 0.1, 1.3, 0.32);
    this.addBox(root, res.black, 0.22, 0.14, 0.22, 0.1, 1.45, 0.24);
    this.addBox(root, res.black, 0.2, 0.5, 0.22, -0.34, 1.02, 0.28);

    const arm = new THREE.Group();
    arm.position.set(0.56, 1.27, 0.24);
    arm.rotation.x = ARM_DOWN;
    root.add(arm);
    this.addBox(arm, res.black, 0.18, 0.52, 0.2, 0, -0.26, 0);
    this.addBox(arm, res.black, 0.22, 0.18, 0.3, 0, -0.58, -0.06);

    const head = new THREE.Group();
    head.position.set(0.1, 1.46, 0.22);
    root.add(head);
    this.addBox(head, res.black, 0.46, 0.42, 0.44, 0, 0.2, -0.03);
    head.rotation.x = -0.35;

    const labelTex = this.createTextTexture(id, '#0a0c09', '#e2d690');
    const labelMat = this.mat({ map: labelTex });
    const label = new THREE.Mesh(res.labelGeo, labelMat);
    label.position.set(0, H + 0.12, D / 2 + 0.06);
    label.rotation.y = 0;
    root.add(label);

    this.actors.push({ arm, head });
  }

  private addBox(
    parent: THREE.Object3D,
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.boxGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }

  private createFarTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = get2D(canvas);
    ctx.imageSmoothingEnabled = false;
    const px = (color: string, x: number, y: number, w: number, h: number): void => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    px('#1b3127', 0, 0, 64, 64);
    px('#070b09', 0, 0, 4, 64);
    px('#070b09', 60, 0, 4, 64);
    px('#2b2716', 0, 0, 64, 9);
    px('#d9cf8e', 8, 2, 48, 5);
    px('#fff3b0', 18, 3, 28, 2);
    px('#0c130f', 0, 57, 64, 7);

    px('#2b2013', 4, 44, 56, 13);
    px('#cbb963', 4, 45, 56, 2);
    px('#8a753c', 6, 47, 52, 1);

    px('#040805', 6, 26, 22, 18);
    px('#48ff73', 9, 29, 16, 12);
    px('#0c7f3c', 10, 33, 14, 1);
    px('#0c7f3c', 10, 36, 11, 1);
    px('#1b6f3e', 4, 29, 2, 12);

    px('#010202', 33, 31, 27, 13);
    px('#010202', 39, 28, 11, 6);
    px('#010202', 38, 15, 14, 15);
    px('#010202', 31, 34, 5, 10);
    px('#010202', 50, 38, 10, 10);

    return this.configureTexture(canvas);
  }

  private createTextTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = get2D(canvas);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);

    ctx.fillStyle = '#4a431f';
    ctx.fillRect(0, 0, 256, 3);
    ctx.fillRect(0, 61, 256, 3);
    ctx.fillRect(0, 0, 3, 64);
    ctx.fillRect(253, 0, 3, 64);
    ctx.fillStyle = '#99202c';
    ctx.fillRect(8, 56, 240, 3);

    ctx.fillStyle = fg;
    ctx.font = `bold ${text.length > 5 ? 38 : 50}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 31);
    return this.configureTexture(canvas);
  }

  private configureTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.track(tex);
  }

  private mat(params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    return this.track(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...params }));
  }

  private track<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }
}
