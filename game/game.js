// 시험 맵: 남주 조작(이동, 점프, 2단 점프, 대시, 칼 3타, 공중 베기, 무기 교체, 마력탄)과 구울을 돌려보는 용도.
// 장소 설정은 아직 없음. 화면은 480×270 픽셀로 그린 뒤 정수배로 키운다.
'use strict';

const W = 320, H = 180, TILE = 16;   // 캐릭터가 크게 보이게 화면을 당김
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const SP = window.SPRITES;
const ART = '../art/characters/';

// ───────── 화면 크기
let SCALE = 2;
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;   // 휴대폰·태블릿
if (TOUCH) document.body.classList.add('touch');
function resize() {
  const fit = Math.min(innerWidth / W, (innerHeight - (TOUCH ? 0 : 40)) / H);
  SCALE = fit >= 2 || !TOUCH ? Math.max(1, Math.floor(fit)) : fit;   // 작은 화면에서는 꽉 채움
  cv.width = W; cv.height = H;
  cv.style.width = W * SCALE + 'px'; cv.style.height = H * SCALE + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();

// ───────── 입력
const keys = {}, pressed = {};
const KEYMAP = { KeyA: 'left', KeyD: 'right', KeyS: 'down', KeyW: 'jump', Space: 'dash',
  KeyF: 'skill', KeyQ: 'swap', KeyR: 'restart', ShiftLeft: 'walk', ShiftRight: 'walk' };
addEventListener('keydown', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
// 마우스: 좌클릭 평타, 우클릭 스킬
const MOUSE = { 0: 'attack', 2: 'skill' };
cv.addEventListener('mousedown', e => { const k = MOUSE[e.button]; if (!k || TOUCH) return; e.preventDefault(); if (!keys[k]) pressed[k] = true; keys[k] = true; });
addEventListener('mouseup', e => { const k = MOUSE[e.button]; if (k) keys[k] = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ───────── 랜덤 (매번 같은 맵이 나오게)
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = (h ^ (h >>> 13)) * 1274126177 >>> 0; return (h ^ (h >>> 16)) / 4294967296; };

// ───────── 스프라이트
const IMG = {};
for (const name in SP) { const im = new Image(); im.src = ART + SP[name].sheet; IMG[name] = im; }
const FEET_X = 30, FEET_Y = 62;
const WHITE = {};
function whiteSheet(name) {   // 시트를 통째로 하얗게 (맞은 순간 번쩍)
  if (WHITE[name]) return WHITE[name];
  const im = IMG[name], c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return WHITE[name] = c;
}   // 64×64 프레임 안에서 발 위치

class Anim {
  constructor(sheet) { this.sheet = sheet; this.name = null; }
  play(name, loop = true, force = false) {
    if (this.name === name && !force) return;
    this.name = name; this.loop = loop; this.frame = 0; this.t = 0; this.done = false; this.changed = true;
  }
  update(dt) {
    const ms = SP[this.sheet].anims[this.name].ms;
    this.changed = false;
    this.t += dt * 1000;
    while (!this.done && this.t >= ms[this.frame]) {
      this.t -= ms[this.frame]; this.frame++; this.changed = true;
      if (this.frame >= ms.length) { if (this.loop) this.frame = 0; else { this.frame = ms.length - 1; this.done = true; } }
    }
  }
  draw(x, y, flip, alpha = 1, white = false) {
    const a = SP[this.sheet].anims[this.name], f = SP[this.sheet].frame;
    const img = white ? whiteSheet(this.sheet) : IMG[this.sheet];
    ctx.save(); ctx.globalAlpha = alpha;
    const px = Math.round(x), py = Math.round(y);
    if (flip) { ctx.translate(px, 0); ctx.scale(-1, 1); ctx.drawImage(img, this.frame * f, a.row * f, f, f, -(f - FEET_X), py - FEET_Y, f, f); }
    else ctx.drawImage(img, this.frame * f, a.row * f, f, f, px - FEET_X, py - FEET_Y, f, f);
    ctx.restore();
  }
}

// ───────── 맵
// 줄 수 17 (272px). 바닥 높이는 "땅 윗면이 몇 번째 줄인가"로 적는다.
const ROWS = 17, COLS = 190;
const grid = [];   // 0 빈칸, 1 땅, 2 발판(아래서 통과), 3 무너진 돌벽
for (let y = 0; y < ROWS; y++) grid.push(new Array(COLS).fill(0));
function ground(x0, x1, top) { for (let x = x0; x < x1; x++) for (let y = top; y < ROWS; y++) grid[y][x] = 1; }
function ledge(x0, x1, row) { for (let x = x0; x < x1; x++) grid[row][x] = 2; }
function block(x0, x1, y0, y1) { for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) grid[y][x] = 3; }

ground(0, 30, 13);
ground(30, 38, 12);
ground(38, 52, 13);
ledge(42, 47, 9);
ground(52, 58, 11);
ground(58, 80, 14);            // 움푹 꺼진 곳
ledge(62, 66, 11); ledge(70, 74, 10);
ground(80, 96, 13);
block(88, 92, 9, 13);          // 무너진 벽 (2단 점프로 넘음)
ground(96, 120, 13);
ledge(100, 105, 9); ledge(108, 113, 6);
ground(120, 126, 11);
ground(126, 160, 13);
ledge(134, 139, 10); ledge(146, 151, 10);
ground(160, 190, 12);

const LEFT_END = 2 * TILE, RIGHT_END = 186 * TILE;
const GOAL_X = 181 * TILE;   // 도착 지점 (빛기둥)   // 스토리 진행 범위: 이 밖은 안개로 막힘

const solid = (tx, ty) => tx < 0 || tx >= COLS ? true : ty < 0 ? false : ty >= ROWS ? true : grid[ty][tx] === 1 || grid[ty][tx] === 3;
const plat = (tx, ty) => tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS && grid[ty][tx] === 2;

// 장식: 무덤, 죽은 나무, 부서진 기둥, 울타리 (위치는 땅 높이에 맞춤)
function groundTop(tx) { for (let y = 0; y < ROWS; y++) if (grid[y][tx]) return y * TILE; return ROWS * TILE; }
const DECOR = [];
[[6, 'grave'], [9, 'grave2'], [14, 'tree'], [24, 'grave'], [27, 'fence'], [34, 'column'], [45, 'tree2'], [55, 'grave2'],
 [61, 'grave'], [67, 'column_broken'], [76, 'tree'], [84, 'grave'], [86, 'grave2'], [99, 'column'], [104, 'fence'],
 [116, 'tree2'], [123, 'grave'], [130, 'column_broken'], [141, 'tree'], [144, 'grave'], [153, 'grave2'], [157, 'fence'],
 [165, 'column'], [172, 'tree2'], [178, 'grave']]
  .forEach(([tx, kind]) => DECOR.push({ x: tx * TILE + 8, y: groundTop(tx), kind }));

// ───────── 타일 그림 (픽셀 단위로 만들어 둠)
function pixelCanvas(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), id = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = fn(x, y); if (!col) continue;
    const i = (y * w + x) * 4; id.data[i] = col[0]; id.data[i + 1] = col[1]; id.data[i + 2] = col[2]; id.data[i + 3] = col[3] ?? 255;
  }
  g.putImageData(id, 0, 0); return c;
}
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAL = {
  moss: hex('#34402c'), mossD: hex('#252e21'), mossL: hex('#4d5a3a'), grass: hex('#6a6c48'),
  stone: hex('#2a2430'), stoneL: hex('#3a3242'), stoneD: hex('#1c1820'), stoneH: hex('#4a4054'), gap: hex('#141018'),
  earth: hex('#29232f'), earthL: hex('#332b39'), root: hex('#2e2422'), slab: hex('#4a4352'), slabL: hex('#6a6276'), slabD: hex('#2c2733'),
};
// 돌 벽돌 무늬: 줄마다 어긋나게
function stoneAt(wx, wy) {
  const row = Math.floor(wy / 6), off = (row % 2) * 5, bx = Math.floor((wx + off) / 10);
  const lx = (wx + off) % 10, ly = wy % 6;
  if (lx === 0 || ly === 0) return PAL.gap;
  const v = hash(bx, row);
  if (ly === 1 && lx < 8) return v > 0.5 ? PAL.stoneH : PAL.stoneL;
  if (hash(wx, wy) > 0.93) return PAL.stoneD;
  return v > 0.7 ? PAL.stoneL : v < 0.2 ? PAL.stoneD : PAL.stone;
}
function earthAt(wx, wy) {   // 흙 속에 박힌 돌, 뿌리
  const cx = Math.floor(wx / 7), cy = Math.floor(wy / 6), h = hash(cx + 91, cy + 17);
  if (h > 0.78) {
    const ox = cx * 7 + 3.5, oy = cy * 6 + 3, dx = (wx - ox) / (2.2 + h * 2), dy = (wy - oy) / 2.2, d = dx * dx + dy * dy;
    if (d < 0.55) return dy < -0.2 ? PAL.stoneH : PAL.stoneL;
    if (d < 1) return PAL.gap;
  }
  const r = hash(wx, wy);
  if (hash(Math.floor(wx / 3), wy) > 0.97) return PAL.root;
  return r > 0.9 ? PAL.earthL : r < 0.08 ? PAL.gap : PAL.earth;
}
const tileCache = {};
function tileImg(tx, ty) {
  const top = !solid(tx, ty - 1) && !plat(tx, ty - 1);
  const brick = grid[ty][tx] === 3;
  const key = (brick ? 'w' : top ? 't' : 'b') + (hash(tx, 7) * 4 | 0) + '_' + (tx % 4) + (ty % 4);
  if (tileCache[key]) return tileCache[key];
  return tileCache[key] = pixelCanvas(TILE, TILE, (x, y) => {
    const wx = (tx % 4) * TILE + x, wy = (ty % 4) * TILE + y;
    if (brick) return stoneAt(wx, wy);
    if (top) {
      const h = hash(wx + (key.charCodeAt(1)), 3);
      const depth = 3 + (h * 3 | 0);
      if (y === 0) return h > 0.55 ? PAL.grass : null;       // 마른 풀 끝
      if (y === 1) return h > 0.3 ? PAL.mossL : PAL.moss;
      if (y < depth) return PAL.moss;
      if (y === depth) return PAL.mossD;
    }
    return earthAt(wx, wy);
  });
}
const slabImg = pixelCanvas(TILE, 6, (x, y) => {
  if (y === 0) return x % 7 === 3 ? PAL.slab : PAL.slabL;
  if (y === 5) return (x + 1) % 5 === 0 ? null : PAL.slabD;
  if (x % 8 === 0) return PAL.slabD;
  return hash(x, y) > 0.85 ? PAL.slabD : PAL.slab;
});

// ───────── 장식 그림 (글자 = 픽셀)
const DPAL = { o: '#120f16', d: '#2a2531', s: '#3e3747', S: '#544b5e', h: '#6d6378', m: '#34402c', M: '#4d5a3a',
  w: '#211b1c', W: '#33292a', i: '#1d1a22', I: '#3a3540' };
function art(rows) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  return pixelCanvas(w, h, (x, y) => { const ch = rows[y][x]; return ch && ch !== '.' ? hex(DPAL[ch]) : null; });
}
const DECOR_IMG = {
  grave: art([
    '...oooo...', '..oSSSho..', '.oSShSSho.', '.oSSSSSso.', '.oSoSSoSo.', '.oSSooSso.', '.oSSoSSso.', '.oSSSSSso.',
    '.oSSSsSso.', '.osSSSSso.', '.osSSsSdo.', '.osSSSSdo.', '.osssSsdo.', 'oMmssssdmo', 'mmMmmmmMmm']),
  grave2: art([
    '....oo....', '...oSho...', '.ooSSSoo..', '.oSSSSSho.', '.ooSSSSoo.', '...oSso...', '...oSso...', '...oSdo...',
    '...osdo...', '..moSdom..', '.mMmmmMmm.']),
  column: art([
    '.oooooooo.', 'oShhhhhhSo', 'oddddddddo', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oShhSsdo.', '.oSShSsdo.',
    '.oSShSsdo.', '.oSSoSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oShhSsdo.', '.oSShSsdo.',
    '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSSoSsdo.', '.oSShSsdo.', '.oSShSsdo.',
    '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', 'oddddddddo', 'oShhhhhhSo', 'oooooooooo']),
  column_broken: art([
    '....o.....', '..oSo.o...', '.oSShoSo..', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oShhSsdo.', '.oSShSsdo.',
    '.oSSoSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', '.oSShSsdo.', 'oddddddddo', 'oShhhhhhSo', 'oooooooooo']),
  fence: art([
    'o...o...o...o...o', 'Io..Io..Io..Io..Io', 'Io..Io..Io..Io..Io', 'IoooIoooIoooIoooIo', 'IiiiIiiiIiiiIiiiIi',
    'Io..Io..Io..Io..Io', 'Io..Io..Io..Io..Io', 'IoooIoooIoooIoooIo', 'IiiiIiiiIiiiIiiiIi', 'Io..Io..Io..Io..Io',
    'Io..Io..Io..Io..Io', 'Io..Io..Io..Io..Io']),
};
// 죽은 나무: 가지를 재귀로 뻗음
function deadTree(seed, h) {
  const r = rng(seed), px = new Map();
  function branch(x, y, ang, len, th) {
    for (let i = 0; i < len; i++) {
      x += Math.cos(ang); y += Math.sin(ang); ang += (r() - 0.5) * 0.25;
      for (let t = 0; t < th; t++) px.set(Math.round(x + t) + ',' + Math.round(y), t === th - 1 && th > 1 ? 'W' : 'w');
      if (th > 1 && i > 4 && r() < 0.12) branch(x, y, ang + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5), len * 0.55, Math.max(1, th - 1));
    }
    if (len > 6) { branch(x, y, ang - 0.5, len * 0.45, Math.max(1, th - 1)); branch(x, y, ang + 0.5, len * 0.4, 1); }
  }
  branch(20, h - 1, -Math.PI / 2, h * 0.55, 3);
  const c = pixelCanvas(44, h, (x, y) => { const k = px.get(x + ',' + y); return k ? hex(DPAL[k]) : null; });
  return c;
}
DECOR_IMG.tree = deadTree(11, 70);
DECOR_IMG.tree2 = deadTree(29, 58);

// ───────── 배경 (멀수록 천천히 움직임)
function silhouette(w, h, seed, base, amp, col, spikes) {
  const r = rng(seed), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = col;
  let y = base;
  for (let x = 0; x < w; x++) {
    y += (r() - 0.5) * amp; y = Math.max(h * 0.2, Math.min(h - 4, y));
    if (y > base + 30) y -= 1; if (y < base - 30) y += 1;
    g.fillRect(x, Math.round(y), 1, h);
  }
  if (spikes) for (let i = 0; i < spikes; i++) {   // 먼 숲의 뾰족한 나무 끝
    const x = r() * w | 0, hh = 10 + r() * 26 | 0, top = base - 4 - hh * 0.3;
    for (let k = 0; k < hh; k++) g.fillRect(x - (k / 5 | 0), top + k, 1 + 2 * (k / 5 | 0), 1);
  }
  return c;
}
const BG = [
  { img: silhouette(960, H + 60, 3, H * 0.55, 3.2, '#1a1726', 0), f: 0.08, y: 0 },
  { img: silhouette(960, H + 60, 8, H * 0.68, 2.4, '#15121e', 60), f: 0.2, y: 0 },
  { img: silhouette(960, H + 60, 21, H * 0.8, 1.6, '#100e17', 120), f: 0.38, y: 0 },
];
// 먼 곳의 부서진 탑
const TOWER = art([
  '....o.......', '...oo..o....', '..ooo.oo....', '..ooooooo...', '..ooooooo...', '..ooiooio...', '..ooooooo...',
  '..ooooooo...', '..oooiooo...', '..ooooooo...', '..ooooooo...', '.ooooooooo..', '.ooooooooo..', '.oooioiooo..',
  '.ooooooooo..', '.ooooooooo..', '.ooooooooo..', '.ooooooooo..', '.ooooooooo..', '.ooooooooo..', 'ooooooooooo.',
  'ooooooooooo.', 'ooooooooooo.', 'ooooooooooo.', 'ooooooooooo.', 'ooooooooooo.', 'ooooooooooo.', 'ooooooooooo.']);

const ASH = Array.from({ length: 70 }, (_, i) => ({ x: hash(i, 1) * W, y: hash(i, 2) * H, s: 6 + hash(i, 3) * 10, d: hash(i, 4) }));

// ───────── 이펙트
const fx = [];
function spark(x, y, n, col, spd = 80, life = 0.25) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random());
    fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, col }); }
}
function dust(x, y, dir, n = 6) {
  for (let i = 0; i < n; i++) fx.push({ x: x + (Math.random() - 0.5) * 8, y, vx: -dir * (20 + Math.random() * 40), vy: -10 - Math.random() * 20,
    life: 0.35, max: 0.35, col: '#6b6474', g: 40 });
}
let shake = 0, hitstop = 0;
// 맞은 자리: 십자 섬광 + 베인 줄
function impact(x, y, dir, power, col) {
  fx.push({ flash: true, x, y, dir, power, col, life: 0.12, max: 0.12 });
  spark(x, y, Math.round(8 * power), col, 160 * power, 0.2);
}
// 구울 몸에서 튀는 저주 빛 조각
function ichor(x, y, dir, n, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + dir * (0.3 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.6, v = (70 + Math.random() * 140) * power;
    fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, life: 0.45 + Math.random() * 0.3, max: 0.7,
      col: Math.random() < 0.35 ? '#d89cff' : Math.random() < 0.6 ? '#9a50d8' : '#3a2a44', sz: Math.random() < 0.5 ? 2 : 1 });
  }
}

// ───────── 몸 충돌 (발 기준 x,y / 폭 w / 높이 h)
function moveBody(b, dt) {
  b.x += b.vx * dt;
  const half = b.w / 2;
  // 가로
  const ty0 = Math.floor((b.y - b.h) / TILE), ty1 = Math.floor((b.y - 1) / TILE);
  if (b.vx > 0) { const tx = Math.floor((b.x + half) / TILE); for (let ty = ty0; ty <= ty1; ty++) if (solid(tx, ty)) { b.x = tx * TILE - half - 0.01; b.vx = 0; b.hitWall = true; break; } }
  else if (b.vx < 0) { const tx = Math.floor((b.x - half) / TILE); for (let ty = ty0; ty <= ty1; ty++) if (solid(tx, ty)) { b.x = (tx + 1) * TILE + half + 0.01; b.vx = 0; b.hitWall = true; break; } }
  b.x = Math.max(LEFT_END + half, Math.min(RIGHT_END - half, b.x));
  // 세로
  const prevY = b.y;
  b.y += b.vy * dt;
  b.onGround = false;
  const tx0 = Math.floor((b.x - half + 0.5) / TILE), tx1 = Math.floor((b.x + half - 0.5) / TILE);
  if (b.vy >= 0) {
    const ty = Math.floor(b.y / TILE);
    for (let tx = tx0; tx <= tx1; tx++) {
      const top = ty * TILE;
      if (solid(tx, ty) || (plat(tx, ty) && !b.dropping && prevY <= top + 0.5)) { b.y = top; b.vy = 0; b.onGround = true; break; }
    }
  } else {
    const ty = Math.floor((b.y - b.h) / TILE);
    for (let tx = tx0; tx <= tx1; tx++) if (solid(tx, ty)) { b.y = (ty + 1) * TILE + b.h; b.vy = 0; break; }
  }
}
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const bodyBox = b => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.h, y1: b.y });

// ───────── 남주
const G = 900, RUN = 112, WALK = 46, JUMP = 300, DJUMP = 275, DASH = 270;
const P = { x: 6 * TILE, y: 13 * TILE, vx: 0, vy: 0, w: 10, h: 26, face: 1, onGround: false,
  hp: 5, maxHp: 5, weapon: 'sword', state: 'move', anim: new Anim('hero'),
  coyote: 0, djUsed: false, airDashUsed: false, dashCD: 0, boltCD: 0, slashCD: 0, inv: 0, combo: 0, queued: false, hits: new Set(),
  landT: 0, fallV: 0, deadT: 0, stateT: 0 };
const BOLT_CD = 1.2, SLASH_CD = 5;
const SWORD = { // 칼 판정: 몸 앞쪽 박스, 활성 프레임, 피해, 내딛는 속도
  attack1: { frames: [1, 2, 3], box: [0, -30, 36, -6], dmg: 1, lunge: 120 },   // 가로 베기: 앞으로 길게
  attack2: { frames: [1, 2, 3], box: [0, -26, 36, 2], dmg: 1, lunge: 120 },
  attack3: { frames: [1, 2, 3], box: [0, -38, 34, 2], dmg: 2, lunge: 160 },
  air_attack: { frames: [1, 2, 3], box: [0, -32, 36, -4], dmg: 1, lunge: 0 },
};
function setState(s, anim, loop = false) { P.state = s; P.stateT = 0; if (anim) P.anim.play(anim, loop, true); }
function startAttack(name) { setState(name === 'air_attack' ? 'airattack' : 'attack', name); P.atk = name; P.hits = new Set(); P.queued = false; }

const bolts = [];
function updatePlayer(dt) {
  const ax = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  P.dashCD -= dt; P.boltCD -= dt; P.slashCD -= dt; P.inv -= dt; P.stateT += dt; P.coyote -= dt; P.landT -= dt;
  if (pressed.down && P.onGround) P.dropT = 0.25;   // S: 발판 아래로
  P.dropT = (P.dropT || 0) - dt; P.dropping = P.dropT > 0;

  if (P.state === 'dead') {
    P.vx *= 0.9; P.vy += G * dt; moveBody(P, dt); P.anim.update(dt);
    P.deadT += dt; if (P.deadT > 2.2) respawn(); return;
  }

  const free = P.state === 'move';
  // 무기 교체 (쿨타임 없음)
  if (pressed.swap && (free || P.state === 'swap')) {
    P.weapon = P.weapon === 'sword' ? 'staff' : 'sword';
    spark(P.x + P.face * 6, P.y - 26, 10, '#9ccfff', 60, 0.3);
    if (P.onGround) setState('swap', P.weapon === 'staff' ? 'swap_to_staff' : 'swap_to_sword');
  }
  // 대시
  if (pressed.dash && P.dashCD <= 0 && (P.onGround || !P.airDashUsed) && ['move', 'attack', 'airattack', 'cast', 'swap'].includes(P.state)) {
    if (ax) P.face = ax;
    setState('dash', 'dash'); P.dashCD = 0.55; if (!P.onGround) P.airDashUsed = true;
    dust(P.x, P.y, P.face, 8);
  }
  // 평타 (좌클릭): 칼 한 번 베기 / 공중 베기. 스태프는 평타 없음
  // 연타하면 1타 ↔ 2타가 계속 이어짐
  if (pressed.attack && P.weapon === 'sword') {
    if (P.state === 'attack' && P.combo === 0 && P.anim.frame >= 1) P.queued = true;
    else if (free && P.onGround) { P.combo = 0; P.bidx = 0; startAttack('attack1'); }
    else if (free) startAttack('air_attack');
  }
  // 스킬 (F, 우클릭): 칼 3연베기 (한 번 누르면 3타 자동) / 스태프 마력탄
  if (pressed.skill && P.onGround && P.weapon === 'sword' && P.slashCD <= 0 && (free || P.state === 'attack' || P.state === 'swap')) {
    P.slashCD = SLASH_CD; P.combo = 1; startAttack('attack1');
  }
  if (pressed.skill && P.weapon === 'staff' && P.boltCD <= 0 && (free || P.state === 'swap')) {
    setState('cast', 'staff_bolt'); P.boltCD = BOLT_CD; P.boltFired = false;
  }
  // 점프
  if (pressed.jump && ['move', 'attack', 'cast', 'swap', 'airattack'].includes(P.state)) {
    if (P.onGround || P.coyote > 0) { P.vy = -JUMP; P.coyote = 0; setState('move'); P.anim.play('jump', false, true); dust(P.x, P.y, 0, 5); }
    else if (!P.djUsed && P.state !== 'airattack') { P.vy = -DJUMP; P.djUsed = true; setState('move'); P.anim.play('double_jump', false, true); P.dj = true; spark(P.x, P.y - 4, 6, '#c8c2d4', 50, 0.25); }
  }
  if (!keys.jump && P.vy < -110 && P.state === 'move') P.vy = -110;   // 짧게 누르면 낮게

  // 상태별 움직임
  let grav = true;
  switch (P.state) {
    case 'move': {
      const sp = keys.walk ? WALK : RUN;
      const target = ax * sp, acc = P.onGround ? 1400 : 900;
      P.vx += Math.max(-acc * dt, Math.min(acc * dt, target - P.vx));
      if (ax) P.face = ax;
      break;
    }
    case 'dash': {
      grav = false; P.vy = 0;
      P.vx = P.stateT < 0.19 ? P.face * DASH : P.vx * 0.8;
      if (P.stateT < 0.19 && Math.random() < 0.6) fx.push({ ghost: true, x: P.x, y: P.y, face: P.face, frame: P.anim.frame, life: 0.16, max: 0.16 });
      if (P.anim.done || P.stateT > 0.3) setState('move');
      break;
    }
    case 'attack': case 'airattack': {
      const s = SWORD[P.atk];
      if (P.state === 'attack') P.vx = P.anim.frame === 1 || P.anim.frame === 2 ? P.face * s.lunge : P.vx * 0.75;
      else { P.vx += Math.max(-900 * dt, Math.min(900 * dt, ax * RUN - P.vx)); }
      if (s.frames.includes(P.anim.frame)) swordHit(s);
      if (P.state === 'airattack' && P.onGround) { setState('move'); break; }
      const next = (P.combo >= 1 && P.combo < 3) || (P.combo === 0 && P.queued);
      if (P.anim.done || (next && P.anim.frame >= SP.hero.anims[P.atk].ms.length - 1)) {   // 마무리 자세는 건너뜀
        if (P.combo >= 1 && P.combo < 3) { P.combo++; if (ax) P.face = ax; startAttack('attack' + P.combo); }
        else if (P.combo === 0 && P.queued) { P.bidx ^= 1; if (ax) P.face = ax; startAttack(P.bidx ? 'attack2' : 'attack1'); }
        else setState('move');
      }
      break;
    }
    case 'cast': {
      P.vx *= P.onGround ? 0.7 : 0.95;
      if (!P.boltFired && P.anim.frame >= 1) {
        P.boltFired = true;
        bolts.push({ x: P.x + P.face * 22, y: P.y - 17, vx: P.face * 260, dist: 0, anim: new Anim('fx_bolt'), face: P.face, dead: false });
        bolts[bolts.length - 1].anim.play('fly');
      }
      if (P.anim.done) setState('move');
      break;
    }
    case 'swap': {
      P.vx *= 0.7;
      if (P.anim.frame >= 3 || (ax && P.stateT > 0.18)) setState('move');
      break;
    }
    case 'hurt': {
      P.vx *= 0.92;
      if (P.anim.done) setState('move');
      break;
    }
  }
  if (grav) P.vy = Math.min(P.vy + G * (P.vy > 0 ? 1.7 : 1) * dt, 480);   // 떨어질 때 더 빨리
  const wasGround = P.onGround, vyBefore = P.vy;
  moveBody(P, dt);
  if (P.onGround) {
    P.coyote = 0.08; P.djUsed = false; P.airDashUsed = false; P.dj = false;
    if (!wasGround && vyBefore > 200) { P.landT = 0.17; dust(P.x, P.y, 1, 4); dust(P.x, P.y, -1, 4); }
  }

  // 움직일 때 쓸 동작 고르기
  if (P.state === 'move') {
    if (P.onGround) {
      if (P.landT > 0 && !ax) P.anim.play('land', false);
      else if (Math.abs(P.vx) > 8 && ax) P.anim.play(keys.walk ? 'walk' : 'run');
      else P.anim.play('idle');
    } else if (P.dj && !(P.anim.name === 'double_jump' && P.anim.done)) P.anim.play('double_jump', false);
    else if (P.vy < -20 && !P.dj) P.anim.play('jump', false);
    else { P.dj = false; P.anim.play('fall'); }
  }
  P.anim.update(dt);
}

function swordHit(s) {
  const [x0, y0, x1, y1] = s.box;
  const box = P.face > 0 ? { x0: P.x + x0, x1: P.x + x1, y0: P.y + y0, y1: P.y + y1 }
                         : { x0: P.x - x1, x1: P.x - x0, y0: P.y + y0, y1: P.y + y1 };
  for (const g of ghouls) {
    if (g.dead || P.hits.has(g)) continue;
    if (overlap(box, bodyBox(g))) {
      const skill = P.combo >= 1, finisher = skill && P.atk === 'attack3';
      P.hits.add(g);
      hurtGhoul(g, s.dmg + (skill ? 1 : 0), P.face, finisher ? 300 : 210, finisher ? -210 : -40);   // 3연베기(스킬)는 한 대마다 +1
      hitstop = Math.max(hitstop, finisher ? 0.15 : 0.08); shake = Math.max(shake, finisher ? 9 : 4);
      impact(g.x - P.face * 3, g.y - 11, P.face, finisher ? 1.6 : 1, '#ffffff');
      if (P.state === 'airattack') P.vy = Math.min(P.vy, -60);   // 공중에서 맞히면 살짝 뜸
    }
  }
}

function hurtPlayer(dir) {
  if (P.inv > 0 || P.state === 'dead') return;
  P.hp--; P.inv = 1.1; shake = 5; hitstop = 0.08;
  spark(P.x, P.y - 16, 10, '#d89cff', 120, 0.25);
  P.vx = dir * 120; P.vy = -150; P.face = -dir;
  if (P.hp <= 0) { setState('dead', 'death'); P.deadT = 0; }
  else setState('hurt', 'hurt');
}
let reached = false, reachT = 0;
function respawn() {
  reached = false;
  Object.assign(P, { x: 6 * TILE, y: 13 * TILE, vx: 0, vy: 0, hp: P.maxHp, face: 1, inv: 1, deadT: 0 });
  setState('move', 'idle', true);
  spawnGhouls();
}

// ───────── 구울
const ghouls = [];
const GHOUL_SPOTS = [33, 48, 50, 66, 74, 76, 85, 87, 102, 111, 112, 128, 130, 132, 137, 148, 150, 152, 154, 168, 170, 173];   // 붙어 있는 곳은 떼로 몰려옴
function spawnGhouls() {
  ghouls.length = 0;
  for (const tx of GHOUL_SPOTS) {
    const g = { x: tx * TILE + 8, y: 0, vx: 0, vy: 0, w: 12, h: 19, face: -1, hp: 4, anim: new Anim('ghoul'),
      state: 'idle', t: 0, cd: 0.5 + Math.random(), spd: 34 + Math.random() * 12, dead: false, gone: 0, hitDone: false };
    // 위에서 떨어뜨려 땅/발판 위에 세움
    let ty = 0; while (ty < ROWS && !solid(tx, ty) && !plat(tx, ty)) ty++;
    g.y = ty * TILE; g.anim.play('idle'); ghouls.push(g);
  }
}
function hurtGhoul(g, dmg, dir, kb, lift = -40) {
  g.hp -= dmg; g.vx = dir * kb; g.vy = Math.min(g.vy, lift); g.face = -dir; g.flashT = 0.1;
  ichor(g.x, g.y - 10, dir, 8);
  if (g.hp <= 0) {   // 죽을 때: 크게 튕겨 나가며 저주 빛이 터짐
    g.dead = true; g.state = 'death'; g.anim.play('death', false, true);
    g.vx = dir * Math.max(kb, 230); g.vy = -190;
    ichor(g.x, g.y - 10, dir, 26, 1.6); impact(g.x, g.y - 11, dir, 2, '#d89cff');
    hitstop = Math.max(hitstop, 0.12); shake = Math.max(shake, 7);
  }
  else { g.state = 'hurt'; g.t = 0; g.anim.play('hurt', false, true); }
}
function updateGhoul(g, dt) {
  g.t += dt; g.cd -= dt; g.flashT = (g.flashT || 0) - dt;
  const dx = P.x - g.x, near = Math.abs(dx) < 150 && Math.abs(P.y - g.y) < 60 && P.state !== 'dead';
  switch (g.state) {
    case 'idle': case 'walk': {
      if (near) {
        g.face = Math.sign(dx) || g.face;
        if (Math.abs(dx) < 30 && g.cd <= 0) { g.state = 'attack'; g.anim.play('attack', false, true); g.hitDone = false; g.vx = 0; break; }
        // 낭떠러지 앞에서는 멈춤
        const ahead = Math.floor((g.x + g.face * 10) / TILE), below = Math.floor((g.y + 2) / TILE);
        const edge = !solid(ahead, below) && !plat(ahead, below);
        g.vx = Math.abs(dx) > 18 && !edge ? g.face * g.spd : 0;
      } else g.vx *= 0.8;
      g.state = Math.abs(g.vx) > 4 ? 'walk' : 'idle'; g.anim.play(g.state);
      break;
    }
    case 'attack': {
      g.vx = g.anim.frame === 1 ? g.face * 90 : g.vx * 0.8;
      if (!g.hitDone && (g.anim.frame === 1 || g.anim.frame === 2)) {
        const box = g.face > 0 ? { x0: g.x, x1: g.x + 24, y0: g.y - 22, y1: g.y - 2 } : { x0: g.x - 24, x1: g.x, y0: g.y - 22, y1: g.y - 2 };
        if (overlap(box, bodyBox(P)) && P.state !== 'dash') { hurtPlayer(g.face); g.hitDone = true; }
      }
      if (g.anim.done) { g.state = 'idle'; g.cd = 1.0 + Math.random() * 0.5; }
      break;
    }
    case 'hurt': g.vx *= g.onGround ? 0.85 : 0.98; if (g.anim.done) { g.state = 'idle'; g.cd = Math.max(g.cd, 0.4); } break;
    case 'death': g.vx *= g.onGround ? 0.9 : 0.985; if (g.anim.done) g.gone += dt; break;
  }
  // 몸에 닿아도 피해
  if (!g.dead && P.state !== 'dash' && overlap(bodyBox(g), bodyBox(P))) hurtPlayer(Math.sign(P.x - g.x) || 1);
  g.vy = Math.min(g.vy + G * dt, 420);
  moveBody(g, dt);
  g.anim.update(dt);
}

function updateBolts(dt) {
  for (const b of bolts) {
    if (b.dead) { b.anim.update(dt); continue; }
    b.x += b.vx * dt; b.dist += Math.abs(b.vx * dt); b.anim.update(dt);
    if (Math.random() < 0.5) fx.push({ x: b.x - b.face * 6, y: b.y + (Math.random() - 0.5) * 3, vx: -b.face * 10, vy: 0, life: 0.2, max: 0.2, col: '#5f9ee8' });
    const box = { x0: b.x - 5, x1: b.x + 5, y0: b.y - 3, y1: b.y + 3 };
    let hit = solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE)) || b.dist > 230;
    for (const g of ghouls) if (!g.dead && overlap(box, bodyBox(g))) { hurtGhoul(g, 1, b.face, 120, -30); hitstop = Math.max(hitstop, 0.03); shake = Math.max(shake, 2); impact(b.x, b.y, b.face, 0.7, '#9ccfff'); hit = true; break; }
    if (hit) { b.dead = true; b.anim.play('pop', false, true); spark(b.x, b.y, 6, '#9ccfff', 60, 0.2); }
  }
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].dead && bolts[i].anim.done) bolts.splice(i, 1);
}

// ───────── 카메라
const cam = { x: 0, y: 0 };
function updateCam(dt, snap) {
  const tx = P.x - W / 2 + P.face * 30, ty = P.y - H * 0.62;
  const k = snap ? 1 : 1 - Math.exp(-dt * 6);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  cam.x = Math.max(0, Math.min(COLS * TILE - W, cam.x));
  cam.y = Math.max(0, Math.min(ROWS * TILE - H, cam.y));
}

// ───────── 그리기
function drawBG() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0d0b16'); sky.addColorStop(0.55, '#1d1a2c'); sky.addColorStop(1, '#2a2436');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // 달
  const mx = W * 0.78 - cam.x * 0.03, my = Math.round(H * 0.2);
  const glow = ctx.createRadialGradient(mx, my, 6, mx, my, 70);
  glow.addColorStop(0, 'rgba(200,196,220,0.22)'); glow.addColorStop(1, 'rgba(200,196,220,0)');
  ctx.fillStyle = glow; ctx.fillRect(mx - 70, my - 70, 140, 140);
  ctx.fillStyle = '#c9c4d6'; ctx.beginPath(); ctx.arc(Math.round(mx), my, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b3adc2'; ctx.fillRect(Math.round(mx) - 5, my - 3, 3, 3); ctx.fillRect(Math.round(mx) + 3, my + 4, 4, 3);
  // 먼 산, 탑, 숲
  BG.forEach((l, i) => {
    const ox = -((cam.x * l.f) % l.img.width), oy = -cam.y * l.f * 0.5;
    ctx.drawImage(l.img, Math.round(ox), Math.round(oy)); ctx.drawImage(l.img, Math.round(ox + l.img.width), Math.round(oy));
    if (i === 0) { ctx.globalAlpha = 0.9; ctx.drawImage(TOWER, Math.round(W * 0.3 - cam.x * 0.08), Math.round(H * 0.36 - cam.y * 0.04), 18, 42); ctx.globalAlpha = 1; }
    // 층마다 안개
    const fog = ctx.createLinearGradient(0, H * 0.55 + i * 18, 0, H);
    fog.addColorStop(0, 'rgba(60,54,78,0)'); fog.addColorStop(1, `rgba(60,54,78,${0.18 + i * 0.05})`);
    ctx.fillStyle = fog; ctx.fillRect(0, 0, W, H);
  });
}
function drawTiles() {
  const x0 = Math.floor(cam.x / TILE), x1 = Math.min(COLS - 1, x0 + Math.ceil(W / TILE) + 1);
  const y0 = Math.floor(cam.y / TILE), y1 = Math.min(ROWS - 1, y0 + Math.ceil(H / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = grid[ty][tx], sx = Math.round(tx * TILE - cam.x), sy = Math.round(ty * TILE - cam.y);
    if (v === 1 || v === 3) {
      ctx.drawImage(tileImg(tx, ty), sx, sy);
      let d = 0; while (d < 4 && ty - d - 1 >= 0 && grid[ty - d - 1][tx] === 1) d++;
      if (d) { ctx.fillStyle = `rgba(8,6,12,${Math.min(0.5, d * 0.12)})`; ctx.fillRect(sx, sy, TILE, TILE); }
    }
    else if (v === 2) ctx.drawImage(slabImg, sx, sy);
  }
}
function drawDecor() {
  for (const d of DECOR) {
    const im = DECOR_IMG[d.kind];
    const sx = Math.round(d.x - im.width / 2 - cam.x), sy = Math.round(d.y - im.height - cam.y + 1);
    if (sx > W || sx + im.width < 0) continue;
    ctx.drawImage(im, sx, sy);
  }
}
function drawEndFog() {   // 진행 범위 끝: 짙은 안개
  for (const [edge, dir] of [[LEFT_END, 1], [RIGHT_END, -1]]) {
    const sx = edge - cam.x;
    const g = ctx.createLinearGradient(sx - dir * 40, 0, sx + dir * 70, 0);
    g.addColorStop(0, 'rgba(14,12,20,1)'); g.addColorStop(0.45, 'rgba(26,23,36,0.85)'); g.addColorStop(1, 'rgba(40,36,54,0)');
    ctx.fillStyle = g;
    if (dir > 0) ctx.fillRect(sx - 200, 0, 270, H); else ctx.fillRect(sx - 70, 0, 270, H);
  }
}
function drawFX(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i]; p.life -= dt;
    if (p.life <= 0) { fx.splice(i, 1); continue; }
    if (p.ghost) {   // 대시 잔상
      ctx.save(); ctx.globalAlpha = 0.3 * p.life / p.max;
      const a = new Anim('hero'); a.play('dash'); a.frame = p.frame; a.draw(p.x - cam.x, p.y - cam.y, p.face < 0, 1); ctx.restore();
      continue;
    }
    if (p.flash) {
      const k = p.life / p.max, x = Math.round(p.x - cam.x), y = Math.round(p.y - cam.y), L = Math.round((6 + 10 * (1 - k)) * p.power);
      ctx.fillStyle = p.col; ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillRect(x - L, y, L * 2 + 1, 1); ctx.fillRect(x, y - Math.round(L * 0.7), 1, Math.round(L * 1.4) + 1);   // 십자
      for (let d = 1; d < L * 0.5; d++) { ctx.fillRect(x + d, y - d, 1, 1); ctx.fillRect(x - d, y + d, 1, 1); }      // 대각
      if (k > 0.5) ctx.fillRect(x - 1, y - 1, 3, 3);
      // 베인 줄: 칼 지나간 방향으로 길게
      ctx.globalAlpha = k; ctx.fillStyle = '#ffffff';
      for (let d = -14 * p.power; d < 14 * p.power; d++) ctx.fillRect(Math.round(x + d), Math.round(y - d * 0.12 * p.dir), 1, 1);
      ctx.globalAlpha = 1; continue;
    }
    p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt;
    if (p.g && solid(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) { p.vy *= -0.3; p.vx *= 0.5; p.y -= 1; }
    ctx.globalAlpha = Math.min(1, p.life / p.max * 1.5); ctx.fillStyle = p.col;
    const z = p.sz || 1; ctx.fillRect(Math.round(p.x - cam.x), Math.round(p.y - cam.y), z, z); ctx.globalAlpha = 1;
  }
}
function drawAsh(t) {
  ctx.fillStyle = 'rgba(160,152,176,0.45)';
  for (const a of ASH) {
    const x = ((a.x - cam.x * (0.6 + a.d * 0.5) + Math.sin(t * 0.6 + a.s) * 8) % W + W) % W;
    const y = ((a.y + t * a.s - cam.y * 0.5) % H + H) % H;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}
function drawVignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,3,8,0.7)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawUI() {
  // 체력
  for (let i = 0; i < P.maxHp; i++) {
    const x = 12 + i * 12, y = 12, full = i < P.hp;
    ctx.fillStyle = '#0c0a10'; ctx.fillRect(x - 1, y - 1, 10, 10);
    ctx.fillStyle = full ? '#e8e2f0' : '#3a3444'; ctx.fillRect(x, y, 8, 8);
    if (full) { ctx.fillStyle = '#b8b0c8'; ctx.fillRect(x + 4, y + 4, 4, 4); }
  }
  // 무기 칸 (칼 / 스태프) + 마력탄 쿨타임
  const slots = [['sword', 12], ['staff', 34]];
  for (const [w, x] of slots) {
    const on = P.weapon === w, y = TOUCH ? 26 : H - 30;   // 휴대폰은 왼쪽 아래에 조이스틱이 있어서 위로
    ctx.fillStyle = on ? '#e8e2f0' : '#2a2532'; ctx.fillRect(x - 1, y - 1, 20, 20);
    ctx.fillStyle = '#121018'; ctx.fillRect(x, y, 18, 18);
    if (w === 'sword') { ctx.fillStyle = '#e4e8f0'; for (let k = 0; k < 9; k++) ctx.fillRect(x + 4 + k, y + 13 - k, 2, 1); ctx.fillStyle = '#b0904a'; ctx.fillRect(x + 3, y + 11, 4, 1); ctx.fillRect(x + 5, y + 9, 1, 4); }
    else { ctx.fillStyle = '#7a5232'; for (let k = 0; k < 10; k++) ctx.fillRect(x + 4 + k, y + 14 - k, 1, 1); ctx.fillStyle = '#9ccfff'; ctx.fillRect(x + 12, y + 2, 3, 3); ctx.fillStyle = '#e0f2ff'; ctx.fillRect(x + 13, y + 3, 1, 1); }
    const cd = w === 'staff' ? P.boltCD / BOLT_CD : P.slashCD / SLASH_CD;   // 스킬 쿨타임
    if (cd > 0) { ctx.fillStyle = 'rgba(10,8,16,0.7)'; ctx.fillRect(x, y, 18, Math.round(18 * cd)); }
  }
}

// ───────── 루프
spawnGhouls();
P.anim.play('idle');
updateCam(0, true);
let last = performance.now(), clock = 0;
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (hitstop > 0) { hitstop -= dt; dt = 0; }
  if (reached) { reachT += dt; for (const k in keys) if (k !== 'restart') keys[k] = false; if (pressed.restart) respawn(); }
  if (dt > 0) {
    if (!reached && P.state !== 'dead' && P.x > GOAL_X - 4) { reached = true; reachT = 0; }
    updatePlayer(dt);
    for (const g of ghouls) updateGhoul(g, dt);
    for (let i = ghouls.length - 1; i >= 0; i--) if (ghouls[i].gone > 1.2) ghouls.splice(i, 1);
    updateBolts(dt);
    updateCam(dt);
  }
  for (const k in pressed) pressed[k] = false;

  ctx.save();
  if (shake > 0) { ctx.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake)); shake = Math.max(0, shake - 30 * (dt || 0.016)); }
  drawBG();
  drawDecor();
  drawTiles();
  for (const g of ghouls) g.anim.draw(g.x - cam.x, g.y - cam.y, g.face < 0, g.dead && g.gone > 0 ? Math.max(0, 1 - g.gone / 1.2) : 1, g.flashT > 0);
  if (!(P.inv > 0 && P.state !== 'hurt' && P.state !== 'dead' && Math.floor(clock * 16) % 2)) P.anim.draw(P.x - cam.x, P.y - cam.y, P.face < 0);
  for (const b of bolts) b.anim.draw(b.x - cam.x + 2 * b.face, b.y - cam.y + 24, b.face < 0);
  drawGoal(clock);
  drawFX(dt);
  drawAsh(clock);
  drawEndFog();
  ctx.restore();
  drawVignette();
  drawUI();
  if (P.state === 'dead' && P.deadT > 1.2) { ctx.fillStyle = `rgba(6,5,10,${Math.min(1, (P.deadT - 1.2))})`; ctx.fillRect(0, 0, W, H); }
  if (reached) {
    ctx.fillStyle = `rgba(6,5,10,${Math.min(0.75, reachT)})`; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = Math.min(1, reachT); ctx.textAlign = 'center'; ctx.fillStyle = '#e8e2f0';
    ctx.font = 'bold 20px serif'; ctx.fillText('도착', W / 2, H / 2 - 6);
    ctx.font = '10px sans-serif'; ctx.fillStyle = '#9a93a8'; ctx.fillText(TOUCH ? '화면을 누르면 처음부터' : 'R 키를 누르면 처음부터', W / 2, H / 2 + 14);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
  requestAnimationFrame(frame);
}
function drawGoal(t) {   // 도착 지점: 위로 흐르는 옅은 빛기둥
  const gx = Math.round(GOAL_X - cam.x), gy = Math.round(groundTop(Math.floor(GOAL_X / TILE)) - cam.y);
  if (gx < -40 || gx > W + 40) return;
  const g = ctx.createLinearGradient(0, gy - 120, 0, gy);
  g.addColorStop(0, 'rgba(220,214,240,0)'); g.addColorStop(1, 'rgba(220,214,240,0.35)');
  ctx.fillStyle = g; ctx.fillRect(gx - 7, gy - 120, 14, 120);
  ctx.fillStyle = 'rgba(240,236,255,0.5)'; ctx.fillRect(gx - 2, gy - 90, 4, 90);
  for (let i = 0; i < 10; i++) {
    const y = gy - ((t * 30 + i * 13) % 110), x = gx + Math.sin(t * 2 + i) * 6;
    ctx.fillStyle = 'rgba(240,236,255,0.8)'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}
let loaded = 0; const total = Object.keys(IMG).length;
for (const k in IMG) IMG[k].onload = () => { if (++loaded === total) requestAnimationFrame(t => { last = t; frame(t); }); };
