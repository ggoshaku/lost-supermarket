import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  photo, signTexture, boxTexture, cautionTexture, silhouetteTexture,
  productAtlas, priceRailTexture, frozenTexture, arcadeSignTexture,
  pachinkoAtlas, PACH_COLS, PACH_ROWS, CATEGORIES, ATLAS_COLS, ATLAS_ROWS,
} from './textures.js';
import { createAudio } from './audio.js';

// ---------------------------------------------------------------- constants
const ROOM_W = 58;
const ROOM_D = 82;
const ROOM_H = 4.4;
const EYE = 1.7;
const PLAYER_R = 0.45;
const PIXEL = 1.0;    // internal-res divisor (1.0 = full native res, crisp)
const DPR = Math.min(devicePixelRatio || 1, 1.5); // a touch of supersampling on hi-dpi
const SNAP = 1024.0;  // vertex-snap grid (higher = subtler, smoother tremble)

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x06080a);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
document.getElementById('app').appendChild(renderer.domElement);

function sizeRenderer() {
  const w = Math.floor(innerWidth * DPR / PIXEL), h = Math.floor(innerHeight * DPR / PIXEL);
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- scene
const scene = new THREE.Scene();
const FOG = 0x070a0c;
scene.fog = new THREE.Fog(FOG, 9, 40); // pull haze in a bit -> softer, deeper distance
scene.background = new THREE.Color(FOG);

const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 200);
camera.position.set(0, EYE, ROOM_D / 2 - 2.6); // spawn right at the entrance doors, facing into the store

// ---- post-processing: MSAA render target + gentle bloom on the lights ----
const msaaRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, msaaRT);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.6, 0.85);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---- subtle PS1 vertex snap (much gentler than before) -------------------
function ps1(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = { value: SNAP };
    shader.vertexShader = 'uniform float uSnap;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       {
         vec3 sn = gl_Position.xyz / gl_Position.w;
         sn.xy = floor(sn.xy * uSnap) / uSnap;
         gl_Position.xyz = sn * gl_Position.w;
       }`
    );
  };
  return material;
}
function lambert(opts) { return ps1(new THREE.MeshLambertMaterial(opts)); }
// big flat surfaces: NO vertex snap (a single quad snapping makes the floor "swim")
function plain(opts) { return new THREE.MeshLambertMaterial(opts); }

// ---------------------------------------------------------------- lighting
const AMBIENT_BASE = 3.0, HEMI_BASE = 0.9;
const ambient = new THREE.AmbientLight(0x5a6066, AMBIENT_BASE);
const hemi = new THREE.HemisphereLight(0xccd2cc, 0x20211c, HEMI_BASE);
scene.add(ambient, hemi);
let brownout = 0; // seconds remaining of a full-room light dip
const MAX_POINT_LIGHTS = 18; // cap real lights (rest are emissive panels + bloom); perf lever
let pointLightCount = 0;

// ---------------------------------------------------------------- colliders
const colliders = [];
function addCollider(cx, cz, halfW, halfD) {
  colliders.push({
    minx: cx - halfW - PLAYER_R, maxx: cx + halfW + PLAYER_R,
    minz: cz - halfD - PLAYER_R, maxz: cz + halfD + PLAYER_R,
  });
}

// ---------------------------------------------------------------- room shell
const tFloor = photo('floor', 10, 14);
const tWall = photo('wall', 8, 2);
const tCeil = photo('ceiling', 8, 10);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), plain({ map: tFloor }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), plain({ map: tCeil, color: 0xbbbbbb }));
ceil.rotation.x = Math.PI / 2; ceil.position.y = ROOM_H; scene.add(ceil);

const wallMat = plain({ map: tWall });
function wall(w, h, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
}
wall(ROOM_W, ROOM_H, 0, ROOM_H / 2, -ROOM_D / 2, 0);
wall(ROOM_W, ROOM_H, 0, ROOM_H / 2, ROOM_D / 2, Math.PI);
wall(ROOM_D, ROOM_H, -ROOM_W / 2, ROOM_H / 2, 0, Math.PI / 2);
wall(ROOM_D, ROOM_H, ROOM_W / 2, ROOM_H / 2, 0, -Math.PI / 2);

// ---------------------------------------------------------------- ceiling lights
const lightPanels = [];
function addCeilingLight(x, z, on = true, flick = false) {
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.0),
    new THREE.MeshBasicMaterial({ color: on ? 0xfdfbe0 : 0x33332c, fog: false })
  );
  panel.rotation.x = Math.PI / 2; panel.position.set(x, ROOM_H - 0.02, z);
  scene.add(panel);
  let light = null;
  if (on && pointLightCount < MAX_POINT_LIGHTS) {
    light = new THREE.PointLight(0xfff4d4, 26, 32, 2);
    light.position.set(x, ROOM_H - 0.5, z); scene.add(light);
    pointLightCount++;
  }
  lightPanels.push({ panel, light, flick });
}
let lz = 0;
for (let z = -ROOM_D / 2 + 6; z <= ROOM_D / 2 - 6; z += 7) {
  lz++;
  for (let x = -22; x <= 22; x += 11) {
    const dead = (lz % 4 === 0 && x === 0);       // some aisles dark
    // give a real light to ~every other panel, spread across the room
    const lit = !dead && ((lz + (x === 0 ? 1 : 0)) % 2 === 0);
    addCeilingLight(x, z, lit, lit && Math.random() < 0.25);
  }
}

// ---------------------------------------------------------------- products / shelves
const tFrame = photo('shelf_metal', 2, 3);   // real galvanized-metal photo for the gondola frame
const tBoard = photo('shelf_metal2', 4, 1);  // brushed metal for the shelf boards
const tAtlas = productAtlas();
const tPriceRail = priceRailTexture();

// ---- 3D products placed as instances, each sampling one atlas tile --------
const itemData = { box: [], can: [], bottle: [], produce: [] };
const _q0 = new THREE.Quaternion(), _p0 = new THREE.Vector3(), _s0 = new THREE.Vector3(), _e0 = new THREE.Euler();
function pushItem(type, x, y, z, ry, sx, sy, sz, off) {
  _e0.set(0, ry, 0); _q0.setFromEuler(_e0); _p0.set(x, y, z); _s0.set(sx, sy, sz);
  itemData[type].push({ m: new THREE.Matrix4().compose(_p0, _q0, _s0), off });
}

const frameMat = lambert({ map: tFrame, color: 0xaeb2b6 });
const boardMat = lambert({ map: tBoard, color: 0xc4c8cb });

function addShelf(cx, cz, len, height, catIndex) {
  const cat = CATEGORIES[catIndex];
  const across = 1.2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, height, len), frameMat);
  back.position.set(cx, height / 2, cz); scene.add(back);
  const base = new THREE.Mesh(new THREE.BoxGeometry(across, 0.35, len), frameMat);
  base.position.set(cx, 0.175, cz); scene.add(base);
  const top = new THREE.Mesh(new THREE.BoxGeometry(across, 0.08, len), frameMat);
  top.position.set(cx, height - 0.04, cz); scene.add(top);
  for (const ez of [cz - len / 2, cz + len / 2]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(across, height, 0.08), frameMat);
    cap.position.set(cx, height / 2, ez); scene.add(cap);
  }

  const vOff = 1 - (catIndex + 1) / ATLAS_ROWS; // atlas row for this department
  const levels = Math.max(2, Math.floor((height - 0.45) / 0.5));
  for (let lvl = 0; lvl < levels; lvl++) {
    const by = 0.42 + lvl * (height - 0.55) / levels;       // board top
    for (let s = -1; s <= 1; s += 2) {                       // both faces
      const bx = cx + s * 0.32;
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, len - 0.1), boardMat);
      board.position.set(bx, by, cz); scene.add(board);

      // shelf-edge price rail on the outer front lip
      const rail = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.1, 0.09),
        new THREE.MeshBasicMaterial({ map: tPriceRail.clone() }));
      rail.material.map.repeat.set((len - 0.1) / 0.55, 1);
      rail.material.map.needsUpdate = true;
      rail.position.set(bx + s * 0.255, by - 0.04, cz);
      rail.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(rail);

      let z = cz - len / 2 + 0.28;
      const end = cz + len / 2 - 0.22;
      // whole sections sometimes sold out / not stocked -> realistic patchiness
      if (Math.random() < 0.18) { continue; } // this entire shelf face is bare
      while (z < end) {
        if (Math.random() < 0.30) { z += 0.3 + Math.random() * 0.8; continue; } // gap / missing facings
        const type = cat.shape;                              // box / can / bottle / produce
        const col = (Math.random() * ATLAS_COLS) | 0;        // which product design
        const off = [col / ATLAS_COLS, vOff];
        const block = 1 + ((Math.random() * 3) | 0);          // 1-3 facings of same item
        const deep = Math.random() < 0.55 ? 2 : 1;            // not everything is fully restocked
        let w, hgt, step;
        if (type === 'box') { w = 0.22 + Math.random() * 0.06; hgt = 0.3 + Math.random() * 0.14; step = w + 0.03; }
        else if (type === 'can') { w = 0.19; hgt = 0.26; step = 0.21; }
        else if (type === 'produce') { w = 0.15 + Math.random() * 0.05; hgt = w; step = w + 0.03; }
        else { w = 0.15; hgt = 0.4 + Math.random() * 0.12; step = 0.18; }
        if (by + 0.02 + hgt > by + (height - 0.55) / levels - 0.02) hgt = (height - 0.55) / levels - 0.08; // fit row
        for (let b = 0; b < block && z < end; b++) {
          for (let d = 0; d < deep; d++) {
            const px = bx + s * (0.13 - d * 0.17);
            const jitter = (Math.random() - 0.5) * 0.05;
            pushItem(type, px, by + 0.02 + hgt / 2, z, jitter, w, hgt, w, off);
          }
          z += step;
        }
      }
    }
  }
  addCollider(cx, cz, across / 2, len / 2);
}

// gondola aisles: each aisle is one department; layouts vary per aisle so the
// grid reads less uniform — different segment counts, lengths, gaps and heights.
// product aisles fill the front; the back of the store is the pachinko hall.
// segments stay within z [-8, 20] so they never reach into the arcade.
const aisleX = [-22.5, -17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5, 22.5];
const aisleCat = aisleX.map((_, i) => i % CATEGORIES.length);
aisleX.forEach((x, i) => {
  const cat = aisleCat[i];
  const h = 1.8 + ((i * 0.37) % 1) * 0.7;     // 1.8 .. 2.5, varied per aisle
  const pat = (i * 2 + 1) % 3;
  if (pat === 0) { addShelf(x, 11, 16, h, cat); addShelf(x, -4, 8, h + 0.2, cat); }       // 3..19 ; -8..0
  else if (pat === 1) { addShelf(x, 6, 26, h, cat); }                                       // -7..19 one long run
  else { addShelf(x, 13, 12, h, cat); addShelf(x, -1.5, 11, h + 0.25, cat); }              // 7..19 ; -7..4
});

// a dense heap of random products, packed tight to the ceiling (no gaps/floaters)
function addMountain(mx, mz) {
  const baseR = 1.9, H = ROOM_H - 0.25;
  const types = ['box', 'can', 'bottle', 'produce'];
  for (let y = 0.13; y < H; y += 0.11) {
    const f = 1 - (y / H) * (y / H);                    // rounded dome profile
    const rad = baseR * Math.sqrt(Math.max(0.03, f));
    const count = Math.max(8, (rad * rad * 60) | 0);    // high density -> items overlap, reads solid
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * rad;        // uniform fill across the disc
      const px = mx + Math.cos(ang) * rr, pz = mz + Math.sin(ang) * rr;
      const type = types[(Math.random() * types.length) | 0];
      const row = (Math.random() * ATLAS_ROWS) | 0, col = (Math.random() * ATLAS_COLS) | 0;
      const off = [col / ATLAS_COLS, 1 - (row + 1) / ATLAS_ROWS];
      let w, h;
      if (type === 'box') { w = 0.22 + Math.random() * 0.06; h = 0.24 + Math.random() * 0.1; }
      else if (type === 'can') { w = 0.2; h = 0.26; }
      else if (type === 'produce') { w = 0.18; h = w; }
      else { w = 0.16; h = 0.4; }
      pushItem(type, px, y, pz, Math.random() * Math.PI * 2, w, h, w, off);
    }
  }
  addCollider(mx, mz, baseR * 0.75, baseR * 0.75);
}
addMountain(16, 27);

// ---- instanced products with per-instance atlas-tile UV offset -----------
function productMaterial() {
  const m = new THREE.MeshLambertMaterial({ map: tAtlas });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 aOffset;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = vMapUv / vec2(${ATLAS_COLS.toFixed(1)}, ${ATLAS_ROWS.toFixed(1)}) + aOffset;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 sn = gl_Position.xyz / gl_Position.w; sn.xy = floor(sn.xy * 1024.0) / 1024.0; gl_Position.xyz = sn * gl_Position.w; }`);
  };
  return m;
}
function buildInstanced(type, geo) {
  const arr = itemData[type];
  if (!arr.length) return;
  const im = new THREE.InstancedMesh(geo, productMaterial(), arr.length);
  const off = new Float32Array(arr.length * 2);
  for (let i = 0; i < arr.length; i++) { im.setMatrixAt(i, arr[i].m); off[i * 2] = arr[i].off[0]; off[i * 2 + 1] = arr[i].off[1]; }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 2));
  im.instanceMatrix.needsUpdate = true;
  im.frustumCulled = false;
  scene.add(im);
}
buildInstanced('box', new THREE.BoxGeometry(1, 1, 1));
buildInstanced('can', new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
buildInstanced('bottle', new THREE.CylinderGeometry(0.38, 0.5, 1, 10));
buildInstanced('produce', new THREE.SphereGeometry(0.5, 10, 8));

// ---------------------------------------------------------------- aisle signs (hanging at the front/start of each aisle)
aisleX.forEach((x, i) => {
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.65),
    new THREE.MeshBasicMaterial({ map: signTexture(CATEGORIES[aisleCat[i]].name, i + 1), transparent: true })
  );
  sign.position.set(x, ROOM_H - 1.0, 20.5);
  scene.add(sign);
  const back = sign.clone(); back.rotation.y = Math.PI; back.position.z = 20.52; scene.add(back);
});

// ---------------------------------------------------------------- frozen-food wall (left side)
const fridgeBodyMat = lambert({ map: tFrame, color: 0x9aa6ac }); // real metal cabinet
const fridgeInnerLit = new THREE.MeshBasicMaterial({ map: frozenTexture(), fog: false }); // self-lit freezer glow
let fridgeIdx = 0;
for (let z = -ROOM_D / 2 + 5; z < ROOM_D / 2 - 6; z += 4) {
  fridgeIdx++;
  const unit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 3.2, 3.8), fridgeBodyMat);
  unit.position.set(-ROOM_W / 2 + 0.6, 1.6, z); scene.add(unit);
  // frozen products inside: each unit shows a different slice of the photo grid
  const innerMat = fridgeInnerLit.clone();
  innerMat.map = fridgeInnerLit.map.clone(); innerMat.map.needsUpdate = true;
  innerMat.map.offset.set((fridgeIdx * 0.37) % 1, (fridgeIdx * 0.21) % 0.34);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.6), innerMat);
  inner.position.set(-ROOM_W / 2 + 1.15, 1.7, z); inner.rotation.y = Math.PI / 2; scene.add(inner);
  // frosted glass door
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8),
    new THREE.MeshBasicMaterial({ color: 0xbfe2ee, transparent: true, opacity: 0.16 }));
  glass.position.set(-ROOM_W / 2 + 1.2, 1.7, z); glass.rotation.y = Math.PI / 2; scene.add(glass);
  // metal divider post between cabinets
  const post = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.2, 0.18), fridgeBodyMat);
  post.position.set(-ROOM_W / 2 + 0.6, 1.6, z + 2.0); scene.add(post);
  // every freezer bay throws a cold glow
  if (fridgeIdx % 2 === 0 && pointLightCount < MAX_POINT_LIGHTS) {
    const gl = new THREE.PointLight(0xafe0f0, 5, 9, 2);
    gl.position.set(-ROOM_W / 2 + 3, 1.9, z); scene.add(gl);
    pointLightCount++;
  }
}
addCollider(-ROOM_W / 2 + 0.6, 0, 0.6, ROOM_D / 2);

// ---------------------------------------------------------------- row of checkout lanes
// plain() = no PS1 vertex snap -> big flat counter faces don't jitter against the floor
const coCounterMat = plain({ color: 0xd8dadd });
const coTrimMat = plain({ color: 0x2f3236 });
const coDarkMat = plain({ color: 0x1b1c1f });
const coRubberMat = plain({ color: 0xcc3322 });
function checkoutLane(cx, num) {
  const cz = ROOM_D / 2 - 7; // a bit closer to the entrance doors
  // main counter (long) + perpendicular bagging counter -> L shape.
  // everything is lifted a hair off the floor so no face is coplanar with it (no z-fight)
  const main = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 4.2), coCounterMat);
  main.position.set(cx, 0.51, cz); scene.add(main);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.95), coCounterMat);
  bag.position.set(cx + 1.1, 0.485, cz - 1.6); scene.add(bag);
  // dark base kick: bottom 5mm off the floor, ends inset so they don't share a plane with the counter
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.2, 4.16), coTrimMat);
  kick.position.set(cx, 0.105, cz); scene.add(kick);
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 4.25), coTrimMat);
  topTrim.position.set(cx, 1.02, cz); scene.add(topTrim);

  // conveyor belt (sits clearly above the trim) + rubber divider bar
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 3.0), coDarkMat);
  belt.position.set(cx, 1.07, cz + 0.3); scene.add(belt);
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), coRubberMat);
  divider.position.set(cx, 1.12, cz + 1.0); scene.add(divider);

  // register: monitor on a stand, facing the cashier side (-x)
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.35, 8), coTrimMat);
  stand.position.set(cx - 0.15, 1.2, cz - 1.4); scene.add(stand);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.05), coTrimMat);
  monitor.position.set(cx - 0.15, 1.47, cz - 1.4); monitor.rotation.y = Math.PI / 2; scene.add(monitor);
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28),
    new THREE.MeshBasicMaterial({ color: 0x2a4a66, fog: false }));
  monScreen.position.set(cx - 0.18, 1.47, cz - 1.4); monScreen.rotation.y = -Math.PI / 2; scene.add(monScreen);

  // card payment terminal on a little pole (customer side, +x)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), coTrimMat);
  pole.position.set(cx + 0.55, 1.07, cz - 1.0); scene.add(pole);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.04), coDarkMat);
  pad.position.set(cx + 0.55, 1.34, cz - 1.0); pad.rotation.x = -0.5; scene.add(pad);

  // number sign on a tall pole above the lane
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), coTrimMat);
  signPole.position.set(cx, 2.2, cz + 2.0); scene.add(signPole);
  const numSign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5),
    new THREE.MeshBasicMaterial({ map: signTexture(String(num), 7 + num), fog: false }));
  numSign.position.set(cx, 3.2, cz + 2.0); scene.add(numSign);
  const numBack = numSign.clone(); numBack.rotation.y = Math.PI; scene.add(numBack);

  // small candy/impulse rack at the customer end
  for (let r = 0; r < 3; r++) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 1.0), coTrimMat);
    shelf.position.set(cx + 0.62, 0.45 + r * 0.28, cz + 1.7); scene.add(shelf);
  }

  addCollider(cx, cz, 0.55, 2.1);
  addCollider(cx + 1.1, cz - 1.6, 0.8, 0.5);
}
// 6 identical lanes, spaced wide enough to walk between, across the front
for (let i = 0; i < 6; i++) checkoutLane(-12 + i * 5.0, i + 1);

// ---------------------------------------------------------------- scattered props
const tBox = boxTexture(3), tBox2 = boxTexture(8);
function addBox(x, z, s = 0.7, tex = tBox, rot = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), lambert({ map: tex }));
  b.position.set(x, s / 2, z); b.rotation.y = rot; scene.add(b);
  addCollider(x, z, s / 2, s / 2);
}
// pallets with NEATLY stacked boxes, placed against the back wall (stockroom feel)
function addPallet(x, z) {
  const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 1.1), lambert({ color: 0x7a5c38 }));
  p.position.set(x, 0.075, z); scene.add(p);
  // tidy 2x2 base + one on top
  addBox(x - 0.35, z - 0.25, 0.62, tBox); addBox(x + 0.35, z - 0.25, 0.62, tBox2);
  addBox(x - 0.35, z + 0.25, 0.62, tBox2); addBox(x + 0.35, z + 0.25, 0.62, tBox);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), lambert({ map: tBox }));
  top.position.set(x, 0.62 + 0.3, z); scene.add(top); // sits exactly on the lower boxes
  addCollider(x, z, 0.8, 0.6);
}
addPallet(-19, -24); addPallet(18, -24);

// shopping cart (clean low-poly: wire basket + frame + wheels + handle)
const cartMetal = lambert({ color: 0xc2c8ce });
const cartWire = new THREE.LineBasicMaterial({ color: 0x9aa0a6 });
const cartWheel = lambert({ color: 0x202225 });
const cartHandleMat = lambert({ color: 0xcc3322 });
function buildCart() {
  const g = new THREE.Group();
  // basket as clean edges (EdgesGeometry = no diagonal triangulation lines)
  const basketGeo = new THREE.BoxGeometry(0.56, 0.42, 0.82);
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(basketGeo), cartWire));
  const midGeo = new THREE.BoxGeometry(0.56, 0.21, 0.82);
  const mid = new THREE.LineSegments(new THREE.EdgesGeometry(midGeo), cartWire);
  mid.position.y = -0.05; g.add(mid);
  // basket children sit at y ~0.76
  const basketY = 0.78;
  g.children.forEach((c) => (c.position.y += basketY));
  // thin solid bottom + back panel so it reads as a container
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 0.8), cartMetal);
  bottom.position.set(0, basketY - 0.2, 0); g.add(bottom);
  // handle (red bar at the back)
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.045), cartHandleMat);
  handle.position.set(0, basketY + 0.28, 0.45); g.add(handle);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), cartMetal);
    post.position.set(sx * 0.26, basketY + 0.14, 0.44); g.add(post);
  }
  // legs + wheels
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6), cartMetal);
    leg.position.set(sx * 0.24, 0.3, sz * 0.34); g.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), cartWheel);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 0.24, 0.06, sz * 0.34); g.add(wheel);
  }
  return g;
}
function addCart(x, z, rot = 0) {
  const g = buildCart(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  addCollider(x, z, 0.35, 0.5);
}
// scattered around the store: abandoned in aisles, drifting near the front, by the lanes
addCart(-3, ROOM_D / 2 - 12, 0.2); addCart(10, ROOM_D / 2 - 6, -2.6); addCart(10.6, ROOM_D / 2 - 6.7, -2.5);
addCart(-5, -1, 1.4); addCart(0, -2.2, -0.6); addCart(5, 0.4, 2.2);
addCart(-12, 23, 0.7); addCart(12, 24, -1.2); addCart(0, 25, -2.9);
addCart(-5, 16.5, 1.9); addCart(15, -3, -0.4);

// ---------------------------------------------------------------- more weirdcore artifacts
// 1. an overturned shopping cart fused into the ceiling
{
  const cc = buildCart();
  cc.position.set(7, ROOM_H - 0.02, -3);
  cc.rotation.set(Math.PI, 0.6, 0.12);   // upside-down, skewed
  scene.add(cc);
}
// 2. a mannequin in a staff apron — faces a corner until you look away
const manFig = (function () {
  const g = new THREE.Group();
  const skin = lambert({ color: 0xc9c2b4 });
  const apron = lambert({ color: 0x7e2a2a });
  for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.86, 10), skin); leg.position.set(sx * 0.1, 0.43, 0); g.add(leg); }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.62, 12), skin); torso.position.y = 1.16; g.add(torso);
  const ap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.5, 12), apron); ap.position.set(0, 1.1, 0.02); g.add(ap);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), skin); sh.position.y = 1.46; g.add(sh);
  for (const sx of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 8), skin); arm.position.set(sx * 0.2, 1.16, 0.01); arm.rotation.z = sx * 0.05; g.add(arm); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 8), skin); neck.position.y = 1.55; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), skin); head.position.y = 1.69; head.scale.set(1, 1.18, 1.04); g.add(head);
  // face (front = +z): hollow dark eyes + a thin mouth, so you can tell where it's looking
  const faceMat = lambert({ color: 0x0c0c0e });
  for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), faceMat); eye.position.set(sx * 0.045, 1.715, 0.108); g.add(eye); }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), faceMat); mouth.position.set(0, 1.63, 0.112); g.add(mouth);
  g.position.set(-26, 0, 6); g.rotation.y = -1.95; scene.add(g);
  addCollider(-26, 6, 0.28, 0.28);
  return g;
})();
// 3. a service door to nowhere on the right wall: ajar, black void, a faint bulb
(function doorToNowhere() {
  const wx = ROOM_W / 2 - 0.05, dz = 5, dw = 1.05, dh = 2.15;
  const frameMat = lambert({ color: 0x26282c });
  const vd = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh),
    new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, side: THREE.DoubleSide }));
  vd.position.set(wx - 0.02, dh / 2, dz); vd.rotation.y = -Math.PI / 2; scene.add(vd);
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, dh + 0.1, 0.12), frameMat); post.position.set(wx - 0.08, (dh + 0.1) / 2, dz + s * (dw / 2 + 0.06)); scene.add(post); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, dw + 0.24), frameMat); lintel.position.set(wx - 0.08, dh + 0.07, dz); scene.add(lintel);
  const hinge = new THREE.Group(); hinge.position.set(wx - 0.06, dh / 2, dz + dw / 2);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.05, dh - 0.06, dw), lambert({ color: 0x33271b }));
  slab.position.set(0, 0, -dw / 2); hinge.add(slab); hinge.rotation.y = 0.7; scene.add(hinge);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffdfa0, fog: false }));
  bulb.position.set(wx - 0.45, 1.5, dz); scene.add(bulb);
  addCollider(wx, dz, 0.2, dw / 2 + 0.1);
})();
// 4. the long dark figure — moves only when you're not looking, creeps when you are
const silhouette = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 3.2),
  new THREE.MeshBasicMaterial({ map: silhouetteTexture(), transparent: true, opacity: 0.96, depthWrite: false, color: 0x0e0e12 }));
silhouette.position.set(0, 1.6, -7); silhouette.renderOrder = 3; scene.add(silhouette);

// wet-floor cones
function addCone(x, z) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 8), lambert({ map: cautionTexture() }));
  cone.position.set(x, 0.45, z); scene.add(cone);
  addCollider(x, z, 0.3, 0.3);
}
addCone(2, 5); addCone(-10, 0);
// a faint spill near a cone
const spill = new THREE.Mesh(new THREE.CircleGeometry(1.3, 16),
  new THREE.MeshBasicMaterial({ color: 0x223036, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
spill.rotation.x = -Math.PI / 2; spill.position.set(2.3, 0.02, 5.5); scene.add(spill);

// ---------------------------------------------------------------- weirdcore artifacts
(function artifacts() {
  // 1. a perfect ring of wet-floor cones around... nothing
  const rcx = -5, rcz = 26, rr = 1.9;
  for (let a = 0; a < 9; a++) {
    const ang = a / 9 * Math.PI * 2;
    addCone(rcx + Math.cos(ang) * rr, rcz + Math.sin(ang) * rr);
  }

  // 2. a single red balloon drifting in an empty aisle, string trailing to the floor
  const balloonMat = lambert({ color: 0xc4202a });
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), balloonMat);
  balloon.scale.y = 1.25; balloon.position.set(0, 1.7, 6); scene.add(balloon);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 6), balloonMat);
  knot.position.set(0, 1.44, 6); knot.rotation.x = Math.PI; scene.add(knot);
  scene.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.42, 6), new THREE.Vector3(0.1, 0.02, 6.06)]),
    new THREE.LineBasicMaterial({ color: 0xcfcfcf })));

  // 3. a lone office chair standing mid-aisle, turned the wrong way
  const chair = new THREE.Group();
  const dark = lambert({ color: 0x202227 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), dark); seat.position.y = 0.52; chair.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.07), dark); back.position.set(0, 0.82, -0.22); chair.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), dark); post.position.y = 0.28; chair.add(post);
  for (let a = 0; a < 5; a++) {
    const ang = a / 5 * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.3), dark);
    leg.position.set(Math.cos(ang) * 0.18, 0.06, Math.sin(ang) * 0.18); leg.rotation.y = -ang; chair.add(leg);
  }
  chair.position.set(10, 0, 0); chair.rotation.y = 2.3; scene.add(chair);
  addCollider(10, 0, 0.3, 0.3);

  // 4. an old CRT on a crate, hissing static (self-lit -> glows through the bloom)
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const sctx = sc.getContext('2d'); const im = sctx.createImageData(64, 64);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  sctx.putImageData(im, 0, 0);
  const stat = new THREE.CanvasTexture(sc); stat.colorSpace = THREE.SRGBColorSpace;
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), lambert({ color: 0x6b4f30 }));
  crate.position.set(-10, 0.35, -8); scene.add(crate);
  const tv = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.5), lambert({ color: 0x111214 }));
  tv.position.set(-10, 0.95, -8); scene.add(tv);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34), new THREE.MeshBasicMaterial({ map: stat, fog: false }));
  screen.position.set(-10, 0.97, -7.74); scene.add(screen);
  addCollider(-10, -8, 0.4, 0.4);
})();

// ---------------------------------------------------------------- pachinko hall (back of the store)
(function pachinkoHall() {
  const tPach = pachinkoAtlas();
  // self-lit fronts (glow in the dark back), UV-offset per instance into the atlas
  function pachMaterial() {
    const m = new THREE.MeshBasicMaterial({ map: tPach });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec2 aOffset;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          #ifdef USE_MAP
            vMapUv = vMapUv / vec2(${PACH_COLS.toFixed(1)}, ${PACH_ROWS.toFixed(1)}) + aOffset;
          #endif`);
    };
    return m;
  }
  const data = [], stoolM = [], handleM = [], trayM = [];
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  function push(x, z, ry, dir) {
    const cc = (Math.random() * PACH_COLS) | 0, rr = (Math.random() * PACH_ROWS) | 0;
    e.set(0, ry, 0); q.setFromEuler(e); p.set(x, 1.2, z); s.set(0.46, 1.5, 0.42);
    data.push({ m: new THREE.Matrix4().compose(p, q, s), off: [cc / PACH_COLS, 1 - (rr + 1) / PACH_ROWS] });
    stoolM.push(new THREE.Matrix4().makeTranslation(x + dir * 0.52, 0, z));            // stool in the gangway, facing the machine
    handleM.push(new THREE.Matrix4().makeTranslation(x + dir * 0.26, 0.82, z + 0.13)); // chrome handle on the lower deck
    trayM.push(new THREE.Matrix4().makeTranslation(x + dir * 0.28, 0.62, z));          // protruding ball tray
  }
  const frameMatP = lambert({ color: 0x101016 });
  const rowX = [-24, -18, -12, -6, 0, 6, 12, 18, 24], zFrom = -39, zTo = -15, step = 0.46;
  const rowLen = (zTo - zFrom) + step, rowMid = (zFrom + zTo) / 2;
  for (const rx of rowX) {
    for (let z = zFrom; z <= zTo; z += step) {
      push(rx - 0.21, z, -Math.PI / 2, -1);   // left line faces the -x gangway
      push(rx + 0.21, z, Math.PI / 2, 1);     // right line faces the +x gangway
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, rowLen), frameMatP);
    base.position.set(rx, 0.225, rowMid); scene.add(base);
    const valance = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, rowLen), frameMatP);
    valance.position.set(rx, 1.92, rowMid); scene.add(valance);
    addCollider(rx, rowMid, 0.5, rowLen / 2);
  }
  // one instanced mesh for every machine front -> a single draw call
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const im = new THREE.InstancedMesh(geo, pachMaterial(), data.length);
  const off = new Float32Array(data.length * 2);
  for (let i = 0; i < data.length; i++) { im.setMatrixAt(i, data[i].m); off[i * 2] = data[i].off[0]; off[i * 2 + 1] = data[i].off[1]; }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 2));
  im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im);

  // a stool in front of every machine (merged geo -> one draw call)
  const sEat = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 12); sEat.translate(0, 0.5, 0);
  const sPost = new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8); sPost.translate(0, 0.25, 0);
  const sBase = new THREE.CylinderGeometry(0.14, 0.14, 0.03, 12); sBase.translate(0, 0.015, 0);
  const stoolGeo = mergeGeometries([sEat, sPost, sBase]);
  const stoolIM = new THREE.InstancedMesh(stoolGeo, lambert({ color: 0x26282c }), stoolM.length);
  stoolM.forEach((m, i) => stoolIM.setMatrixAt(i, m));
  stoolIM.instanceMatrix.needsUpdate = true; stoolIM.frustumCulled = false; scene.add(stoolIM);

  // chrome handle on every machine (one draw call)
  const handleIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), lambert({ color: 0xc6cace }), handleM.length);
  handleM.forEach((m, i) => handleIM.setMatrixAt(i, m));
  handleIM.instanceMatrix.needsUpdate = true; handleIM.frustumCulled = false; scene.add(handleIM);

  // protruding chrome ball tray on every machine (one draw call)
  const trayIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.1, 0.42), lambert({ color: 0x8a8d92 }), trayM.length);
  trayM.forEach((m, i) => trayIM.setMatrixAt(i, m));
  trayIM.instanceMatrix.needsUpdate = true; trayIM.frustumCulled = false; scene.add(trayIM);

  // big neon marquee hanging high at the mouth of the hall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 2.0),
    new THREE.MeshBasicMaterial({ map: arcadeSignTexture(), fog: false, transparent: true }));
  sign.position.set(0, ROOM_H - 1.0, -14.6); scene.add(sign);
  const sb = sign.clone(); sb.rotation.y = Math.PI; sb.position.z = -14.5; scene.add(sb);

  // big PACHINKO sign glowing on the back wall, facing the player down the hall
  const pSign = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.9),
    new THREE.MeshBasicMaterial({ map: arcadeSignTexture('PACHINKO', 'パチンコ', '#ff2bd1', '#ffe23a'), fog: false, transparent: true }));
  pSign.position.set(0, ROOM_H - 1.3, -ROOM_D / 2 + 0.35); scene.add(pSign);
})();

// ---------------------------------------------------------------- exit doors (front wall)
(function exitDoors() {
  const z = ROOM_D / 2 - 0.12;
  const frameMatD = lambert({ color: 0x3a3d40 });
  // door opening frame
  const top = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.25), frameMatD);
  top.position.set(0, 2.7, z); scene.add(top);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.95, 0.25), frameMatD);
    post.position.set(sx * 2.15, 1.47, z); scene.add(post);
  }
  // central mullion
  const mull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.22), frameMatD);
  mull.position.set(0, 1.35, z); scene.add(mull);
  // two glass panels (sliding doors), slightly reflective-looking tint
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x183038, transparent: true, opacity: 0.55 });
  for (const sx of [-1, 1]) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.6), glassMat);
    glass.position.set(sx * 1.05, 1.35, z - 0.13); glass.rotation.y = Math.PI; scene.add(glass);
    // push-bar handle
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), lambert({ color: 0xc9ccce }));
    bar.position.set(sx * 0.25, 1.2, z - 0.16); scene.add(bar);
  }
  // night view behind the glass: center slice of the real night-city panorama
  const nt = photo('night', 1, 1);
  nt.repeat.set(-0.30, 0.34); nt.offset.set(0.65, 0.40);
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.6),
    new THREE.MeshBasicMaterial({ map: nt, fog: false }));
  beyond.position.set(0, 1.35, z + 0.05); beyond.rotation.y = Math.PI; scene.add(beyond);
  // doormat (polygonOffset stops z-fighting flicker against the floor)
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.6),
    lambert({ color: 0x222426, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.02, z - 1.4); scene.add(mat);
})();

// ---------------------------------------------------------------- storefront windows (front wall)
(function storefront() {
  const zz = ROOM_D / 2 - 0.08;
  const y0 = 1.0, y1 = 3.25, yc = (y0 + y1) / 2, hh = y1 - y0;
  const frameMatW = lambert({ color: 0x2c2f33 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x33606e, transparent: true, opacity: 0.22 });
  // real 360° night-city photo (equirectangular) -> each window shows a slice of it
  const nightBase = photo('night', 1, 1);
  const HBAND_R = 0.34, HBAND_Y = 0.40; // vertical band around the horizon (buildings)

  const panelW = 2.2;
  const edge = ROOM_W / 2 - 1.0;
  const span2 = 2 * edge;
  const doorHalf = 3.0; // keep clear of the door
  const centers = [];
  for (let px = -edge + panelW / 2; px <= edge - panelW / 2 + 0.01; px += panelW) {
    if (Math.abs(px) < doorHalf) continue;
    centers.push(px);
  }

  for (const px of centers) {
    // night view backdrop: each panel shows its own slice of one wide panorama
    const pw = panelW - 0.06;
    const R = pw / span2;
    const nt = nightBase.clone(); nt.needsUpdate = true;
    // negative U repeat cancels the plane's 180° flip -> panorama runs continuously
    nt.repeat.set(-R, HBAND_R);
    nt.offset.set((px + pw / 2 + edge) / span2, HBAND_Y);
    const night = new THREE.Mesh(new THREE.PlaneGeometry(pw, hh),
      new THREE.MeshBasicMaterial({ map: nt, fog: false }));
    night.position.set(px, yc, zz + 0.04); night.rotation.y = Math.PI; scene.add(night);
    // glass tint
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(pw, hh), glassMat);
    glass.position.set(px, yc, zz); glass.rotation.y = Math.PI; scene.add(glass);
    // vertical mullion on the inner edge
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.1, hh + 0.1, 0.12), frameMatW);
    mull.position.set(px - panelW / 2, yc, zz); scene.add(mull);
  }

  // outer mullions to close the runs + horizontal sill/header bars per side
  for (const side of [-1, 1]) {
    const inner = doorHalf, outer = edge + panelW / 2;
    const mid = (inner + outer) / 2 * side, span = outer - inner;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(span, 0.16, 0.14), frameMatW);
    sill.position.set(mid, y0, zz); scene.add(sill);
    const header = new THREE.Mesh(new THREE.BoxGeometry(span, 0.18, 0.14), frameMatW);
    header.position.set(mid, y1, zz); scene.add(header);
    const endpost = new THREE.Mesh(new THREE.BoxGeometry(0.12, hh + 0.2, 0.14), frameMatW);
    endpost.position.set(outer * side, yc, zz); scene.add(endpost);
  }
})();

// EXIT sign (front wall, flickering green)
const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5),
  new THREE.MeshBasicMaterial({ map: signTexture('EXIT', 99), fog: false }));
exitSign.material.map.image && (exitSign.material.color = new THREE.Color(0x66ff88));
exitSign.position.set(0, ROOM_H - 0.6, ROOM_D / 2 - 0.06); exitSign.rotation.y = Math.PI; scene.add(exitSign);
const exitLight = new THREE.PointLight(0x66ff88, 2, 6, 2);
exitLight.position.set(0, ROOM_H - 0.6, ROOM_D / 2 - 1); scene.add(exitLight);

// ---------------------------------------------------------------- controls
const controls = new PointerLockControls(camera, renderer.domElement);
controls.pointerSpeed = 0.6; // middle-ground sensitivity, tweak with [ ]

const keys = {};
const lastKeys = { down: '', up: '' };
function keyIds(e) {
  const ids = [e.code];
  if (e.key) { ids.push(e.key, e.key.toLowerCase()); }
  return ids.filter(Boolean);
}
const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'BracketLeft', 'BracketRight',
]);
function onKeyDown(e) {
  for (const id of keyIds(e)) keys[id] = true;
  lastKeys.down = e.code + ' / ' + e.key;
  if (e.ctrlKey && e.code === 'BracketLeft') controls.pointerSpeed = Math.max(0.1, controls.pointerSpeed - 0.1);
  if (e.ctrlKey && e.code === 'BracketRight') controls.pointerSpeed = Math.min(3, controls.pointerSpeed + 0.1);
  // when locked, swallow game keys before extensions (e.g. Vimium) can act on them
  if (controls.isLocked && (GAME_CODES.has(e.code) || (e.ctrlKey && e.code.startsWith('Bracket')))) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}
function onKeyUp(e) { for (const id of keyIds(e)) keys[id] = false; }
// capture phase: run before bubbling extension handlers
addEventListener('keydown', onKeyDown, { capture: true });
addEventListener('keyup', onKeyUp, { capture: true });

const overlay = document.getElementById('overlay');
const blink = overlay.querySelector('.blink');
const audio = createAudio();
const dbg = document.getElementById('dbg');
const fxEl = document.getElementById('fx');
let rollTimer = 0;
let started = false;
let gameOverArmed = false, gameOver = false;
const gameoverEl = document.getElementById('gameover');
const endGif = document.getElementById('endgif');
const endText = document.getElementById('endtext');
const cdEl = document.getElementById('countdown');
document.getElementById('restart').addEventListener('click', () => location.reload());
function startCountdown() {
  if (gameOver) return;
  let n = 10;
  cdEl.textContent = `${n} seconds to victory`;
  cdEl.classList.add('show');
  const iv = setInterval(() => {
    n--;
    if (n <= 0 || gameOver) { clearInterval(iv); cdEl.classList.remove('show'); return; }
    cdEl.textContent = `${n} second${n === 1 ? '' : 's'} to victory`;
  }, 1000);
}
// win = survived 1.5 min; !win = the figure caught you
function triggerEnd(win) {
  if (gameOver) return;
  gameOver = true;
  cdEl.classList.remove('show');
  overlay.classList.add('hidden');
  endGif.src = import.meta.env.BASE_URL + (win ? 'gif/victory.gif' : 'gif/patrick.gif');
  endText.textContent = win ? 'Victory' : 'Game Over';
  endText.classList.toggle('victory', win);
  gameoverEl.classList.add('show');
  audio.stop && audio.stop();
  if (document.exitPointerLock) document.exitPointerLock();
}
function lockPointer() {
  if (gameOver) return;
  const el = renderer.domElement;
  // unadjustedMovement = raw mouse input, no OS acceleration -> consistent across browsers
  const r = el.requestPointerLock && el.requestPointerLock({ unadjustedMovement: true });
  if (r && r.catch) r.catch(() => el.requestPointerLock());
  else if (!r) el.requestPointerLock();
}
const kb = document.getElementById('kb');
overlay.addEventListener('click', lockPointer);
controls.addEventListener('lock', () => {
  overlay.classList.add('hidden'); audio.start(); started = true;
  kb.focus({ preventScroll: true }); // -> Vimium goes insert-mode, ignores game keys
  // 90s after the player first enters -> GAME OVER
  if (!gameOverArmed) {
    gameOverArmed = true;
    setTimeout(startCountdown, 80000);          // 10s warning
    setTimeout(() => triggerEnd(true), 90000);  // survived 1.5 min -> victory
  }
});
controls.addEventListener('unlock', () => {
  kb.blur();
  if (gameOver) return;
  if (started) { overlay.classList.add('resume'); blink.textContent = '[ нажми, чтобы продолжить ]'; }
  overlay.classList.remove('hidden');
});
// keep focus on the input while playing (some browsers steal it back)
setInterval(() => { if (controls.isLocked && document.activeElement !== kb) kb.focus({ preventScroll: true }); }, 500);

// ---------------------------------------------------------------- movement
const velocity = new THREE.Vector3();
const dir = new THREE.Vector3();
let stepTimer = 0;

function resolve(px, pz, nx, nz) {
  const lim = 0.5 + PLAYER_R;
  nx = Math.max(-ROOM_W / 2 + lim, Math.min(ROOM_W / 2 - lim, nx));
  nz = Math.max(-ROOM_D / 2 + lim, Math.min(ROOM_D / 2 - lim, nz));
  for (const c of colliders) {                       // block X using old Z
    if (nx > c.minx && nx < c.maxx && pz > c.minz && pz < c.maxz) nx = px;
  }
  for (const c of colliders) {                       // block Z using resolved X
    if (nx > c.minx && nx < c.maxx && nz > c.minz && nz < c.maxz) nz = pz;
  }
  return [nx, nz];
}

// ---------------------------------------------------------------- loop
// is an xz point within the player's forward view cone? (used by the watchers)
const _fwd = new THREE.Vector3(), _to = new THREE.Vector3();
function inView(px, pz, thresh) {
  camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
  _to.set(px - camera.position.x, 0, pz - camera.position.z);
  const d = _to.length(); if (d < 0.4) return true;
  _to.normalize();
  return _to.dot(_fwd) > thresh;
}

const clock = new THREE.Clock();
let fps = 0, worst = 240; // worst = recent low-water FPS: snaps down on a dip, eases back up
function animate() {
  requestAnimationFrame(animate); // refresh-synced: hits the monitor's rate (240 on a 240Hz panel)
  const dt = Math.min(0.05, clock.getDelta());
  if (dt > 0) {
    const inst = 1 / dt;
    fps += (inst - fps) * 0.1;                                  // smoothed FPS
    worst = inst < worst ? inst : worst + (inst - worst) * 0.01; // track recent dips
  }
  dbg.textContent = `fps: ${fps.toFixed(0)}  min: ${worst.toFixed(0)}\nframe: ${(dt * 1000).toFixed(2)} ms\nmouse: ${controls.pointerSpeed.toFixed(1)} (Ctrl+[ ])`;

  // VHS: scanlines breathe gently, with an occasional soft vertical drift
  rollTimer -= dt;
  if (rollTimer <= 0 && Math.random() < 1 - Math.exp(-0.25 * dt)) rollTimer = 0.1 + Math.random() * 0.15;
  const jit = rollTimer > 0 ? (Math.random() * 5 - 2.5) : (Math.random() * 0.6 - 0.3);
  fxEl.style.transform = `translateY(${jit.toFixed(1)}px)`;
  fxEl.style.opacity = (0.12 + Math.random() * 0.03).toFixed(3);

  // frame-rate-independent probability: p = 1 - e^(-rate*dt)
  const pFlick = 1 - Math.exp(-2.4 * dt);
  for (const lp of lightPanels) {
    if (lp.flick && lp.light && Math.random() < pFlick) {
      const v = Math.random() < 0.5 ? 0.08 : 1.0;
      lp.light.intensity = 26 * v;
      lp.panel.material.color.setScalar(v < 0.5 ? 0.22 : 1);
    }
  }
  if (Math.random() < 1 - Math.exp(-1.8 * dt)) exitLight.intensity = Math.random() < 0.5 ? 0.4 : 2;

  // rare full-room brown-out: every light dips for a beat (liminal dread)
  brownout = Math.max(0, brownout - dt);
  if (brownout === 0 && Math.random() < 1 - Math.exp(-0.022 * dt)) { // ~once per 45s
    brownout = 0.12 + Math.random() * 0.18;
    audio.thunk && audio.thunk();
  }
  const dip = brownout > 0 ? 0.45 : 1.0;
  ambient.intensity = AMBIENT_BASE * dip;
  hemi.intensity = HEMI_BASE * dip;

  if (controls.isLocked) {
    const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 7 : 3.7;
    velocity.x -= velocity.x * 10 * dt;
    velocity.z -= velocity.z * 10 * dt;
    const fwd = keys['KeyW'] || keys['ArrowUp'] || keys['w'] || keys['ц'];
    const back = keys['KeyS'] || keys['ArrowDown'] || keys['s'] || keys['ы'];
    const left = keys['KeyA'] || keys['ArrowLeft'] || keys['a'] || keys['ф'];
    const right = keys['KeyD'] || keys['ArrowRight'] || keys['d'] || keys['в'];
    dir.z = (fwd ? 1 : 0) - (back ? 1 : 0);
    dir.x = (right ? 1 : 0) - (left ? 1 : 0);
    dir.normalize();
    if (dir.z) velocity.z -= dir.z * speed * 10 * dt;
    if (dir.x) velocity.x += dir.x * speed * 10 * dt;
    const moving = dir.x !== 0 || dir.z !== 0;

    const px = camera.position.x, pz = camera.position.z;
    controls.moveRight(velocity.x * dt);
    controls.moveForward(-velocity.z * dt);
    const [nx, nz] = resolve(px, pz, camera.position.x, camera.position.z);
    camera.position.x = nx; camera.position.z = nz;
    camera.position.y = EYE + Math.sin(performance.now() * 0.007) * (moving ? 0.03 : 0.006);

    if (moving && audio.isOn()) {
      stepTimer -= dt;
      if (stepTimer <= 0) { audio.footstep(); stepTimer = speed > 6 ? 0.34 : 0.52; }
    }

    // --- the chaser: hunts you. crawls while you watch it, rushes when you look away ---
    {
      const seen = inView(silhouette.position.x, silhouette.position.z, 0.5);
      const dx = camera.position.x - silhouette.position.x, dz = camera.position.z - silhouette.position.z;
      const dist = Math.hypot(dx, dz) || 1;
      const mv = Math.min((seen ? 0.55 : 2.1) * dt, dist);       // slower than a walk -> you can stroll away
      silhouette.position.x += (dx / dist) * mv;
      silhouette.position.z += (dz / dist) * mv;
      silhouette.material.opacity = Math.random() < 0.05 ? 0.5 : 0.96;
      silhouette.position.y = 1.6 + (Math.random() < 0.05 ? (Math.random() - 0.5) * 0.08 : 0);
      silhouette.lookAt(camera.position.x, silhouette.position.y, camera.position.z);
      if (dist < 1.35) triggerEnd(false);                        // caught you -> Game Over

      // --- mannequin: snaps to face you the instant you stop looking at it ---
      if (!inView(manFig.position.x, manFig.position.z, 0.5)) {
        manFig.rotation.y = Math.atan2(camera.position.x - manFig.position.x, camera.position.z - manFig.position.z);
      }
    }
  }
  composer.render();
}

addEventListener('resize', sizeRenderer);
sizeRenderer();
animate();

if (location.search.includes('peek')) {
  overlay.classList.add('hidden');
  if (location.search.includes('cart')) {
    camera.position.set(-3, 1.0, 20.5);
    camera.rotation.set(-0.18, 0, 0); // look at a cart (toward -z)
  } else if (location.search.includes('shelf')) {
    camera.position.set(-12.6, 1.3, 9);
    camera.rotation.set(0, Math.PI / 2, 0); // face a shelf up close
  } else if (location.search.includes('cash')) {
    camera.position.set(-7, EYE, ROOM_D / 2 - 13);
    camera.rotation.set(0, Math.PI, 0); // look at checkout + cashier
  } else if (location.search.includes('exit')) {
    camera.position.set(-2, EYE, ROOM_D / 2 - 12);
    camera.rotation.set(0, Math.PI, 0); // look toward front wall / exit / checkout
  } else {
    camera.position.set(-3, EYE, ROOM_D / 2 - 8);
    camera.rotation.set(-0.04, 0.2, 0);
  }
}
