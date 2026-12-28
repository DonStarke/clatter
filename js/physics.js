// Real 3D Dice Engine: Three.js (WebGL) rendering + cannon-es rigid-body physics
// Fixed 7 uniform wooden dice, full-board rolling/shaking, and smart post-roll mark highlighting

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as CANNON from 'cannon-es';

import { LETTER_PTS } from './constants.js?v=3.0.0';
import { state, elTray, showToast } from './state.js?v=3.0.0';
import { sfx } from './audio.js?v=3.0.0';
import { getPerkModifiers } from './perks.js?v=3.0.0';
import { renderRack } from './scoring.js?v=3.0.0';
import { updateHUD } from './ui.js?v=3.0.0';
import { saveRun } from './save.js?v=3.0.0';
import { isDictionaryReady, initDictionary, pickBonusGoldIndices } from './dictionary.js?v=3.0.0';
import {
  createStudioEnvMap,
  getFeltTextures,
  getWoodTextures,
  getDieFaceTexture,
  createDieBodyMaterial,
  createDieFaceMaterial,
  getMarkBadgeTexture
} from './materials3d.js?v=3.0.0';

export let physicsList = []; // { die, group, mesh, bodyMat, faceMats, markRing, rackRing, markSprite, body, settled, flipAnim, nudgeCount }

const DIE_SIZE = 0.74;
const DIE_HALF = DIE_SIZE / 2;
const DIE_RADIUS = 0.08;
const FACE_PLANE_SIZE = DIE_SIZE * 0.82;
const WALL_HEIGHT = 0.45;
const WALL_THICKNESS = 0.11;
const FIXED_DT = 1 / 60;

// Face index (0..5) matches constants.js face order.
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

const WOOD_COLOR_NORMAL = new THREE.Color(0xb5743a);
const WOOD_COLOR_MARKED = new THREE.Color(0xe6ac3c);
const EMISSIVE_NONE = new THREE.Color(0x000000);
const EMISSIVE_MARK_BODY = new THREE.Color(0x8a4d00);
const EMISSIVE_MARK_FACE = new THREE.Color(0x613500);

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
let markSpriteMat = null;

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DIE_HALF);
const dragIntersect = new THREE.Vector3();
let dragState = null;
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
let lastRollWasFull = true;
const MAX_AUTO_REROLLS = 4;

function clearAutoRerollTimer() {
  if (autoRerollTimer !== null) {
    clearTimeout(autoRerollTimer);
    autoRerollTimer = null;
  }
}

function assignGoldBonusesOrAutoReroll(alive, rolledIndices, wasFullRoll) {
  if (alive.length < 2) {
    autoRerollCount = 0;
    return;
  }

  const faces = alive.map(p => p.die.faces[p.die.topFace]);
  const useDict = state.dictMode === 'uk';

  const runSelection = () => {
    if (state.isRolling || state.isScoring || state.isChecking) return;

    const mods = getPerkModifiers();
    const totalGoldGoal = Math.min(alive.length, (state.goldCount || 1) + mods.extraGold);
    const lockedMarkedCount = alive.reduce((acc, p) => acc + (p.die.inRack && p.die.marked ? 1 : 0), 0);
    const needed = Math.max(0, totalGoldGoal - lockedMarkedCount);

    const result = pickBonusGoldIndices(
      faces,
      needed,
      rolledIndices,
      state.playedWords,
      state.dictMode === 'uk'
    );

    if (!result.playable && wasFullRoll) {
      if (autoRerollCount < MAX_AUTO_REROLLS) {
        autoRerollCount++;
        rightingCountdown = -1;
        showToast('No playable words — free auto re-roll!', 1800);
        clearAutoRerollTimer();
        autoRerollTimer = setTimeout(() => {
          autoRerollTimer = null;
          if (!state.isRolling && !state.isScoring && !state.isChecking) {
            triggerPhysicsRoll(true, true);
          }
        }, 480);
        return;
      }
    }

    autoRerollCount = 0;
    const markedSet = new Set(result.indices);
    rolledIndices.forEach(idx => {
      if (alive[idx]) alive[idx].die.marked = markedSet.has(idx);
    });

    if (result.indices.length > 0) {
      sfx.playMarkReveal(result.indices.length);
    }

    syncDieClasses();
    renderRack();
    updateHUD();
    saveRun();
  };

  if (!useDict || isDictionaryReady()) {
    runSelection();
  } else {
    initDictionary().then(() => runSelection());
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

  const outerW = trayW + WALL_THICKNESS * 2.25;
  const outerD = trayD + WALL_THICKNESS * 2.25;
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

  const distV = (outerD * 0.53) / Math.tan(vFov / 2);
  const distH = (outerW * 0.53) / Math.tan(hFov / 2);
  const dist = Math.max(distV, distH) * 0.99;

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

  // Thin warm-gold trim around the felt border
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

  const floorBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    material: floorPhysMat,
    shape: new CANNON.Plane()
  });
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floorBody.userData = { kind: 'floor' };
  world.addBody(floorBody);

  sharedDieGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, DIE_RADIUS);
  sharedFaceGeo = new THREE.PlaneGeometry(FACE_PLANE_SIZE, FACE_PLANE_SIZE);
  sharedRingGeo = new THREE.RingGeometry(DIE_SIZE * 0.55, DIE_SIZE * 0.70, 4);
  sharedRingGeo.rotateX(-Math.PI / 2);
  sharedRingGeo.rotateY(Math.PI / 4);

  markSpriteMat = new THREE.SpriteMaterial({
    map: getMarkBadgeTexture(),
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
    const hitTargets = physicsList.filter(p => p.mesh).map(p => p.mesh);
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
    const others = physicsList.filter(o => o !== moved);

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
    const p = physicsList.find(x => x.die.id === hitId);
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
        dragState.p.flipAnim = null;
        canvas.style.cursor = 'grabbing';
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
  const slots = [];
  const topCount = Math.floor(count / 2);
  const botCount = Math.max(0, count - topCount);
  const maxSpanX = Math.max(2.7, trayW - DIE_SIZE * 1.32);
  const rowZ = Math.min(1.18, trayD * 0.24);

  for (let i = 0; i < topCount; i++) {
    const t = topCount === 1 ? 0 : (i / (topCount - 1)) - 0.5;
    slots.push({ x: t * Math.min(maxSpanX, (topCount - 1) * 1.48), z: -rowZ });
  }
  for (let i = 0; i < botCount; i++) {
    const t = botCount === 1 ? 0 : (i / (botCount - 1)) - 0.5;
    slots.push({ x: t * Math.min(maxSpanX, (botCount - 1) * 1.42), z: rowZ });
  }
  return slots;
}

function buildDie3D(die) {
  const group = new THREE.Group();

  const bodyMat = createDieBodyMaterial();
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
    const tex = getDieFaceTexture(letter, pts);
    const fMat = createDieFaceMaterial(tex);
    faceMats.push(fMat);

    const faceMesh = new THREE.Mesh(sharedFaceGeo, fMat);
    faceMesh.position.set(def.pos[0], def.pos[1], def.pos[2]);
    faceMesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
    faceMesh.receiveShadow = true;
    faceMesh.userData.dieId = die.id;
    group.add(faceMesh);
  }

  // Glowing golden halo on the felt beneath marked dice
  const markRing = new THREE.Mesh(
    sharedRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    })
  );
  markRing.position.y = 0.018;
  markRing.visible = false;
  scene.add(markRing);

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

  // Crisp golden star badge floating at the corner of marked dice
  const markSprite = new THREE.Sprite(markSpriteMat);
  markSprite.scale.set(0.34, 0.34, 1);
  markSprite.renderOrder = 20;
  markSprite.visible = false;
  scene.add(markSprite);

  scene.add(group);

  const body = new CANNON.Body({
    mass: 1.0,
    material: diePhysMat,
    shape: new CANNON.Box(new CANNON.Vec3(DIE_HALF, DIE_HALF, DIE_HALF)),
    linearDamping: 0.14,
    angularDamping: 0.22,
    sleepSpeedLimit: 0.18,
    sleepTimeLimit: 0.28
  });
  body.userData = { kind: 'die', dieId: die.id };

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
      sfx.playBounce(strength);
    }
  });

  world.addBody(body);

  return { group, mesh, bodyMat, faceMats, markRing, rackRing, markSprite, body };
}

function disposePhysicsList() {
  for (const p of physicsList) {
    scene?.remove(p.group);
    scene?.remove(p.markRing);
    scene?.remove(p.rackRing);
    scene?.remove(p.markSprite);
    p.bodyMat?.dispose();
    p.faceMats?.forEach(m => m.dispose());
    p.markRing?.material?.dispose();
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
  p.markRing.position.set(rx, 0.018, rz);
  p.markRing.rotation.y = 0;
  p.rackRing.position.set(rx, 0.012, rz);
  p.rackRing.rotation.y = 0;
  p.markSprite.position.set(rx + 0.34, p.body.position.y + 0.42, rz - 0.32);
}

export function syncDieClasses() {
  physicsList.forEach(p => {
    const dim = !!p.die.inRack;
    const marked = !!p.die.marked;

    p.group.visible = true;
    p.markRing.visible = marked && !dim;
    p.rackRing.visible = dim;
    p.markSprite.visible = marked && !dim;

    // Ghosted (locked in rack) dice do not block unlocked dice from tumbling smoothly
    if (p.body) {
      p.body.collisionResponse = !dim;
      if (!dim && !state.isRolling && p.body.type === CANNON.Body.STATIC) {
        p.body.type = CANNON.Body.DYNAMIC;
        p.body.mass = 1.0;
        p.body.updateMassProperties();
        p.body.sleep();
      }
    }

    // Warm golden highlight on Gold ★ bonus dice so they pop clearly on the emerald felt
    p.bodyMat.color.copy(marked ? WOOD_COLOR_MARKED : WOOD_COLOR_NORMAL);
    p.bodyMat.emissive.copy(marked && !dim ? EMISSIVE_MARK_BODY : EMISSIVE_NONE);
    p.bodyMat.emissiveIntensity = marked && !dim ? 0.5 : 0;

    const nextTrans = dim;
    const nextDepthWrite = !dim;

    if (p.bodyMat.transparent !== nextTrans || p.bodyMat.depthWrite !== nextDepthWrite) {
      p.bodyMat.transparent = nextTrans;
      p.bodyMat.depthWrite = nextDepthWrite;
      p.bodyMat.needsUpdate = true;
    }
    p.bodyMat.opacity = dim ? 0.26 : 1.0;
    p.mesh.castShadow = !dim;

    p.faceMats.forEach(m => {
      m.emissive.copy(marked && !dim ? EMISSIVE_MARK_FACE : EMISSIVE_NONE);
      m.emissiveIntensity = marked && !dim ? 0.24 : 0;
      if (m.transparent !== nextTrans || m.depthWrite !== nextDepthWrite) {
        m.transparent = nextTrans;
        m.depthWrite = nextDepthWrite;
        m.needsUpdate = true;
      }
      m.opacity = dim ? 0.30 : 1.0;
    });
  });
}

export function rebuildTrayDice() {
  initEngine();
  updateCameraProjection();
  buildTrayGeometry();
  disposePhysicsList();

  const slots = getSlotPositions(state.dice.length);

  state.dice.forEach((die, i) => {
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

export function startLiveShake() {
  initEngine();
  dragState = null;
  clearAutoRerollTimer();
  autoRerollCount = 0;
  if (physicsList.length === 0) return false;

  liveShaking = true;
  state.isRolling = true;
  rollElapsed = 0;
  settleHold = 0;
  rightingCountdown = -1;

  physicsList.forEach(p => {
    p.die.inRack = false;
    p.die.marked = false;
    p.flipAnim = null;
    p.settled = false;
    p.nudgeCount = 0;
    p.body.type = CANNON.Body.DYNAMIC;
    p.body.mass = 1.0;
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

  const tiltX = THREE.MathUtils.clamp(gy * 1.15, -13, 13);
  const tiltZ = THREE.MathUtils.clamp(gx * 1.15, -13, 13);
  const tiltDown = THREE.MathUtils.clamp(-Math.abs(gz) * 2.4 - 12, -32, -16);
  tmpGravityTarget.set(tiltX, tiltDown, tiltZ);

  const gyroMag = Math.hypot(wx, wy, wz);
  const energy = mag + gyroMag * 1.25;
  const strength = Math.min(2.4, Math.max(0.35, energy / 11));

  const inertiaX = THREE.MathUtils.clamp(-ay * 1.05, -18, 18);
  const inertiaZ = THREE.MathUtils.clamp(ax * 1.05, -18, 18);
  const lift = THREE.MathUtils.clamp(Math.abs(az) * 0.55 + energy * 0.32, 2.6, 13.5);

  physicsList.forEach(p => {
    if (p.body.type !== CANNON.Body.DYNAMIC) return;
    p.body.wakeUp();
    p.flipAnim = null;

    const px = p.body.position.x;
    const pz = p.body.position.z;
    const swirlX = -pz * wy * 1.4;
    const swirlZ = px * wy * 1.4;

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

export function triggerPhysicsRoll(isAutoReroll = false, fullBoard = true) {
  initEngine();
  liveShaking = false;
  dragState = null;
  clearAutoRerollTimer();
  if (!isAutoReroll) autoRerollCount = 0;

  if (physicsList.length === 0) {
    state.isRolling = false;
    updateHUD();
    return;
  }

  const unlocked = fullBoard ? physicsList : physicsList.filter(p => !p.die.inRack);
  if (unlocked.length === 0) {
    showToast('Remove a die from your rack to reroll it');
    return;
  }

  lastRollWasFull = fullBoard || unlocked.length === physicsList.length;
  state.isRolling = true;
  rollElapsed = 0;
  settleHold = 0;
  rightingCountdown = -1;

  const spawnSlots = getSlotPositions(unlocked.length);
  for (let i = spawnSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [spawnSlots[i], spawnSlots[j]] = [spawnSlots[j], spawnSlots[i]];
  }

  const maxX = trayW * 0.5 - DIE_SIZE * 0.72;
  const maxZ = trayD * 0.5 - DIE_SIZE * 0.72;

  let rollIdx = 0;
  physicsList.forEach(p => {
    const shouldRoll = fullBoard || !p.die.inRack;
    p.flipAnim = null;
    p.nudgeCount = 0;

    if (!shouldRoll) {
      // Keep locked dice safely parked and non-colliding while unlocked dice tumble
      p.settled = true;
      p.rolledThisTurn = false;
      p.body.type = CANNON.Body.STATIC;
      p.body.collisionResponse = false;
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
      p.body.sleep();
      return;
    }

    p.die.inRack = false;
    p.die.marked = false;
    p.die.wildLetter = null;
    p.settled = false;
    p.rolledThisTurn = true;

    p.body.type = CANNON.Body.DYNAMIC;
    p.body.mass = 1.0;
    p.body.collisionResponse = true;
    p.body.updateMassProperties();
    p.body.wakeUp();

    const s = spawnSlots[rollIdx] || { x: 0, z: 0 };
    const sx = THREE.MathUtils.clamp(s.x + (Math.random() - 0.5) * 0.35, -maxX, maxX);
    const sz = THREE.MathUtils.clamp(s.z + (Math.random() - 0.5) * 0.35, -maxZ, maxZ);
    const sy = 1.85 + rollIdx * 0.22 + Math.random() * 0.55;
    rollIdx++;

    p.body.position.set(sx, sy, sz);
    p.body.quaternion.setFromEuler(
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2
    );

    const dirToCenterX = -sx * 0.9 + (Math.random() - 0.5) * 5.2;
    const dirToCenterZ = -sz * 0.9 + (Math.random() - 0.5) * 5.2;
    p.body.velocity.set(dirToCenterX, 1.5 + Math.random() * 2.4, dirToCenterZ);
    p.body.angularVelocity.set(
      (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 11),
      (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 9),
      (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 11)
    );
  });

  sfx.playRattle(unlocked.length);
  if (fullBoard) state.rackIds = [];
  syncDieClasses();
  renderRack();
  updateHUD();
}

export function physicsStep(ts) {
  if (!initialized) initEngine();
  if (!lastFrameTs) lastFrameTs = ts;
  const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
  lastFrameTs = ts;

  const gLerp = liveShaking ? 0.25 : 0.14;
  world.gravity.x += (tmpGravityTarget.x - world.gravity.x) * gLerp;
  world.gravity.y += (tmpGravityTarget.y - world.gravity.y) * gLerp;
  world.gravity.z += (tmpGravityTarget.z - world.gravity.z) * gLerp;

  world.step(FIXED_DT, dt, 4);

  const now = performance.now();
  let stillMoving = 0;

  // Gentle breathing pulse on marked die halos
  const markPulse = 1 + Math.sin(now * 0.0055) * 0.06;
  const markOpacity = 0.78 + Math.sin(now * 0.0055) * 0.18;

  // Smoothly right all dice upright in place ~0.95s after settling
  if (!state.isRolling && rightingCountdown >= 0) {
    rightingCountdown -= dt;
    if (rightingCountdown <= 0) {
      rightingCountdown = -1;
      const startNow = performance.now();
      physicsList.forEach(p => {
        if (p.flipAnim) return;
        const fromQ = new THREE.Quaternion(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        const toQ = getTargetQuaternionForFace(p.die.topFace, 0);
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

    if (p.markRing.visible) {
      p.markRing.scale.set(markPulse, 1, markPulse);
      p.markRing.material.opacity = markOpacity;
    }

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
        tmpQuat.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        const { alignment } = detectTopFaceFromQuat(tmpQuat);
        const isCocked = alignment < 0.96;
        const isStacked = p.body.position.y > DIE_HALF + 0.05;

        if ((isCocked || isStacked) && p.nudgeCount < 6) {
          p.nudgeCount++;
          p.body.wakeUp();
          let px = -p.body.position.x * 0.4;
          let pz = -p.body.position.z * 0.4;
          let foundBelow = false;
          for (let j = 0; j < physicsList.length; j++) {
            const other = physicsList[j];
            if (other === p) continue;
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

    if (settleHold > 0.22 || rollElapsed > 4.0) {
      state.isRolling = false;

      // Guarantee all 7 dice sit flat on the floor without horizontal overlap
      const alive = physicsList;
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
              a.body.position.x = THREE.MathUtils.clamp(a.body.position.x - nx * push, -clampX, clampX);
              a.body.position.z = THREE.MathUtils.clamp(a.body.position.z - nz * push, -clampZ, clampZ);
              b.body.position.x = THREE.MathUtils.clamp(b.body.position.x + nx * push, -clampX, clampX);
              b.body.position.z = THREE.MathUtils.clamp(b.body.position.z + nz * push, -clampZ, clampZ);
            }
          }
        }
      }

      const rolledIndices = [];
      alive.forEach((p, idx) => {
        if (p.rolledThisTurn !== false) {
          tmpQuat.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
          const { faceIdx } = detectTopFaceFromQuat(tmpQuat);
          p.die.topFace = faceIdx;
          rolledIndices.push(idx);
          const euler = new THREE.Euler().setFromQuaternion(tmpQuat, 'YXZ');
          const flat = getTargetQuaternionForFace(faceIdx, euler.y);
          p.body.quaternion.set(flat.x, flat.y, flat.z, flat.w);
        }
        p.settled = true;
        p.rolledThisTurn = false;
        p.body.position.y = DIE_HALF;
        p.body.velocity.set(0, 0, 0);
        p.body.angularVelocity.set(0, 0, 0);
        p.body.sleep();
        syncVisualToBody(p);
      });

      rightingCountdown = 0.85;

      syncDieClasses();
      renderRack();
      updateHUD();
      saveRun();

      // Assign exciting Gold ★ bonus dice to newly rolled dice (preserving any locked gold dice)
      assignGoldBonusesOrAutoReroll(alive, rolledIndices, lastRollWasFull);
    }
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
  requestAnimationFrame(physicsStep);
}
