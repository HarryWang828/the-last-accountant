import * as THREE from 'three';

interface CellActor {
  arm: THREE.Group;
  head: THREE.Group;
}

interface FarAlert {
  index: number;
  t: number;
}

interface Mats {
  frame: THREE.MeshBasicMaterial;
  beam: THREE.MeshBasicMaterial;
  hazard: THREE.MeshBasicMaterial;
  wall: THREE.MeshBasicMaterial;
  floor: THREE.MeshBasicMaterial;
  light: THREE.MeshBasicMaterial;
  desk: THREE.MeshBasicMaterial;
  edge: THREE.MeshBasicMaterial;
  crt: THREE.MeshBasicMaterial;
  screen: THREE.MeshBasicMaterial;
  metal: THREE.MeshBasicMaterial;
  bedFrame: THREE.MeshBasicMaterial;
  mattress: THREE.MeshBasicMaterial;
  pillow: THREE.MeshBasicMaterial;
  black: THREE.MeshBasicMaterial;
  plant: THREE.MeshBasicMaterial;
  pot: THREE.MeshBasicMaterial;
  labelGeo: THREE.PlaneGeometry;
}

const STAMP_PERIOD = 1.1;
const ARM_UP = 0.65;
const ARM_DOWN = -1.0;
const HEAD_UP = -0.22;
const HEAD_DOWN = -0.45;

const CELL_W = 3.6;
const CELL_H = 3.1;
const CELL_D = 2.6;
const FRAME_T = 0.14;
const DIV = 0.22;

const ROW_Y = CELL_H + DIV;
const FRONT_Z = -2.65;
const CELL_Z = FRONT_Z + CELL_D / 2;
const INNER_X = 2.7 + DIV + CELL_W / 2;
const OUTER_X = INNER_X + CELL_W + DIV;
const BEAM_Y = [-3.43, -0.11, 3.21, 6.53];
const V_GAPS = [-6.63, -2.81, 2.81, 6.63];

function getCtx2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('FinaleCells: 2D canvas context unavailable');
  }
  return ctx;
}

export class FinaleCells {
  public readonly group = new THREE.Group();

  private readonly boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly actors: CellActor[] = [];
  private readonly alerts: FarAlert[] = [];
  private readonly farWhite = new THREE.Color(0xffffff);
  private readonly farAlert = new THREE.Color(0xff2033);
  private readonly farMesh: THREE.InstancedMesh;
  private readonly farCount: number;
  private readonly obsMat: THREE.MeshBasicMaterial;

  constructor(cx: number, cz: number) {
    this.track(this.boxGeo);

    const wallTex = this.createConcreteWallTexture();
    const floorTex = this.createTileFloorTexture();
    const farTex = this.createFarTexture();

    const mats: Mats = {
      frame: this.mat({ color: 0x171d19 }),
      beam: this.mat({ color: 0x0d100e }),
      hazard: this.mat({ color: 0x6b5a22 }),
      wall: this.mat({ map: wallTex, color: 0xb8c4ba }),
      floor: this.mat({ map: floorTex, color: 0xa0ada3 }),
      light: this.mat({ color: 0xf6f2e6 }),
      desk: this.mat({ color: 0x4a4338 }),
      edge: this.mat({ color: 0x7c8880 }),
      crt: this.mat({ color: 0x232b25 }),
      screen: this.mat({ color: 0x4bff8c }),
      metal: this.mat({ color: 0x4a544e }),
      bedFrame: this.mat({ color: 0x343c36 }),
      mattress: this.mat({ color: 0x6c746e }),
      pillow: this.mat({ color: 0xa3a8a2 }),
      black: this.mat({ color: 0x070908 }),
      plant: this.mat({ color: 0x4a9a55 }),
      pot: this.mat({ color: 0x8c563e }),
      labelGeo: this.track(new THREE.PlaneGeometry(0.96, 0.24))
    };

    this.addCell(mats, 0, ROW_Y, CELL_Z, '7641', 5.4);
    this.addCell(mats, 0, -ROW_Y, CELL_Z, '7841', 5.4);

    const cols = [
      { x: -INNER_X, ids: ['7640', '7740', '7840'] },
      { x: INNER_X, ids: ['7642', '7742', '7842'] },
      { x: -OUTER_X, ids: ['7639', '7739', '7839'] },
      { x: OUTER_X, ids: ['7643', '7743', '7843'] }
    ];
    for (const col of cols) {
      this.addCell(mats, col.x, ROW_Y, CELL_Z, col.ids[0]);
      this.addCell(mats, col.x, 0, CELL_Z, col.ids[1]);
      this.addCell(mats, col.x, -ROW_Y, CELL_Z, col.ids[2]);
    }

    this.buildBeams(mats);

    this.obsMat = this.mat({ color: 0xff2033 });
    const labelTex = this.createTextTexture('CELL-7741', '#101511', '#f4e9a6');
    const labelMat = this.mat({ map: labelTex });
    const labelMesh = new THREE.Mesh(this.track(new THREE.PlaneGeometry(2.1, 0.44)), labelMat);
    labelMesh.position.set(0, 3.21, -2.76);
    labelMesh.rotation.y = Math.PI;
    this.group.add(labelMesh);

    const obsLamp = new THREE.Mesh(this.boxGeo, this.obsMat);
    obsLamp.position.set(1.22, 3.21, -2.78);
    obsLamp.scale.set(0.14, 0.14, 0.12);
    this.group.add(obsLamp);

    const farMat = this.mat({ map: farTex, side: THREE.DoubleSide });
    const farGeo = this.track(new THREE.PlaneGeometry(3, 3));
    const entries: Array<{ x: number; y: number; z: number; rot: number; sx: number }> = [];
    const radius = 15.2;
    const colsN = 32;
    const rowsN = 15;
    const halfRows = Math.floor(rowsN / 2);
    const sx = ((Math.PI * 2 * radius) / colsN / 3) * 1.03;

    for (let r = -halfRows; r <= halfRows; r++) {
      const y = 1.5 + r * 3;
      for (let c = 0; c < colsN; c++) {
        const theta = (c / colsN) * Math.PI * 2;
        if (Math.cos(theta) > 0.72 && Math.abs(y - 1.5) < 6.4) {
          continue;
        }
        entries.push({
          x: cx + Math.sin(theta) * radius,
          y,
          z: cz + Math.cos(theta) * radius,
          rot: theta + Math.PI,
          sx
        });
      }
    }

    const farMesh = new THREE.InstancedMesh(farGeo, farMat, entries.length);
    farMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, e.rot, 0);
      dummy.scale.set(e.sx, 1, 1);
      dummy.updateMatrix();
      farMesh.setMatrixAt(i, dummy.matrix);
      farMesh.setColorAt(i, this.farWhite);
    }
    farMesh.instanceMatrix.needsUpdate = true;
    this.farMesh = farMesh;
    this.farCount = entries.length;
    this.track(farMesh);
    this.group.add(farMesh);

    for (let i = 0; i < 4; i++) {
      const idx = this.pickFreeAlertIndex(-1);
      this.alerts.push({ index: idx, t: 0.15 + Math.random() * 0.5 });
      farMesh.setColorAt(idx, this.farAlert);
    }
    if (farMesh.instanceColor !== null) {
      farMesh.instanceColor.needsUpdate = true;
    }
  }

  private buildBeams(mats: Mats): void {
    const g = new THREE.Group();
    const totalW = (OUTER_X + CELL_W / 2) * 2 + 1.2;

    for (const y of BEAM_Y) {
      this.addBox(g, mats.beam, totalW, 0.18, 0.08, 0, y, -2.62);
      this.addBox(g, mats.hazard, totalW, 0.05, 0.04, 0, y, -2.68);
    }

    const vHeight = ROW_Y * 2 + CELL_H;
    for (const x of V_GAPS) {
      this.addBox(g, mats.beam, 0.12, vHeight, 0.06, x, CELL_H / 2, -2.62);
    }

    this.group.add(g);
  }

  public update(dt: number, elapsed: number): void {
    const p = (elapsed % STAMP_PERIOD) / STAMP_PERIOD;
    let downAmt: number;
    if (p < 0.68) {
      const t = p / 0.68;
      downAmt = t * t * (3 - 2 * t);
    } else if (p < 0.8) {
      const t = (p - 0.68) / 0.12;
      downAmt = 1 - t * t;
    } else {
      downAmt = 0;
    }

    const armX = THREE.MathUtils.lerp(ARM_UP, ARM_DOWN, downAmt);
    const headX = THREE.MathUtils.lerp(HEAD_UP, HEAD_DOWN, downAmt);
    for (const actor of this.actors) {
      actor.arm.rotation.x = armX;
      actor.head.rotation.x = headX;
    }

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.4);
    this.obsMat.color.setRGB(0.45 + 0.55 * pulse, 0.02 + 0.05 * pulse, 0.03 + 0.06 * pulse);

    const expired: FarAlert[] = [];
    for (const a of this.alerts) {
      a.t -= dt;
      if (a.t <= 0) {
        this.farMesh.setColorAt(a.index, this.farWhite);
        expired.push(a);
      }
    }
    let dirty = false;
    for (const a of expired) {
      const next = this.pickFreeAlertIndex(a.index);
      a.index = next;
      a.t = 0.12 + Math.random() * 0.52;
      this.farMesh.setColorAt(next, this.farAlert);
      dirty = true;
    }
    if (dirty && this.farMesh.instanceColor !== null) {
      this.farMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.group.clear();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.actors.length = 0;
    this.alerts.length = 0;
  }

  private pickFreeAlertIndex(exclude: number): number {
    let idx = Math.floor(Math.random() * this.farCount);
    for (let tries = 0; tries < 8; tries++) {
      let clash = idx === exclude;
      if (!clash) {
        for (const a of this.alerts) {
          if (a.t > 0 && a.index === idx) {
            clash = true;
            break;
          }
        }
      }
      if (!clash) break;
      idx = (idx + 1) % this.farCount;
    }
    return idx;
  }

  private addCell(
    mats: Mats,
    x: number,
    y: number,
    z: number,
    id: string,
    w: number = CELL_W
  ): void {
    const cell = new THREE.Group();
    cell.position.set(x, y, z);
    cell.rotation.y = Math.PI;
    this.group.add(cell);

    const halfW = w / 2;
    const iw = w - FRAME_T * 2;
    const ih = CELL_H - FRAME_T * 2;
    const halfIn = iw / 2;

    this.addBox(cell, mats.frame, FRAME_T, CELL_H, CELL_D, -halfW + FRAME_T / 2, CELL_H / 2, 0);
    this.addBox(cell, mats.frame, FRAME_T, CELL_H, CELL_D, halfW - FRAME_T / 2, CELL_H / 2, 0);
    this.addBox(cell, mats.frame, w, FRAME_T, CELL_D, 0, FRAME_T / 2, 0);
    this.addBox(cell, mats.frame, w, FRAME_T, CELL_D, 0, CELL_H - FRAME_T / 2, 0);
    this.addBox(cell, mats.frame, w, CELL_H, FRAME_T, 0, CELL_H / 2, -CELL_D / 2 + FRAME_T / 2);

    this.addBox(cell, mats.wall, 0.05, ih - 0.04, CELL_D - 0.25, -halfIn + 0.025, CELL_H / 2, 0.05);
    this.addBox(cell, mats.wall, 0.05, ih - 0.04, CELL_D - 0.25, halfIn - 0.025, CELL_H / 2, 0.05);
    this.addBox(cell, mats.wall, iw - 0.04, ih - 0.04, 0.05, 0, CELL_H / 2, -CELL_D / 2 + FRAME_T + 0.025);
    this.addBox(cell, mats.floor, iw, 0.05, CELL_D - 0.3, 0, FRAME_T + 0.025, 0.1);

    this.addBox(cell, mats.light, Math.min(1.7, iw - 0.8), 0.07, 0.22, 0, CELL_H - FRAME_T - 0.07, 0.05);

    const foodX = halfIn - 0.48;
    this.addBox(cell, mats.metal, 0.16, 1.45, 0.16, foodX, 1.55, -0.35);
    this.addBox(cell, mats.frame, 0.34, 0.08, 0.42, foodX - 0.06, 0.85, -0.35);
    this.addBox(cell, mats.metal, 0.32, 0.65, 0.36, foodX - 0.06, 0.48, -0.85);

    const bedX = -halfIn + 0.68;
    this.addBox(cell, mats.bedFrame, 0.72, 0.28, 1.55, bedX, 0.3, 0.35);
    this.addBox(cell, mats.mattress, 0.66, 0.14, 1.46, bedX, 0.5, 0.35);
    this.addBox(cell, mats.pillow, 0.48, 0.1, 0.26, bedX, 0.61, 0.88);

    const deskW = Math.min(iw - 0.55, 1.65 + (w - CELL_W) * 0.55);
    this.addBox(cell, mats.desk, deskW, 0.08, 0.78, 0.02, 0.74, -0.68);
    this.addBox(cell, mats.edge, deskW, 0.04, 0.04, 0.02, 0.75, -0.28);
    const legX = deskW / 2 - 0.12;
    this.addBox(cell, mats.frame, 0.08, 0.58, 0.08, 0.02 - legX, 0.44, -0.92);
    this.addBox(cell, mats.frame, 0.08, 0.58, 0.08, 0.02 + legX, 0.44, -0.92);

    const crtX = 0.02 - deskW * 0.28;
    this.addBox(cell, mats.crt, 0.52, 0.42, 0.34, crtX, 0.99, -0.78);
    this.addBox(cell, mats.screen, 0.4, 0.28, 0.04, crtX, 0.99, -0.6);

    const plantX = 0.02 + deskW * 0.42;
    this.addBox(cell, mats.pot, 0.2, 0.18, 0.2, plantX, 0.87, -0.5);
    this.addBox(cell, mats.plant, 0.14, 0.24, 0.14, plantX, 1.07, -0.5);
    this.addBox(cell, mats.plant, 0.24, 0.1, 0.1, plantX, 1.02, -0.5);

    const workerX = 0.05;
    this.addBox(cell, mats.black, 0.42, 0.44, 0.36, workerX, 0.38, 0.35);
    this.addBox(cell, mats.black, 0.5, 0.58, 0.34, workerX, 0.88, 0.28);
    this.addBox(cell, mats.black, 0.72, 0.22, 0.32, workerX, 1.15, 0.26);
    this.addBox(cell, mats.black, 0.18, 0.12, 0.18, workerX, 1.28, 0.2);
    this.addBox(cell, mats.black, 0.16, 0.42, 0.18, workerX - 0.33, 0.92, 0.22);

    const arm = new THREE.Group();
    arm.position.set(workerX + 0.37, 1.12, 0.2);
    arm.rotation.x = ARM_UP;
    cell.add(arm);
    this.addBox(arm, mats.black, 0.15, 0.44, 0.16, 0, -0.22, 0);
    this.addBox(arm, mats.black, 0.18, 0.14, 0.24, 0, -0.48, -0.05);

    const head = new THREE.Group();
    head.position.set(workerX, 1.29, 0.18);
    cell.add(head);
    this.addBox(head, mats.black, 0.36, 0.34, 0.36, 0, 0.16, -0.02);
    head.rotation.x = -0.35;

    const labelTex = this.createTextTexture(id, '#0d120e', '#e2d690');
    const labelMat = this.mat({ map: labelTex });
    const label = new THREE.Mesh(mats.labelGeo, labelMat);
    label.position.set(0, CELL_H + 0.11, CELL_D / 2 + 0.08);
    cell.add(label);

    this.actors.push({ arm, head });
  }

  private addBox(
    parent: THREE.Object3D,
    material: THREE.MeshBasicMaterial,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.boxGeo, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }

  private createConcreteWallTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = getCtx2d(c);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#7e8a80';
    g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const v = 188 + (((x * 13 + y * 7) % 14) - 7);
        g.fillStyle = `rgb(${v - 4},${v + 6},${v})`;
        g.fillRect(x, y, 2, 2);
      }
    }
    g.strokeStyle = '#5c685e';
    g.lineWidth = 2;
    g.strokeRect(1, 1, 62, 62);
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(64, 32);
    g.stroke();
    return this.configureTexture(c);
  }

  private createTileFloorTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = getCtx2d(c);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#b6c2b9';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#a8b4ab';
    g.fillRect(0, 0, 16, 16);
    g.fillRect(16, 16, 16, 16);
    g.strokeStyle = '#7e8a81';
    g.strokeRect(0, 0, 32, 32);
    return this.configureTexture(c);
  }

  private createFarTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = getCtx2d(c);
    g.imageSmoothingEnabled = false;
    const r = (col: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
    r('#1b2621', 0, 0, 64, 64);
    r('#0a0e0c', 0, 0, 4, 64);
    r('#0a0e0c', 60, 0, 4, 64);
    r('#282518', 0, 0, 64, 9);
    r('#d9cf8e', 8, 2, 48, 5);
    r('#fff3b0', 18, 3, 28, 2);
    r('#0c130f', 0, 57, 64, 7);
    r('#2b2013', 4, 44, 56, 13);
    r('#cbb963', 4, 45, 56, 2);
    r('#8a753c', 6, 47, 52, 1);
    r('#040805', 6, 26, 22, 18);
    r('#48ff73', 9, 29, 16, 12);
    r('#0c7f3c', 10, 33, 14, 1);
    r('#0c7f3c', 10, 36, 11, 1);
    r('#1b6f3e', 4, 29, 2, 12);
    r('#010202', 33, 31, 27, 13);
    r('#010202', 39, 28, 11, 6);
    r('#010202', 38, 15, 14, 15);
    r('#010202', 31, 34, 5, 10);
    r('#010202', 50, 38, 10, 10);
    return this.configureTexture(c);
  }

  private createTextTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = getCtx2d(c);
    g.imageSmoothingEnabled = false;
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#4a431f';
    g.fillRect(0, 0, 256, 3);
    g.fillRect(0, 61, 256, 3);
    g.fillRect(0, 0, 3, 64);
    g.fillRect(253, 0, 3, 64);
    g.fillStyle = '#99202c';
    g.fillRect(8, 56, 240, 3);
    g.fillStyle = fg;
    g.font = `bold ${text.length > 5 ? 38 : 50}px "Courier New", monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 31);
    return this.configureTexture(c);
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

  private track<T extends { dispose(): void }>(res: T): T {
    this.disposables.push(res);
    return res;
  }
}