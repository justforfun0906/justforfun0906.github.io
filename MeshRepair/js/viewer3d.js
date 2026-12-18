import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  SparkRenderer,
  SplatEdit,
  SplatEditSdf,
  SplatEditSdfType,
  SplatEditRgbaBlendMode,
  SplatMesh,
} from '@sparkjsdev/spark';

const GOAL_RADIUS = 0.35;
const EYE_OFFSET = new THREE.Vector3(0.12, 0, 0.22);

const SRGB_TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function toLinearRGBAttribute(attr) {
  if (!attr) return null;
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    for (let c = 0; c < 3; c++) {
      const idx = THREE.MathUtils.clamp(Math.round(attr.getComponent(i, c) * 255), 0, 255);
      out[i * 3 + c] = SRGB_TO_LINEAR[idx];
    }
  }
  return new THREE.BufferAttribute(out, 3);
}

function createNormalMaterial(clipPlane) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    clipping: true,
    clippingPlanes: [clipPlane],
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      varying vec3 vIsaacNormal;
      void main() {
        vIsaacNormal = normal;
        vec3 transformed = vec3(position);
        #include <project_vertex>
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      varying vec3 vIsaacNormal;
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vIsaacNormal);
        if (!gl_FrontFacing) n = -n;
        vec3 col = n * 0.5 + 0.5;
        float shade = 0.78 + 0.22 * abs(dot(n, normalize(vec3(0.35, 0.25, 0.90))));
        gl_FragColor = vec4(col * shade, 1.0);
      }
    `,
  });
}

function filterSplatBytes(rawBytes, keepPacked) {
  const recBytes = 32;
  const count = Math.floor(rawBytes.byteLength / recBytes);
  const keepIdx = [];
  for (let i = 0; i < count; i++) {
    if ((keepPacked[i >> 3] >> (i & 7)) & 1) keepIdx.push(i);
  }
  const src = new Uint8Array(rawBytes);
  const dst = new Uint8Array(keepIdx.length * recBytes);
  for (let k = 0; k < keepIdx.length; k++) {
    const s = keepIdx[k] * recBytes;
    dst.set(src.subarray(s, s + recBytes), k * recBytes);
  }
  return dst.buffer;
}

class ViewportPane {
  constructor(containerEl, role, robotTemplate, bodyNames) {
    this.el = containerEl;
    this.role = role; // 'before' | 'after'
    this.bodyNames = bodyNames;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.localClippingEnabled = true;
    this.el.prepend(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f17);
    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.02, 180);

    // Studio lighting for Error-Attribution / Clay / Robot
    this.scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(3, 8, 4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.55);
    fill.position.set(-4, 5, -3);
    this.scene.add(fill);

    // Isaac Z-up -> Three.js Y-up
    this.world = new THREE.Group();
    this.world.rotation.x = -Math.PI / 2;
    this.scene.add(this.world);

    this.spark = new SparkRenderer({ renderer: this.renderer });
    this.scene.add(this.spark);

    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.9);
    this.splatCut = new SplatEdit({ rgbaBlendMode: SplatEditRgbaBlendMode.MULTIPLY, softEdge: 0.02 });
    this.splatCutPlane = new SplatEditSdf({ type: SplatEditSdfType.PLANE, opacity: 0 });
    this.splatCutPlane.rotation.x = Math.PI / 2;
    this.splatCutPlane.position.y = this.clipPlane.constant;
    this.splatCut.add(this.splatCutPlane);
    this.scene.add(this.splatCut);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.1;
    this.controls.screenSpacePanning = true;
    this.controls.maxDistance = 42;

    // Materials
    this.matMeshError = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      clippingPlanes: [this.clipPlane],
    });
    this.matMeshRgb = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      clippingPlanes: [this.clipPlane],
    });
    this.matMeshWireBase = new THREE.MeshLambertMaterial({
      color: 0xd5dae2,
      side: THREE.DoubleSide,
      clippingPlanes: [this.clipPlane],
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.matMeshWireOverlay = new THREE.MeshBasicMaterial({
      color: 0x334155,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      clippingPlanes: [this.clipPlane],
    });
    this.matXraySurface = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      clippingPlanes: [this.clipPlane],
    });
    this.matHoles = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      clippingPlanes: [this.clipPlane],
    });
    this.matHolesXray = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      clippingPlanes: [this.clipPlane],
    });
    this.matNormal = createNormalMaterial(this.clipPlane);

    this.roomRoot = null;
    this.surfaceMesh = null;
    this.wireOverlayMesh = null;
    this.holesMesh = null;
    this.splats = null;

    // Robot setup
    this.robot = new THREE.Group();
    this.world.add(this.robot);
    const robotMatVtx = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
    const robotMatPlain = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.35 });
    this.links = this.bodyNames.map((name) => {
      const src = robotTemplate.getObjectByName(name);
      if (!src) throw new Error(`g1.glb missing body ${name}`);
      const clone = src.clone(true);
      clone.position.set(0, 0, 0);
      clone.quaternion.identity();
      clone.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.geometry.getAttribute('color') ? robotMatVtx : robotMatPlain;
      });
      const link = new THREE.Group();
      link.add(clone);
      this.robot.add(link);
      return link;
    });
    this.torso = this.links[this.bodyNames.indexOf('torso_link')];
    this.pelvis = this.links[this.bodyNames.indexOf('pelvis')];

    // Markers (planned path, actual trail, goal ring + beam, failure pulse)
    this.markers = new THREE.Group();
    this.world.add(this.markers);

    const trailHex = role === 'before' ? 0xf87171 : 0x34d399;
    this.plannedLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
    );
    this.walkedLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: trailHex })
    );
    this.startDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, depthWrite: false })
    );

    this.goalGroup = new THREE.Group();
    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(GOAL_RADIUS - 0.045, GOAL_RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    const goalBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.8, 12),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35, depthWrite: false })
    );
    goalBeam.rotation.x = Math.PI / 2;
    goalBeam.position.z = 0.9;
    this.goalGroup.add(goalRing, goalBeam);

    this.failGroup = new THREE.Group();
    const failRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.24, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    const failBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.4, depthWrite: false })
    );
    failBeam.rotation.x = Math.PI / 2;
    failBeam.position.z = 0.7;
    this.failGroup.add(failRing, failBeam);
    this.failGroup.visible = false;

    this.markers.add(this.plannedLine, this.walkedLine, this.startDot, this.goalGroup, this.failGroup);

    this.qa = new THREE.Quaternion();
    this.qb = new THREE.Quaternion();
    this.frames = null;
    this.floatsPerFrame = 0;
    this.episode = null;

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.el);
    this.resize();
  }

  resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setClipHeight(z) {
    this.clipPlane.constant = z;
    this.splatCutPlane.position.y = z;
  }

  clearRoom() {
    if (this.roomRoot) {
      this.world.remove(this.roomRoot);
      this.roomRoot.traverse((o) => {
        if (o.isMesh) o.geometry.dispose();
      });
      this.roomRoot = null;
    }
    this.surfaceMesh = null;
    this.wireOverlayMesh = null;
    this.holesMesh = null;
  }

  clearSplats() {
    if (this.splats) {
      this.world.remove(this.splats);
      if (typeof this.splats.dispose === 'function') this.splats.dispose();
      this.splats = null;
    }
  }

  setRoomGlb(gltfScene) {
    this.clearRoom();
    this.roomRoot = gltfScene;
    const meshes = [];
    this.roomRoot.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const o of meshes) {
      const g = o.geometry;
      if (o.name === 'holes' || (o.parent && o.parent.name === 'holes')) {
        const lin = toLinearRGBAttribute(g.getAttribute('color'));
        if (lin) g.setAttribute('color', lin);
        this.holesMesh = o;
        o.material = this.matHoles;
      } else {
        const rgbLin = toLinearRGBAttribute(g.getAttribute('color'));
        const errLin = toLinearRGBAttribute(g.getAttribute('color_1'));
        o.userData.colorRgb = rgbLin;
        o.userData.colorErr = errLin || rgbLin;
        if (o.userData.colorErr) g.setAttribute('color', o.userData.colorErr);
        this.surfaceMesh = o;

        const wire = new THREE.Mesh(g, this.matMeshWireOverlay);
        wire.visible = false;
        o.add(wire);
        this.wireOverlayMesh = wire;
      }
    }
    this.world.add(this.roomRoot);
  }

  async setSplatBytes(bytes) {
    this.clearSplats();
    if (!bytes) return;
    this.splats = new SplatMesh({ fileBytes: bytes.slice(0), fileName: 'room.splat' });
    await this.splats.initialized;
    this.world.add(this.splats);
  }

  applyModality(modality, meshSubMode, xrayOverlay, isGtSingle) {
    const useSplat = modality === '3dgs' && !isGtSingle && this.splats;
    if (this.splats) this.splats.visible = Boolean(useSplat);

    if (!this.surfaceMesh) return;
    const g = this.surfaceMesh.geometry;

    if (modality === '3dgs' && !isGtSingle) {
      this.surfaceMesh.visible = Boolean(xrayOverlay);
      this.wireOverlayMesh.visible = false;
      if (xrayOverlay) {
        if (this.surfaceMesh.userData.colorErr) g.setAttribute('color', this.surfaceMesh.userData.colorErr);
        this.surfaceMesh.material = this.matXraySurface;
      }
      if (this.holesMesh) {
        this.holesMesh.visible = Boolean(xrayOverlay);
        this.holesMesh.material = this.matHolesXray;
      }
      return;
    }

    this.surfaceMesh.visible = true;
    if (modality === 'normal') {
      this.surfaceMesh.material = this.matNormal;
      this.wireOverlayMesh.visible = false;
      if (this.holesMesh) this.holesMesh.visible = false;
      return;
    }

    // Mesh (or GT fallback for 3DGS)
    const effectiveSub = modality === '3dgs' && isGtSingle ? 'rgb' : meshSubMode;
    if (effectiveSub === 'rgb') {
      if (this.surfaceMesh.userData.colorRgb) g.setAttribute('color', this.surfaceMesh.userData.colorRgb);
      this.surfaceMesh.material = this.matMeshRgb;
      this.wireOverlayMesh.visible = false;
      if (this.holesMesh) this.holesMesh.visible = false;
    } else if (effectiveSub === 'wire') {
      this.surfaceMesh.material = this.matMeshWireBase;
      this.wireOverlayMesh.visible = true;
      if (this.holesMesh) this.holesMesh.visible = false;
    } else {
      // 'error'
      if (this.surfaceMesh.userData.colorErr) g.setAttribute('color', this.surfaceMesh.userData.colorErr);
      this.surfaceMesh.material = this.matMeshError;
      this.wireOverlayMesh.visible = false;
      if (this.holesMesh) {
        this.holesMesh.visible = true;
        this.holesMesh.material = this.matHoles;
      }
    }
  }

  setRolloutData(meta, buffer) {
    this.rolloutMeta = meta;
    this.frames = new Float32Array(buffer);
    this.floatsPerFrame = meta.floats_per_frame;
  }

  setEpisode(epIndex) {
    const ep = this.rolloutMeta.episodes[epIndex];
    this.episode = ep;
    const floorZ = (ep.goal[2] || 0) + 0.025;
    this.goalGroup.position.set(ep.goal[0], ep.goal[1], floorZ);

    const pPts = (ep.planned_path || []).map(([x, y]) => new THREE.Vector3(x, y, floorZ));
    this.plannedLine.geometry.dispose();
    this.plannedLine.geometry = new THREE.BufferGeometry().setFromPoints(pPts);

    const wPts = (ep.path || []).map(([x, y]) => new THREE.Vector3(x, y, floorZ + 0.012));
    this.walkedLine.geometry.dispose();
    this.walkedLine.geometry = new THREE.BufferGeometry().setFromPoints(wPts);
    if (wPts.length) this.startDot.position.copy(wPts[0]);

    if (!ep.success && ep.fail_pos) {
      this.failGroup.position.set(ep.fail_pos[0], ep.fail_pos[1], floorZ);
      this.failGroup.visible = true;
    } else {
      this.failGroup.visible = false;
    }
    this.applyPose(0);
  }

  applyPose(t) {
    if (!this.episode || !this.frames) return;
    const ep = this.episode;
    const clamped = Math.min(t, ep.duration);
    const base = ep.offset;
    const F = this.floatsPerFrame;
    let lo = 0;
    let hi = ep.frames - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.frames[base + mid * F] <= clamped) lo = mid;
      else hi = mid;
    }
    const t0 = this.frames[base + lo * F];
    const t1 = this.frames[base + hi * F];
    const a = hi > lo && t1 > t0 ? THREE.MathUtils.clamp((clamped - t0) / (t1 - t0), 0, 1) : 0;
    const A = base + lo * F + 1;
    const B = base + hi * F + 1;

    for (let b = 0; b < this.links.length; b++) {
      const i = A + b * 7;
      const j = B + b * 7;
      const link = this.links[b];
      link.position.set(
        this.frames[i] + (this.frames[j] - this.frames[i]) * a,
        this.frames[i + 1] + (this.frames[j + 1] - this.frames[i + 1]) * a,
        this.frames[i + 2] + (this.frames[j + 2] - this.frames[i + 2]) * a
      );
      this.qa.set(this.frames[i + 3], this.frames[i + 4], this.frames[i + 5], this.frames[i + 6]);
      this.qb.set(this.frames[j + 3], this.frames[j + 4], this.frames[j + 5], this.frames[j + 6]);
      link.quaternion.slerpQuaternions(this.qa, this.qb, a);
    }
    this.walkedLine.geometry.setDrawRange(0, lo + 1);
  }

  getPelvisWorldPos(out = new THREE.Vector3()) {
    return this.pelvis.getWorldPosition(out);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

export class DualRepairViewer {
  constructor({ leftEl, rightEl, onProgress }) {
    this.leftEl = leftEl;
    this.rightEl = rightEl;
    this.onProgress = onProgress || (() => {});
    this.gltfLoader = new GLTFLoader();
    this.progressMap = {};

    this.leftPane = null;
    this.rightPane = null;
    this.syncLock = false;

    this.currentCase = null;
    this.modality = 'mesh';
    this.meshSubMode = 'error';
    this.xrayOverlay = false;
    this.layout = 'split';
    this.singleTarget = 'before';
    this.camMode = 'orbit';
    this.clipHeight = 1.9;
    this._showRobot = true;
    this._showMarkers = true;

    this.episodeIndex = 0;
    this.t = 0;
    this.maxDuration = 10;
    this.playing = true;
    this.speed = 1;

    this.splatCache = new Map();
    this.gtGlbBuffer = null;
    this.afterGlbBuffer = null;
    this.rightIsGt = false;

    this._lastTime = performance.now();
    this._rafId = 0;
    this._followOffset = new THREE.Vector3();
    this._eyePos = new THREE.Vector3();
    this._eyeQuat = new THREE.Quaternion();
    this._eyeLook = new THREE.Vector3();
    this._onTick = () => {};
  }

  async init() {
    const robotBuf = await this._fetchBuffer('data/g1.glb', 'robot');
    const robotScene = (await this.gltfLoader.parseAsync(robotBuf, '')).scene;
    const bodyNames = [];
    robotScene.traverse((o) => {
      if (o.isMesh && o.parent && o.parent.isObject3D) {
        o.geometry && o.geometry.getAttribute('color') && o.geometry.setAttribute('color', toLinearRGBAttribute(o.geometry.getAttribute('color')));
        if (o.geometry && !o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals();
      }
    });
    // Use canonical body list from first case rollout metadata when loading, or collect from rollouts
    this.robotTemplate = robotScene;
    this._tick();
  }

  async _fetchBuffer(url, key) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`${url} (${resp.status})`);
    const total = Number(resp.headers.get('content-length')) || 0;
    const reader = resp.body.getReader();
    const chunks = [];
    let loaded = 0;
    this.progressMap[key] = { loaded, total };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      this.progressMap[key].loaded = loaded;
      this._emitProgress(key);
    }
    const out = new Uint8Array(loaded);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out.buffer;
  }

  _emitProgress(labelKey) {
    const items = Object.values(this.progressMap);
    const total = items.reduce((s, p) => s + (p.total || 0), 0);
    const loaded = items.reduce((s, p) => s + p.loaded, 0);
    this.onProgress({ loaded, total, labelKey });
  }

  _ensurePanes(bodyNames) {
    if (this.leftPane) return;
    this.leftPane = new ViewportPane(this.leftEl, 'before', this.robotTemplate, bodyNames);
    this.rightPane = new ViewportPane(this.rightEl, 'after', this.robotTemplate, bodyNames);

    const syncCam = (src, dst) => {
      if (this.syncLock) return;
      this.syncLock = true;
      dst.camera.position.copy(src.camera.position);
      dst.camera.quaternion.copy(src.camera.quaternion);
      dst.camera.fov = src.camera.fov;
      dst.camera.updateProjectionMatrix();
      dst.controls.target.copy(src.controls.target);
      dst.controls.update();
      this.syncLock = false;
    };
    this.leftPane.controls.addEventListener('change', () => syncCam(this.leftPane, this.rightPane));
    this.rightPane.controls.addEventListener('change', () => syncCam(this.rightPane, this.leftPane));
  }

  async loadCase(caseMeta, episodeIdx = 0) {
    this.currentCase = caseMeta;
    this.progressMap = {};
    const base = `data/cases/${caseMeta.id}`;

    const [bGlb, aGlb, gtGlb, rbMeta, raMeta, rbBin, raBin] = await Promise.all([
      this._fetchBuffer(`${base}/before.glb`, 'mesh_b'),
      this._fetchBuffer(`${base}/after.glb`, 'mesh_a'),
      this._fetchBuffer(`${base}/gt.glb`, 'mesh_gt'),
      fetch(`${base}/rollouts_before.json`).then((r) => r.json()),
      fetch(`${base}/rollouts_after.json`).then((r) => r.json()),
      this._fetchBuffer(`${base}/rollouts_before.bin`, 'roll_b'),
      this._fetchBuffer(`${base}/rollouts_after.bin`, 'roll_a'),
    ]);

    this._ensurePanes(rbMeta.body_names);
    this.leftPane.clearSplats();
    this.rightPane.clearSplats();

    this.afterGlbBuffer = aGlb;
    this.gtGlbBuffer = gtGlb;
    this.rightIsGt = false;

    const [bScene, aScene] = await Promise.all([
      this.gltfLoader.parseAsync(bGlb.slice(0), ''),
      this.gltfLoader.parseAsync(aGlb.slice(0), ''),
    ]);

    this.leftPane.setRoomGlb(bScene.scene);
    this.rightPane.setRoomGlb(aScene.scene);
    this.leftPane.setRolloutData(rbMeta, rbBin);
    this.rightPane.setRolloutData(raMeta, raBin);

    this.setClipHeight(this.clipHeight);
    this.setEpisode(episodeIdx);
    this.setVisibility({ robot: this._showRobot, markers: this._showMarkers });
    await this._syncSingleGtMesh();
    await this._applyVisualState();
    this.resetCamera();
  }

  async _syncSingleGtMesh() {
    if (!this.rightPane || !this.currentCase) return;
    const wantGt = this.layout === 'single' && this.singleTarget === 'gt';
    if (wantGt !== this.rightIsGt) {
      this.rightIsGt = wantGt;
      const buf = wantGt ? this.gtGlbBuffer : this.afterGlbBuffer;
      const parsed = await this.gltfLoader.parseAsync(buf.slice(0), '');
      this.rightPane.setRoomGlb(parsed.scene);
      this.rightPane.robot.visible = !wantGt && this._showRobot;
    }
  }

  async _ensureSplatsLoaded(caseMeta) {
    if (this.splatCache.has(caseMeta.id)) {
      const existing = this.splatCache.get(caseMeta.id);
      this.splatCache.delete(caseMeta.id);
      this.splatCache.set(caseMeta.id, existing);
    } else {
      const base = `data/cases/${caseMeta.id}`;
      this.progressMap = {};
      const [rawBuf, maskBuf] = await Promise.all([
        this._fetchBuffer(`${base}/raw.splat`, 'splat'),
        this._fetchBuffer(`${base}/repaired_keep.bin`, 'mask'),
      ]);
      const keepMask = new Uint8Array(maskBuf);
      const afterBuf = filterSplatBytes(rawBuf, keepMask);
      if (this.splatCache.size >= 2) {
        const oldestKey = this.splatCache.keys().next().value;
        this.splatCache.delete(oldestKey);
      }
      this.splatCache.set(caseMeta.id, { rawBuf, afterBuf });
    }
    const { rawBuf, afterBuf } = this.splatCache.get(caseMeta.id);
    if (this.currentCase.id !== caseMeta.id) return;
    if (!this.leftPane.splats) await this.leftPane.setSplatBytes(rawBuf);
    if (!this.rightPane.splats) await this.rightPane.setSplatBytes(afterBuf);
  }

  async _applyVisualState() {
    if (!this.leftPane || !this.currentCase) return;
    if (this.modality === '3dgs') {
      await this._ensureSplatsLoaded(this.currentCase);
    }
    this.leftPane.applyModality(this.modality, this.meshSubMode, this.xrayOverlay, false);
    this.rightPane.applyModality(this.modality, this.meshSubMode, this.xrayOverlay, this.rightIsGt);
  }

  async setModality(modality, meshSubMode = this.meshSubMode, xrayOverlay = this.xrayOverlay) {
    this.modality = modality;
    this.meshSubMode = meshSubMode;
    this.xrayOverlay = xrayOverlay;
    await this._applyVisualState();
  }

  async setLayout(layout, singleTarget = this.singleTarget) {
    this.layout = layout;
    this.singleTarget = singleTarget;
    await this._syncSingleGtMesh();
    await this._applyVisualState();
    requestAnimationFrame(() => {
      this.leftPane?.resize();
      this.rightPane?.resize();
    });
  }

  setClipHeight(z) {
    this.clipHeight = z;
    this.leftPane?.setClipHeight(z);
    this.rightPane?.setClipHeight(z);
  }

  setVisibility({ robot = true, markers = true } = {}) {
    this._showRobot = robot;
    this._showMarkers = markers;
    if (this.leftPane) {
      this.leftPane.robot.visible = robot;
      this.leftPane.markers.visible = markers;
    }
    if (this.rightPane) {
      this.rightPane.robot.visible = robot && !this.rightIsGt;
      this.rightPane.markers.visible = markers;
    }
  }

  setEpisode(idx) {
    if (!this.leftPane || !this.rightPane) return;
    this.episodeIndex = idx;
    this.leftPane.setEpisode(idx);
    this.rightPane.setEpisode(idx);
    const dB = this.leftPane.episode.duration;
    const dA = this.rightPane.episode.duration;
    this.maxDuration = Math.max(dB, dA, 1.0);
    this.seek(0);
  }

  seek(t) {
    this.t = THREE.MathUtils.clamp(t, 0, this.maxDuration);
    this.leftPane?.applyPose(this.t);
    this.rightPane?.applyPose(this.t);
    this.leftPane?.world.updateMatrixWorld(true);
    this.rightPane?.world.updateMatrixWorld(true);
  }

  setCameraPreset(preset) {
    if (!this.leftPane || !this.currentCase) return;
    this.camMode = preset;
    this.leftPane.world.updateMatrixWorld(true);
    this.rightPane.world.updateMatrixWorld(true);
    const b = this.currentCase.mesh_bounds;
    const cx = (b[0][0] + b[1][0]) * 0.5;
    const cy = (b[0][1] + b[1][1]) * 0.5;
    const span = Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1], 5.0);
    const center = new THREE.Vector3(cx, 0.35, -cy);

    this.leftPane.controls.enabled = preset !== 'eye';
    this.rightPane.controls.enabled = preset !== 'eye';

    if (preset === 'orbit') {
      this.cameraSet(center.clone().add(new THREE.Vector3(span * 0.45, span * 0.55, span * 0.48)), center, 58);
    } else if (preset === 'interior') {
      const sp = this.rightPane.episode?.start || [cx - 1, cy - 1, 0.8];
      const gp = this.rightPane.episode?.goal || [cx + 1, cy + 1, 0.0];
      const dir = new THREE.Vector2(gp[0] - sp[0], gp[1] - sp[1]);
      if (dir.lengthSq() < 0.05) dir.set(1, 0);
      dir.normalize();
      const ex = THREE.MathUtils.clamp(sp[0] - dir.x * 1.15, b[0][0] + 0.55, b[1][0] - 0.55);
      const ey = THREE.MathUtils.clamp(sp[1] - dir.y * 1.15, b[0][1] + 0.55, b[1][1] - 0.55);
      this.cameraSet(new THREE.Vector3(ex, 1.48, -ey), new THREE.Vector3(gp[0], 0.55, -gp[1]), 64);
    } else if (preset === 'top') {
      this.cameraSet(center.clone().add(new THREE.Vector3(0.01, span * 0.92, 0.45)), center, 52);
    } else if (preset === 'focusError') {
      const fp = this.leftPane.episode?.fail_pos || [cx, cy, 0.8];
      const tgt = new THREE.Vector3(fp[0], 0.45, -fp[1]);
      // Offset behind start -> fail vector so camera looks along robot direction toward error
      const sp = this.leftPane.episode?.start || [cx - 1, cy - 1, 0.8];
      const dir = new THREE.Vector2(fp[0] - sp[0], fp[1] - sp[1]);
      if (dir.lengthSq() < 0.05) dir.set(1, 0.6);
      dir.normalize();
      const eye = new THREE.Vector3(fp[0] - dir.x * 2.1 + dir.y * 0.9, 2.05, -(fp[1] - dir.y * 2.1 - dir.x * 0.9));
      this.cameraSet(eye, tgt, 55);
    } else if (preset === 'follow') {
      const followPane = this.layout === 'single' && this.singleTarget === 'before' ? this.leftPane : this.rightPane;
      const p = followPane.getPelvisWorldPos();
      this._followOffset.set(-2.1, 1.55, 1.65);
      this.cameraSet(p.clone().add(this._followOffset), p.clone().add(new THREE.Vector3(0, 0.1, 0)), 58);
    } else if (preset === 'eye') {
      this.leftPane.camera.fov = 88;
      this.rightPane.camera.fov = 88;
      this.leftPane.camera.updateProjectionMatrix();
      this.rightPane.camera.updateProjectionMatrix();
    }
  }

  resetCamera() {
    this.setCameraPreset('orbit');
  }

  cameraSet(pos, target, fov = 58) {
    this.syncLock = true;
    for (const pane of [this.leftPane, this.rightPane]) {
      if (!pane) continue;
      pane.camera.up.set(0, 1, 0);
      pane.camera.fov = fov;
      pane.camera.position.copy(pos);
      pane.controls.target.copy(target);
      pane.camera.updateProjectionMatrix();
      pane.controls.update();
    }
    this.syncLock = false;
  }

  onTick(fn) {
    this._onTick = fn;
  }

  _tick = () => {
    this._rafId = requestAnimationFrame(this._tick);
    const now = performance.now();
    const dt = Math.min((now - this._lastTime) / 1000, 0.1);
    this._lastTime = now;

    if (this.leftPane && this.rightPane && this.leftPane.episode) {
      if (this.playing) {
        this.t += dt * this.speed;
        if (this.t > this.maxDuration + 1.5) this.t = 0;
        const clamped = Math.min(this.t, this.maxDuration);
        this.leftPane.applyPose(clamped);
        this.rightPane.applyPose(clamped);
        this.leftPane.world.updateMatrixWorld(true);
        this.rightPane.world.updateMatrixWorld(true);
        this._onTick(clamped);
      }

      if (this.camMode === 'follow') {
        const followPane = this.layout === 'single' && this.singleTarget === 'before' ? this.leftPane : this.rightPane;
        const p = followPane.getPelvisWorldPos();
        this.syncLock = true;
        for (const pane of [this.leftPane, this.rightPane]) {
          pane.controls.target.lerp(p, 0.12);
          pane.camera.position.lerp(p.clone().add(this._followOffset), 0.08);
          pane.controls.update();
        }
        this.syncLock = false;
      } else if (this.camMode === 'eye') {
        const srcPane = this.layout === 'single' && this.singleTarget === 'before' ? this.leftPane : this.rightPane;
        srcPane.torso.getWorldPosition(this._eyePos);
        srcPane.torso.getWorldQuaternion(this._eyeQuat);
        const offset = EYE_OFFSET.clone().applyQuaternion(this._eyeQuat);
        this._eyePos.add(offset);
        const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(this._eyeQuat);
        const up = new THREE.Vector3(0, 0, 1).applyQuaternion(this._eyeQuat);
        this._eyeLook.copy(this._eyePos).add(forward);
        this.syncLock = true;
        for (const pane of [this.leftPane, this.rightPane]) {
          pane.camera.position.copy(this._eyePos);
          pane.camera.up.copy(up);
          pane.camera.lookAt(this._eyeLook);
        }
        this.syncLock = false;
      } else {
        this.leftPane.controls.update();
        this.rightPane.controls.update();
      }

      if (this.layout !== 'single' || this.singleTarget === 'before') {
        this.leftPane.render();
      }
      if (this.layout !== 'single' || this.singleTarget !== 'before') {
        this.rightPane.render();
      }
    }
  };
}
