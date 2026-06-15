import * as THREE from 'three';

// base path so assets resolve under a sub-path host (e.g. GitHub Pages /repo/)
const BASE = import.meta.env.BASE_URL;
// ---- real CC0 photo textures (Poly Haven), loaded + tiled ----------------
const loader = new THREE.TextureLoader();
export function photo(name, repeatX = 1, repeatY = 1) {
  const t = loader.load(`${BASE}tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---- procedural helpers --------------------------------------------------
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 8) / 16777216; };
}
function canvasTex(c, { repeat = 1, nearest = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  return t;
}
function noise(x, n, count, amp, seed) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const g = (r() * amp) | 0;
    x.fillStyle = `rgba(${g},${g},${g},0.1)`;
    x.fillRect(r() * n, r() * n, 1, 1);
  }
}

// shelves of varied products; lots of palette/label variety
const NAMES = ['MILK', 'CORN', 'BEANS', 'SOUP', 'OATS', 'RICE', 'TUNA', 'JAM', 'TEA', 'SODA', 'CHIPS', 'PASTA', 'FLOUR', 'SALT', 'COLA', 'JUICE'];
export function productsTexture(seed = 1) {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#141416'; x.fillRect(0, 0, n, n);
  const r = rng(seed);
  const palette = ['#b8412f', '#d8c34a', '#2f7a44', '#2d5f8a', '#c46a1f', '#8a3d8a', '#cfcfcf', '#3aa0a0', '#aa2244', '#445566', '#dd9933'];
  const cols = 8, rows = 4, cw = n / cols, ch = n / rows;
  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const px = cx * cw, py = ry * ch;
      if (r() < 0.12) { // occasional gap = empty slot
        x.fillStyle = '#0e0e10'; x.fillRect(px, py, cw, ch); continue;
      }
      const col = palette[(r() * palette.length) | 0];
      x.fillStyle = col; x.fillRect(px + 1, py + 1, cw - 2, ch - 2);
      // top shading
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(px + 1, py + 1, cw - 2, 4);
      x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(px + 1, py + ch - 5, cw - 2, 4);
      // label band + name
      x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(px + 3, py + ch * 0.28, cw - 6, ch * 0.26);
      x.fillStyle = '#1a1a1a'; x.font = `bold ${Math.floor(ch * 0.16)}px monospace`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(NAMES[(r() * NAMES.length) | 0], px + cw / 2, py + ch * 0.41);
      // barcode
      let bx = px + 4;
      while (bx < px + cw - 4) {
        const w = 1 + ((r() * 3) | 0);
        x.fillStyle = '#111'; x.fillRect(bx, py + ch * 0.66, w, ch * 0.18);
        bx += w + 1 + ((r() * 2) | 0);
      }
    }
  }
  noise(x, n, 500, 70, seed + 5);
  return canvasTex(c);
}

// generic product label for boxes (white base so per-instance color tints it)
export function itemBoxTexture() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, n, n);
  // top highlight / bottom shade for volume
  x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(0, 0, n, 10);
  x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(0, n - 12, n, 12);
  // label band
  x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(10, n * 0.3, n - 20, n * 0.24);
  x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.strokeRect(10, n * 0.3, n - 20, n * 0.24);
  // brand stripe
  x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(10, n * 0.18, n - 20, 8);
  // barcode
  let bx = 16;
  const r = rng(11);
  while (bx < n - 16) { const w = 1 + ((r() * 3) | 0); x.fillStyle = '#111'; x.fillRect(bx, n * 0.62, w, n * 0.2); bx += w + 1 + ((r() * 2) | 0); }
  return canvasTex(c);
}

// metallic can / bottle label
export function itemCanTexture() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, n, 0);
  g.addColorStop(0, '#aaaaaa'); g.addColorStop(0.42, '#ffffff'); g.addColorStop(0.5, '#ffffff');
  g.addColorStop(0.58, '#f0f0f0'); g.addColorStop(1, '#9a9a9a');
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  // label band in the middle
  x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(0, n * 0.34, n, n * 0.36);
  x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(0, n * 0.34, n, 3); x.fillRect(0, n * 0.7 - 3, n, 3);
  // rim shading top/bottom
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, n, 6); x.fillRect(0, n - 6, n, 6);
  return canvasTex(c);
}

// hanging aisle sign
export function signTexture(text, seed = 1) {
  const w = 256, h = 64, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#1f6fb2'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(0, 0, w, 6);
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, h - 6, w, 6);
  x.fillStyle = '#fff'; x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 2);
  noise(x, w, 120, 60, seed);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// cardboard box top/side
export function boxTexture(seed = 3) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#b08850'; x.fillRect(0, 0, n, n);
  const r = rng(seed);
  for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(90,60,30,0.12)'; x.fillRect(r() * n, r() * n, r() * 30, r() * 6); }
  // tape seam
  x.fillStyle = 'rgba(160,150,120,0.6)'; x.fillRect(0, n / 2 - 6, n, 12);
  // label
  x.fillStyle = '#f0ead8'; x.fillRect(n * 0.25, n * 0.25, n * 0.4, n * 0.22);
  x.fillStyle = '#333'; x.font = '12px monospace'; x.fillText('FRAGILE', n * 0.27, n * 0.38);
  noise(x, n, 300, 80, seed);
  return canvasTex(c);
}

// ---- department-aware product atlas -------------------------------------
// rows = categories, cols = designs. Each product instance samples one tile.
// each aisle is one department; `kind` selects how the product tile is painted,
// `shape` selects the 3D geometry the instance uses (box / can / bottle / produce).
// words[col] and palette[col] line up so column = a specific product.
export const CATEGORIES = [
  { name: 'PRODUCE', shape: 'produce', kind: 'produce',
    words:   ['TOMATO', 'CARROT', 'PEPPER', 'ONION', 'APPLE', 'ORANGE', 'POTATO', 'LETTUCE'],
    palette: ['#c8341f', '#e07b1a', '#3a9c3a', '#caa24a', '#c62b2b', '#e7901c', '#b78a4e', '#5aa83a'] },
  { name: 'BAKERY', shape: 'box', kind: 'bread', photos: 'bakery',
    words:   ['BREAD', 'LOAF', 'BAGUETTE', 'BUNS', 'ROLLS', 'RYE', 'TOAST', 'BAGEL'],
    palette: ['#c8924c', '#bd8240', '#d2a35e', '#b9793a', '#c98f4a', '#a86a33', '#d7b074', '#c08745'] },
  { name: 'DAIRY', shape: 'box', kind: 'carton', photos: 'dairy',
    words:   ['MILK', 'CREAM', 'YOGURT', 'BUTTER', 'CHEESE', 'KEFIR', 'CURD', 'EGGS'],
    palette: ['#eef3f8', '#e8eef5', '#f2e6c0', '#f6e08a', '#f4d23e', '#e6eef8', '#fafafa', '#f0ead0'] },
  { name: 'CANNED', shape: 'can', kind: 'can', photos: 'canned',
    words:   ['TOMATO', 'CORN', 'BEANS', 'TUNA', 'SOUP', 'PEAS', 'CHILI', 'STEW'],
    palette: ['#b5302a', '#c9a02c', '#2f7a44', '#2d5f8a', '#a8242f', '#3a8f4f', '#7a3b1e', '#9a5a28'] },
  { name: 'SAUCES', shape: 'bottle', kind: 'sauce', photos: 'sauces',
    words:   ['KETCHUP', 'MUSTARD', 'OIL', 'SOY', 'MAYO', 'CHILI', 'BBQ', 'VINEGAR'],
    palette: ['#c0201c', '#e0b400', '#c9a23a', '#3a2416', '#f3ead0', '#9a1f1a', '#7a4326', '#e8d8a0'] },
  { name: 'DRINKS', shape: 'bottle', kind: 'drink', photos: 'drinks',
    words:   ['COLA', 'JUICE', 'WATER', 'SODA', 'TEA', 'LEMON', 'ORANGE', 'BERRY'],
    palette: ['#3a2418', '#e2861c', '#bfe6f2', '#c0202c', '#9a6a2f', '#d8c41e', '#e2641c', '#7b2d8f'] },
  { name: 'MEDS', shape: 'box', kind: 'meds', photos: 'meds',
    words:   ['ASPIRIN', 'VITAMIN', 'SYRUP', 'BANDAGE', 'TABLETS', 'DROPS', 'GAUZE', 'BALM'],
    palette: ['#f4f6f8', '#eef3f0', '#eaf2f6', '#f2f0ea', '#f6eef2', '#edf4ee', '#f0f3f6', '#f4f1ec'] },
  { name: 'PET', shape: 'box', kind: 'pet', photos: 'pet',
    words:   ['DOGFOOD', 'CATFOOD', 'TREATS', 'LITTER', 'CHEWS', 'BIRD', 'FISH', 'BONES'],
    palette: ['#caa24a', '#c87a2a', '#b5302a', '#3a8f5a', '#7a4326', '#2d6f8a', '#a8642a', '#8a5a28'] },
  { name: 'ELECTRO', shape: 'box', kind: 'electro', photos: 'electro',
    words:   ['PHONE', 'TV', 'RADIO', 'CAMERA', 'LAMP', 'CLOCK', 'DRIVE', 'CABLE'],
    palette: ['#1b2230', '#2a3550', '#33383f', '#1d2730', '#10202a', '#2d2f36', '#1a2440', '#262e38'] },
  { name: 'TOYS', shape: 'box', kind: 'toys', photos: 'toys',
    words:   ['BLOCKS', 'TEDDY', 'CAR', 'DOLL', 'PUZZLE', 'ROBOT', 'BALL', 'KITE'],
    palette: ['#e23b2c', '#f2b01e', '#2f8fd0', '#3aa03a', '#e2741b', '#7b3f9c', '#d8324f', '#1d9fb0'] },
];
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = CATEGORIES.length;

// ---- tiny color helpers --------------------------------------------------
function _clip(v) { return Math.max(0, Math.min(255, v | 0)); }
function _rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function lighten(h, a) { const [r, g, b] = _rgb(h); return `rgb(${_clip(r + (255 - r) * a)},${_clip(g + (255 - g) * a)},${_clip(b + (255 - b) * a)})`; }
function darken(h, a) { const [r, g, b] = _rgb(h); return `rgb(${_clip(r * (1 - a))},${_clip(g * (1 - a))},${_clip(b * (1 - a))})`; }
function roundRect(x, rx, ry, w, h, rad) {
  x.beginPath(); x.moveTo(rx + rad, ry);
  x.arcTo(rx + w, ry, rx + w, ry + h, rad); x.arcTo(rx + w, ry + h, rx, ry + h, rad);
  x.arcTo(rx, ry + h, rx, ry, rad); x.arcTo(rx, ry, rx + w, ry, rad); x.closePath();
}
function nameLabel(x, ox, oy, tile, word, cy, fs = 14, fg = '#1a1a1a') {
  x.fillStyle = fg; x.font = `bold ${fs}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(word, ox + tile / 2, cy);
}
const FOOD = { TOMATO: '#c8341f', CORN: '#e8c020', BEANS: '#7a4a2a', TUNA: '#d7a36e', SOUP: '#c87a2a', PEAS: '#4a9c3a', CHILI: '#a01f1a', STEW: '#8a5a2a' };

// ---- per-department product painters (one 128px tile each) ---------------
const PAINT = {
  // round produce — fills the whole tile so it wraps a sphere into a fruit/veg
  produce(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    const g = x.createLinearGradient(0, oy, 0, oy + t);
    g.addColorStop(0, lighten(base, 0.4)); g.addColorStop(0.5, base); g.addColorStop(1, darken(base, 0.35));
    x.fillStyle = g; x.fillRect(ox, oy, t, t);
    const hg = x.createRadialGradient(ox + t * 0.36, oy + t * 0.3, 2, ox + t * 0.36, oy + t * 0.3, t * 0.55);
    hg.addColorStop(0, 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hg; x.fillRect(ox, oy, t, t);
    for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; const s = 1 + r() * 2; x.fillRect(ox + r() * t, oy + r() * t, s, s); }
  },
  // a baked loaf with crust, scoring and seeds
  bread(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = '#0e0d0b'; x.fillRect(ox, oy, t, t);
    roundRect(x, ox + 8, oy + 22, t - 16, t - 40, 24);
    const g = x.createLinearGradient(0, oy + 22, 0, oy + t - 18);
    g.addColorStop(0, lighten(base, 0.32)); g.addColorStop(0.55, base); g.addColorStop(1, darken(base, 0.22));
    x.fillStyle = g; x.fill();
    x.save(); x.clip();
    x.strokeStyle = darken(base, 0.45); x.lineWidth = 3;
    for (let i = 0; i < 4; i++) { x.beginPath(); const lx = ox + 22 + i * 26; x.moveTo(lx, oy + 30); x.lineTo(lx - 14, oy + t - 26); x.stroke(); }
    for (let i = 0; i < 22; i++) { x.fillStyle = 'rgba(248,238,205,0.7)'; x.fillRect(ox + 12 + r() * (t - 24), oy + 28 + r() * (t - 56), 2, 2); }
    x.restore();
  },
  // milk/cheese carton: body, gable top, accent band, name
  carton(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = '#0d0e11'; x.fillRect(ox, oy, t, t);
    x.fillStyle = base; x.fillRect(ox + 22, oy + 18, t - 44, t - 30);
    x.fillStyle = darken(base, 0.18); x.beginPath();
    x.moveTo(ox + 22, oy + 18); x.lineTo(ox + t / 2, oy + 7); x.lineTo(ox + t - 22, oy + 18); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(ox + 22, oy + 18, 7, t - 30);
    x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(ox + t - 29, oy + 18, 7, t - 30);
    const accent = ['#2f6fc0', '#2f9c5a', '#c0392b', '#e0a020'][col % 4];
    x.fillStyle = accent; x.fillRect(ox + 22, oy + t * 0.5, t - 44, 16);
    nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.36, 14);
  },
  // tin can: metal body with a paper label and a little food picture
  can(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    const mg = x.createLinearGradient(ox, 0, ox + t, 0);
    mg.addColorStop(0, '#85888b'); mg.addColorStop(0.5, '#e8eaec'); mg.addColorStop(1, '#7c7f82');
    x.fillStyle = mg; x.fillRect(ox, oy, t, t);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(ox, oy, t, 10); x.fillRect(ox, oy + t - 10, t, 10);
    x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(ox, oy + 11, t, 2); x.fillRect(ox, oy + t - 13, t, 2);
    x.fillStyle = base; x.fillRect(ox, oy + 24, t, t - 48);
    x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(ox, oy + t - 28, t, 4);
    const food = FOOD[cat.words[col]] || base;
    x.fillStyle = '#fff'; x.fillRect(ox + t / 2 - 18, oy + t * 0.52 - 4, 36, 24);
    x.fillStyle = food; x.beginPath(); x.arc(ox + t / 2, oy + t * 0.52 + 8, 10, 0, 7); x.fill();
    nameLabel(x, ox, oy, t, cat.words[col], oy + 38, 13, '#fff');
  },
  sauce(x, ox, oy, t, col, cat, r) { bottle(x, ox, oy, t, col, cat, darken(cat.palette[col], 0.45)); },
  drink(x, ox, oy, t, col, cat, r) { bottle(x, ox, oy, t, col, cat, ['#c0202c', '#2f7a44', '#2d5f8a', '#e0a020'][col % 4]); },
  // boxed electronics: dark carton with a glowing device screen behind a window
  electro(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = base; x.fillRect(ox, oy, t, t);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(ox, oy, t, 8);
    x.fillStyle = 'rgba(0,0,0,0.32)'; x.fillRect(ox, oy + t - 10, t, 10);
    const sx0 = ox + 20, sy0 = oy + 22, sw = t - 40, sh = t * 0.42;
    x.fillStyle = '#080a0d'; x.fillRect(sx0, sy0, sw, sh);
    const sc = ['#2bd0c0', '#3a9cff', '#46e06a', '#d83a6a'][col % 4];
    const glow = x.createLinearGradient(0, sy0, 0, sy0 + sh);
    glow.addColorStop(0, sc); glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = 0.55; x.fillStyle = glow; x.fillRect(sx0 + 3, sy0 + 3, sw - 6, sh - 6); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(255,255,255,0.15)'; x.lineWidth = 1; x.strokeRect(sx0, sy0, sw, sh);
    x.fillStyle = 'rgba(255,255,255,0.92)'; x.fillRect(ox + 14, oy + t * 0.74, t - 28, 24);
    nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.74 + 12, 13);
  },
  // pharmacy box: clean, pale, a clinical cross + boxed name
  meds(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = base; x.fillRect(ox, oy, t, t);
    x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(ox, oy + t - 9, t, 9);
    const cc = ['#2aa84a', '#cc2b2b', '#2a6fcc'][col % 3];
    const cx2 = ox + t / 2, cy2 = oy + t * 0.38, arm = t * 0.16, thick = t * 0.06;
    x.fillStyle = cc;
    x.fillRect(cx2 - thick / 2, cy2 - arm, thick, arm * 2);
    x.fillRect(cx2 - arm, cy2 - thick / 2, arm * 2, thick);
    x.strokeStyle = cc; x.lineWidth = 1.5; x.strokeRect(ox + 12, oy + t * 0.66, t - 24, 26);
    nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.66 + 13, 12, '#23282c');
  },
  // pet supplies: a paw print on a kraft-coloured bag + name
  pet(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = base; x.fillRect(ox, oy, t, t);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(ox, oy, t, 8);
    x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(ox, oy + t - 12, t, 12);
    const cx2 = ox + t / 2, cy2 = oy + t * 0.36;
    x.fillStyle = darken(base, 0.42);
    x.beginPath(); x.arc(cx2, cy2 + 9, 13, 0, 7); x.fill();                 // pad
    for (let k = 0; k < 4; k++) { const a = -2.5 + k * 0.62; x.beginPath(); x.arc(cx2 + Math.cos(a) * 17, cy2 - 4 + Math.sin(a) * 7, 5, 0, 7); x.fill(); } // toes
    x.fillStyle = 'rgba(255,255,255,0.92)'; x.fillRect(ox + 12, oy + t * 0.7, t - 24, 26);
    nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.7 + 13, 12);
  },
  // bright toy box: primary colours, a simple shape in a window, playful name
  toys(x, ox, oy, t, col, cat, r) {
    const base = cat.palette[col];
    x.fillStyle = base; x.fillRect(ox, oy, t, t);
    x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect(ox, oy, t, 8);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(ox, oy + t - 10, t, 10);
    x.fillStyle = '#fff'; x.fillRect(ox + 18, oy + 18, t - 36, t * 0.48);
    const ic = ['#e23b2c', '#2f8fd0', '#f2b01e', '#3aa03a'][col % 4];
    const cxp = ox + t / 2, cyp = oy + 18 + t * 0.24;
    x.fillStyle = ic;
    if (col % 3 === 0) { x.beginPath(); x.arc(cxp, cyp, 19, 0, 7); x.fill(); }
    else if (col % 3 === 1) { x.beginPath(); x.moveTo(cxp, cyp - 21); x.lineTo(cxp + 21, cyp + 16); x.lineTo(cxp - 21, cyp + 16); x.closePath(); x.fill(); }
    else { x.fillRect(cxp - 18, cyp - 18, 18, 18); x.fillStyle = ['#f2b01e', '#3aa03a'][col % 2]; x.fillRect(cxp, cyp, 18, 18); }
    nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.8, 14, '#fff');
  },
};
// shared bottle look (sauce + drink): glassy liquid body, cap, label
function bottle(x, ox, oy, t, col, cat, capCol) {
  const base = cat.palette[col];
  const g = x.createLinearGradient(ox, 0, ox + t, 0);
  g.addColorStop(0, darken(base, 0.35)); g.addColorStop(0.4, base);
  g.addColorStop(0.5, lighten(base, 0.45)); g.addColorStop(0.6, base); g.addColorStop(1, darken(base, 0.4));
  x.fillStyle = g; x.fillRect(ox, oy, t, t);
  x.fillStyle = capCol; x.fillRect(ox, oy, t, 16);
  x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(ox, oy + 16, t, 3);
  x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(ox, oy + t * 0.4, t, t * 0.3);
  nameLabel(x, ox, oy, t, cat.words[col], oy + t * 0.55, 14);
}

export function productAtlas() {
  const tile = 128, W = ATLAS_COLS * tile, H = ATLAS_ROWS * tile;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  for (let row = 0; row < ATLAS_ROWS; row++) {
    const cat = CATEGORIES[row];
    for (let col = 0; col < ATLAS_COLS; col++) {
      const ox = col * tile, oy = row * tile;
      const r = rng(row * 131 + col * 17 + 1);
      PAINT[cat.kind](x, ox, oy, tile, col, cat, r);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 16;

  // overlay real product photos on top of the procedural fallback (async).
  // produce stays procedural — a front photo can't wrap a sphere cleanly.
  for (let row = 0; row < ATLAS_ROWS; row++) {
    const cat = CATEGORIES[row];
    if (!cat.photos) continue;                 // produce / electro / toys stay procedural
    const folder = cat.photos;
    for (let col = 0; col < ATLAS_COLS; col++) {
      const img = new Image();
      const ox = col * tile, oy = row * tile;
      img.onload = () => {
        const s = Math.max(tile / img.width, tile / img.height);
        const w = img.width * s, h = img.height * s;
        x.save(); x.beginPath(); x.rect(ox, oy, tile, tile); x.clip();
        x.drawImage(img, ox + (tile - w) / 2, oy + (tile - h) / 2, w, h);
        x.restore();
        t.needsUpdate = true;
      };
      img.onerror = () => {}; // keep procedural tile if a photo is missing
      img.src = `${BASE}tex/products/${folder}/${col}.jpg`;
    }
  }
  return t;
}

// shelf-edge price rail ($ prices, repeated along the shelf front)
export function priceRailTexture() {
  const cells = 8, cw = 96, h = 40, W = cells * cw;
  const c = document.createElement('canvas'); c.width = W; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, W, h);
  const r = rng(5);
  const dollars = [0, 1, 2, 3, 4, 5, 6, 8];
  for (let i = 0; i < cells; i++) {
    const ox = i * cw;
    x.strokeStyle = '#c9c9c2'; x.lineWidth = 2; x.strokeRect(ox + 1, 1, cw - 2, h - 2);
    const cents = ['.49', '.99', '.29', '.79', '.99', '.19'][(r() * 6) | 0];
    const price = '$' + (dollars[i] + 1 + ((r() * 4) | 0)) + cents;
    x.fillStyle = '#b00000'; x.font = 'bold 20px Arial'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(price, ox + 8, h / 2 - 3);
    // tiny barcode + sku line
    let bx = ox + 8;
    while (bx < ox + cw - 30) { const w = 1 + ((r() * 2) | 0); x.fillStyle = '#222'; x.fillRect(bx, h - 10, w, 7); bx += w + 1; }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// night view beyond the storefront glass: empty parking lot, lamps, far skyline.
// one wide panorama -> each window panel samples a horizontal slice for continuity.
export function nightViewTexture() {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const horizon = H * 0.52;
  // sky: deep navy fading to a sodium-orange haze at the horizon
  const sky = x.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#05070e'); sky.addColorStop(0.7, '#0a0e18'); sky.addColorStop(1, '#1c1a1e');
  x.fillStyle = sky; x.fillRect(0, 0, W, horizon);
  // ground: wet, near-black asphalt with a faint gradient
  const gnd = x.createLinearGradient(0, horizon, 0, H);
  gnd.addColorStop(0, '#12100f'); gnd.addColorStop(1, '#050607');
  x.fillStyle = gnd; x.fillRect(0, horizon, W, H - horizon);

  const r = rng(7);
  // distant building silhouettes along the horizon, a few lit windows each
  let bx = 0;
  while (bx < W) {
    const bw = 40 + r() * 90, bh = 18 + r() * 46;
    x.fillStyle = '#070910'; x.fillRect(bx, horizon - bh, bw, bh);
    for (let wy = horizon - bh + 4; wy < horizon - 3; wy += 7) {
      for (let wx = bx + 4; wx < bx + bw - 3; wx += 8) {
        if (r() < 0.22) { x.fillStyle = r() < 0.5 ? 'rgba(255,210,140,0.55)' : 'rgba(180,200,230,0.4)'; x.fillRect(wx, wy, 3, 4); }
      }
    }
    bx += bw + r() * 30;
  }

  // parking-lot lamp poles with warm glow + wet reflection streak on the ground
  for (let i = 0; i < 7; i++) {
    const lx = 60 + i * 140 + (r() - 0.5) * 40;
    const ly = horizon - 30 - r() * 16;
    // pole
    x.strokeStyle = '#0c0d10'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, horizon + 4); x.stroke();
    // glow halo
    const glow = x.createRadialGradient(lx, ly, 1, lx, ly, 44);
    glow.addColorStop(0, 'rgba(255,224,170,0.95)'); glow.addColorStop(0.25, 'rgba(255,200,120,0.5)'); glow.addColorStop(1, 'rgba(255,190,110,0)');
    x.fillStyle = glow; x.fillRect(lx - 50, ly - 50, 100, 100);
    x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(lx, ly, 3, 0, 7); x.fill();
    // reflection on wet asphalt
    const refl = x.createLinearGradient(0, horizon, 0, H);
    refl.addColorStop(0, 'rgba(255,200,130,0.35)'); refl.addColorStop(1, 'rgba(255,200,130,0)');
    x.fillStyle = refl; x.fillRect(lx - 5, horizon, 10, H - horizon);
  }
  // faint horizon haze band
  x.fillStyle = 'rgba(120,110,90,0.10)'; x.fillRect(0, horizon - 6, W, 12);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// frozen-aisle interior: a grid of real frozen-food photos behind the glass,
// cold-tinted. photos load async on top of a dark interior fallback.
export function frozenTexture() {
  const W = 1024, H = 768, cols = 4, rows = 3;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#13212a'; x.fillRect(0, 0, W, H);            // dark freezer interior
  const cw = W / cols, ch = H / rows;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  for (let i = 0; i < cols * rows; i++) {
    const cx = (i % cols) * cw, cy = ((i / cols) | 0) * ch;
    const img = new Image();
    img.onload = () => {
      const s = Math.max(cw / img.width, ch / img.height), w = img.width * s, h = img.height * s;
      x.save(); x.beginPath(); x.rect(cx + 2, cy + 2, cw - 4, ch - 4); x.clip();
      x.drawImage(img, cx + (cw - w) / 2, cy + (ch - h) / 2, w, h);
      x.fillStyle = 'rgba(120,185,215,0.18)'; x.fillRect(cx, cy, cw, ch); // cold cast
      x.restore();
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(cx, cy + ch - 7, cw, 7); // shelf lip shadow
      t.needsUpdate = true;
    };
    img.onerror = () => {};
    img.src = `${BASE}tex/products/frozen/${i % 10}.jpg`;
  }
  return t;
}

// ---- pachinko machine fronts: a flashy atlas, one tile per design ---------
export const PACH_COLS = 4, PACH_ROWS = 2;
export function pachinkoAtlas() {
  // tall tiles (1:3) so they map onto the tall machine fronts without stretching
  const tw = 128, th = 384, W = PACH_COLS * tw, H = PACH_ROWS * th;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const titles = ['FEVER', 'DREAM', 'GOGO', 'UMI', 'RUSH', '777', 'HANABI', 'NEO'];
  const hues = ['#e23b6a', '#2f7fd0', '#e0a020', '#39a86a', '#9b3fd0', '#d0402a', '#1fa0c0', '#d83a9a'];
  for (let r = 0; r < PACH_ROWS; r++) for (let cc = 0; cc < PACH_COLS; cc++) {
    const idx = r * PACH_COLS + cc, ox = cc * tw, oy = r * th, rnd = rng(idx * 41 + 7);
    const base = hues[idx % hues.length];
    // cabinet body
    x.fillStyle = darken(base, 0.55); x.fillRect(ox, oy, tw, th);
    // --- marquee header ---
    x.fillStyle = darken(base, 0.2); x.fillRect(ox + 4, oy + 4, tw - 8, 46);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#fff'; x.shadowBlur = 8; x.fillStyle = '#fff'; x.font = 'bold 24px sans-serif';
    x.fillText(titles[idx % titles.length], ox + tw / 2, oy + 27); x.shadowBlur = 0;
    // --- playfield (bright glass area) ---
    const py = oy + 56, ph = 250;
    x.fillStyle = lighten(base, 0.12); x.fillRect(ox + 6, py, tw - 12, ph);
    // side lamp columns
    for (let s = 0; s < 2; s++) {
      const lx = ox + (s ? tw - 13 : 13);
      for (let ly = py + 12; ly < py + ph - 12; ly += 16) {
        x.fillStyle = ['#fff7a0', '#ff5a7a', '#7affc0', '#a0d0ff'][(rnd() * 4) | 0];
        x.beginPath(); x.arc(lx, ly, 4, 0, 7); x.fill();
      }
    }
    // central LCD with colourful TV static (a live screen)
    const sx0 = ox + 26, sy0 = py + 30, sw = tw - 52, sh = 118;
    x.fillStyle = '#06080e'; x.fillRect(sx0, sy0, sw, sh);
    for (let yy = sy0; yy < sy0 + sh; yy += 5) for (let xx = sx0; xx < sx0 + sw; xx += 5) {
      if (rnd() < 0.12) x.fillStyle = ['#ff4060', '#40c0ff', '#ffe040', '#40ff80'][(rnd() * 4) | 0];
      else { const v = (rnd() * 255) | 0; x.fillStyle = `rgb(${v},${v},${v})`; }
      x.fillRect(xx, yy, 5, 5);
    }
    x.strokeStyle = darken(base, 0.3); x.lineWidth = 3; x.strokeRect(sx0, sy0, sw, sh);
    // brass pin field below the LCD
    x.fillStyle = 'rgba(228,231,238,0.85)';
    for (let i = 0; i < 90; i++) x.fillRect(ox + 16 + rnd() * (tw - 32), sy0 + sh + 8 + rnd() * (py + ph - (sy0 + sh) - 12), 2, 2);
    // --- lower deck: tray slot + chrome handle (right) + launch buttons (left) ---
    const dy = oy + 312;
    x.fillStyle = darken(base, 0.45); x.fillRect(ox + 4, dy, tw - 8, th - (dy - oy) - 6);
    x.fillStyle = '#020203'; x.fillRect(ox + tw * 0.14, dy + 8, tw * 0.72, 16);
    x.fillStyle = '#c9ccd0'; x.beginPath(); x.arc(ox + tw * 0.8, dy + 48, 13, 0, 7); x.fill();
    x.fillStyle = '#7a7d82'; x.beginPath(); x.arc(ox + tw * 0.8, dy + 48, 6, 0, 7); x.fill();
    x.fillStyle = '#e23b3b'; x.beginPath(); x.arc(ox + tw * 0.22, dy + 48, 7, 0, 7); x.fill();
    x.fillStyle = '#3ba0e2'; x.beginPath(); x.arc(ox + tw * 0.38, dy + 48, 7, 0, 7); x.fill();
    x.fillStyle = '#3ada6a'; x.beginPath(); x.arc(ox + tw * 0.54, dy + 48, 7, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 16;

  // real picture on each LCD screen (async; the static stays as fallback)
  for (let r = 0; r < PACH_ROWS; r++) for (let cc = 0; cc < PACH_COLS; cc++) {
    const idx = r * PACH_COLS + cc, ox = cc * tw, oy = r * th;
    const sx0 = ox + 26, sy0 = oy + 86, sw = tw - 52, sh = 118;
    const img = new Image();
    img.onload = () => {
      const sc = Math.max(sw / img.width, sh / img.height), w = img.width * sc, h = img.height * sc;
      x.save(); x.beginPath(); x.rect(sx0, sy0, sw, sh); x.clip();
      x.drawImage(img, sx0 + (sw - w) / 2, sy0 + (sh - h) / 2, w, h);
      x.restore();
      x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 3; x.strokeRect(sx0, sy0, sw, sh);
      t.needsUpdate = true;
    };
    img.onerror = () => {};
    img.src = `${BASE}tex/screens/${idx}.png`;
  }
  return t;
}

// neon arcade marquee (latin + kana; kana falls back to tofu if no CJK font)
export function arcadeSignTexture(top = 'ARCADE', sub = 'ゲームセンター', hue = '#00e5ff', hue2 = '#ff2bd1') {
  const w = 512, h = 170, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#08080f'; x.fillRect(0, 0, w, h);
  x.lineWidth = 5; x.strokeStyle = hue; x.shadowColor = hue; x.shadowBlur = 16;
  x.strokeRect(8, 8, w - 16, h - 16);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowBlur = 24; x.fillStyle = '#eaffff'; x.font = 'bold 74px sans-serif';
  x.fillText(top, w / 2, 60);
  x.shadowColor = hue2; x.fillStyle = '#ffe7fb'; x.font = 'bold 46px sans-serif';
  x.fillText(sub, w / 2, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

// a long, faceless dark figure on transparent bg (billboarded in-world)
export function silhouetteTexture() {
  const w = 128, h = 360, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#040406'; x.shadowColor = '#040406'; x.shadowBlur = 9; // soft edge
  x.beginPath(); x.ellipse(w / 2, 50, 21, 29, 0, 0, 7); x.fill();        // head
  x.fillRect(w / 2 - 7, 74, 14, 16);                                      // neck
  x.beginPath();                                                          // long tapering body
  x.moveTo(w * 0.27, 94); x.quadraticCurveTo(w * 0.5, 84, w * 0.73, 94);
  x.lineTo(w * 0.59, h - 4); x.lineTo(w * 0.41, h - 4); x.closePath(); x.fill();
  x.fillRect(w * 0.23, 100, 11, 150); x.fillRect(w * 0.66, 100, 11, 150); // thin arms
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// wet-floor caution sign face
export function cautionTexture() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#e8b400'; x.fillRect(0, 0, n, n);
  x.fillStyle = '#1a1a1a'; x.font = 'bold 60px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('!', n / 2, n / 2);
  x.lineWidth = 8; x.strokeStyle = '#1a1a1a'; x.strokeRect(6, 6, n - 12, n - 12);
  return canvasTex(c);
}
