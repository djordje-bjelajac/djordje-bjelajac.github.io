// The island: a small voxel garden in a glass case, drawn with three.js.
// The text comes from index.html. Nothing here holds content: the name and
// tagline go on the glass, and each section opens from a prop in the garden
// or from the row of buttons at the bottom.

import * as THREE from './vendor/three.module.min.js';
import { registerTools } from './webmcp.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;

const FONT =
  'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

const SIZE = 24; // the island is SIZE by SIZE voxels
const HALF = SIZE / 2;
const DEPTH = 6; // layers of earth under the grass
const WALL = 26; // height of the glass
const GLASS = '#8fe3f0';
// The backdrop: black, with a faint glow behind the garden.
const BACKDROP = { glow: '#1c2030', edge: '#000000' };

function buildBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(256, 270, 0, 256, 270, 360);
  gradient.addColorStop(0, BACKDROP.glow);
  gradient.addColorStop(1, BACKDROP.edge);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// ---------------------------------------------------------------- content

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function readPages() {
  return [...document.querySelectorAll('#content section')].map((section) => {
    const heading = section.querySelector('h2');
    const label = (section.dataset.button || heading.textContent).trim();
    return { label, slug: slugify(label), section };
  });
}

function readHeader() {
  const name = document.querySelector('#content h1');
  const tagline = document.querySelector('#content .tagline');
  return {
    name: name ? name.textContent.trim() : document.title,
    tagline: tagline ? tagline.textContent.trim() : '',
  };
}

// ----------------------------------------------------------------- voxels

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CUBE = new THREE.BoxGeometry(1, 1, 1);

// Boxes collected one by one and drawn as instances of a single cube.
// Glowing boxes ignore the lights, so screens and lanterns stay bright.
class Voxels {
  constructor(seed) {
    this.rand = random(seed);
    this.boxes = [];
  }

  // A box given by its lowest corner and its size, in voxels.
  box(x, y, z, w, h, d, color, { jitter = 0.05, glow = false } = {}) {
    const c = new THREE.Color(color);
    if (jitter) c.offsetHSL(0, 0, (this.rand() - 0.5) * jitter);
    this.boxes.push({ x, y, z, w, h, d, c, glow });
  }

  pick(colors) {
    return colors[(this.rand() * colors.length) | 0];
  }

  build() {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const lit = this.boxes.filter((b) => !b.glow);
    const glow = this.boxes.filter((b) => b.glow);
    if (lit.length) group.add(instanced(lit, material, true));
    if (glow.length) {
      group.add(instanced(glow, new THREE.MeshBasicMaterial(), false));
    }
    group.userData.material = material;
    return group;
  }
}

function instanced(boxes, material, shadows) {
  const mesh = new THREE.InstancedMesh(CUBE, material, boxes.length);
  const matrix = new THREE.Matrix4();
  boxes.forEach((b, i) => {
    matrix.makeScale(b.w, b.h, b.d);
    matrix.setPosition(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, b.c);
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  return mesh;
}

// ------------------------------------------------------------------ props

// Ground taken by props, as [x0, z0, x1, z1], so flowers grow elsewhere.
const TAKEN = [
  [-11.5, -4.5, -2.5, 4.5], // desk and chair
  [0.5, -12, 8.5, -8.5], // bookshelf
  [-11, -11, -7.5, -7.5], // tree trunk
  [-9.5, 7, -2, 11.5], // signpost and mailbox
  [8, -10, 11, -7], // tower
  [7.5, 7.5, 9.8, 9.8], // lamp
  [2.5, 8.5, 7.5, 11], // bench
];

const PATH = [
  [10.4, 4.6],
  [8.4, 3.8],
  [6.3, 3.4],
  [4.2, 2.6],
  [2.1, 2.2],
  [0, 1.4],
];

function taken(x, z) {
  return (
    TAKEN.some(
      ([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1,
    ) ||
    PATH.some(([px, pz]) => Math.abs(x - px) < 1.4 && Math.abs(z - pz) < 1.2)
  );
}

function buildGround() {
  const v = new Voxels(7);
  const greens = ['#3f8a3a', '#367d37', '#367d37', '#2f6e33', '#4a9640'];
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      v.box(x, -1, z, 1, 1, 1, v.pick(greens), { jitter: 0.06 });
      const edge =
        x === -HALF || z === -HALF || x === HALF - 1 || z === HALF - 1;
      if (!edge) continue;
      for (let y = -DEPTH - 1; y < -1; y++) {
        const color =
          v.rand() < 0.07 ? '#8b8a92' : y > -3 ? '#5e3c25' : '#4a2f1f';
        v.box(x, y, z, 1, 1, 1, color, { jitter: 0.1 });
      }
    }
  }

  for (const [x, z] of PATH) {
    v.box(x - 0.9, 0, z - 0.7, 1.8, 0.22, 1.4, '#a9a7a0', { jitter: 0.12 });
  }

  const petals = ['#f27a9b', '#ffffff', '#ffd75e', '#8fb6ff', '#ff9e5e'];
  let flowers = 0;
  for (let tries = 0; flowers < 80 && tries < 1000; tries++) {
    const x = (v.rand() - 0.5) * (SIZE - 1.2);
    const z = (v.rand() - 0.5) * (SIZE - 1.2);
    if (taken(x, z)) continue;
    flowers++;
    if (v.rand() < 0.45) {
      v.box(x, 0, z, 0.22, 0.5 + v.rand() * 0.4, 0.22, '#2c6a2c');
      continue;
    }
    const stem = 0.35 + v.rand() * 0.45;
    v.box(x + 0.08, 0, z + 0.08, 0.14, stem, 0.14, '#2f7a33');
    v.box(x, stem, z, 0.3, 0.3, 0.3, v.pick(petals), { jitter: 0.1 });
  }
  return v.build();
}

// About: a desk with a monitor full of code, a keyboard, a mug and a chair.
function buildDesk() {
  const v = new Voxels(101);
  const wood = '#a0703f';
  const dark = '#6e4a2c';
  const metal = '#2b2f3a';

  v.box(-11, 4, -4, 5, 0.6, 8, wood);
  for (const [x, z] of [
    [-11, -4],
    [-6.8, -4],
    [-11, 3.2],
    [-6.8, 3.2],
  ]) {
    v.box(x, 0, z, 0.8, 4, 0.8, dark);
  }
  v.box(-10.6, 3, 1.4, 4.2, 1, 2.4, dark);
  v.box(-8.6, 3.35, 2.3, 0.2, 0.3, 0.6, '#d7b27a');

  v.box(-10.2, 4.6, -0.6, 1.2, 0.3, 1.2, metal);
  v.box(-9.9, 4.9, -0.3, 0.6, 1.4, 0.6, metal);
  v.box(-10.3, 6.1, -3, 0.6, 3.6, 6, '#1f232c');
  v.box(-9.72, 6.4, -2.7, 0.06, 3, 5.4, '#0c1a1f', { glow: true, jitter: 0 });
  const code = ['#7fe0a0', '#ffd866', '#8fc9ff', '#ff8f9a', '#c8d3da'];
  for (let y = 9.0, indent = 0; y > 6.6; y -= 0.38) {
    indent = Math.max(0, Math.min(2, indent + ((v.rand() * 3) | 0) - 1));
    let z = -2.4 + indent * 0.5;
    const words = 1 + ((v.rand() * 3) | 0);
    for (let i = 0; i < words && z < 2.2; i++) {
      const length = Math.min(0.4 + v.rand() * 1.4, 2.4 - z);
      v.box(-9.68, y, z, 0.04, 0.16, length, v.pick(code), { glow: true });
      z += length + 0.25;
    }
  }

  v.box(-8.6, 4.6, -1.9, 1.4, 0.25, 3.8, '#d8dce4');
  v.box(-7.6, 4.6, 2.4, 0.9, 0.25, 0.6, '#d8dce4');
  v.box(-8.4, 4.6, -3.4, 0.9, 1, 0.9, '#e8eef2');
  v.box(-8.25, 5.4, -3.25, 0.6, 0.1, 0.6, '#5a3620', { jitter: 0 });

  v.box(-10.6, 4.6, 2.4, 1, 0.9, 1, '#b8613e');
  v.box(-10.35, 5.5, 2.65, 0.5, 1.4, 0.5, '#4c9a46');
  v.box(-10.65, 6.0, 2.75, 0.4, 0.3, 0.3, '#4c9a46');
  v.box(-9.95, 5.8, 2.75, 0.4, 0.3, 0.3, '#4c9a46');

  const seat = '#c84a3c';
  v.box(-5.4, 2.4, -1.4, 2.6, 0.5, 2.8, seat);
  v.box(-3.2, 2.9, -1.4, 0.5, 2.2, 2.8, seat);
  v.box(-4.3, 0.4, -0.25, 0.5, 2, 0.5, metal);
  v.box(-5.6, 0, -0.25, 3, 0.4, 0.5, metal);
  v.box(-4.3, 0, -1.5, 0.5, 0.4, 3, metal);
  return v.build();
}

// Writing: a bookshelf against the back glass.
function buildShelf() {
  const v = new Voxels(202);
  const wood = '#7a5232';
  v.box(1, 0, -11.6, 0.6, 10, 2.6, wood);
  v.box(7.4, 0, -11.6, 0.6, 10, 2.6, wood);
  v.box(0.8, 10, -11.7, 7.4, 0.5, 2.8, wood);
  v.box(1.6, 0, -11.6, 5.8, 10, 0.3, '#5c3d24');

  const books = [
    '#c0463a',
    '#e0a43a',
    '#3a6fc0',
    '#3aa078',
    '#8a4ac0',
    '#e8e0d0',
    '#2c3e66',
  ];
  for (const y of [0, 3.3, 6.6]) {
    v.box(1.6, y, -11.3, 5.8, 0.4, 2.3, wood);
    let x = 1.75;
    while (x < 6.9) {
      const w = 0.35 + v.rand() * 0.35;
      if (x + w > 7.3) break;
      if (v.rand() < 0.1) {
        x += 0.5;
        continue;
      }
      const h = 1.7 + v.rand() * 0.9;
      const d = 1.5 + v.rand() * 0.5;
      v.box(x, y + 0.4, -11.3, w, h, d, v.pick(books), { jitter: 0.1 });
      x += w + 0.05;
    }
  }

  v.box(5.2, 10.5, -11.2, 2, 0.4, 1.4, '#3a6fc0');
  v.box(5.4, 10.9, -11.1, 1.7, 0.4, 1.3, '#e0a43a');
  v.box(1.8, 10.5, -11, 1, 0.9, 1, '#b8613e');
  v.box(1.9, 11.4, -10.9, 0.8, 0.6, 0.8, '#4c9a46', { jitter: 0.1 });
  v.box(1.6, 11.8, -10.7, 0.5, 0.4, 0.4, '#5fae4e');
  v.box(2.5, 11.9, -11.1, 0.4, 0.4, 0.5, '#5fae4e');
  return v.build();
}

// Links: a signpost pointing out of the garden, and a mailbox.
function buildSignpost() {
  const v = new Voxels(303);
  const post = '#8a6440';
  const board = '#d2a874';
  const ink = '#4a3220';

  v.box(-8.9, 0, 7.6, 0.8, 9, 0.8, post);
  v.box(-9.1, 9, 7.4, 1.2, 0.4, 1.2, '#5c3d24');

  v.box(-8.1, 7, 7.75, 3.4, 1.2, 0.5, board);
  v.box(-4.7, 7.15, 7.75, 0.5, 0.9, 0.5, board);
  v.box(-4.2, 7.35, 7.75, 0.4, 0.5, 0.5, board);
  v.box(-7.6, 7.45, 8.26, 2.2, 0.25, 0.04, ink, { jitter: 0 });

  v.box(-8.75, 5, 8.4, 0.5, 1.2, 2, board);
  v.box(-8.75, 5.15, 10.4, 0.5, 0.9, 0.5, board);
  v.box(-8.75, 5.35, 10.9, 0.5, 0.5, 0.4, board);
  v.box(-8.24, 5.45, 8.7, 0.04, 0.25, 1.4, ink, { jitter: 0 });

  v.box(-3.5, 0, 9.6, 0.5, 3.6, 0.5, post);
  v.box(-4.2, 3.6, 8.9, 1.9, 1.5, 1.9, '#3a6fc0');
  v.box(-4.2, 5.1, 9.1, 1.9, 0.3, 1.5, '#3a6fc0');
  v.box(-2.35, 4.0, 9.4, 0.08, 0.25, 0.9, '#1d2a44', { jitter: 0 });
  v.box(-2.4, 4.5, 8.6, 0.2, 1.4, 0.2, '#d84a3c');
  v.box(-2.4, 5.5, 8.0, 0.2, 0.4, 0.6, '#d84a3c');
  return v.build();
}

function buildTree() {
  const v = new Voxels(404);
  const bark = '#5a3a26';
  v.box(-10.2, 0, -10.2, 1.6, 8, 1.6, bark);
  v.box(-8.6, 6, -9.8, 1.4, 0.7, 0.8, bark);
  v.box(-10, 6.6, -8.6, 0.8, 0.7, 1.4, bark);

  const leaves = ['#4f9a3e', '#3f8434', '#6bb34a', '#2f6e2c', '#4f9a3e'];
  const [cx, cy, cz] = [-9.4, 11.2, -9.4];
  for (let x = -5; x <= 5; x++) {
    for (let y = -4; y <= 4; y++) {
      for (let z = -5; z <= 5; z++) {
        const r = (x / 4.4) ** 2 + (y / 3.3) ** 2 + (z / 4.4) ** 2;
        if (r > 1) continue;
        if (r > 0.7 && v.rand() < 0.25) continue;
        const px = cx + x - 0.5;
        const pz = cz + z - 0.5;
        if (px < -HALF + 0.2 || pz < -HALF + 0.2) continue;
        const color = y > 1 && v.rand() < 0.4 ? '#7cc255' : v.pick(leaves);
        v.box(px, cy + y - 0.5, pz, 1, 1, 1, color, { jitter: 0.08 });
      }
    }
  }
  return v.build();
}

// A small Fernsehturm, for Berlin.
function buildTower() {
  const v = new Voxels(505);
  const concrete = '#c9ccd2';
  const [cx, cz] = [9.5, -8.5];
  v.box(cx - 1, 0, cz - 1, 2, 1, 2, '#9aa0a8');
  v.box(cx - 0.7, 1, cz - 0.7, 1.4, 4, 1.4, concrete);
  v.box(cx - 0.5, 5, cz - 0.5, 1, 7.5, 1, concrete);
  const r = 1.9;
  const cy = 13.6;
  for (let x = -r; x <= r; x += 0.5) {
    for (let y = -r; y <= r; y += 0.5) {
      for (let z = -r; z <= r; z += 0.5) {
        if (x * x + y * y + z * z > r * r) continue;
        const band = Math.abs(y) < 0.3;
        v.box(
          cx + x - 0.25,
          cy + y - 0.25,
          cz + z - 0.25,
          0.5,
          0.5,
          0.5,
          band ? '#3d4250' : '#d7dbe2',
          { jitter: 0.06 },
        );
      }
    }
  }
  v.box(cx - 0.3, cy + r, cz - 0.3, 0.6, 2, 0.6, concrete);
  for (let i = 0; i < 6; i++) {
    const color = i % 2 ? '#f2f2f2' : '#d84a3c';
    v.box(cx - 0.15, cy + r + 2 + i * 0.55, cz - 0.15, 0.3, 0.55, 0.3, color);
  }
  return v.build();
}

// A Berlin gas lamp by a bench. Its light is added by the scene.
function buildLamp() {
  const v = new Voxels(606);
  const iron = '#2f4a3c';
  const [cx, cz] = [8.6, 8.6];
  v.box(cx - 0.6, 0, cz - 0.6, 1.2, 0.8, 1.2, iron);
  v.box(cx - 0.25, 0.8, cz - 0.25, 0.5, 8.4, 0.5, iron);
  v.box(cx - 0.6, 9.2, cz - 0.6, 1.2, 0.2, 1.2, iron);
  v.box(cx - 0.5, 9.4, cz - 0.5, 1, 1.5, 1, '#ffd98a', {
    glow: true,
    jitter: 0,
  });
  for (const [x, z] of [
    [-0.7, -0.7],
    [0.5, -0.7],
    [-0.7, 0.5],
    [0.5, 0.5],
  ]) {
    v.box(cx + x, 9.4, cz + z, 0.2, 1.5, 0.2, iron);
  }
  v.box(cx - 0.9, 10.9, cz - 0.9, 1.8, 0.3, 1.8, iron);
  v.box(cx - 0.5, 11.2, cz - 0.5, 1, 0.3, 1, iron);
  v.box(cx - 0.15, 11.5, cz - 0.15, 0.3, 0.4, 0.3, iron);

  const slat = '#b07a46';
  for (const x of [3.2, 6.4]) {
    v.box(x, 0, 9.2, 0.4, 1.5, 0.4, iron);
    v.box(x, 0, 10.4, 0.4, 1.5, 0.4, iron);
    v.box(x, 1.5, 10.4, 0.4, 1.8, 0.3, iron);
  }
  for (const z of [9.1, 9.6, 10.1]) v.box(2.8, 1.5, z, 4.4, 0.25, 0.4, slat);
  for (const y of [2.1, 2.7]) v.box(2.8, y, 10.7, 4.4, 0.4, 0.25, slat);
  return v.build();
}

// The prop that opens each section, by the slug of its label. A section
// without a prop opens from the buttons only.
const PROPS = { about: buildDesk, writing: buildShelf, links: buildSignpost };

// ------------------------------------------------------------------ glass

function wrapText(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// A pane of glass with a faint grid and text written on it.
function glassPane(width, height, write) {
  const scale = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(143, 227, 240, 0.06)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(143, 227, 240, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= width; i++) {
    ctx.moveTo(i * scale, 0);
    ctx.lineTo(i * scale, canvas.height);
  }
  for (let j = 0; j <= height; j++) {
    ctx.moveTo(0, j * scale);
    ctx.lineTo(canvas.width, j * scale);
  }
  ctx.stroke();

  ctx.fillStyle = GLASS;
  ctx.shadowColor = 'rgba(143, 227, 240, 0.6)';
  ctx.shadowBlur = 16;
  ctx.textBaseline = 'top';
  let y = scale * 1.5;
  for (const { text, size, bold, gap, alpha = 1 } of write) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    ctx.globalAlpha = alpha;
    for (const line of wrapText(ctx, text, canvas.width - scale * 3)) {
      ctx.fillText(line, scale * 1.5, y);
      y += size * 1.25;
    }
    y += gap;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  pane.renderOrder = 1;
  return pane;
}

function buildGlass(header) {
  const group = new THREE.Group();
  const left = glassPane(SIZE, WALL, [
    { text: header.name, size: 132, bold: true, gap: 40 },
    { text: header.tagline, size: 68, gap: 0, alpha: 0.85 },
  ]);
  left.rotation.y = Math.PI / 2;
  left.position.set(-HALF, WALL / 2, 0);

  const right = glassPane(SIZE, WALL, [
    {
      text: touch
        ? 'Tap something in the garden to see where it leads.'
        : 'Point at something in the garden to see where it leads. ' +
          'Click it to open it.',
      size: 66,
      gap: 36,
    },
    { text: 'Drag to turn the garden.', size: 48, gap: 0, alpha: 0.7 },
  ]);
  right.position.set(0, WALL / 2, -HALF);
  group.add(left, right);

  const edges = new THREE.BufferGeometry().setFromPoints(
    [
      [-HALF, 0, HALF],
      [-HALF, WALL, HALF],
      [-HALF, 0, -HALF],
      [-HALF, WALL, -HALF],
      [HALF, 0, -HALF],
      [HALF, WALL, -HALF],
      [-HALF, WALL, HALF],
      [-HALF, WALL, -HALF],
      [-HALF, WALL, -HALF],
      [HALF, WALL, -HALF],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  group.add(
    new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: GLASS, fog: false }),
    ),
  );
  return group;
}

// Fireflies drifting around the lamp and the tree.
function buildFireflies(count) {
  const rand = random(909);
  const material = new THREE.MeshBasicMaterial({ color: '#fff2a0' });
  const flies = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(CUBE, material);
    mesh.scale.setScalar(0.18);
    mesh.userData = {
      home: new THREE.Vector3(
        (rand() - 0.5) * (SIZE - 4),
        2 + rand() * 9,
        (rand() - 0.5) * (SIZE - 4),
      ),
      phase: rand() * Math.PI * 2,
      speed: 0.3 + rand() * 0.4,
    };
    mesh.position.copy(mesh.userData.home);
    flies.push(mesh);
  }
  return flies;
}

// ----------------------------------------------------------------- the UI

function buildInterface(pages) {
  const tip = document.createElement('div');
  tip.id = 'room-tip';
  tip.hidden = true;

  const nav = document.createElement('nav');
  nav.id = 'room-nav';
  nav.setAttribute('aria-label', 'Sections');
  const buttons = pages.map((page, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `<span aria-hidden="true">${i + 1}</span>`;
    button.append(page.label);
    nav.append(button);
    return button;
  });

  const panel = document.createElement('div');
  panel.id = 'panel';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="panel-box" role="dialog" aria-modal="true"
      aria-labelledby="panel-title">
      <button type="button" class="panel-close" aria-label="Close">
        <span aria-hidden="true">&times;</span>
      </button>
      <div class="panel-body"></div>
    </div>`;

  document.body.append(tip, nav, panel);
  return {
    tip,
    buttons,
    panel,
    body: panel.querySelector('.panel-body'),
    close: panel.querySelector('.panel-close'),
  };
}

// --------------------------------------------------------------- the room

function start() {
  const pages = readPages();
  const header = readHeader();
  const canvas = document.getElementById('room');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    registerTools(pages, header); // agents can still read the pages
    return; // No WebGL: the plain page stays.
  }
  document.documentElement.classList.add('has-room');

  const ui = buildInterface(pages);

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = buildBackdrop();
  scene.fog = new THREE.Fog(BACKDROP.edge, 120, 210);

  // ---- lights

  scene.add(new THREE.HemisphereLight('#8f9fe8', '#2e2118', 0.9));
  const moon = new THREE.DirectionalLight('#b8c6ff', 0.9);
  moon.position.set(16, 30, 10);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, {
    left: -22,
    right: 22,
    top: 22,
    bottom: -22,
    near: 1,
    far: 90,
  });
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);

  const lamp = new THREE.PointLight('#ffb35c', 140, 30, 1.2);
  lamp.position.set(8.6, 10.1, 8.6);
  scene.add(lamp);
  const screen = new THREE.PointLight('#7fd6ff', 14, 10, 1.6);
  screen.position.set(-8.4, 7.6, 0);
  scene.add(screen);

  // ---- the garden

  scene.add(
    buildGround(),
    buildTree(),
    buildTower(),
    buildLamp(),
    buildGlass(header),
  );

  const props = [];
  pages.forEach((page, index) => {
    const build = PROPS[page.slug];
    if (!build) return;
    const prop = build();
    prop.userData.index = index;
    prop.userData.glow = 0;
    scene.add(prop);
    props.push(prop);
  });

  const flies = buildFireflies(14);
  scene.add(...flies);

  const grid = new THREE.GridHelper(480, 120, '#3b4b85', '#33417a');
  grid.position.y = -DEPTH - 1.01;
  scene.add(grid);

  // ---- camera

  const camera = new THREE.OrthographicCamera();
  const target = new THREE.Vector3(0, 7, 0);
  const ELEVATION = 0.6; // radians above the horizon
  const AZIMUTH = Math.PI / 4;
  const TURN = 0.55; // how far a drag may turn the garden either way
  let turn = 0;
  let turnGoal = 0;
  let turnBase = 0; // where drags centre: 0, or wherever an agent turned it

  function clampTurn(goal) {
    return Math.max(turnBase - TURN, Math.min(turnBase + TURN, goal));
  }

  function place(azimuth) {
    const r = 120;
    camera.position.set(
      target.x + r * Math.cos(ELEVATION) * Math.sin(azimuth),
      target.y + r * Math.sin(ELEVATION),
      target.z + r * Math.cos(ELEVATION) * Math.cos(azimuth),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  // Fit the glass case and its earth into the window, with room below
  // for the buttons.
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    place(AZIMUTH);
    const box = new THREE.Box3();
    for (const x of [-HALF, HALF]) {
      for (const y of [-DEPTH - 1, WALL]) {
        for (const z of [-HALF, HALF]) {
          box.expandByPoint(
            new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse),
          );
        }
      }
    }
    const navSpace = 72;
    const aspect = w / (h - navSpace);
    let viewW = (box.max.x - box.min.x) * 1.16;
    let viewH = (box.max.y - box.min.y) * 1.1;
    if (viewW / viewH > aspect) viewH = viewW / aspect;
    else viewW = viewH * aspect;
    const extra = (viewH * navSpace) / (h - navSpace);
    const cx = (box.max.x + box.min.x) / 2;
    const cy = (box.max.y + box.min.y) / 2;
    camera.left = cx - viewW / 2;
    camera.right = cx + viewW / 2;
    camera.top = cy + viewH / 2;
    camera.bottom = cy - viewH / 2 - extra;
    camera.near = 1;
    camera.far = 400;
    camera.updateProjectionMatrix();
  }

  // ---- the panel

  let current = -1;
  let opener = null;

  function open(index) {
    if (index === current) return;
    current = index;
    const page = pages[index];
    const copy = page.section.cloneNode(true);
    copy.removeAttribute('data-button');
    const heading = copy.querySelector('h2');
    if (heading) heading.id = 'panel-title';
    ui.body.replaceChildren(copy);
    ui.panel.hidden = false;
    ui.buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === index));
    ui.close.focus();
  }

  function close() {
    if (current < 0) return;
    current = -1;
    ui.panel.hidden = true;
    ui.buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    if (location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (opener) opener.focus();
    opener = null;
  }

  function go(index) {
    const slug = pages[index].slug;
    if (location.hash === `#${slug}`) open(index);
    else location.hash = slug;
  }

  function fromHash() {
    const slug = decodeURIComponent(location.hash.slice(1));
    return pages.findIndex((page) => page.slug === slug);
  }

  function follow() {
    const index = fromHash();
    if (index >= 0) open(index);
    else close();
  }

  ui.buttons.forEach((button, i) => {
    button.addEventListener('click', () => {
      opener = button;
      go(i);
    });
  });
  ui.close.addEventListener('click', close);
  ui.panel.addEventListener('click', (event) => {
    if (event.target === ui.panel) close();
  });
  addEventListener('hashchange', follow);

  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (current >= 0 || event.metaKey || event.ctrlKey || event.altKey) return;
    const digit = Number(event.key);
    if (digit >= 1 && digit <= pages.length) {
      opener = ui.buttons[digit - 1];
      go(digit - 1);
    } else if (event.key === 'ArrowLeft') {
      turnGoal = clampTurn(turnGoal - 0.15);
    } else if (event.key === 'ArrowRight') {
      turnGoal = clampTurn(turnGoal + 0.15);
    }
  });

  // ---- the pointer

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  let drag = null;

  function propAt(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(props, true)[0];
    let object = hit ? hit.object : null;
    while (object && !props.includes(object)) object = object.parent;
    return object;
  }

  function hover(prop, x, y) {
    hovered = prop;
    canvas.style.cursor = prop ? 'pointer' : drag ? 'grabbing' : 'grab';
    if (!prop || touch) {
      ui.tip.hidden = true;
      return;
    }
    ui.tip.textContent = pages[prop.userData.index].label;
    ui.tip.style.transform = `translate(${x + 16}px, ${y + 12}px)`;
    ui.tip.hidden = false;
  }

  canvas.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, start: turnGoal, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      const dx = event.clientX - drag.x;
      if (Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved) {
        const goal = drag.start - (dx / innerWidth) * 2.4;
        turnGoal = clampTurn(goal);
        hover(null);
        return;
      }
    }
    hover(propAt(event.clientX, event.clientY), event.clientX, event.clientY);
  });

  canvas.addEventListener('pointerup', (event) => {
    const clicked = drag && !drag.moved;
    drag = null;
    if (!clicked) return;
    const prop = propAt(event.clientX, event.clientY);
    if (prop) {
      opener = null;
      go(prop.userData.index);
    }
  });

  canvas.addEventListener('pointercancel', () => {
    drag = null;
  });
  canvas.addEventListener('pointerleave', () => {
    if (!drag) hover(null);
  });

  // ---- loop

  addEventListener('resize', resize);
  resize();
  follow();

  registerTools(pages, header, {
    angle: () => turnGoal,
    turnTo(goal) {
      turnBase = goal;
      turnGoal = goal;
    },
  });

  const glow = new THREE.Color('#fff1d0');
  let last = performance.now();
  let clock = 0;
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(Math.max(0, time - last) / 1000, 0.1);
    last = time;
    clock += dt;

    const idle = reduceMotion || drag ? 0 : Math.sin(clock * 0.2) * 0.06;
    turn += (turnGoal + idle - turn) * Math.min(1, dt * 6);
    place(AZIMUTH + turn);

    for (const prop of props) {
      const data = prop.userData;
      const goal = prop === hovered || data.index === current ? 1 : 0;
      data.glow += (goal - data.glow) * Math.min(1, dt * 10);
      data.material.emissive.copy(glow);
      data.material.emissiveIntensity = data.glow * 0.22;
      prop.position.y = reduceMotion ? 0 : data.glow * 0.3;
    }

    if (!reduceMotion) {
      for (const fly of flies) {
        const { home, phase, speed } = fly.userData;
        const t = clock * speed + phase;
        fly.position.set(
          home.x + Math.sin(t) * 1.6,
          home.y + Math.sin(t * 1.7) * 0.8,
          home.z + Math.cos(t * 0.9) * 1.6,
        );
        fly.visible = Math.sin(t * 3.1) > -0.6;
      }
      lamp.intensity = 140 + Math.sin(clock * 7) * 2 + Math.sin(clock * 13) * 1;
    }

    renderer.render(scene, camera);
  });
}

start();
