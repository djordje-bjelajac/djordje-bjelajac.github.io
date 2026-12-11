// The room: one blocky room with a screen and a row of buttons.
// The text comes from the sections in index.html. Nothing here holds content.

import * as THREE from './vendor/three.module.min.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- content

function readPages() {
  return [...document.querySelectorAll('#content section')].map((section) => {
    const blocks = [];
    for (const el of section.querySelectorAll('p, li')) {
      const link = el.tagName === 'LI' ? el.querySelector('a') : null;
      blocks.push({
        text: el.textContent.replace(/\s+/g, ' ').trim(),
        href: link ? link.href : null,
      });
    }
    const heading = section.querySelector('h2');
    return {
      label: (section.dataset.button || heading.textContent).trim(),
      title: heading.textContent.trim(),
      blocks,
    };
  });
}

function wrap(text, cols) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > cols) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// --------------------------------------------------------------- textures

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// A 16 by 16 block face, drawn pixel by pixel and never smoothed.
function blockTexture(paint, size = 16) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function speckle(ctx, size, [r, g, b], spread, rand) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = 1 + (rand() - 0.5) * spread;
      ctx.fillStyle = `rgb(${(r * k) | 0}, ${(g * k) | 0}, ${(b * k) | 0})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

// Positive amounts lighten, negative amounts darken.
function shade(ctx, x, y, w, h, amount) {
  ctx.fillStyle =
    amount > 0 ? `rgba(255, 255, 255, ${amount})` : `rgba(0, 0, 0, ${-amount})`;
  ctx.fillRect(x, y, w, h);
}

function bevel(ctx, size, light, dark) {
  shade(ctx, 0, 0, size, 1, light);
  shade(ctx, 0, 0, 1, size, light);
  shade(ctx, 0, size - 1, size, 1, -dark);
  shade(ctx, size - 1, 0, 1, size, -dark);
}

function makeTextures() {
  return {
    wall: blockTexture((ctx, n) => {
      const rand = random(11);
      speckle(ctx, n, [138, 146, 150], 0.16, rand);
      for (let i = 0; i < 6; i++) {
        shade(ctx, (rand() * n) | 0, (rand() * n) | 0, 2, 1, -0.18);
      }
      bevel(ctx, n, 0.14, 0.26);
    }),
    floor: blockTexture((ctx, n) => {
      const rand = random(23);
      speckle(ctx, n, [150, 106, 64], 0.14, rand);
      for (let plank = 0; plank < 4; plank++) {
        shade(ctx, 0, plank * 4 + 3, n, 1, -0.32);
        shade(ctx, (plank * 5 + 3) % n, plank * 4, 1, 3, -0.26);
      }
    }),
    ceiling: blockTexture((ctx, n) => {
      speckle(ctx, n, [84, 88, 98], 0.14, random(31));
      bevel(ctx, n, 0.08, 0.3);
    }),
    frame: blockTexture((ctx, n) => {
      speckle(ctx, n, [46, 50, 60], 0.2, random(41));
      bevel(ctx, n, 0.16, 0.4);
    }),
    crate: blockTexture((ctx, n) => {
      speckle(ctx, n, [176, 130, 74], 0.14, random(53));
      shade(ctx, 0, 0, n, 2, -0.3);
      shade(ctx, 0, n - 2, n, 2, -0.3);
      shade(ctx, 0, 2, 2, n - 4, -0.3);
      shade(ctx, n - 2, 2, 2, n - 4, -0.3);
      for (let i = 2; i < n - 2; i++) shade(ctx, i, i, 2, 1, -0.22);
    }),
    pot: blockTexture((ctx, n) => {
      speckle(ctx, n, [156, 88, 62], 0.12, random(61));
      shade(ctx, 0, 0, n, 3, 0.12);
      bevel(ctx, n, 0.1, 0.3);
    }),
    leaves: blockTexture((ctx, n) => {
      const rand = random(71);
      speckle(ctx, n, [62, 142, 76], 0.5, rand);
      for (let i = 0; i < 14; i++) {
        shade(ctx, (rand() * n) | 0, (rand() * n) | 0, 1, 1, -0.4);
      }
    }),
    lamp: blockTexture((ctx, n) => {
      speckle(ctx, n, [255, 232, 160], 0.08, random(83));
      bevel(ctx, n, 0.3, 0.18);
    }),
  };
}

function tiled(texture, x, y) {
  const copy = texture.clone();
  copy.userData = {};
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}

// The front of a button: chunky pixels for the face, sharp text on top.
function buttonFace(width, height, color, draw) {
  const unit = 8;
  const canvas = document.createElement('canvas');
  canvas.height = 128;
  canvas.width = Math.round(((width / height) * 128) / unit) * unit;
  const ctx = canvas.getContext('2d');
  const rand = random(width * 1000 + color[0]);
  for (let y = 0; y < canvas.height; y += unit) {
    for (let x = 0; x < canvas.width; x += unit) {
      const k = 1 + (rand() - 0.5) * 0.12;
      const [r, g, b] = color;
      ctx.fillStyle = `rgb(${(r * k) | 0}, ${(g * k) | 0}, ${(b * k) | 0})`;
      ctx.fillRect(x, y, unit, unit);
    }
  }
  shade(ctx, 0, 0, canvas.width, unit, 0.3);
  shade(ctx, 0, 0, unit, canvas.height, 0.3);
  shade(ctx, 0, canvas.height - unit, canvas.width, unit, -0.35);
  shade(ctx, canvas.width - unit, 0, unit, canvas.height, -0.35);
  draw(ctx, canvas.width, canvas.height, unit);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function drawLabel(text) {
  return (ctx, w, h) => {
    let size = 54;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    do {
      ctx.font = `bold ${size}px ${FONT}`;
      size -= 2;
    } while (ctx.measureText(text).width > w - 40 && size > 16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(text, w / 2 + 3, h / 2 + 5);
    ctx.fillStyle = '#fdfbf3';
    ctx.fillText(text, w / 2, h / 2 + 2);
  };
}

// An arrow built from stacked rows, so it stays blocky.
function drawArrow(direction) {
  return (ctx, w, h, unit) => {
    const rows = 5;
    const top = (h - rows * unit) / 2;
    for (let i = 0; i < rows; i++) {
      const row = direction < 0 ? i : rows - 1 - i;
      const half = (row + 1) * unit;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(w / 2 - half + 3, top + i * unit + 4, half * 2, unit);
      ctx.fillStyle = '#fdfbf3';
      ctx.fillRect(w / 2 - half, top + i * unit, half * 2, unit);
    }
  };
}

// ----------------------------------------------------------------- screen

const FONT =
  'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
const SCREEN = {
  scale: 160, // canvas pixels per world unit
  font: 26,
  lineHeight: 32,
  pad: 24,
  header: 48,
  background: '#07110c',
  text: '#a6f7c2',
  dim: '#4f8f69',
  link: '#ffd866',
  speed: 220, // characters per second
};

class Terminal {
  constructor(width, height, name) {
    this.name = name;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(width * SCREEN.scale);
    this.canvas.height = Math.round(height * SCREEN.scale);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.font = `bold ${SCREEN.font}px ${FONT}`;
    this.charWidth = this.ctx.measureText('M').width;
    this.cols = Math.floor(
      (this.canvas.width - SCREEN.pad * 2) / this.charWidth,
    );
    this.top = SCREEN.header + 20;
    // The last line of the screen is kept for the scroll hints.
    this.rows = Math.floor(
      (this.canvas.height - this.top - 16 - SCREEN.lineHeight) /
        SCREEN.lineHeight,
    );
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.lines = [];
    this.links = [];
    this.title = '';
    this.total = 0;
    this.revealed = 0;
    this.scroll = 0;
    this.hover = null;
    this.clock = 0;
    this.dirty = true;
  }

  show(page) {
    this.title = page.title;
    this.lines = [];
    page.blocks.forEach((block, i) => {
      const previous = page.blocks[i - 1];
      if (previous && !(block.href && previous.href)) {
        this.lines.push({ text: '' });
      }
      if (block.href) {
        this.lines.push({ text: `> ${block.text}`, href: block.href });
      } else {
        for (const text of wrap(block.text, this.cols)) {
          this.lines.push({ text });
        }
      }
    });
    this.total = this.lines.reduce((sum, line) => sum + line.text.length, 0);
    this.revealed = reduceMotion ? this.total : 0;
    this.scroll = 0;
    this.dirty = true;
  }

  get typing() {
    return this.revealed < this.total;
  }

  get maxScroll() {
    return Math.max(0, this.lines.length - this.rows);
  }

  scrollTo(line) {
    const next = Math.min(this.maxScroll, Math.max(0, Math.round(line)));
    if (next !== this.scroll) {
      this.scroll = next;
      this.dirty = true;
    }
  }

  skip() {
    if (this.typing) {
      this.revealed = this.total;
      this.dirty = true;
    }
  }

  setHover(link) {
    if (link !== this.hover) {
      this.hover = link;
      this.dirty = true;
    }
  }

  // The link under a point on the screen, given as texture coordinates.
  linkAt(uv) {
    const x = uv.x * this.canvas.width;
    const y = (1 - uv.y) * this.canvas.height;
    return (
      this.links.find(
        (l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h,
      ) || null
    );
  }

  update(dt) {
    const blink = Math.floor(this.clock * 2);
    this.clock += dt;
    if (this.typing) {
      this.revealed = Math.min(this.total, this.revealed + dt * SCREEN.speed);
      this.dirty = true;
    }
    if (Math.floor(this.clock * 2) !== blink) this.dirty = true;
    if (this.dirty) {
      this.draw();
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  draw() {
    const { ctx, canvas } = this;
    const { pad, lineHeight } = SCREEN;
    const on = Math.floor(this.clock * 2) % 2 === 0;

    ctx.fillStyle = SCREEN.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = SCREEN.text;
    ctx.fillRect(0, 0, canvas.width, SCREEN.header);
    ctx.font = `bold ${SCREEN.font}px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = SCREEN.background;
    ctx.fillText(this.name.toUpperCase(), pad, SCREEN.header / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillText(
      this.title.toUpperCase(),
      canvas.width - pad,
      SCREEN.header / 2 + 1,
    );
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    this.links = [];
    let budget = Math.floor(this.revealed);
    let cursor = { x: pad, y: this.top };
    this.lines.forEach((line, i) => {
      const shown = line.text.slice(0, Math.max(0, budget));
      budget -= line.text.length;
      const row = i - this.scroll;
      if (row < 0 || row >= this.rows) return;
      const y = this.top + row * lineHeight;
      if (shown || budget + line.text.length >= 0) {
        cursor = { x: pad + shown.length * this.charWidth, y };
      }
      if (!shown) return;
      if (line.href) {
        const w = line.text.length * this.charWidth;
        const link = { x: pad, y, w, h: lineHeight, href: line.href };
        this.links.push(link);
        const hot = this.hover && this.hover.href === line.href;
        if (hot) {
          ctx.fillStyle = SCREEN.link;
          ctx.fillRect(pad - 6, y - 3, w + 12, lineHeight);
        }
        ctx.fillStyle = hot ? SCREEN.background : SCREEN.link;
        ctx.fillText(shown, pad, y);
        if (!hot) {
          ctx.fillRect(
            pad + this.charWidth * 2,
            y + SCREEN.font + 1,
            Math.max(0, shown.length - 2) * this.charWidth,
            2,
          );
        }
      } else {
        ctx.fillStyle = SCREEN.text;
        ctx.fillText(shown, pad, y);
      }
    });

    if (on || this.typing) {
      ctx.fillStyle = SCREEN.text;
      ctx.fillRect(cursor.x + 2, cursor.y, this.charWidth, SCREEN.font);
    }

    // What's above and below the visible rows.
    const hints = [];
    if (this.scroll > 0) hints.push('more above');
    if (this.scroll < this.maxScroll) hints.push('more below');
    ctx.fillStyle = SCREEN.dim;
    ctx.textAlign = 'right';
    ctx.fillText(
      hints.join(' / '),
      canvas.width - pad,
      this.top + this.rows * lineHeight + 4,
    );
    ctx.textAlign = 'left';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < canvas.height; y += 4) {
      ctx.fillRect(0, y, canvas.width, 1);
    }
  }
}

// ------------------------------------------------------------------- room

const DEPTH = 14;
const LAYOUTS = {
  // Wide windows: a low, wide screen.
  landscape: { roomW: 9, roomH: 6, screenW: 7, screenH: 3.8 },
  // Phones held upright: a narrow, tall screen.
  portrait: { roomW: 7, roomH: 9, screenW: 4.2, screenH: 6.2 },
};
const SCREEN_BOTTOM = 1.6;
const BUTTON = { y: 0.95, height: 0.5, depth: 0.3, gap: 0.12 };
const COLORS = [
  [62, 160, 152],
  [214, 158, 62],
  [208, 104, 80],
  [122, 118, 196],
  [96, 168, 92],
];
const GRAY = [128, 134, 144];

function buildRoom(layout, pages, name, textures, maxAnisotropy) {
  const { roomW, roomH, screenW, screenH } = layout;
  const group = new THREE.Group();
  const lambert = (map) => new THREE.MeshLambertMaterial({ map });

  const plane = (w, h, texture) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      lambert(tiled(texture, w, h)),
    );
  const floor = plane(roomW, DEPTH, textures.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, DEPTH / 2);
  const ceiling = plane(roomW, DEPTH, textures.ceiling);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, roomH, DEPTH / 2);
  const back = plane(roomW, roomH, textures.wall);
  back.position.set(0, roomH / 2, 0);
  const front = plane(roomW, roomH, textures.wall);
  front.rotation.y = Math.PI;
  front.position.set(0, roomH / 2, DEPTH);
  const left = plane(DEPTH, roomH, textures.wall);
  left.rotation.y = Math.PI / 2;
  left.position.set(-roomW / 2, roomH / 2, DEPTH / 2);
  const right = plane(DEPTH, roomH, textures.wall);
  right.rotation.y = -Math.PI / 2;
  right.position.set(roomW / 2, roomH / 2, DEPTH / 2);
  group.add(floor, ceiling, back, front, left, right);

  const block = (texture, x, y, z, size = 1) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      lambert(texture),
    );
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // Crates along one wall, a plant along the other, clear of the buttons.
  const edge = roomW / 2 - 0.5;
  block(textures.crate, -edge, 0.5, 2.5);
  block(textures.crate, -edge, 0.5, 3.5);
  block(textures.crate, -edge, 1.5, 2.5);
  block(textures.pot, edge, 0.5, 2.5);
  block(textures.leaves, edge, 1.5, 2.5);
  block(textures.leaves, edge, 2.5, 2.5);

  // The lamp: a glowing block hanging from the ceiling, with the light in it.
  const lampY = roomH - 1;
  block(textures.frame, 0, roomH - 0.25, 4, 0.5);
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.5, 1),
    new THREE.MeshBasicMaterial({ map: textures.lamp }),
  );
  lamp.position.set(0, lampY + 0.25, 4);
  group.add(lamp);
  const light = new THREE.PointLight(0xffe6b8, 26, 0, 1.6);
  light.position.set(0, lampY - 0.3, 4);
  group.add(light);

  // The screen and its frame.
  const terminal = new Terminal(screenW, screenH, name);
  terminal.texture.anisotropy = maxAnisotropy;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH),
    new THREE.MeshBasicMaterial({ map: terminal.texture }),
  );
  screen.position.set(0, SCREEN_BOTTOM + screenH / 2, 0.12);
  screen.userData = { kind: 'screen' };
  group.add(screen);

  const rim = 0.25;
  const bar = (w, h, x, y) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.3),
      lambert(tiled(textures.frame, w / rim, h / rim)),
    );
    mesh.position.set(x, y, 0.15);
    group.add(mesh);
  };
  const midY = SCREEN_BOTTOM + screenH / 2;
  bar(screenW + rim * 2, rim, 0, SCREEN_BOTTOM - rim / 2);
  bar(screenW + rim * 2, rim, 0, SCREEN_BOTTOM + screenH + rim / 2);
  bar(rim, screenH, -screenW / 2 - rim / 2, midY);
  bar(rim, screenH, screenW / 2 + rim / 2, midY);

  // The buttons: one per page, then scroll up and scroll down.
  const specs = [
    ...pages.map((page, index) => ({
      kind: 'page',
      index,
      weight: 2.4,
      color: COLORS[index % COLORS.length],
      draw: drawLabel(page.label.toUpperCase()),
    })),
    {
      kind: 'scroll',
      direction: -1,
      weight: 1,
      color: GRAY,
      draw: drawArrow(-1),
    },
    {
      kind: 'scroll',
      direction: 1,
      weight: 1,
      color: GRAY,
      draw: drawArrow(1),
    },
  ];
  const rowW = screenW + rim * 2;
  const weights = specs.reduce((sum, spec) => sum + spec.weight, 0);
  const unitW = (rowW - BUTTON.gap * (specs.length - 1)) / weights;
  const buttons = [];
  let x = -rowW / 2;
  for (const spec of specs) {
    const w = unitW * spec.weight;
    const [r, g, b] = spec.color;
    const side = new THREE.MeshLambertMaterial({
      color: new THREE.Color(`rgb(${r}, ${g}, ${b})`),
    });
    const face = new THREE.MeshLambertMaterial({
      map: buttonFace(w, BUTTON.height, spec.color, spec.draw),
      emissive: 0xffffff,
      emissiveIntensity: 0,
    });
    face.emissiveMap = face.map;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, BUTTON.height, BUTTON.depth),
      [side, side, side, side, face, side],
    );
    mesh.position.set(x + w / 2, BUTTON.y, BUTTON.depth / 2);
    mesh.userData = { ...spec, face, press: 0, glow: 0 };
    group.add(mesh);
    buttons.push(mesh);
    x += w + BUTTON.gap;
  }

  return { group, terminal, screen, buttons };
}

function dispose(group) {
  group.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    for (const material of [].concat(object.material)) {
      for (const key of ['map', 'emissiveMap']) {
        if (material[key] && material[key].userData.shared !== true) {
          material[key].dispose();
        }
      }
      material.dispose();
    }
  });
}

// ------------------------------------------------------------------ start

function start() {
  const canvas = document.getElementById('room');
  const pages = readPages();
  if (!canvas || !pages.length) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  } catch (error) {
    return; // No WebGL: the plain page stays.
  }
  document.documentElement.classList.add('has-room');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const name = document.querySelector('#content h1').textContent.trim();
  const textures = makeTextures();
  for (const texture of Object.values(textures)) texture.userData.shared = true;
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d0c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.5));
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);

  // A page's address is its button label: #about, #writing, #links.
  const slug = (page) => page.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fromHash = () =>
    Math.max(
      0,
      pages.findIndex((page) => `#${slug(page)}` === location.hash),
    );

  let room = null;
  let mode = null;
  let current = fromHash();
  const home = new THREE.Vector3();
  const look = new THREE.Vector3();
  const pointer = new THREE.Vector2(0, 0); // where the pointer is, -1 to 1
  const sway = new THREE.Vector2(0, 0); // where the camera has eased to

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const next = aspect < 0.8 ? 'portrait' : 'landscape';
    if (next !== mode) {
      const rebuilt = room !== null;
      mode = next;
      if (room) {
        scene.remove(room.group);
        dispose(room.group);
      }
      room = buildRoom(LAYOUTS[mode], pages, name, textures, maxAnisotropy);
      scene.add(room.group);
      room.terminal.show(pages[current]);
      // A rebuilt room shouldn't type the page out again.
      if (rebuilt) room.terminal.skip();
    }

    // Stand far enough back to see the whole back wall, or at least the
    // screen and the buttons when the window is narrow.
    const { roomH, screenW } = LAYOUTS[mode];
    const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const forHeight = roomH / 0.9 / 2 / slope;
    const forWidth = (screenW + 1.3) / 2 / (slope * aspect);
    const distance = Math.min(DEPTH - 1, Math.max(forHeight, forWidth));
    home.set(0, roomH / 2, distance);
    look.set(0, roomH / 2, 0);
  }

  function showPage(index) {
    current = index;
    room.terminal.show(pages[index]);
  }

  function press(button) {
    button.userData.press = 1;
    if (button.userData.kind === 'page') {
      showPage(button.userData.index);
      history.replaceState(null, '', `#${slug(pages[current])}`);
    } else {
      const step = Math.max(1, room.terminal.rows - 2);
      room.terminal.scrollTo(
        room.terminal.scroll + button.userData.direction * step,
      );
    }
  }

  // ---- pointer

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  let down = null; // what the press started on, and where

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects([room.screen, ...room.buttons])[0];
    if (!hit) return null;
    const link =
      hit.object === room.screen ? room.terminal.linkAt(hit.uv) : null;
    return { object: hit.object, uv: hit.uv, link };
  }

  canvas.addEventListener('pointermove', (event) => {
    const hit = pick(event);
    if (event.pointerType === 'mouse') pointer.copy(ndc);
    if (
      down &&
      down.object === room.screen &&
      hit &&
      hit.object === room.screen
    ) {
      // Dragging on the screen scrolls it.
      const lines =
        ((hit.uv.y - down.uv.y) * room.terminal.canvas.height) /
        SCREEN.lineHeight;
      if (Math.abs(lines) >= 1) down.dragged = true;
      if (down.dragged) room.terminal.scrollTo(down.scroll + lines);
      return;
    }
    hovered = hit && hit.object !== room.screen ? hit.object : null;
    room.terminal.setHover(hit ? hit.link : null);
    canvas.style.cursor = hovered || (hit && hit.link) ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', (event) => {
    const hit = pick(event);
    down = hit
      ? { object: hit.object, uv: hit.uv.clone(), scroll: room.terminal.scroll }
      : null;
    if (hit) canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointerup', (event) => {
    const hit = pick(event);
    const started = down;
    down = null;
    if (!started || !hit || hit.object !== started.object || started.dragged) {
      return;
    }
    if (hit.object !== room.screen) {
      press(hit.object);
    } else if (room.terminal.typing) {
      room.terminal.skip();
    } else if (hit.link) {
      window.open(hit.link.href, '_blank', 'noopener');
    }
  });

  canvas.addEventListener('pointercancel', () => {
    down = null;
  });

  canvas.addEventListener('pointerleave', () => {
    pointer.set(0, 0);
    hovered = null;
    room.terminal.setHover(null);
  });

  let wheel = 0;
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      wheel += event.deltaY / 40;
      const lines = Math.trunc(wheel);
      if (lines) {
        wheel -= lines;
        room.terminal.scrollTo(room.terminal.scroll + lines);
      }
    },
    { passive: false },
  );

  // ---- keyboard: digits pick a page, arrows scroll, Enter skips the typing

  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const terminal = room.terminal;
    const digit = Number(event.key);
    if (digit >= 1 && digit <= pages.length) {
      press(room.buttons[digit - 1]);
    } else if (event.key === 'ArrowDown') {
      terminal.scrollTo(terminal.scroll + 1);
    } else if (event.key === 'ArrowUp') {
      terminal.scrollTo(terminal.scroll - 1);
    } else if (event.key === 'PageDown') {
      terminal.scrollTo(terminal.scroll + terminal.rows - 2);
    } else if (event.key === 'PageUp') {
      terminal.scrollTo(terminal.scroll - terminal.rows + 2);
    } else if (event.key === 'Enter' || event.key === ' ') {
      terminal.skip();
    } else {
      return;
    }
    event.preventDefault();
  });

  // ---- loop

  addEventListener('hashchange', () => {
    if (fromHash() !== current) showPage(fromHash());
  });
  addEventListener('resize', resize);
  resize();

  let last = performance.now();
  renderer.setAnimationLoop((time) => {
    const dt = Math.min(Math.max(0, time - last) / 1000, 0.1);
    last = time;

    room.terminal.update(dt);

    for (const button of room.buttons) {
      const data = button.userData;
      data.press = Math.max(0, data.press - dt * 5);
      button.position.z = BUTTON.depth / 2 - 0.12 * data.press;
      const active = data.kind === 'page' && data.index === current;
      const target = active ? 0.42 : button === hovered ? 0.22 : 0;
      data.glow += (target - data.glow) * Math.min(1, dt * 12);
      data.face.emissiveIntensity = data.glow;
    }

    // The camera leans a little toward the pointer.
    const ease = reduceMotion ? 0 : Math.min(1, dt * 4);
    sway.lerp(pointer, ease);
    camera.position.set(home.x + sway.x * 0.5, home.y + sway.y * 0.3, home.z);
    camera.lookAt(look.x + sway.x * 0.9, look.y + sway.y * 0.5, look.z);

    renderer.render(scene, camera);
  });
}

start();
