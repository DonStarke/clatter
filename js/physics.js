// Real 3D Dice Engine: Three.js (WebGL) rendering + cannon-es rigid-body physics

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as CANNON from 'cannon-es';

import { LETTER_PTS } from './constants.js?v=1.5.1';
import { state, elTray, showToast } from './state.js?v=1.5.1';
import { sfx } from './audio.js?v=1.5.1';
import { renderRack } from './scoring.js?v=1.5.1';
import { updateHUD, showDieInfoTip, hideDieInfoTip } from './ui.js?v=1.5.1';
import { saveRun } from './save.js?v=1.5.1';
import { isDictionaryReady, initDictionary, hasPlayableWord } from './dictionary.js?v=1.5.1';
import {
  createStudioEnvMap,
  getFeltTextures,
  getWoodTextures,
  getDieFaceTexture,
  createDieBodyMaterial,
  createDieFaceMaterial,
  getLockBadgeTexture
} from './materials3d.js?v=1.5.1';

export let physicsList = []; // { die, group, bodyMat, faceMats, lockRing, rackRing, lockSprite, body, settled, flipAnim, nudgeCount }

const DIE_SIZE = 0.74;
const DIE_HALF = DIE_SIZE / 2;
const DIE_RADIUS = 0.08;
const FACE_PLANE_SIZE = DIE_SIZE * 0.82;
const WALL_HEIGHT = 0.45;
const WALL_THICKNESS = 0.11;
const FIXED_DT = 1 / 60;

// Face index (0..5) matches constants.js and starter pouch order.
// `up` is the local vector pointing toward the top of the painted letter.
const FACE_DEFS = [
  { normal: new THREE.Vector3(0, 0, 1),  up: new THREE.Vector3(0, 1, 0),  pos: [0, 0, DIE_HALF + 0.002],   rot: [0, 0, 0] },            // 0: Front
  { normal: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0),  pos: [0, 0, -DIE_HALF - 0.002],  rot: [0, Math.PI, 0] },      // 1: Back
  { normal: new THREE.Vector3(1, 0, 0),  up: new THREE.Vector3(0, 1, 0),  pos: [DIE_HALF + 0.002, 0, 0],   rot: [0, Math.PI / 2, 0] },  // 2: Right
  { normal: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 1, 0),  pos: [-DIE_HALF - 0.002, 0, 0],  rot: [0, -Math.PI / 2, 0] }, // 3: Left
  { normal: new THREE.Vector3(0, 1, 0),  up: new THREE.Vector3(0, 0, -1), pos: [0, DIE_HALF + 0.002, 0],   rot: [-Math.PI / 2, 0, 0] }, // 4: Top
  { normal: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, 1),  pos: [0, -DIE_HALF - 0.002, 0],  rot: [Math.PI / 2, 0, 0] }   // 5: Bottom
];

const UP_VEC = new THREE.Vector3(0, 1, 0);
const tmpNormal = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpTargetQuat = new THREE.Quaternion();
const tmpYawQuat = new THREE.Quaternion();

// Physical material mass / restitution / damping tuning
const MAT_PHYSICS = {
  wood:   { mass: 1.0,  restitution: 0.30, friction: 0.42 },
  ivory:  { mass: 1.15, restitution: 0.34, friction: 0.36 },
  brass:  { mass: 1.85, restitution: 0.24, friction: 0.45 },
  glass:  { mass: 0.92, restitution: 0.42, friction: 0.28 },
  magnet: { mass: 1.55, restitution: 0.26, friction: 0.48 }
};

// Dynamic tray inner dimensions (updated on resize)
let trayW = 5.8;
let trayD = 5.2;

let renderer = null;
let scene = null;
let camera = null;
let world = null;
let trayGroup = null;
let physicsWalls = [];
let diePhysMat = null;
let floorPhysMat = null;
let wallPhysMat = null;
let sharedDieGeo = null;
let sharedFaceGeo = null;
let sharedRingGeo = null;
let lockSpriteMat = null;

let raycaster = new THREE.Raycaster();
let pointerNdc = new THREE.Vector2();
let dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DIE_HALF);
let dragIntersect = new THREE.Vector3();
let dragState = null; // { dieId, p, pointerId, startX, startY, offsetX, offsetZ, active }
let dieClickHandler = null;
let hoverDieId = null;

const DEFAULT_GRAVITY_Y = -28;
const tmpGravityTarget = new CANNON.Vec3(0, DEFAULT_GRAVITY_Y, 0);

let lastFrameTs = 0;
let lastClackTs = 0;
let rollElapsed = 0;
let settleHold = 0;
let rightingCountdown = -1;
let liveShaking = false;
let initialized = false;
let autoRerollCount = 0;
let autoRerollTimer = null;
const MAX_AUTO_REROLLS = 5;

function clearAutoRerollTimer() {
  if (autoRerollTimer !== null) {
    clearTimeout(autoRerollTimer);
    autoRerollTimer = null;
  }
}

function checkPlayableOrAutoReroll(alive) {
  if (state.dictMode !== 'uk' || alive.length < 2) {
    autoRerollCount = 0;
    return;
  }
  const letters = alive.map(p => p.die.faces[p.die.topFace]);
  const runCheck = () => {
    if (state.isRolling || state.isScoring || state.isChecking || state.dictMode !== 'uk') return;
    if (hasPlayableWord(letters, state.playedWords)) {
      autoRerollCount = 0;
      return;
    }
    if (autoRerollCount >= MAX_AUTO_REROLLS) return;
    autoRerollCount++;
    rightingCountdown = -1;
    showToast('No word possible — free auto re-roll!', 2200);
    clearAutoRerollTimer();
    autoRerollTimer = setTimeout(() => {
      autoRerollTimer = null;
      if (!state.isRolling && !state.isScoring && !state.isChecking) {
        triggerPhysicsRoll(false, true);
      }
    }, 600);
  };

  if (isDictionaryReady()) {
    runCheck();
  } else {
    initDictionary().then(() => runCheck());
  }
}

export function setDieClickHandler(fn) {
  dieClickHandler = fn;
}

// Compute exact quaternion that puts `faceIdx`'s normal straight up (+Y)
// AND its letter top (`def.up`) pointing straight toward the top of the screen (-Z).
function getTargetQuaternionForFace(faceIdx, yawRad = 0) {
  const def = FACE_DEFS[faceIdx] || FACE_DEFS[0];
  const right = new THREE.Vector3().crossVectors(def.up, def.normal).normalize();
  const back = def.up.clone().negate();
  const basis = new THREE.Matrix4().makeBasis(right, def.normal, back);
  const q = new THREE.Quaternion().setFromRotationMatrix(basis).invert();
  if (yawRad !== 0) {
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP_VEC, yawRad);
    q.premultiply(yaw);
  }
  return q;
}

function detectTopFaceFromQuat(quat) {
  let bestIdx = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < 6; i++) {
    tmpNormal.copy(FACE_DEFS[i].normal).applyQuaternion(quat);
    const d = tmpNormal.dot(UP_VEC);
    if (d > bestDot) {
      bestDot = d;
      bestIdx = i;
    }
  }
  return { faceIdx: bestIdx, alignment: bestDot };
}

function computeTrayDimensions() {
  const w = Math.max(240, elTray.clientWidth);
  const h = Math.max(220, elTray.clientHeight);
  const aspect = w / h;
  // Keep comfortable width for 7 dice across mobile portrait & wider screens
  trayD = 5.35;
  trayW = Math.max(4.65, Math.min(7.8, trayD * aspect * 1.03));
  return { w, h, aspect };
}

function updateCameraProjection() {
  if (!camera || !renderer) return;
  const { w, h, aspect } = computeTrayDimensions();
  renderer.setSize(w, h, false);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  // Frame the full sleek wooden rim tightly so felt fills the viewport and letters stay crisp
  const outerW = trayW + WALL_THICKNESS * 2.25;
  const outerD = trayD + WALL_THICKNESS * 2.25;
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

  const distV = (outerD * 0.53) / Math.tan(vFov / 2);
  const distH = (outerW * 0.53) / Math.tan(hFov / 2);
  const dist = Math.max(distV, distH) * 0.99;

  // Subtle ~12° tilt gives 3D depth on sides/walls while keeping smaller dice super readable
  const tilt = THREE.MathUtils.degToRad(12);
  camera.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
  camera.lookAt(0, 0, 0.04);
}

let lastTrayW = 0;
let lastTrayD = 0;

function buildTrayGeometry(force = false) {
  if (!force && trayGroup && Math.abs(trayW - lastTrayW) < 0.01 && Math.abs(trayD - lastTrayD) < 0.01) {
    return;
  }
  lastTrayW = trayW;
  lastTrayD = trayD;

  if (trayGroup) {
    scene.remove(trayGroup);
    trayGroup.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
  }
  physicsWalls.forEach(b => world.removeBody(b));
  physicsWalls = [];

  trayGroup = new THREE.Group();
  const { map: feltMap, bumpMap: feltBump } = getFeltTextures();
  const { map: woodMap, bumpMap: woodBump } = getWoodTextures();

  // Felt playing floor
  const floorGeo = new THREE.PlaneGeometry(trayW, trayD);
  const floorMat = new THREE.MeshStandardMaterial({
    map: feltMap,
    bumpMap: feltBump,
    bumpScale: 0.035,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.25
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  trayGroup.add(floorMesh);

  // Thin warm-gold brass inlay trim around the felt border
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc89a3e,
    roughness: 0.35,
    metalness: 0.78
  });
  const trimH = 0.04;
  const trimT = 0.045;
  const trimNS = new THREE.BoxGeometry(trayW, trimH, trimT);
  const trimEW = new THREE.BoxGeometry(trimT, trimH, trayD);
  const tN = new THREE.Mesh(trimNS, trimMat); tN.position.set(0, trimH / 2, -trayD / 2 + trimT / 2);
  const tS = new THREE.Mesh(trimNS, trimMat); tS.position.set(0, trimH / 2, trayD / 2 - trimT / 2);
  const tE = new THREE.Mesh(trimEW, trimMat); tE.position.set(trayW / 2 - trimT / 2, trimH / 2, 0);
  const tW = new THREE.Mesh(trimEW, trimMat); tW.position.set(-trayW / 2 + trimT / 2, trimH / 2, 0);
  trayGroup.add(tN, tS, tE, tW);

  // Dark walnut wooden walls
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: 0.025,
    roughness: 0.56,
    metalness: 0.05,
    envMapIntensity: 0.5
  });

  const outerW = trayW + WALL_THICKNESS * 2;
  const wallNSGeo = new RoundedBoxGeometry(outerW, WALL_HEIGHT, WALL_THICKNESS, 3, 0.025);
  const wallEWGeo = new RoundedBoxGeometry(WALL_THICKNESS, WALL_HEIGHT, trayD + 0.04, 3, 0.025);

  const wNorth = new THREE.Mesh(wallNSGeo, woodMat);
  wNorth.position.set(0, WALL_HEIGHT / 2, -trayD / 2 - WALL_THICKNESS / 2);
  wNorth.castShadow = true; wNorth.receiveShadow = true;

  const wSouth = new THREE.Mesh(wallNSGeo, woodMat);
  wSouth.position.set(0, WALL_HEIGHT / 2, trayD / 2 + WALL_THICKNESS / 2);
  wSouth.castShadow = true; wSouth.receiveShadow = true;

  const wEast = new THREE.Mesh(wallEWGeo, woodMat);
  wEast.position.set(trayW / 2 + WALL_THICKNESS / 2, WALL_HEIGHT / 2, 0);
  wEast.castShadow = true; wEast.receiveShadow = true;

  const wWest = new THREE.Mesh(wallEWGeo, woodMat);
  wWest.position.set(-trayW / 2 - WALL_THICKNESS / 2, WALL_HEIGHT / 2, 0);
  wWest.castShadow = true; wWest.receiveShadow = true;

  trayGroup.add(wNorth, wSouth, wEast, wWest);
  scene.add(trayGroup);

  // Tall invisible physics walls + ceiling so dice bounce inward & never escape
  const pWallH = 6.0;
  const pWallT = 1.0;
  const addWallBody = (sx, sy, sz, px, py, pz) => {
    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      material: wallPhysMat,
      shape: new CANNON.Box(new CANNON.Vec3(sx / 2, sy / 2, sz / 2)),
      position: new CANNON.Vec3(px, py, pz)
    });
    body.userData = { kind: 'wall' };
    world.addBody(body);
    physicsWalls.push(body);
  };

  addWallBody(trayW + pWallT * 2, pWallH, pWallT, 0, pWallH / 2, -trayD / 2 - pWallT / 2);
  addWallBody(trayW + pWallT * 2, pWallH, pWallT, 0, pWallH / 2, trayD / 2 + pWallT / 2);
  addWallBody(pWallT, pWallH, trayD + pWallT * 2, trayW / 2 + pWallT / 2, pWallH / 2, 0);
  addWallBody(pWallT, pWallH, trayD + pWallT * 2, -trayW / 2 - pWallT / 2, pWallH / 2, 0);
  // Invisible ceiling
  addWallBody(trayW + pWallT * 2, 0.5, trayD + pWallT * 2, 0, 5.8, 0);
}

function initEngine() {
  if (initialized) return;
  initialized = true;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11191a);

  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const canvas = renderer.domElement;
  canvas.id = 'tray-canvas';
  elTray.prepend(canvas);

  scene.environment = createStudioEnvMap(renderer);

  // Warm overhead key light + soft felt bounce + subtle rim light
  const hemi = new THREE.HemisphereLight(0xfff8e7, 0x103628, 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff2dc, 2.05);
  keyLight.position.set(-3.2, 10.5, 3.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 22;
  const s = 5.4;
  keyLight.shadow.camera.left = -s;
  keyLight.shadow.camera.right = s;
  keyLight.shadow.camera.top = s;
  keyLight.shadow.camera.bottom = -s;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x9bd3ff, 0.72);
  rimLight.position.set(4.8, 5.2, -4.6);
  scene.add(rimLight);

  // Physics world (cannon-es)
  world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -28, 0),
    allowSleep: true
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 12;

  floorPhysMat = new CANNON.Material('felt');
  wallPhysMat = new CANNON.Material('woodWall');
  diePhysMat = new CANNON.Material('die');

  world.addContactMaterial(new CANNON.ContactMaterial(diePhysMat, floorPhysMat, {
    friction: 0.56,
    restitution: 0.28
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(diePhysMat, wallPhysMat, {
    friction: 0.32,
    restitution: 0.44
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(diePhysMat, diePhysMat, {
    friction: 0.30,
    restitution: 0.34
  }));

  // Infinite felt floor plane at y = 0
  const floorBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    material: floorPhysMat,
    shape: new CANNON.Plane()
  });
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floorBody.userData = { kind: 'floor' };
  world.addBody(floorBody);

  // Shared die geometries
  sharedDieGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_RADIUS);
  sharedFaceGeo = new THREE.PlaneGeometry(FACE_PLANE_SIZE, FACE_PLANE_SIZE);
  sharedRingGeo = new THREE.RingGeometry(DIE_SIZE * 0.56, DIE_SIZE * 0.67, 4);
  sharedRingGeo.rotateX(-Math.PI / 2);
  sharedRingGeo.rotateY(Math.PI / 4);

  lockSpriteMat = new THREE.SpriteMaterial({
    map: getLockBadgeTexture(),
    transparent: true,
    depthTest: false
  });

  updateCameraProjection();
  buildTrayGeometry();
  bindPointerEvents(canvas);
}

function bindPointerEvents(canvas) {
  const updateNdc = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  };

  const getHitDieId = (clientX, clientY) => {
    if (!updateNdc(clientX, clientY)) return null;
    raycaster.setFromCamera(pointerNdc, camera);
    const hitTargets = physicsList
      .filter(p => !p.die.shattered && p.mesh)
      .map(p => p.mesh);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (!hits.length) return null;
    return hits[0].object.userData.dieId || null;
  };

  const getPlanePoint = (clientX, clientY) => {
    if (!updateNdc(clientX, clientY)) return null;
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.ray.intersectPlane(dragPlane, dragIntersect) ? dragIntersect : null;
  };

  const resolveDropOverlap = (moved) => {
    const clampX = trayW * 0.5 - DIE_SIZE * 0.58;
    const clampZ = trayD * 0.5 - DIE_SIZE * 0.58;
    const minSep = DIE_SIZE * 1.08;
    const others = physicsList.filter(o => o !== moved && !o.die.shattered);

    for (let pass = 0; pass < 4; pass++) {
      for (const other of others) {
        const dx = moved.body.position.x - other.body.position.x;
        const dz = moved.body.position.z - other.body.position.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d < minSep) {
          const push = minSep - d;
          const nx = dx / d;
          const nz = dz / d;
          moved.body.position.x = THREE.MathUtils.clamp(moved.body.position.x + nx * push, -clampX, clampX);
          moved.body.position.z = THREE.MathUtils.clamp(moved.body.position.z + nz * push, -clampZ, clampZ);
        }
      }
    }
  };

  const finishDrag = (e, cancelled = false) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const st = dragState;
    dragState = null;
    try { canvas.releasePointerCapture(st.pointerId); } catch (_) {}

    if (st.active) {
      hideDieInfoTip();
      // Drop die softly back onto the felt preserving its exact face & orientation
      st.p.body.position.y = DIE_HALF;
      resolveDropOverlap(st.p);
      st.p.body.velocity.set(0, 0, 0);
      st.p.body.angularVelocity.set(0, 0, 0);
      st.p.body.sleep();
      syncVisualToBody(st.p);
      canvas.style.cursor = 'grab';
      return;
    }

    if (!cancelled && dieClickHandler && !state.isRolling && !state.isScoring && !state.isChecking) {
      dieClickHandler(st.dieId);
    }
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (state.isRolling || state.isScoring || state.isChecking) return;
    const hitId = getHitDieId(e.clientX, e.clientY);
    if (!hitId) return;
    const p = physicsList.find(x => x.die.id === hitId && !x.die.shattered);
    if (!p) return;
    const pt = getPlanePoint(e.clientX, e.clientY);
    dragState = {
      dieId: hitId,
      p,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: pt ? p.body.position.x - pt.x : 0,
      offsetZ: pt ? p.body.position.z - pt.z : 0,
      active: false
    };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragState && e.pointerId === dragState.pointerId) {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      if (!dragState.active && dist > 8) {
        dragState.active = true;
        // Cancel any subtle righting hop so dragging feels crisp and never rotates the die
        dragState.p.flipAnim = null;
        canvas.style.cursor = 'grabbing';
        showDieInfoTip(dragState.p.die);
      }
      if (dragState.active) {
        const pt = getPlanePoint(e.clientX, e.clientY);
        if (pt) {
          const clampX = trayW * 0.5 - DIE_SIZE * 0.56;
          const clampZ = trayD * 0.5 - DIE_SIZE * 0.56;
          const nx = THREE.MathUtils.clamp(pt.x + dragState.offsetX, -clampX, clampX);
          const nz = THREE.MathUtils.clamp(pt.z + dragState.offsetZ, -clampZ, clampZ);
          dragState.p.body.position.set(nx, DIE_HALF + 0.14, nz);
          dragState.p.body.velocity.set(0, 0, 0);
          dragState.p.body.angularVelocity.set(0, 0, 0);
          dragState.p.body.sleep();
          syncVisualToBody(dragState.p);
        }
      }
      return;
    }

    if (e.pointerType !== 'mouse') return;
    const hit = getHitDieId(e.clientX, e.clientY);
    if (hit !== hoverDieId) {
      hoverDieId = hit;
      canvas.style.cursor = hit && !state.isRolling && !state.isScoring ? 'grab' : 'default';
    }
  });

  canvas.addEventListener('pointerup', (e) => finishDrag(e, false));
  canvas.addEventListener('pointercancel', (e) => finishDrag(e, true));
}

function getSlotPositions(count) {
  // Neat staggered starting grid (3 top, 4 bottom) guaranteed non-overlapping
  const slots = [];
  const topCount = Math.min(3, count);
  const botCount = Math.max(0, count - topCount);
  const maxSpanX = Math.max(2.6, trayW - DIE_SIZE * 1.4);
  const rowZ = Math.min(1.18, trayD * 0.24);

  for (let i = 0; i < topCount; i++) {
    const t = topCount === 1 ? 0 : (i / (topCount - 1)) - 0.5;
    slots.push({ x: t * Math.min(maxSpanX, (topCount - 1) * 1.65), z: -rowZ });
  }
  for (let i = 0; i < botCount; i++) {
    const t = botCount === 1 ? 0 : (i / (botCount - 1)) - 0.5;
    slots.push({ x: t * Math.min(maxSpanX, (botCount - 1) * 1.48), z: rowZ });
  }
  return slots;
}

function buildDie3D(die) {
  const mat = die.material || 'wood';
  const group = new THREE.Group();

  const bodyMat = createDieBodyMaterial(mat);
  const mesh = new THREE.Mesh(sharedDieGeo, bodyMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.dieId = die.id;
  group.add(mesh);

  const faceMats = [];
  for (let f = 0; f < 6; f++) {
    const def = FACE_DEFS[f];
    const letter = die.faces[f];
    const pts = LETTER_PTS[letter] || 1;
    const tex = getDieFaceTexture(mat, letter, pts);
    const fMat = createDieFaceMaterial(mat, tex);
    faceMats.push(fMat);

    const faceMesh = new THREE.Mesh(sharedFaceGeo, fMat);
    faceMesh.position.set(def.pos[0], def.pos[1], def.pos[2]);
    faceMesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
    faceMesh.receiveShadow = true;
    faceMesh.userData.dieId = die.id;
    group.add(faceMesh);
  }

  // Golden lock halo on the felt beneath the die
  const lockRing = new THREE.Mesh(
    sharedRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    })
  );
  lockRing.position.y = 0.018;
  lockRing.visible = false;
  scene.add(lockRing);

  // Subtle emerald ring indicating die is currently in the word rack
  const rackRing = new THREE.Mesh(
    sharedRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    })
  );
  rackRing.position.y = 0.014;
  rackRing.visible = false;
  scene.add(rackRing);

  // Crisp padlock sprite floating beside locked dice
  const lockSprite = new THREE.Sprite(lockSpriteMat);
  lockSprite.scale.set(0.32, 0.32, 1);
  lockSprite.renderOrder = 20;
  lockSprite.visible = false;
  scene.add(lockSprite);

  scene.add(group);

  const physCfg = MAT_PHYSICS[mat] || MAT_PHYSICS.wood;
  const body = new CANNON.Body({
    mass: physCfg.mass,
    material: diePhysMat,
    shape: new CANNON.Box(new CANNON.Vec3(DIE_HALF, DIE_HALF, DIE_HALF)),
    linearDamping: 0.14,
    angularDamping: 0.22,
    sleepSpeedLimit: 0.18,
    sleepTimeLimit: 0.28
  });
  body.userData = { kind: 'die', dieId: die.id, material: mat };

  let lastSelfBounce = 0;
  body.addEventListener('collide', (e) => {
    if (!e.contact || !e.body) return;
    const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (impact < 1.3) return;
    const strength = Math.min(1, impact / 11);
    const now = performance.now();

    if (e.body.userData?.kind === 'die') {
      if (now - lastClackTs > 42) {
        lastClackTs = now;
        sfx.playClack(strength);
      }
    } else if (now - lastSelfBounce > 38) {
      lastSelfBounce = now;
      sfx.playBounce(mat, strength);
    }
  });

  world.addBody(body);

  return { group, mesh, bodyMat, faceMats, lockRing, rackRing, lockSprite, body };
}

function disposePhysicsList() {
  for (const p of physicsList) {
    scene?.remove(p.group);
    scene?.remove(p.lockRing);
    scene?.remove(p.rackRing);
    scene?.remove(p.lockSprite);
    p.bodyMat?.dispose();
    p.faceMats?.forEach(m => m.dispose());
    p.lockRing?.material?.dispose();
    p.rackRing?.material?.dispose();
    if (p.body && world) world.removeBody(p.body);
  }
  physicsList = [];
}

function syncVisualToBody(p) {
  p.group.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
  p.group.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);

  const rx = p.body.position.x;
  const rz = p.body.position.z;
  p.lockRing.position.set(rx, 0.016, rz);
  p.lockRing.rotation.y = 0;
  p.rackRing.position.set(rx, 0.012, rz);
  p.rackRing.rotation.y = 0;
  p.lockSprite.position.set(rx + 0.34, p.body.position.y + 0.42, rz - 0.32);
}

export function syncDieClasses() {
  physicsList.forEach(p => {
    const alive = !p.die.shattered;
    p.group.visible = alive;
    p.lockRing.visible = alive && !!p.die.locked;
    p.rackRing.visible = alive && !!p.die.inRack;
    p.lockSprite.visible = alive && !!p.die.locked;

    // Ghosted appearance for dice currently in use in the word rack.
    // Must set needsUpdate = true whenever `transparent` toggles in Three.js!
    const isGlass = p.die.material === 'glass';
    const dim = !!p.die.inRack;
    const nextTrans = isGlass || dim;
    const nextDepthWrite = !dim;

    if (p.bodyMat.transparent !== nextTrans || p.bodyMat.depthWrite !== nextDepthWrite) {
      p.bodyMat.transparent = nextTrans;
      p.bodyMat.depthWrite = nextDepthWrite;
      p.bodyMat.needsUpdate = true;
    }
    p.bodyMat.opacity = dim ? (isGlass ? 0.22 : 0.26) : (isGlass ? 0.78 : 1.0);
    p.mesh.castShadow = !dim;

    p.faceMats.forEach(m => {
      if (m.transparent !== nextTrans || m.depthWrite !== nextDepthWrite) {
        m.transparent = nextTrans;
        m.depthWrite = nextDepthWrite;
        m.needsUpdate = true;
      }
      m.opacity = dim ? 0.30 : (isGlass ? 0.92 : 1.0);
    });

    // Keep locked dice stationary during rolls so tossed dice bounce off them
    if (p.die.locked && !state.isRolling) {
      p.body.type = CANNON.Body.STATIC;
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
    } else if (!p.die.locked && p.body.type === CANNON.Body.STATIC) {
      const cfg = MAT_PHYSICS[p.die.material] || MAT_PHYSICS.wood;
      p.body.type = CANNON.Body.DYNAMIC;
      p.body.mass = cfg.mass;
      p.body.updateMassProperties();
      p.body.wakeUp();
    }
  });
}

export function rebuildTrayDice() {
  initEngine();
  updateCameraProjection();
  buildTrayGeometry();
  disposePhysicsList();

  const aliveDice = state.hand.filter(d => !d.shattered);
  const slots = getSlotPositions(aliveDice.length);

  aliveDice.forEach((die, i) => {
    const built = buildDie3D(die);
    const slot = slots[i] || { x: 0, z: 0 };
    const yaw = (((i * 37) % 17) - 8) * (Math.PI / 180);
    const q = getTargetQuaternionForFace(die.topFace, yaw);

    built.body.position.set(slot.x, DIE_HALF, slot.z);
    built.body.quaternion.set(q.x, q.y, q.z, q.w);
    built.body.velocity.set(0, 0, 0);
    built.body.angularVelocity.set(0, 0, 0);
    built.body.sleep();

    const p = {
      die,
      ...built,
      settled: true,
      flipAnim: null,
      nudgeCount: 0
    };
    syncVisualToBody(p);
    physicsList.push(p);
  });

  syncDieClasses();
}

export function handleTrayResize() {
  if (!initialized) return;
  if (!state.isRolling) {
    rebuildTrayDice();
  } else {
    updateCameraProjection();
  }
}

export function setDieFace(dieId, faceIdx) {
  const p = physicsList.find(x => x.die.id === dieId);
  if (!p) return;
  p.die.topFace = faceIdx;

  // Preserve slight natural yaw around Y
  const euler = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w),
    'YXZ'
  );
  const targetQuat = getTargetQuaternionForFace(faceIdx, euler.y);
  p.body.velocity.set(0, 0, 0);
  p.body.angularVelocity.set(0, 0, 0);
  p.flipAnim = {
    startTs: performance.now(),
    duration: 280,
    fromQuat: new THREE.Quaternion(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w),
    toQuat: targetQuat,
    baseY: DIE_HALF
  };
  sfx.playBounce(p.die.material, 0.55);
}

export function startLiveShake() {
  initEngine();
  dragState = null;
  hideDieInfoTip();
  clearAutoRerollTimer();
  autoRerollCount = 0;
  const toShake = physicsList.filter(p => !p.die.shattered && !p.die.locked);
  const locked = physicsList.filter(p => !p.die.shattered && p.die.locked);
  if (toShake.length === 0) return false;

  locked.forEach(p => {
    p.body.type = CANNON.Body.STATIC;
    p.body.velocity.set(0, 0, 0);
    p.body.angularVelocity.set(0, 0, 0);
    p.settled = true;
  });

  liveShaking = true;
  state.isRolling = true;
  rollElapsed = 0;
  settleHold = 0;
  rightingCountdown = -1;

  toShake.forEach(p => {
    p.die.inRack = false;
    p.flipAnim = null;
    p.settled = false;
    p.nudgeCount = 0;
    const cfg = MAT_PHYSICS[p.die.material] || MAT_PHYSICS.wood;
    p.body.type = CANNON.Body.DYNAMIC;
    p.body.mass = cfg.mass;
    p.body.updateMassProperties();
    p.body.wakeUp();
  });

  state.rackIds = [];
  syncDieClasses();
  renderRack();
  updateHUD();
  return true;
}

export function applyLiveShakeForce({ ax = 0, ay = 0, az = 0, mag = 0, wx = 0, wy = 0, wz = 0, gx = 0, gy = 0, gz = -9.8 }) {
  if (!liveShaking || !initialized) return;
  rollElapsed = 0;
  settleHold = 0;

  // Map phone tilt gravity into tray world space (aligned to portrait screen axes)
  const tiltX = THREE.MathUtils.clamp(gy * 1.15, -13, 13);
  const tiltZ = THREE.MathUtils.clamp(gx * 1.15, -13, 13);
  const tiltDown = THREE.MathUtils.clamp(-Math.abs(gz) * 2.4 - 12, -32, -16);
  tmpGravityTarget.set(tiltX, tiltDown, tiltZ);

  const gyroMag = Math.hypot(wx, wy, wz);
  const energy = mag + gyroMag * 1.25;
  const strength = Math.min(2.4, Math.max(0.35, energy / 11));

  // Inertia from linear box acceleration (aligned with portrait screen axes)
  const inertiaX = THREE.MathUtils.clamp(-ay * 1.05, -18, 18);
  const inertiaZ = THREE.MathUtils.clamp(ax * 1.05, -18, 18);
  const lift = THREE.MathUtils.clamp(Math.abs(az) * 0.55 + energy * 0.32, 2.6, 13.5);

  physicsList.forEach(p => {
    if (p.die.shattered || p.die.locked || p.body.type !== CANNON.Body.DYNAMIC) return;
    p.body.wakeUp();
    p.flipAnim = null;

    // Tangential swirl from gyroscope twist (r × ω) like swirling a real dice box
    const px = p.body.position.x;
    const pz = p.body.position.z;
    const swirlX = -pz * wy * 1.4;
    const swirlZ = px * wy * 1.4;

    // Rotational pitch/roll whip aligned with screen left/right (X) and up/down (Z)
    const whipX = THREE.MathUtils.clamp(wx * 1.65, -10, 10);
    const whipZ = THREE.MathUtils.clamp(-wz * 1.65, -10, 10);

    const jx = (Math.random() - 0.5) * 3.4 * strength;
    const jz = (Math.random() - 0.5) * 3.4 * strength;
    const jy = lift * (0.62 + Math.random() * 0.5) * (p.body.position.y < 1.25 ? 1 : 0.32);

    p.body.velocity.x = THREE.MathUtils.clamp(p.body.velocity.x * 0.52 + (inertiaX + swirlX + whipX + jx) * 0.56, -13.5, 13.5);
    p.body.velocity.z = THREE.MathUtils.clamp(p.body.velocity.z * 0.52 + (inertiaZ + swirlZ + whipZ + jz) * 0.56, -13.5, 13.5);
    if (p.body.position.y < 1.75) {
      p.body.velocity.y = Math.max(p.body.velocity.y, jy * 0.52);
    }

    // Direct 3D spin matched to tray motion axes
    p.body.angularVelocity.x = THREE.MathUtils.clamp(
      p.body.angularVelocity.x * 0.6 + (wz * 2.6 + inertiaZ * 0.55 + (Math.random() - 0.5) * 7),
      -26, 26
    );
    p.body.angularVelocity.y = THREE.MathUtils.clamp(
      p.body.angularVelocity.y * 0.6 + (wy * 3.0 + (Math.random() - 0.5) * 6),
      -24, 24
    );
    p.body.angularVelocity.z = THREE.MathUtils.clamp(
      p.body.angularVelocity.z * 0.6 + (wx * 2.6 - inertiaX * 0.55 + (Math.random() - 0.5) * 7),
      -26, 26
    );
  });
}

export function endLiveShake() {
  if (!liveShaking) return;
  liveShaking = false;
  tmpGravityTarget.set(0, DEFAULT_GRAVITY_Y, 0);
  rollElapsed = 0;
  settleHold = 0;
}

export function triggerPhysicsRoll(onlyUnlocked = true, isAutoReroll = false) {
  initEngine();
  liveShaking = false;
  dragState = null;
  hideDieInfoTip();
  clearAutoRerollTimer();
  if (!isAutoReroll) autoRerollCount = 0;

  // Compute non-overlapping spawn positions above the tray so tossed dice never clip into each other
  const toRoll = physicsList.filter(p => !p.die.shattered && !(onlyUnlocked && p.die.locked));
  const locked = physicsList.filter(p => !p.die.shattered && onlyUnlocked && p.die.locked);

  // Lock static bodies so rolling dice collide and bounce cleanly off them
  locked.forEach(p => {
    p.body.type = CANNON.Body.STATIC;
    p.body.velocity.set(0, 0, 0);
    p.body.angularVelocity.set(0, 0, 0);
    p.settled = true;
  });

  if (toRoll.length === 0) {
    state.isRolling = false;
    updateHUD();
    return;
  }

  state.isRolling = true;
  rollElapsed = 0;
  settleHold = 0;
  rightingCountdown = -1;

  const spawnSlots = getSlotPositions(toRoll.length);
  // Shuffle slots so dice scatter organically across the tray
  for (let i = spawnSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [spawnSlots[i], spawnSlots[j]] = [spawnSlots[j], spawnSlots[i]];
  }

  const maxX = trayW * 0.5 - DIE_SIZE * 0.72;
  const maxZ = trayD * 0.5 - DIE_SIZE * 0.72;

  toRoll.forEach((p, idx) => {
    p.die.inRack = false;
    p.flipAnim = null;
    p.settled = false;
    p.nudgeCount = 0;

    const cfg = MAT_PHYSICS[p.die.material] || MAT_PHYSICS.wood;
    p.body.type = CANNON.Body.DYNAMIC;
    p.body.mass = cfg.mass;
    p.body.updateMassProperties();
    p.body.wakeUp();

    const s = spawnSlots[idx];
    const sx = THREE.MathUtils.clamp(s.x + (Math.random() - 0.5) * 0.35, -maxX, maxX);
    const sz = THREE.MathUtils.clamp(s.z + (Math.random() - 0.5) * 0.35, -maxZ, maxZ);
    const sy = 1.9 + idx * 0.24 + Math.random() * 0.65;

    p.body.position.set(sx, sy, sz);
    p.body.quaternion.setFromEuler(
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2
    );

    // Toss generally inward/swirling with crisp spin so dice clatter & roll off walls
    const dirToCenterX = -sx * 0.9 + (Math.random() - 0.5) * 5.2;
    const dirToCenterZ = -sz * 0.9 + (Math.random() - 0.5) * 5.2;
    p.body.velocity.set(dirToCenterX, 1.5 + Math.random() * 2.4, dirToCenterZ);
    p.body.angularVelocity.set(
      (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 11),
      (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 9),
      (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 11)
    );
  });

  sfx.playRattle(toRoll.length);
  state.rackIds = [];
  syncDieClasses();
  renderRack();
  updateHUD();
}

export function physicsStep(ts) {
  if (!initialized) initEngine();
  if (!lastFrameTs) lastFrameTs = ts;
  const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
  lastFrameTs = ts;

  // Smoothly blend physics gravity toward current box tilt (or straight down once released)
  const gLerp = liveShaking ? 0.25 : 0.14;
  world.gravity.x += (tmpGravityTarget.x - world.gravity.x) * gLerp;
  world.gravity.y += (tmpGravityTarget.y - world.gravity.y) * gLerp;
  world.gravity.z += (tmpGravityTarget.z - world.gravity.z) * gLerp;

  world.step(FIXED_DT, dt, 4);

  const now = performance.now();
  let stillMoving = 0;

  // Smoothly right all dice upright in place ~0.95s after settling (including locked dice)
  if (!state.isRolling && rightingCountdown >= 0) {
    rightingCountdown -= dt;
    if (rightingCountdown <= 0) {
      rightingCountdown = -1;
      const startNow = performance.now();
      physicsList.forEach(p => {
        if (p.die.shattered || p.flipAnim) return;
        const fromQ = new THREE.Quaternion(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        const toQ = getTargetQuaternionForFace(p.die.topFace, 0);
        // Only animate if noticeably rotated away from upright
        if (fromQ.angleTo(toQ) > 0.03) {
          p.flipAnim = {
            startTs: startNow,
            duration: 360,
            fromQuat: fromQ,
            toQuat: toQ,
            baseY: DIE_HALF,
            hopHeight: 0.08
          };
        }
      });
    }
  }

  for (let i = 0; i < physicsList.length; i++) {
    const p = physicsList[i];
    if (p.die.shattered) continue;

    // Handle smooth flip / upright-righting animation
    if (p.flipAnim) {
      const t = Math.min(1, (now - p.flipAnim.startTs) / p.flipAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      tmpQuat.copy(p.flipAnim.fromQuat).slerp(p.flipAnim.toQuat, ease);
      p.body.quaternion.set(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
      const hop = p.flipAnim.hopHeight !== undefined ? p.flipAnim.hopHeight : 0.48;
      p.body.position.y = p.flipAnim.baseY + Math.sin(t * Math.PI) * hop;
      if (t >= 1) {
        p.body.position.y = p.flipAnim.baseY;
        p.body.velocity.set(0, 0, 0);
        p.body.angularVelocity.set(0, 0, 0);
        p.body.sleep();
        p.flipAnim = null;
      }
      syncVisualToBody(p);
      continue;
    }

    if (state.isRolling && p.body.type === CANNON.Body.DYNAMIC) {
      const linSpeed = p.body.velocity.length();
      const angSpeed = p.body.angularVelocity.length();
      const isSlow = linSpeed < 0.24 && angSpeed < 0.30;

      if (!isSlow && p.body.sleepState !== CANNON.Body.SLEEPING) {
        stillMoving++;
      } else {
        // Strictly ensure dice never stay precariously cocked or stacked on top of another die
        tmpQuat.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        const { alignment } = detectTopFaceFromQuat(tmpQuat);
        const isCocked = alignment < 0.96;
        const isStacked = p.body.position.y > DIE_HALF + 0.05;

        if ((isCocked || isStacked) && p.nudgeCount < 6) {
          p.nudgeCount++;
          p.body.wakeUp();
          // Push away from any die underneath so it slides cleanly onto open felt
          let px = -p.body.position.x * 0.4;
          let pz = -p.body.position.z * 0.4;
          let foundBelow = false;
          for (let j = 0; j < physicsList.length; j++) {
            const other = physicsList[j];
            if (other === p || other.die.shattered) continue;
            const dx = p.body.position.x - other.body.position.x;
            const dz = p.body.position.z - other.body.position.z;
            const d = Math.hypot(dx, dz);
            if (d < DIE_SIZE * 1.15) {
              foundBelow = true;
              const inv = d > 0.02 ? 1 / d : 1;
              px = (d > 0.02 ? dx * inv : Math.cos(Math.random() * Math.PI * 2)) * 3.8;
              pz = (d > 0.02 ? dz * inv : Math.sin(Math.random() * Math.PI * 2)) * 3.8;
              break;
            }
          }
          if (!foundBelow) {
            px += (Math.random() - 0.5) * 2.8;
            pz += (Math.random() - 0.5) * 2.8;
          }
          p.body.velocity.set(px, isStacked ? 1.8 : 1.1, pz);
          p.body.angularVelocity.set(
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 6
          );
          stillMoving++;
        }
      }
    }

    syncVisualToBody(p);
  }

  if (state.isRolling && !liveShaking) {
    rollElapsed += dt;
    if (stillMoving === 0) {
      settleHold += dt;
    } else {
      settleHold = 0;
    }

    // Finish roll cleanly once settled (or safety timeout at 4.0s)
    if (settleHold > 0.22 || rollElapsed > 4.0) {
      state.isRolling = false;

      // Guarantee every non-shattered die sits flat on the floor without horizontal overlap
      const alive = physicsList.filter(p => !p.die.shattered);
      const minSep = DIE_SIZE * 1.12;
      const clampX = trayW * 0.5 - DIE_SIZE * 0.62;
      const clampZ = trayD * 0.5 - DIE_SIZE * 0.62;

      for (let pass = 0; pass < 6; pass++) {
        for (let i = 0; i < alive.length; i++) {
          const a = alive[i];
          for (let j = i + 1; j < alive.length; j++) {
            const b = alive[j];
            const dx = b.body.position.x - a.body.position.x;
            const dz = b.body.position.z - a.body.position.z;
            const d = Math.hypot(dx, dz) || 0.001;
            if (d < minSep) {
              const push = (minSep - d) * 0.52;
              const nx = dx / d;
              const nz = dz / d;
              if (!a.die.locked && !b.die.locked) {
                a.body.position.x = THREE.MathUtils.clamp(a.body.position.x - nx * push, -clampX, clampX);
                a.body.position.z = THREE.MathUtils.clamp(a.body.position.z - nz * push, -clampZ, clampZ);
                b.body.position.x = THREE.MathUtils.clamp(b.body.position.x + nx * push, -clampX, clampX);
                b.body.position.z = THREE.MathUtils.clamp(b.body.position.z + nz * push, -clampZ, clampZ);
              } else if (!a.die.locked) {
                a.body.position.x = THREE.MathUtils.clamp(a.body.position.x - nx * push * 2, -clampX, clampX);
                a.body.position.z = THREE.MathUtils.clamp(a.body.position.z - nz * push * 2, -clampZ, clampZ);
              } else if (!b.die.locked) {
                b.body.position.x = THREE.MathUtils.clamp(b.body.position.x + nx * push * 2, -clampX, clampX);
                b.body.position.z = THREE.MathUtils.clamp(b.body.position.z + nz * push * 2, -clampZ, clampZ);
              }
            }
          }
        }
      }

      alive.forEach(p => {
        tmpQuat.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        const { faceIdx } = detectTopFaceFromQuat(tmpQuat);
        p.die.topFace = faceIdx;
        p.die.locked = false; // Clear locks automatically once rolling finishes
        p.settled = true;

        // Guarantee perfectly flat on floor preserving current yaw (before the ~1s upright spin)
        const euler = new THREE.Euler().setFromQuaternion(tmpQuat, 'YXZ');
        const flat = getTargetQuaternionForFace(faceIdx, euler.y);
        p.body.quaternion.set(flat.x, flat.y, flat.z, flat.w);
        p.body.position.y = DIE_HALF;
        p.body.velocity.set(0, 0, 0);
        p.body.angularVelocity.set(0, 0, 0);
        p.body.sleep();
        syncVisualToBody(p);
      });

      // Trigger smooth in-place upright righting ~0.95s after landing
      rightingCountdown = 0.95;

      syncDieClasses();
      renderRack();
      updateHUD();
      saveRun();

      // Check if any valid British Scrabble word exists; if not, auto re-roll for free
      checkPlayableOrAutoReroll(alive);
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(physicsStep);
}
