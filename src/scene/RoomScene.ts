import * as THREE from 'three';
import { CameraStation, GameState } from '../game/types';
import { FinaleTower } from './FinaleTower';

export type InteractiveTarget = 'desk' | 'chute' | 'coffee' | 'plant';
export type DeskMachineryAction =
  | 'intake'
  | 'scan'
  | 'stamp_approve'
  | 'stamp_reject'
  | 'vacuum';

interface StationPose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const STATION_POSES: Record<CameraStation, StationPose> = {
  bed: {
    pos: new THREE.Vector3(-1.55, 1.05, 1.55),
    look: new THREE.Vector3(0.4, 1.35, -1.6)
  },
  room: {
    pos: new THREE.Vector3(0.1, 1.62, 1.65),
    look: new THREE.Vector3(0.0, 1.25, -1.7)
  },
  chute: {
    pos: new THREE.Vector3(0.85, 1.48, 0.35),
    look: new THREE.Vector3(2.35, 1.12, -0.3)
  },
  coffee: {
    pos: new THREE.Vector3(0.75, 1.48, -0.55),
    look: new THREE.Vector3(1.95, 1.15, -1.55)
  },
  plant: {
    pos: new THREE.Vector3(-0.35, 1.38, -0.55),
    look: new THREE.Vector3(-0.98, 1.08, -1.58)
  },
  desk: {
    pos: new THREE.Vector3(0.0, 1.45, -0.58),
    look: new THREE.Vector3(0.0, 1.02, -1.72)
  },
  wall: {
    pos: new THREE.Vector3(0.0, 1.58, 0.95),
    look: new THREE.Vector3(0.0, 1.55, -12.0)
  }
};

/** 生成带噪点与网格感的像素化 CanvasTexture */
function createPixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RoomScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2(0, 0);

  private currentPos = STATION_POSES.bed.pos.clone();
  private currentLook = STATION_POSES.bed.look.clone();

  private ceilingLight!: THREE.PointLight;
  private deskLight!: THREE.PointLight;
  private ambientLight!: THREE.AmbientLight;
  private finaleLight!: THREE.DirectionalLight;
  private tubeMesh!: THREE.Mesh;

  private frontWallGroup!: THREE.Group;
  private deskGroup!: THREE.Group;
  private plantGroup!: THREE.Group;
  private playerSilhouette!: THREE.Group;
  private finaleTower!: FinaleTower;
  private rationGroup!: THREE.Group;
  private wormMeshes: THREE.Mesh[] = [];
  private plantLeaves: THREE.Mesh[] = [];
  private plantEyeMesh!: THREE.Mesh;
  private crtScreenMesh!: THREE.Mesh;
  private gasParticles!: THREE.Points;

  // 工作台物理机械实体（进件管、自动印章机、指纹仪、真空归档管、活动纸张）
  private stamperHead!: THREE.Mesh;
  private stamperLampMat!: THREE.MeshBasicMaterial;
  private scannerPadMat!: THREE.MeshBasicMaterial;
  private activePaperMesh!: THREE.Mesh;
  private vacuumCapsule!: THREE.Mesh;
  private chuteBookMesh!: THREE.Mesh;
  private steamPuffs: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

  private deskAnimMode: 'idle' | 'intake' | 'scan' | 'stamp' | 'vacuum' = 'idle';
  private deskAnimTimer = 0;

  private interactables: { mesh: THREE.Object3D; target: InteractiveTarget }[] = [];
  private hoveredTarget: InteractiveTarget | null = null;

  private wallOpenProgress = 0; // 0..1
  private gasProgress = 0; // 0..1
  private currentRenderH = 224;
  private time = 0;
  private latestState: GameState | null = null;
  private onInteract: (target: InteractiveTarget) => void;
  private onHoverChange: (target: InteractiveTarget | null) => void;

  private animId = 0;
  private lastTs = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onInteract: (target: InteractiveTarget) => void,
    onHoverChange: (target: InteractiveTarget | null) => void
  ) {
    this.canvas = canvas;
    this.onInteract = onInteract;
    this.onHoverChange = onHoverChange;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'default'
    });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090c0a);
    this.scene.fog = new THREE.FogExp2(0x090c0a, 0.14);

    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 120);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    this.buildLights();
    this.buildRoomShell();
    this.buildFurniture();
    this.buildDataCenterBackdrop();
    this.buildPlayerSilhouette();
    this.buildGasParticles();

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('click', this.handleClick);

    this.lastTs = performance.now();
    this.animate(this.lastTs);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // 平时锁定 224px 浓郁 PS1 像素风，第 7 天终幕微升至 288px 让巨塔与隔间细节清晰震撼
    const targetH = this.currentRenderH;
    const targetW = Math.max(320, Math.round((w / Math.max(1, h)) * targetH));
    this.renderer.setSize(targetW, targetH, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;

    if (this.latestState?.phase === 'room_explore') {
      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      const objects = this.interactables.map((i) => i.mesh);
      const hits = this.raycaster.intersectObjects(objects, true);
      let found: InteractiveTarget | null = null;
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        for (const item of this.interactables) {
          let cur: THREE.Object3D | null = hitObj;
          while (cur) {
            if (cur === item.mesh) {
              found = item.target;
              break;
            }
            cur = cur.parent;
          }
          if (found) break;
        }
      }
      if (found !== this.hoveredTarget) {
        this.hoveredTarget = found;
        this.canvas.style.cursor = found ? 'pointer' : 'default';
        this.onHoverChange(found);
      }
    } else if (this.hoveredTarget !== null) {
      this.hoveredTarget = null;
      this.canvas.style.cursor = 'default';
      this.onHoverChange(null);
    }
  };

  private handleClick = (e: MouseEvent): void => {
    if (this.latestState?.phase !== 'room_explore') return;
    this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const objects = this.interactables.map((i) => i.mesh);
    const hits = this.raycaster.intersectObjects(objects, true);
    let found: InteractiveTarget | null = this.hoveredTarget;
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      for (const item of this.interactables) {
        let cur: THREE.Object3D | null = hitObj;
        while (cur) {
          if (cur === item.mesh) {
            found = item.target;
            break;
          }
          cur = cur.parent;
        }
        if (found) break;
      }
    }
    if (found) {
      this.onInteract(found);
    }
  };

  private buildLights(): void {
    this.ambientLight = new THREE.AmbientLight(0x28352c, 0.7);
    this.scene.add(this.ambientLight);

    this.ceilingLight = new THREE.PointLight(0xd9e6c3, 3.2, 9.5, 1.4);
    this.ceilingLight.position.set(0, 2.75, -0.2);
    this.scene.add(this.ceilingLight);

    this.deskLight = new THREE.PointLight(0x66ff99, 1.1, 3.8, 1.8);
    this.deskLight.position.set(0.0, 1.38, -1.55);
    this.scene.add(this.deskLight);

    this.finaleLight = new THREE.DirectionalLight(0xcbeeff, 0);
    this.finaleLight.position.set(0, 6, -15);
    this.scene.add(this.finaleLight);
  }

  private buildRoomShell(): void {
    const wallTex = createPixelTexture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#262b27';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          const n = Math.floor(Math.random() * 14) - 7;
          const v = 38 + n;
          ctx.fillStyle = `rgb(${v},${v + 4},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.strokeStyle = '#181c19';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    });
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(3, 2);

    const floorTex = createPixelTexture(32, 32, (ctx, w, h) => {
      ctx.fillStyle = '#1b1f1c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#232824';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillRect(16, 16, 16, 16);
      ctx.strokeStyle = '#121513';
      ctx.strokeRect(0, 0, w, h);
    });
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(6, 6);

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.08
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.95,
      metalness: 0.05
    });

    // 地板 & 天花板
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.6), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.6), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 3.1;
    this.scene.add(ceil);

    // 左、右、后墙
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.1), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-2.7, 1.55, 0);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.1), wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(2.7, 1.55, 0);
    this.scene.add(rightWall);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.1), wallMat);
    backWall.rotation.y = Math.PI;
    backWall.position.set(0, 1.55, 2.8);
    this.scene.add(backWall);

    // 头顶日光灯管
    const tubeGeo = new THREE.BoxGeometry(1.6, 0.08, 0.18);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xe6f2d0,
      emissive: 0xd9e8b8,
      emissiveIntensity: 1.5
    });
    this.tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.tubeMesh.position.set(0, 3.02, -0.2);
    this.scene.add(this.tubeMesh);

    // 正前方可升降机械墙（第 7 天升起）
    this.frontWallGroup = new THREE.Group();
    const frontTex = createPixelTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = '#252a26';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) {
        const x = Math.floor(Math.random() * w);
        const y = Math.floor(Math.random() * h);
        ctx.fillStyle = Math.random() > 0.5 ? '#2d332e' : '#1d221e';
        ctx.fillRect(x, y, 2, 2);
      }
      // 机械接缝
      ctx.strokeStyle = '#141715';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      // 舱室编号喷漆
      ctx.fillStyle = '#536154';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('CELL // 7741', 14, 22);
      ctx.fillStyle = '#3d473e';
      ctx.fillText('COMPLIANCE SECTOR B', 14, 34);
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.85,
      metalness: 0.25
    });
    const frontWallMesh = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.1, 0.2), frontMat);
    frontWallMesh.position.set(0, 1.55, -2.75);
    this.frontWallGroup.add(frontWallMesh);

    // 墙面底部警示条
    const stripeTex = createPixelTexture(64, 8, (ctx, w, h) => {
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = (x / 8) % 2 === 0 ? '#6e5b24' : '#1a1a18';
        ctx.fillRect(x, 0, 8, h);
      }
    });
    stripeTex.wrapS = THREE.RepeatWrapping;
    stripeTex.repeat.set(5, 1);
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(5.3, 0.14),
      new THREE.MeshBasicMaterial({ map: stripeTex })
    );
    stripe.position.set(0, 0.12, -2.64);
    this.frontWallGroup.add(stripe);

    this.scene.add(this.frontWallGroup);
  }

  private buildFurniture(): void {
    const metalDark = new THREE.MeshStandardMaterial({
      color: 0x2c302e,
      roughness: 0.7,
      metalness: 0.5
    });
    const metalMid = new THREE.MeshStandardMaterial({
      color: 0x454d47,
      roughness: 0.65,
      metalness: 0.45
    });
    const woodDesk = new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      roughness: 0.88,
      metalness: 0.1
    });

    // ---- 1. 工作台 (Desk) ----
    const deskGroup = new THREE.Group();
    this.deskGroup = deskGroup;
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.05), woodDesk);
    deskTop.position.set(0, 0.82, -1.72);
    deskGroup.add(deskTop);

    const legGeo = new THREE.BoxGeometry(0.08, 0.82, 0.08);
    [
      [-1.1, 0.41, -1.28],
      [1.1, 0.41, -1.28],
      [-1.1, 0.41, -2.16],
      [1.1, 0.41, -2.16]
    ].forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(legGeo, metalDark);
      leg.position.set(x, y, z);
      deskGroup.add(leg);
    });

    // CRT 显示器（移至右后方，为中央自动印章机留出操作台面）
    const crtBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.36), metalMid);
    crtBody.position.set(0.56, 1.05, -1.96);
    crtBody.rotation.y = -0.22;
    deskGroup.add(crtBody);

    const crtTex = createPixelTexture(48, 36, (ctx, w, h) => {
      ctx.fillStyle = '#082414';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4bff8c';
      ctx.fillRect(4, 5, 28, 3);
      ctx.fillRect(4, 12, 36, 2);
      ctx.fillRect(4, 17, 22, 2);
      ctx.fillRect(4, 24, 32, 2);
    });
    this.crtScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.27),
      new THREE.MeshBasicMaterial({ map: crtTex })
    );
    this.crtScreenMesh.position.set(0.52, 1.06, -1.77);
    this.crtScreenMesh.rotation.y = -0.22;
    deskGroup.add(this.crtScreenMesh);

    // 1) 左侧进件金属管道 & 收件托盘
    const intakePipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 1.55, 10),
      metalMid
    );
    intakePipe.position.set(-0.62, 2.25, -1.72);
    deskGroup.add(intakePipe);

    const intakeTray = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.46), metalDark);
    intakeTray.position.set(-0.62, 0.88, -1.64);
    deskGroup.add(intakeTray);

    // 2) 中央重型自动印章机（门架 + 液压压头 + 状态灯）
    const stamperLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.06), metalDark);
    stamperLeft.position.set(-0.26, 1.08, -1.64);
    deskGroup.add(stamperLeft);
    const stamperRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.06), metalDark);
    stamperRight.position.set(0.26, 1.08, -1.64);
    deskGroup.add(stamperRight);
    const stamperBridge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.18), metalMid);
    stamperBridge.position.set(0.0, 1.32, -1.64);
    deskGroup.add(stamperBridge);

    this.stamperHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.14), metalDark);
    this.stamperHead.position.set(0.0, 1.16, -1.64);
    deskGroup.add(this.stamperHead);

    this.stamperLampMat = new THREE.MeshBasicMaterial({ color: 0xe6b85c });
    const stamperLamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), this.stamperLampMat);
    stamperLamp.position.set(0.0, 1.33, -1.54);
    deskGroup.add(stamperLamp);

    // 3) 桌面活动单据纸张（可在托盘 -> 印章机下 -> 真空管之间移动）
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xd8d2be, roughness: 0.95 });
    this.activePaperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.38), paperMat);
    this.activePaperMesh.position.set(-0.62, 0.91, -1.64);
    deskGroup.add(this.activePaperMesh);

    // 4) 指纹识别器 & 红色机械退回按钮
    const scannerBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.18), metalDark);
    scannerBase.position.set(0.46, 0.885, -1.44);
    deskGroup.add(scannerBase);

    this.scannerPadMat = new THREE.MeshBasicMaterial({ color: 0x1e6b43 });
    const scannerPad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.13), this.scannerPadMat);
    scannerPad.position.set(0.46, 0.915, -1.44);
    deskGroup.add(scannerPad);

    const rejectBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0xa82a2a, roughness: 0.45 })
    );
    rejectBtn.position.set(0.66, 0.89, -1.44);
    deskGroup.add(rejectBtn);

    // 5) 右侧透明归档真空管道 & 纸卷胶囊
    const vacuumSocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.16, 10),
      metalDark
    );
    vacuumSocket.position.set(0.96, 0.94, -1.62);
    deskGroup.add(vacuumSocket);

    const vacuumTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 2.05, 10),
      new THREE.MeshStandardMaterial({
        color: 0x76c7c0,
        transparent: true,
        opacity: 0.34,
        roughness: 0.2
      })
    );
    vacuumTube.position.set(0.96, 2.02, -1.62);
    deskGroup.add(vacuumTube);

    this.vacuumCapsule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8d2be, roughness: 0.8 })
    );
    this.vacuumCapsule.position.set(0.96, 1.02, -1.62);
    this.vacuumCapsule.visible = false;
    deskGroup.add(this.vacuumCapsule);

    this.scene.add(deskGroup);
    this.interactables.push({ mesh: deskGroup, target: 'desk' });

    // ---- 2. 桌上绿植 (Plant) ----
    const plantGroup = new THREE.Group();
    this.plantGroup = plantGroup;
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x7c4a35, roughness: 0.9 })
    );
    pot.position.set(-0.98, 0.94, -1.58);
    plantGroup.add(pot);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a2119, roughness: 1.0 })
    );
    soil.position.set(-0.98, 1.02, -1.58);
    plantGroup.add(soil);

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x3b8a47,
      roughness: 0.85,
      side: THREE.DoubleSide
    });
    const leafAngles = [0, 1.1, 2.2, 3.4, 4.5, 5.4];
    leafAngles.forEach((ang, idx) => {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.16), leafMat.clone());
      leaf.position.set(
        -0.98 + Math.cos(ang) * 0.06,
        1.08 + (idx % 2) * 0.05,
        -1.58 + Math.sin(ang) * 0.06
      );
      leaf.rotation.y = ang;
      leaf.rotation.x = 0.45;
      plantGroup.add(leaf);
      this.plantLeaves.push(leaf);
    });

    // 低 SAN 异化眼球（默认隐藏）
    const eyeTex = createPixelTexture(16, 16, (ctx) => {
      ctx.fillStyle = '#ddd7c5';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(4, 4, 8, 8);
      ctx.fillStyle = '#090909';
      ctx.fillRect(6, 6, 4, 4);
    });
    this.plantEyeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshBasicMaterial({ map: eyeTex })
    );
    this.plantEyeMesh.position.set(-0.98, 1.13, -1.58);
    this.plantEyeMesh.visible = false;
    plantGroup.add(this.plantEyeMesh);

    this.scene.add(plantGroup);
    this.interactables.push({ mesh: plantGroup, target: 'plant' });

    // ---- 3. 床 (Bed) ----
    const bedGroup = new THREE.Group();
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 2.15), metalDark);
    bedFrame.position.set(-1.95, 0.25, 1.15);
    bedGroup.add(bedFrame);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.18, 2.04),
      new THREE.MeshStandardMaterial({ color: 0x5c635e, roughness: 0.95 })
    );
    mattress.position.set(-1.95, 0.5, 1.15);
    bedGroup.add(mattress);

    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.12, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x8d928c, roughness: 0.95 })
    );
    pillow.position.set(-1.95, 0.62, 1.9);
    bedGroup.add(pillow);
    this.scene.add(bedGroup);

    // ---- 4. 食物投放管道 (Chute) ----
    const chuteGroup = new THREE.Group();
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 1.9, 10),
      metalMid
    );
    pipe.position.set(2.48, 2.1, -0.3);
    chuteGroup.add(pipe);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.62), metalDark);
    tray.position.set(2.38, 0.96, -0.3);
    chuteGroup.add(tray);

    // 投放的饮用水 + 预制食品（可隐藏/异化）
    this.rationGroup = new THREE.Group();
    const waterBottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8),
      new THREE.MeshStandardMaterial({
        color: 0x59a6c8,
        roughness: 0.25,
        metalness: 0.1
      })
    );
    waterBottle.position.set(2.35, 1.11, -0.18);
    this.rationGroup.add(waterBottle);

    const foodBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x9b9682, roughness: 0.9 })
    );
    foodBlock.position.set(2.36, 1.04, -0.4);
    this.rationGroup.add(foodBlock);

    // 随食物一同掉落的实体纸质受控读物（表现优良次日可见）
    this.chuteBookMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.035, 0.21),
      new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.9 })
    );
    this.chuteBookMesh.position.set(2.34, 1.02, -0.18);
    this.chuteBookMesh.rotation.y = 0.25;
    this.chuteBookMesh.visible = false;
    chuteGroup.add(this.chuteBookMesh);

    // 像素虫子（低 SAN 时显示并蠕动）
    const wormMat = new THREE.MeshStandardMaterial({ color: 0xc2b89a, roughness: 0.6 });
    for (let i = 0; i < 6; i++) {
      const worm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.025), wormMat);
      worm.position.set(
        2.32 + (i % 3) * 0.04,
        1.09,
        -0.44 + Math.floor(i / 3) * 0.07
      );
      worm.visible = false;
      this.rationGroup.add(worm);
      this.wormMeshes.push(worm);
    }

    chuteGroup.add(this.rationGroup);
    this.scene.add(chuteGroup);
    this.interactables.push({ mesh: chuteGroup, target: 'chute' });

    // ---- 5. 咖啡机 (Coffee) ----
    const coffeeGroup = new THREE.Group();
    const coffeeStand = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.82, 0.6), metalDark);
    coffeeStand.position.set(2.15, 0.41, -1.55);
    coffeeGroup.add(coffeeStand);

    const coffeeBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.34), metalMid);
    coffeeBody.position.set(2.12, 1.04, -1.55);
    coffeeGroup.add(coffeeBody);

    const coffeePot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a120d, roughness: 0.2 })
    );
    coffeePot.position.set(1.98, 0.92, -1.55);
    coffeeGroup.add(coffeePot);

    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.03, 0.03),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    led.position.set(1.96, 1.18, -1.44);
    coffeeGroup.add(led);

    this.scene.add(coffeeGroup);
    this.interactables.push({ mesh: coffeeGroup, target: 'coffee' });
  }

  /** 第 7 天前墙打开后露出的黑客帝国式中空电流巨塔与环形千层办公室 */
  private buildDataCenterBackdrop(): void {
    this.finaleTower = new FinaleTower();
    this.scene.add(this.finaleTower.group);
  }

  public setFinaleAct(actIndex: number): void {
    this.finaleTower.setAct(actIndex);
  }

  /** 失忆麻醉气体粒子 */
  private buildGasParticles(): void {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 5.0;
      positions[i * 3 + 1] = Math.random() * 3.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xb8f2e6,
      size: 0.32,
      transparent: true,
      opacity: 0
    });
    this.gasParticles = new THREE.Points(geo, mat);
    this.scene.add(this.gasParticles);
  }

  private buildPlayerSilhouette(): void {
    const g = new THREE.Group();
    const dark = new THREE.MeshBasicMaterial({ color: 0x050806 });
    const rim = new THREE.MeshBasicMaterial({ color: 0x16221c });

    const addPart = (
      mat: THREE.MeshBasicMaterial,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      g.add(m);
    };

    // 双腿微开僵立在房间中央偏前，面向升起的前墙 (-Z)
    addPart(dark, 0.16, 0.78, 0.16, -0.14, 0.39, 0);
    addPart(dark, 0.16, 0.78, 0.16, 0.14, 0.39, 0);
    addPart(dark, 0.18, 0.08, 0.24, -0.15, 0.04, -0.05);
    addPart(dark, 0.18, 0.08, 0.24, 0.15, 0.04, -0.05);
    // 躯干与微微耸起的双肩（受惊僵硬感）
    addPart(dark, 0.46, 0.62, 0.24, 0, 1.08, 0.02, -0.08, 0);
    addPart(rim, 0.48, 0.08, 0.26, 0, 1.37, 0.02, -0.06, 0);
    // 颈部与后仰仰望铁幕/巨塔的头部
    addPart(dark, 0.14, 0.12, 0.14, 0, 1.44, 0.04, -0.22, 0);
    addPart(dark, 0.30, 0.32, 0.30, 0, 1.63, 0.08, -0.34, 0);
    // 错愕微张并略微抬起的双臂（仿佛下意识后退半步）
    addPart(dark, 0.13, 0.48, 0.14, -0.31, 1.18, -0.04, -0.28, 0.22);
    addPart(dark, 0.13, 0.48, 0.14, 0.31, 1.15, -0.02, -0.22, -0.18);
    // 前臂微微抬起遮挡强光/震惊凝固
    addPart(dark, 0.11, 0.32, 0.12, -0.39, 1.08, -0.18, -1.05, 0.15);
    addPart(dark, 0.11, 0.30, 0.12, 0.38, 1.02, -0.16, -0.82, -0.12);

    g.position.set(0, 0, -0.85);
    g.visible = false;
    this.playerSilhouette = g;
    this.scene.add(g);
  }

  public triggerDeskAction(action: DeskMachineryAction): void {
    this.deskAnimTimer = 0;
    if (action === 'intake') {
      this.deskAnimMode = 'intake';
      this.activePaperMesh.visible = true;
      this.activePaperMesh.position.set(-0.62, 0.91, -1.64);
      this.stamperLampMat.color.setHex(0xe6b85c);
    } else if (action === 'scan') {
      this.deskAnimMode = 'scan';
      this.scannerPadMat.color.setHex(0x62ff9e);
    } else if (action === 'stamp_approve' || action === 'stamp_reject') {
      this.deskAnimMode = 'stamp';
      this.stamperLampMat.color.setHex(action === 'stamp_approve' ? 0x4bff8c : 0xff4545);
      this.scannerPadMat.color.setHex(action === 'stamp_approve' ? 0x4bff8c : 0x6b2020);
      this.spawnStamperSteam();
    } else if (action === 'vacuum') {
      this.deskAnimMode = 'vacuum';
      this.vacuumCapsule.visible = true;
      this.vacuumCapsule.position.set(0.96, 1.0, -1.62);
    }
  }

  /** 在自动印章机压头两侧喷射像素风白色蒸汽粒子 */
  private spawnStamperSteam(): void {
    const puffGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xe6f0ea,
          transparent: true,
          opacity: 0.72
        });
        const mesh = new THREE.Mesh(puffGeo, mat);
        mesh.position.set(dir * 0.28, 1.24 + (Math.random() - 0.5) * 0.06, -1.62);
        this.scene.add(mesh);
        this.steamPuffs.push({
          mesh,
          vx: dir * (0.65 + Math.random() * 0.55),
          vy: 0.2 + Math.random() * 0.35,
          vz: (Math.random() - 0.5) * 0.2,
          life: 0.55 + Math.random() * 0.25
        });
      }
    }
  }

  syncState(state: GameState): void {
    this.latestState = state;

    // 投放槽物资显示与虫子异化 + 实体纸质书可见性
    const hasRation = state.day < 7 && !state.ateRationToday;
    this.rationGroup.visible = hasRation;
    this.chuteBookMesh.visible = Boolean(state.pendingBookInChute && !state.pickedBookToday);
    const showWorms = hasRation && (state.rationTier === 'worms' || state.san <= 32);
    this.wormMeshes.forEach((w) => {
      w.visible = showWorms;
    });

    // 绿植随天数与 SAN 枯萎/异化
    const health = Math.max(0, Math.min(1, 1 - (state.day - 1) * 0.18));
    const isEye = state.day >= 6 && state.san < 45;
    this.plantEyeMesh.visible = isEye;
    this.plantLeaves.forEach((leaf, idx) => {
      leaf.visible = !isEye;
      const mat = leaf.material as THREE.MeshStandardMaterial;
      if (state.day >= 5 || state.san < 40) {
        mat.color.setHex(0x3a3626);
        leaf.rotation.x = 0.85 + idx * 0.04;
      } else {
        mat.color.setRGB(0.22 + (1 - health) * 0.25, 0.52 * health + 0.14, 0.22 * health);
        leaf.rotation.x = 0.45;
      }
    });

    // 数据中心背景可见性 + 终幕动画时隐藏工作台与进件/吸附管道避免遮挡画面
    const inFinale = state.phase === 'finale_reveal' || state.phase === 'gas_reset';
    this.finaleTower.group.visible = inFinale;
    if (this.deskGroup) {
      this.deskGroup.visible = !inFinale;
    }
    if (this.plantGroup) {
      this.plantGroup.visible = !inFinale;
    }
    if (this.playerSilhouette) {
      this.playerSilhouette.visible = inFinale;
    }
    const desiredH = inFinale ? 288 : 224;
    if (this.currentRenderH !== desiredH) {
      this.currentRenderH = desiredH;
      this.handleResize();
    }

    if (state.phase === 'title' || state.phase === 'wake_up') {
      if (state.day === 1) {
        this.wallOpenProgress = 0;
        this.gasProgress = 0;
        this.finaleTower.setAct(0);
      }
    }
  }

  private animate = (ts: number): void => {
    this.animId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt;

    const state = this.latestState;
    const san = state?.san ?? 100;
    const phase = state?.phase ?? 'title';
    const station = state?.station ?? 'room';

    // 1. 相机平滑运镜 + 终幕电影缓慢推进与局部放大 + 鼠标轻微环顾 + SAN/饥饿抖动
    const isFinale = phase === 'finale_reveal' || phase === 'gas_reset';
    if (isFinale) {
      this.finaleTower.update(dt, this.time);
      const fPose = this.finaleTower.getCameraPose(this.time, this.wallOpenProgress);
      this.currentPos.lerp(fPose.pos, Math.min(1, dt * 1.45));
      this.currentLook.lerp(fPose.look, Math.min(1, dt * 1.45));
      if (Math.abs(this.camera.fov - fPose.fov) > 0.05) {
        this.camera.fov += (fPose.fov - this.camera.fov) * Math.min(1, dt * 1.8);
        this.camera.updateProjectionMatrix();
      }
    } else {
      const targetPose = STATION_POSES[station] ?? STATION_POSES.room;
      this.currentPos.lerp(targetPose.pos, Math.min(1, dt * 4.2));
      this.currentLook.lerp(targetPose.look, Math.min(1, dt * 4.2));
      if (Math.abs(this.camera.fov - 62) > 0.05) {
        this.camera.fov += (62 - this.camera.fov) * Math.min(1, dt * 3.5);
        this.camera.updateProjectionMatrix();
      }
    }

    const lookOffsetX = this.mouseNdc.x * (phase === 'room_explore' ? 0.45 : isFinale ? 0.22 : 0.12);
    const lookOffsetY = this.mouseNdc.y * (phase === 'room_explore' ? 0.28 : isFinale ? 0.14 : 0.08);

    let shakeX = 0;
    let shakeY = 0;
    const hunger = state?.hunger ?? 100;
    if (san < 50 || hunger < 30 || state?.rationTier === 'reduced' || phase === 'day7_overload') {
      const intensity =
        phase === 'day7_overload' ? 0.035 : Math.max(0.004, (55 - Math.min(san, hunger)) * 0.00055);
      shakeX = (Math.random() - 0.5) * intensity;
      shakeY = (Math.random() - 0.5) * intensity;
    } else if (state?.euphoricActive) {
      // 欣快气体的柔和漂浮感
      shakeX = Math.sin(this.time * 1.4) * 0.02;
      shakeY = Math.cos(this.time * 1.1) * 0.015;
    }

    // 墙体开启时的机械震动 + 粗体高压电弧爆发微震
    const arcFlash = isFinale ? this.finaleTower.getFlashIntensity() : 0;
    if (phase === 'finale_reveal' && this.wallOpenProgress > 0.02 && this.wallOpenProgress < 0.96) {
      shakeX += (Math.random() - 0.5) * 0.04;
      shakeY += (Math.random() - 0.5) * 0.04;
    }
    if (arcFlash > 0.02) {
      shakeX += (Math.random() - 0.5) * 0.024 * arcFlash;
      shakeY += (Math.random() - 0.5) * 0.024 * arcFlash;
    }

    this.camera.position.set(
      this.currentPos.x + shakeX,
      this.currentPos.y + shakeY + Math.sin(this.time * 1.6) * 0.008,
      this.currentPos.z
    );
    this.camera.lookAt(
      this.currentLook.x + lookOffsetX,
      this.currentLook.y + lookOffsetY,
      this.currentLook.z
    );

    // 2. 灯光与雾效随 SAN / 欣快气体 / 结局演变
    const fog = this.scene.fog as THREE.FogExp2;
    if (phase === 'finale_reveal' || phase === 'gas_reset') {
      this.wallOpenProgress = Math.min(1, this.wallOpenProgress + dt * 0.22);
      this.frontWallGroup.position.y = this.wallOpenProgress * 3.35;

      // 惨白强光 + 高压电弧闪白脉冲 + 通透巨物深渊雾
      this.ceilingLight.intensity = 5.4 + arcFlash * 2.8;
      this.ceilingLight.color.setHex(0xe8f9ff);
      this.finaleLight.intensity = (2.6 + arcFlash * 3.2) * this.wallOpenProgress;
      this.renderer.toneMappingExposure = 1.05 + arcFlash * 0.38;
      fog.color.setHex(0x061118);
      fog.density = 0.024;
      this.scene.background = new THREE.Color(0x061118);
      if (this.playerSilhouette?.visible) {
        this.playerSilhouette.rotation.y = Math.sin(this.time * 1.1) * 0.035;
        this.playerSilhouette.position.y = Math.sin(this.time * 2.2) * 0.006;
      }
    } else {
      this.renderer.toneMappingExposure = 1.05;
      this.frontWallGroup.position.y = 0;
      this.finaleLight.intensity = 0;

      // 第 7 天全流程（一醒来即生效）充斥红色警报灯光，其余天数正常冷白/低 SAN 频闪
      const isDay7Alarm = Boolean(state && state.day >= 7);
      const tubeMat = this.tubeMesh.material as THREE.MeshStandardMaterial;
      if (isDay7Alarm) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 7.5);
        const strobe = Math.sin(this.time * 24) > 0.75 ? 0.35 : 1.0;
        const alarmFactor = (0.38 + 0.85 * pulse) * strobe;
        this.ceilingLight.color.setHex(0xff2626);
        this.ceilingLight.intensity = (phase === 'day7_overload' ? 6.2 : 5.2) * alarmFactor;
        tubeMat.color.setHex(0xff5252);
        tubeMat.emissive.setHex(0xff1a1a);
        tubeMat.emissiveIntensity = 2.6 * alarmFactor;
        fog.color.setHex(0x240606);
        fog.density = 0.095;
        this.scene.background = new THREE.Color(0x240606);
      } else {
        let flicker = 1.0;
        if (san < 55 || (state && state.day >= 5)) {
          const glitch = Math.sin(this.time * 19.3) * Math.sin(this.time * 7.1);
          if (glitch > 0.84) flicker = 0.35;
        }
        this.ceilingLight.intensity = 3.1 * flicker;
        tubeMat.color.setHex(0xe6f0d0);
        tubeMat.emissive.setHex(0xd9e8b8);
        tubeMat.emissiveIntensity = 1.4 * flicker;

        if (state?.euphoricActive) {
          this.ceilingLight.color.setHex(0xffd6e7);
          fog.color.setHex(0x1b1018);
          fog.density = 0.13;
          this.scene.background = new THREE.Color(0x1b1018);
        } else if (san < 40) {
          this.ceilingLight.color.setHex(0x9be0a8);
          fog.color.setHex(0x0a100c);
          fog.density = 0.17;
          this.scene.background = new THREE.Color(0x0a100c);
        } else {
          this.ceilingLight.color.setHex(0xd9e6c3);
          fog.color.setHex(0x090c0a);
          fog.density = 0.135;
          this.scene.background = new THREE.Color(0x090c0a);
        }
      }
    }

    // 3. 虫子蠕动 & 眼球注视
    if (this.wormMeshes[0]?.visible) {
      this.wormMeshes.forEach((w, idx) => {
        w.rotation.y = Math.sin(this.time * 6 + idx) * 0.7;
        w.scale.x = 0.8 + Math.sin(this.time * 9 + idx * 1.5) * 0.25;
      });
    }
    if (this.plantEyeMesh.visible) {
      this.plantEyeMesh.lookAt(this.camera.position);
    }

    // 4. 麻醉气体粒子上升
    const gasMat = this.gasParticles.material as THREE.PointsMaterial;
    if (phase === 'gas_reset') {
      this.gasProgress = Math.min(1, this.gasProgress + dt * 0.28);
      gasMat.opacity = this.gasProgress * 0.85;
      const posAttr = this.gasParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * 0.55;
        if (y > 3.1) y = 0.1;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    } else {
      gasMat.opacity = 0;
    }

    // 5. CRT 绿灯呼吸/报警 + 工作台物理机械动画
    if (phase === 'day7_overload' || (state && state.day >= 7 && phase !== 'finale_reveal' && phase !== 'gas_reset')) {
      const redPhase = Math.sin(this.time * (phase === 'day7_overload' ? 18 : 9)) > -0.25;
      this.deskLight.color.setHex(redPhase ? 0xff2222 : 0x6b1010);
      this.deskLight.intensity = redPhase ? 2.6 : 1.1;
    } else {
      this.deskLight.color.setHex(0x5eff9e);
      this.deskLight.intensity = 1.1;
    }

    if (this.deskAnimMode !== 'idle') {
      this.deskAnimTimer += dt;
      if (this.deskAnimMode === 'intake') {
        const t = Math.min(1, this.deskAnimTimer / 0.35);
        this.activePaperMesh.position.x = -0.62 + t * 0.62;
        if (t >= 1) this.deskAnimMode = 'idle';
      } else if (this.deskAnimMode === 'scan') {
        if (this.deskAnimTimer > 0.45) {
          this.scannerPadMat.color.setHex(0x1e6b43);
          this.deskAnimMode = 'idle';
        }
      } else if (this.deskAnimMode === 'stamp') {
        const t = this.deskAnimTimer;
        if (t < 0.15) {
          this.stamperHead.position.y = 1.16 - (t / 0.15) * 0.2;
        } else if (t < 0.4) {
          this.stamperHead.position.y = 0.96 + ((t - 0.15) / 0.25) * 0.2;
        } else {
          this.stamperHead.position.y = 1.16;
          this.scannerPadMat.color.setHex(0x1e6b43);
          this.deskAnimMode = 'idle';
        }
      } else if (this.deskAnimMode === 'vacuum') {
        const t = Math.min(1, this.deskAnimTimer / 0.55);
        if (t < 0.3) {
          this.activePaperMesh.position.x = (t / 0.3) * 0.92;
        } else {
          this.activePaperMesh.visible = false;
          const vt = (t - 0.3) / 0.7;
          this.vacuumCapsule.position.y = 1.0 + vt * 2.1;
        }
        if (t >= 1) {
          this.vacuumCapsule.visible = false;
          this.activePaperMesh.visible = true;
          this.activePaperMesh.position.set(-0.62, 0.91, -1.64);
          this.deskAnimMode = 'idle';
        }
      }
    }

    // 6. 印章机蒸汽粒子更新
    if (this.steamPuffs.length > 0) {
      for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
        const p = this.steamPuffs[i];
        p.life -= dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.multiplyScalar(1 + dt * 2.2);
        const m = p.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, p.life * 1.1);
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          m.dispose();
          this.steamPuffs.splice(i, 1);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('click', this.handleClick);
    this.finaleTower.dispose();
    this.renderer.dispose();
  }
}
