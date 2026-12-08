// The router in 3D: a Three.js scene of the EG8041X6-10 built from named, editable parts.
// Settings (antenna angle, cover, view) only change through applyState(); live data only
// lights LEDs and ports and sends pulses, it never moves the camera or the settings.
// Measurements and assumptions: web/reference/dimensions.md. 1 unit = 10 mm.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export const DEFAULTS = Object.freeze({ schemaVersion: 1, antennaDeg: 90, inside: 0, view: "hero" });
// Each view is a direction to look from; the distance is fitted so the whole router shows.
export const VIEWS = {
  hero: { pos: [-17, 11, 21], target: [0, 6.5, -1.5] },
  front: { pos: [0, 5, 27], target: [0, 5.5, -1.5] },
  back: { pos: [6, 8, -25], target: [0, 5.5, -1.5] },
  top: { pos: [0, 31, 0.01], target: [0, 0, -2] },
};

/** A clean copy of a saved state, or null when anything is missing or out of range. */
export function validState(s) {
  if (!s || typeof s !== "object" || s.schemaVersion !== 1) return null;
  const { antennaDeg, inside, view } = s;
  if (!Number.isFinite(antennaDeg) || antennaDeg < 0 || antennaDeg > 90) return null;
  if (!Number.isFinite(inside) || inside < 0 || inside > 1) return null;
  if (view !== "free" && !(view in VIEWS)) return null;
  return { schemaVersion: 1, antennaDeg, inside, view };
}

// Close sRGB matches for the panel's oklch tokens (Three can't parse oklch).
const C = {
  shell: 0xf3f4f6, seam: 0x2a2f38, strip: 0x15181e, label: 0x7b8494, labelDark: 0xaab3c2,
  led: 0x4ade80, ledOff: 0x2b313b, los: 0xef6a5e,
  "5g": 0x19b3a6, "2g": 0xff8a3d, lan: 0xd9b23a, pon: 0xe5381f,
  down: 0xe5381f, up: 0x8f8a80, fiber: 0xe8c547, cable: 0x3d4a5c, pcb: 0x1b3a36, chip: 0x1a1d23,
};
const W = 15.5, D = 10.5, FEET = 0.35, BASE_TOP = 2.05, TOP = 3.85;

export function labelTexture(items, w, h, color, size = 30) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `600 ${size}px "Archivo Variable", system-ui, sans-serif`;
  for (const [text, x] of items) g.fillText(text, x * w, h / 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function pillSprite(text, color) {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 128;
  const g = cv.getContext("2d");
  g.fillStyle = "rgba(15,19,27,0.88)";
  g.beginPath(); g.roundRect(8, 16, 496, 96, 48); g.fill();
  g.fillStyle = "#" + new THREE.Color(color).getHexString();
  g.beginPath(); g.arc(64, 64, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#eef1f6"; g.textBaseline = "middle";
  g.font = `600 44px "Archivo Variable", system-ui, sans-serif`;
  g.fillText(text, 96, 66);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, opacity: 0 }));
  s.scale.set(6.4, 1.6, 1);
  s.renderOrder = 10;
  return s;
}
function ringTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  g.strokeStyle = "#fff"; g.lineWidth = 7;
  g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
  return new THREE.CanvasTexture(cv);
}

// Same feel as the 2D line map: more traffic, more and faster pulses.
export function pulseRate(bps) {
  if (bps == null || bps < 5e3) return { n: 0, dur: 0 };
  const n = Math.min(4, 1 + Math.max(0, Math.floor(Math.log10(bps / 1e4))));
  return { n, dur: Math.max(0.5, 3.6 - Math.log10(1 + bps / 1e5) * 1.15) };
}
export function blinkPeriod(bps) {
  if (bps == null || bps < 2e4) return 0;
  return Math.max(0.15, 1.1 - Math.log10(1 + bps / 1e5) * 0.35);
}

export function createRouterScene(canvas, { onUserMove, reduceMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
  camera.position.set(...VIEWS.hero.pos);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...VIEWS.hero.target);
  controls.enableDamping = !reduceMotion;
  controls.enablePan = false;
  controls.minDistance = 14; controls.maxDistance = 90;
  controls.maxPolarAngle = Math.PI * 0.47; // keep the camera above the desk
  controls.update();
  // Vertical swipes still scroll the page on phones; sideways drags turn the router.
  canvas.style.touchAction = "pan-y";

  // Lights: a soft key from the front-left that casts the shadow, a cool rim from behind.
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1f28, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-10, 22, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -20;
  key.shadow.camera.right = key.shadow.camera.top = 20;
  key.shadow.radius = 6; key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9db8ff, 1.1);
  rim.position.set(12, 8, -16);
  scene.add(rim);

  const desk = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.38 }));
  desk.rotation.x = -Math.PI / 2;
  desk.receiveShadow = true;
  scene.add(desk);

  const shellMat = new THREE.MeshPhysicalMaterial({ color: C.shell, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: C.strip, roughness: 0.25, metalness: 0.1 });
  const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };

  const router = new THREE.Group();
  router.name = "router";
  scene.add(router);

  // ── body: the base shell with the front LEDs and the back ports ──
  const body = new THREE.Group(); body.name = "body"; router.add(body);
  const baseH = BASE_TOP - FEET;
  const base = mesh(new RoundedBoxGeometry(W, baseH, D, 4, 0.5), shellMat, "base");
  base.position.y = FEET + baseH / 2;
  body.add(base);
  for (const [x, z] of [[-6.2, 3.8], [6.2, 3.8], [-6.2, -3.8], [6.2, -3.8]]) {
    const f = mesh(new THREE.CylinderGeometry(0.55, 0.6, FEET, 16), darkMat, "foot");
    f.position.set(x, FEET / 2, z); body.add(f);
  }

  // Front: a glossy strip with six LEDs and their names printed below.
  const ledNames = ["PWR", "PON", "LOS", "LAN", "2.4G", "5G"];
  const strip = mesh(new RoundedBoxGeometry(12.4, 0.62, 0.1, 2, 0.05), darkMat, "led-strip");
  strip.position.set(0, 1.42, D / 2 + 0.01);
  body.add(strip);
  const leds = {};
  ledNames.forEach((n, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: C.ledOff, emissive: n === "LOS" ? C.los : C.led, emissiveIntensity: 0 });
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), mat);
    l.rotation.x = Math.PI / 2;
    l.position.set(-5 + i * 2, 1.42, D / 2 + 0.09);
    l.name = `led-${n}`;
    body.add(l);
    leds[n] = l;
  });
  const frontLabels = new THREE.Mesh(
    new THREE.PlaneGeometry(12.4, 0.62),
    new THREE.MeshBasicMaterial({ map: labelTexture(ledNames.map((n, i) => [n, (i * 2 + 1.2) / 12.4]), 1024, 52, "#7b8494"), transparent: true }),
  );
  frontLabels.position.set(0, 0.78, D / 2 + 0.015);
  body.add(frontLabels);

  // Back: PON (SC/APC, green), LAN 1–4 with link lights, power.
  const back = -D / 2 - 0.01;
  const ports = {};
  const pon = mesh(new RoundedBoxGeometry(1.0, 1.0, 0.24, 2, 0.08), new THREE.MeshStandardMaterial({ color: 0x2fa36b, roughness: 0.5 }), "port-PON");
  pon.position.set(-5.7, 1.2, back); body.add(pon);
  ports.PON = pon;
  const lanX = [-3.8, -2.1, -0.4, 1.3];
  const lanLinks = [];
  lanX.forEach((x, i) => {
    const p = mesh(new THREE.BoxGeometry(1.35, 1.05, 0.2), darkMat, `port-LAN${i + 1}`);
    p.position.set(x, 1.15, back); body.add(p);
    const link = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: C.ledOff, emissive: C.lan, emissiveIntensity: 0 }));
    link.position.set(x - 0.35, 1.58, back - 0.1); body.add(link);
    lanLinks.push(link);
  });
  const power = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 20), darkMat, "port-power");
  power.rotation.x = Math.PI / 2; power.position.set(3.6, 1.15, back); body.add(power);
  // Seen from behind, the router's left is your right, so the labels run mirrored to x.
  const bu = (x) => 0.5 - x / 14;
  const backLabels = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 0.5),
    new THREE.MeshBasicMaterial({ map: labelTexture([["PON", bu(-5.7)], ...lanX.map((x, i) => [`LAN${i + 1}`, bu(x)]), ["POWER", bu(3.6)]], 1024, 36, "#7b8494", 24), transparent: true }),
  );
  backLabels.rotation.y = Math.PI;
  backLabels.position.set(0, 0.5, back - 0.005);
  body.add(backLabels);

  // ── board: revealed when the cover lifts; each chip tagged with the line it serves ──
  const board = new THREE.Group(); board.name = "board"; body.add(board);
  const pcb = mesh(new THREE.BoxGeometry(W - 1.2, 0.12, D - 1.2), new THREE.MeshStandardMaterial({ color: C.pcb, roughness: 0.6 }), "pcb");
  pcb.position.y = BASE_TOP + 0.06; board.add(pcb);
  const chipDefs = [
    { name: "PON", label: "Fiber (PON)", color: C.pon, x: -5.2, z: -2.8, w: 1.8, d: 1.4, ly: 6.1 },
    { name: "SoC", label: "Processor", color: 0x9aa3b2, x: 0, z: 0, w: 2.6, d: 2.6, ly: 3.1 },
    { name: "2g", label: "2.4 GHz radio", color: C["2g"], x: -4.2, z: 2.2, w: 1.9, d: 1.9, ly: 1.6 },
    { name: "5g", label: "5 GHz radio", color: C["5g"], x: 4.2, z: 2.2, w: 1.9, d: 1.9, ly: 1.6 },
    { name: "lan", label: "Cable ports", color: C.lan, x: 0.6, z: -3.3, w: 2.4, d: 1.1, ly: 4.6 },
  ];
  const chipLabels = [];
  for (const c of chipDefs) {
    const chip = mesh(new THREE.BoxGeometry(c.w, 0.32, c.d), new THREE.MeshStandardMaterial({ color: C.chip, roughness: 0.35 }), `chip-${c.name}`);
    chip.position.set(c.x, BASE_TOP + 0.28, c.z); board.add(chip);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(c.w * 0.6, 0.02, 0.18), new THREE.MeshBasicMaterial({ color: c.color }));
    tag.position.set(c.x, BASE_TOP + 0.45, c.z + c.d * 0.25); board.add(tag);
    const s = pillSprite(c.label, c.color);
    s.position.set(c.x, BASE_TOP + c.ly, c.z);
    s.visible = false; board.add(s);
    chipLabels.push(s);
  }

  // ── cover: the vented top shell; it lifts and tips back for "Look inside" ──
  const cover = new THREE.Group(); cover.name = "cover"; router.add(cover);
  cover.position.set(0, BASE_TOP, -D / 2); // pivot on the back edge
  const coverH = TOP - BASE_TOP;
  const shell = mesh(new RoundedBoxGeometry(W, coverH, D, 4, 0.6), shellMat, "cover-shell");
  shell.position.set(0, coverH / 2, D / 2);
  cover.add(shell);
  const vents = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.04, 3.4), darkMat, 32);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 32; i++) {
    const side = i < 16 ? -1 : 1, k = i % 16;
    m4.setPosition(side * (1.5 + k * 0.36), coverH + 0.005, D / 2 - 1.6);
    vents.setMatrixAt(i, m4);
  }
  vents.name = "vents"; cover.add(vents);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 0.05, D - 0.6), new THREE.MeshBasicMaterial({ color: C.seam }));
  seam.position.y = BASE_TOP; body.add(seam);

  // ── antennas: four paddles on hinges along the back edge; 0° lies flat, 90° stands up ──
  const antennaBands = ["2g", "5g", "5g", "2g"];
  const antennas = [-6.3, -2.1, 2.1, 6.3].map((x, i) => {
    const hinge = new THREE.Group();
    hinge.name = `antenna-${i + 1}`;
    hinge.position.set(x, BASE_TOP - 0.1, -D / 2 - 0.45);
    body.add(hinge);
    const knuckle = mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 20), darkMat, "knuckle");
    knuckle.rotation.z = Math.PI / 2; hinge.add(knuckle);
    const paddle = mesh(new RoundedBoxGeometry(1.15, 14, 0.42, 3, 0.2), shellMat, "paddle");
    paddle.position.y = 7.4; hinge.add(paddle);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.35, 0.45), new THREE.MeshBasicMaterial({ color: C[antennaBands[i]] }));
    collar.position.y = 1.0; hinge.add(collar);
    const tip = new THREE.Object3D(); tip.position.y = 14.2; hinge.add(tip);
    return { hinge, tip, band: antennaBands[i] };
  });

  // ── cables: yellow fiber from PON, grey patch cables from lit LAN ports ──
  const pulseGeo = new THREE.SphereGeometry(0.26, 12, 12);
  const downMat = new THREE.MeshBasicMaterial({ color: C.down });
  const upMat = new THREE.MeshBasicMaterial({ color: C.up });
  function cable(points, color, radius, name) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const tube = mesh(new THREE.TubeGeometry(curve, 64, radius, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.45 }), name);
    scene.add(tube);
    const pulses = [];
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(pulseGeo, i < 4 ? downMat : upMat);
      p.visible = false; scene.add(p);
      pulses.push(p);
    }
    return { curve, tube, pulses, rate: { down: { n: 0, dur: 0 }, up: { n: 0, dur: 0 } } };
  }
  const fiber = cable([[-5.7, 1.2, -5.4], [-5.7, 1.1, -6.8], [-6.6, 0.3, -9.2], [-9.5, 0.2, -12.5], [-18, 0.2, -15]], C.fiber, 0.17, "fiber");
  const lanCables = lanX.map((x, i) => {
    const c = cable([[x, 1.15, -5.4], [x, 1.05, -6.6], [x * 1.15 + 0.4, 0.3, -9.5], [x * 1.9 + i * 1.5, 0.22, -15.5]], C.cable, 0.2, `cable-LAN${i + 1}`);
    c.tube.visible = false;
    return c;
  });

  // ── Wi‑Fi: rings leave the antenna tips of each band, faster with more traffic ──
  const ringTex = ringTexture();
  const rings = antennas.map((a) =>
    Array.from({ length: 3 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: C[a.band], transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false; scene.add(s);
      return { s, t0: -1 };
    }),
  );

  // ── state ──
  let state = { ...DEFAULTS };
  const now = { antennaDeg: DEFAULTS.antennaDeg, inside: DEFAULTS.inside };
  let live = { online: true, bands: null, down: null, up: null, lan: 0 };
  let camTween = null;

  function goView(name, instant) {
    const v = VIEWS[name];
    if (!v) return;
    const target = new THREE.Vector3(...v.target);
    const dir = new THREE.Vector3(...v.pos).sub(target).normalize();
    // Fit a sphere around the router (antennas up, cables trimmed) inside the narrower field of view.
    const radius = name === "top" ? 10.5 : 12.5; // room for the Wi‑Fi rings above the antennas
    const vfov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const half = Math.min(vfov, Math.atan(Math.tan(vfov) * camera.aspect));
    const to = { pos: target.clone().addScaledVector(dir, (radius / Math.sin(half)) * 1.02), target };
    if (instant || reduceMotion) {
      camera.position.copy(to.pos); controls.target.copy(to.target); controls.update();
      camTween = null;
    } else {
      camTween = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t: 0 };
    }
  }

  /** The one path for every settings change: sliders, view buttons, saved state and Reset. */
  function applyState(next, { instant = false } = {}) {
    const clean = validState({ ...state, ...next });
    if (!clean) return false;
    const viewChanged = clean.view !== state.view;
    state = clean;
    if (instant || reduceMotion) { now.antennaDeg = clean.antennaDeg; now.inside = clean.inside; }
    if (clean.view !== "free" && (viewChanged || instant)) goView(clean.view, instant);
    return true;
  }

  let userDragging = false;
  controls.addEventListener("start", () => { userDragging = true; camTween = null; });
  controls.addEventListener("end", () => {
    if (userDragging && state.view !== "free") { state = { ...state, view: "free" }; onUserMove?.(state); }
    userDragging = false;
  });

  function setLive(next) {
    live = { ...live, ...next };
    fiber.rate = { down: pulseRate(live.online ? live.down : null), up: pulseRate(live.online ? live.up : null) };
    const lanN = Math.min(4, live.lan ?? 0);
    lanCables.forEach((c, i) => {
      c.tube.visible = i < lanN;
      // The router counts the LAN line as a whole; the busiest is drawn on LAN 1.
      c.rate = i === 0 && lanN ? { down: pulseRate(live.bands?.lan?.down), up: pulseRate(live.bands?.lan?.up) } : { down: { n: 0 }, up: { n: 0 } };
      lanLinks[i].material.emissiveIntensity = i < lanN ? 2.2 : 0;
    });
  }

  // ── loop ──
  const clock = new THREE.Clock();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function ledLevel(on, period, t) {
    if (!on) return 0;
    if (!period || reduceMotion) return 2.4;
    return Math.sin((t / period) * Math.PI * 2) > -0.2 ? 2.4 : 0.35;
  }
  function placePulses(c, t) {
    let k = 0;
    for (const dir of ["down", "up"]) {
      const r = c.rate[dir];
      for (let i = 0; i < 4; i++, k++) {
        const p = c.pulses[k];
        p.visible = !reduceMotion && c.tube.visible && r.n > i;
        if (!p.visible) continue;
        let f = ((t / r.dur) + i / r.n + (dir === "up" ? 0.5 / r.n : 0)) % 1;
        if (dir === "down") f = 1 - f; // download travels in, toward the router
        c.curve.getPointAt(f, p.position);
      }
    }
  }
  const tipPos = new THREE.Vector3();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;

    // settings ease toward their targets
    const k = 1 - Math.exp(-dt * 9);
    now.antennaDeg += (state.antennaDeg - now.antennaDeg) * k;
    now.inside += (state.inside - now.inside) * k;
    if (Math.abs(state.antennaDeg - now.antennaDeg) < 0.05) now.antennaDeg = state.antennaDeg;
    if (Math.abs(state.inside - now.inside) < 0.002) now.inside = state.inside;
    for (const a of antennas) a.hinge.rotation.x = -THREE.MathUtils.degToRad(90 - now.antennaDeg);
    cover.position.y = BASE_TOP + now.inside * 4.2;
    cover.rotation.x = -now.inside * 0.42;
    for (const s of chipLabels) { s.visible = now.inside > 0.15; s.material.opacity = Math.min(1, (now.inside - 0.15) * 2); }

    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt / 0.7);
      const e = ease(camTween.t);
      camera.position.lerpVectors(camTween.from.pos, camTween.to.pos, e);
      controls.target.lerpVectors(camTween.from.target, camTween.to.target, e);
      if (camTween.t >= 1) camTween = null;
    }
    controls.update();

    // live: LEDs
    const b = live.bands;
    const sum = (x) => (b?.[x] ? (b[x].down ?? 0) + (b[x].up ?? 0) : null);
    const lv = {
      PWR: [true, 0], PON: [live.online, 0], LOS: [!live.online, 0],
      LAN: [(live.lan ?? 0) > 0, blinkPeriod(sum("lan"))], "2.4G": [true, blinkPeriod(sum("2g"))], "5G": [true, blinkPeriod(sum("5g"))],
    };
    for (const n of ledNames) {
      const level = ledLevel(lv[n][0], lv[n][1], t);
      leds[n].material.emissiveIntensity = level;
      leds[n].material.color.setHex(level ? (n === "LOS" ? C.los : C.led) : C.ledOff);
    }

    // live: pulses on the cables
    placePulses(fiber, t);
    lanCables.forEach((c) => placePulses(c, t));

    // live: Wi‑Fi rings
    antennas.forEach((a, ai) => {
      const r = pulseRate(live.online ? sum(a.band) : null);
      const period = r.n ? r.dur / r.n : 0;
      a.tip.getWorldPosition(tipPos);
      for (const [ri, ring] of rings[ai].entries()) {
        if (!period || reduceMotion) { ring.s.visible = false; continue; }
        const life = 1.6, p = ((t + ri * (life / 3) + ai * 0.37) % life) / life;
        ring.s.visible = true;
        ring.s.position.copy(tipPos);
        ring.s.scale.setScalar(1 + p * 6);
        ring.s.material.opacity = (1 - p) * 0.55;
      }
    });

    renderer.render(scene, camera);
  }

  // Only draw while the panel is on screen and the tab is visible.
  let onScreen = true, running = false;
  const sync = () => {
    const want = onScreen && document.visibilityState === "visible";
    if (want === running) return;
    running = want;
    if (want) clock.getDelta();
    renderer.setAnimationLoop(want ? frame : null);
  };
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); });
  io.observe(canvas);
  document.addEventListener("visibilitychange", sync);

  function resize(w, h) {
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow boxes pull the camera back so the whole router, antennas up, stays in frame.
    camera.fov = w / h < 1.1 ? 42 : 32;
    camera.updateProjectionMatrix();
    if (state.view !== "free") goView(state.view, true); // refit on resize, unless the visitor placed the camera
    if (!running) renderer.render(scene, camera);
  }

  function dispose() {
    renderer.setAnimationLoop(null);
    io.disconnect();
    document.removeEventListener("visibilitychange", sync);
    controls.dispose();
    scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
    });
    envRT.dispose(); pmrem.dispose(); ringTex.dispose();
    renderer.dispose();
  }

  goView(DEFAULTS.view, true);
  sync();
  return { applyState, setLive, resize, dispose, getState: () => ({ ...state }), parts: { body, cover, board, antennas: antennas.map((a) => a.hinge), fiber: fiber.tube } };
}
