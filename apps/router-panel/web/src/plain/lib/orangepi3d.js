// The Orange Pi PC in 3D: the homelab's board on brass standoffs, built from named parts.
// Settings (view, heatsink lift) only change through applyState(); live data lights the LEDs,
// warms the processor, sends pulses down the network cable and fills the labels. It never moves
// the camera or the settings. Measurements: web/reference/dimensions.md. 1 unit = 5 mm.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { labelTexture, pulseRate, blinkPeriod } from "../../lib/router3d.js";

export const DEFAULTS = Object.freeze({ schemaVersion: 1, inside: 0, view: "hero" });
export const VIEWS = {
  hero: { pos: [-15, 13, 17], target: [0.6, 1.8, 0] },
  front: { pos: [0, 6, 24], target: [0, 2, 0] },
  ports: { pos: [24, 7, 6], target: [1, 2, 0] },
  top: { pos: [0, 28, 0.01], target: [0.5, 0, 0] },
};

export function validState(s) {
  if (!s || typeof s !== "object" || s.schemaVersion !== 1) return null;
  const { inside, view } = s;
  if (!Number.isFinite(inside) || inside < 0 || inside > 1) return null;
  if (view !== "free" && !(view in VIEWS)) return null;
  return { schemaVersion: 1, inside, view };
}

const C = {
  pcb: 0x1d4a34, pad: 0xc9a54a, silk: "#e9e4d6", chip: 0x16171a, metal: 0xc7cbd1, alu: 0xb9bec6,
  plastic: 0x15161a, white: 0xeeeae0, brass: 0xc9a04a, cable: 0x3b6fb6, power: 0x1b1c1f, sd: 0x2a2d35,
  pwr: 0xff3b2f, status: 0x3ee07a, link: 0x3ee07a, act: 0xffa53a, off: 0x2b2d31,
  down: 0xe5381f, up: 0x8f8a80, heat: 0xff5a1f,
};
const W = 17, D = 11, T = 0.32, STAND = 2, TOP = STAND + T; // board 85 × 55 × 1.6 mm on 10 mm standoffs

// A label that can be redrawn when the numbers change.
function liveLabel(color) {
  const cv = document.createElement("canvas");
  cv.width = 640; cv.height = 128;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, opacity: 0 }));
  s.scale.set(7.2, 1.44, 1);
  s.renderOrder = 10;
  s.visible = false;
  let last = "";
  s.userData.draw = (text) => {
    if (text === last) return;
    last = text;
    const g = cv.getContext("2d");
    g.clearRect(0, 0, cv.width, cv.height);
    g.font = `600 44px "Archivo Variable", system-ui, sans-serif`;
    const w = Math.min(cv.width - 16, g.measureText(text).width + 120);
    g.fillStyle = "rgba(18,17,16,0.9)";
    g.beginPath(); g.roundRect((cv.width - w) / 2, 16, w, 96, 48); g.fill();
    g.fillStyle = "#" + new THREE.Color(color).getHexString();
    g.beginPath(); g.arc((cv.width - w) / 2 + 48, 64, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#efebe2"; g.textBaseline = "middle";
    g.fillText(text, (cv.width - w) / 2 + 80, 66);
    tex.needsUpdate = true;
  };
  return s;
}

export function createPiScene(canvas, { onUserMove, reduceMotion = false } = {}) {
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
  scene.environmentIntensity = 0.6;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduceMotion;
  controls.enablePan = false;
  controls.minDistance = 10; controls.maxDistance = 70;
  controls.maxPolarAngle = Math.PI * 0.47;
  canvas.style.touchAction = "pan-y";

  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x1a1816, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-9, 20, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -16;
  key.shadow.camera.right = key.shadow.camera.top = 16;
  key.shadow.radius = 5; key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9b0, 0.9);
  rim.position.set(12, 8, -14);
  scene.add(rim);

  const desk = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.36 }));
  desk.rotation.x = -Math.PI / 2;
  desk.receiveShadow = true;
  scene.add(desk);

  const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };
  const std = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const metal = std(C.metal, 0.3, 0.85), plastic = std(C.plastic, 0.45), chipMat = std(C.chip, 0.35);

  const pi = new THREE.Group(); pi.name = "orangepi"; scene.add(pi);

  // ── board: the green PCB on four brass standoffs, gold-ringed mounting holes, printed name ──
  const board = new THREE.Group(); board.name = "board"; pi.add(board);
  const pcb = mesh(new RoundedBoxGeometry(W, T, D, 2, 0.12), std(C.pcb, 0.55), "pcb");
  pcb.position.y = STAND + T / 2; board.add(pcb);
  const holes = [[-7.7, -4.7], [7.7, -4.7], [-7.7, 4.7], [7.7, 4.7]];
  for (const [x, z] of holes) {
    const st = mesh(new THREE.CylinderGeometry(0.38, 0.38, STAND, 6), std(C.brass, 0.35, 0.8), "standoff");
    st.position.set(x, STAND / 2, z); board.add(st);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.62, 24), new THREE.MeshStandardMaterial({ color: C.pad, roughness: 0.3, metalness: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, TOP + 0.005, z); board.add(ring);
  }
  const silk = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9),
    new THREE.MeshBasicMaterial({ map: labelTexture([["Orange Pi PC", 0.5]], 512, 76, "#ff8a3d", 46), transparent: true }));
  silk.rotation.x = -Math.PI / 2; silk.position.set(-3.4, TOP + 0.01, 3.4); board.add(silk);

  // ── GPIO: the 40-pin header along the back edge ──
  const gpioBase = mesh(new THREE.BoxGeometry(10.2, 0.5, 1.02), plastic, "gpio");
  gpioBase.position.set(-1.6, TOP + 0.25, -4.55); board.add(gpioBase);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 1.25, 0.13), std(C.pad, 0.3, 0.9), 40);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) { m4.setPosition(-1.6 - 4.83 + (i >> 1) * 0.508, TOP + 0.62, -4.55 + ((i & 1) ? 0.254 : -0.254)); pins.setMatrixAt(i, m4); }
  pins.name = "gpio-pins"; pins.castShadow = true; board.add(pins);

  // ── chips: the H3 processor under its heatsink, two memory chips, the power chip ──
  const soc = mesh(new THREE.BoxGeometry(2.8, 0.26, 2.8), chipMat.clone(), "chip-H3");
  soc.position.set(-1.0, TOP + 0.13, 0.4); board.add(soc);
  const socMat = soc.material; socMat.emissive = new THREE.Color(C.heat); socMat.emissiveIntensity = 0;
  const ram = [[-4.6, 0.4], [2.6, 0.4]].map(([x, z], i) => {
    const r = mesh(new THREE.BoxGeometry(1.3, 0.2, 2.1), chipMat, `chip-RAM${i + 1}`);
    r.position.set(x, TOP + 0.1, z); board.add(r); return r;
  });
  const pmic = mesh(new THREE.BoxGeometry(1.0, 0.16, 1.0), chipMat, "chip-power");
  pmic.position.set(-5.6, TOP + 0.08, -2.4); board.add(pmic);
  const csi = mesh(new THREE.BoxGeometry(0.7, 0.55, 3.2), std(C.white, 0.6), "csi");
  csi.position.set(4.8, TOP + 0.27, -1.4); board.add(csi);

  // The heatsink lifts off for "Look inside".
  const heatsink = new THREE.Group(); heatsink.name = "heatsink"; board.add(heatsink);
  const hsMat = std(C.alu, 0.38, 0.75); hsMat.emissive = new THREE.Color(C.heat); hsMat.emissiveIntensity = 0;
  const hsBase = mesh(new THREE.BoxGeometry(2.9, 0.3, 2.9), hsMat, "heatsink-base");
  hsBase.position.y = 0.15; heatsink.add(hsBase);
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.3, 2.9), hsMat, 7);
  for (let i = 0; i < 7; i++) { m4.setPosition(-1.32 + i * 0.44, 0.95, 0); fins.setMatrixAt(i, m4); }
  fins.castShadow = true; heatsink.add(fins);
  heatsink.position.set(-1.0, TOP + 0.26, 0.4);

  // ── ports: network and two USB on the right edge, power, HDMI and audio on the front ──
  const right = W / 2;
  const rj45 = new THREE.Group(); rj45.name = "port-ethernet"; board.add(rj45);
  const rjBody = mesh(new THREE.BoxGeometry(4.2, 2.7, 3.2), metal, "rj45");
  rj45.add(rjBody);
  const rjHole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 2.3), new THREE.MeshBasicMaterial({ color: 0x0b0b0c }));
  rjHole.position.set(2.11, -0.25, 0); rj45.add(rjHole);
  const ethLed = (z, color) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.55), new THREE.MeshStandardMaterial({ color: C.off, emissive: color, emissiveIntensity: 0 }));
    l.position.set(2.12, 1.05, z); rj45.add(l); return l;
  };
  const linkLed = ethLed(-1.05, C.link), actLed = ethLed(1.05, C.act);
  rj45.position.set(right - 1.7, TOP + 1.35, 2.7);
  const usb = [-0.9, -3.9].map((z, i) => {
    const g = new THREE.Group(); g.name = `port-USB${i + 1}`; board.add(g);
    g.add(mesh(new THREE.BoxGeometry(2.8, 1.4, 2.65), metal, "usb"));
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 2.1), new THREE.MeshStandardMaterial({ color: 0x2f62c9, roughness: 0.5 }));
    tongue.position.set(1.41, 0.12, 0); g.add(tongue);
    g.position.set(right - 1.1, TOP + 0.7, z);
    return g;
  });
  const front = D / 2;
  const barrel = mesh(new THREE.BoxGeometry(1.8, 1.8, 2.4), plastic, "port-power");
  barrel.position.set(-6.9, TOP + 0.9, front - 1.0); board.add(barrel);
  const hdmi = mesh(new THREE.BoxGeometry(3.0, 1.2, 2.3), metal, "port-HDMI");
  hdmi.position.set(-2.4, TOP + 0.6, front - 1.05); board.add(hdmi);
  const av = mesh(new THREE.BoxGeometry(1.3, 1.25, 2.4), plastic, "port-audio");
  av.position.set(1.0, TOP + 0.62, front - 1.1); board.add(av);
  const otg = mesh(new THREE.BoxGeometry(1.6, 0.6, 1.1), metal, "port-microUSB");
  otg.position.set(-4.6, TOP + 0.3, front - 0.45); board.add(otg);
  const ir = mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), plastic, "ir");
  ir.position.set(3.2, TOP, front - 0.5); board.add(ir);
  const led = (x, color, name) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: C.off, emissive: color, emissiveIntensity: 0 }));
    l.name = name; l.position.set(x, TOP + 0.11, front - 0.5); board.add(l); return l;
  };
  const pwrLed = led(4.6, C.pwr, "led-power"), statusLed = led(5.4, C.status, "led-status");
  // microSD under the left edge, the card poking out
  const sdSlot = mesh(new THREE.BoxGeometry(2.4, 0.3, 2.4), metal, "sd-slot");
  sdSlot.position.set(-W / 2 + 1.3, STAND - 0.15, -0.6); board.add(sdSlot);
  const sdCard = mesh(new THREE.BoxGeometry(1.2, 0.14, 2.1), std(C.sd, 0.5), "sd-card");
  sdCard.position.set(-W / 2 - 0.1, STAND - 0.2, -0.6); board.add(sdCard);

  // ── cables: network from the RJ45 out to the right, power from the barrel ──
  const pulseGeo = new THREE.SphereGeometry(0.24, 12, 12);
  const downMat = new THREE.MeshBasicMaterial({ color: C.down }), upMat = new THREE.MeshBasicMaterial({ color: C.up });
  function cable(points, color, radius, name) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const tube = mesh(new THREE.TubeGeometry(curve, 64, radius, 10), std(color, 0.45), name);
    scene.add(tube);
    const pulses = [];
    for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(pulseGeo, i < 4 ? downMat : upMat); p.visible = false; scene.add(p); pulses.push(p); }
    return { curve, tube, pulses, rate: { down: { n: 0 }, up: { n: 0 } } };
  }
  const ex = right + 0.45, ey = TOP + 1.1, ez = 2.7;
  const net = cable([[ex, ey, ez], [ex + 1.6, ey - 0.1, ez], [ex + 3.6, 0.5, ez + 1.2], [ex + 7, 0.24, ez + 3.5], [ex + 16, 0.24, ez + 6]], C.cable, 0.24, "cable-ethernet");
  const pwrCable = cable([[-6.9, TOP + 0.9, front + 0.2], [-6.9, TOP + 0.6, front + 1.6], [-7.6, 0.3, front + 3.5], [-10, 0.18, front + 6.5], [-16, 0.18, front + 9]], C.power, 0.17, "cable-power");

  // ── labels: what each part is doing, shown with "Look inside" ──
  const at = (s, x, y, z) => { s.position.set(x, y, z); return s; };
  const labels = {
    cpu: at(liveLabel(C.heat), -1.0, TOP + 5.6, 0.4),
    mem: at(liveLabel(0xd9b23a), -4.6, TOP + 3.3, 1.2),
    net: at(liveLabel(C.cable), right - 1.5, TOP + 4.3, 2.7),
    sd: at(liveLabel(0x19b3a6), -W / 2 + 1.0, TOP + 1.6, -3.6),
  };
  for (const s of Object.values(labels)) pi.add(s);

  // ── state ──
  let state = { ...DEFAULTS };
  const now = { inside: DEFAULTS.inside, heat: 0 };
  let live = { online: true, cpu: null, temp: null, mem: null, rx: null, tx: null, disk: null, cores: null };
  let camTween = null;

  function goView(name, instant) {
    const v = VIEWS[name];
    if (!v) return;
    const target = new THREE.Vector3(...v.target);
    const dir = new THREE.Vector3(...v.pos).sub(target).normalize();
    const radius = name === "top" ? 10.2 : 11; // the board plus the lifted heatsink and labels
    const vfov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const half = Math.min(vfov, Math.atan(Math.tan(vfov) * camera.aspect));
    const to = { pos: target.clone().addScaledVector(dir, (radius / Math.sin(half)) * 1.02), target };
    if (instant || reduceMotion) { camera.position.copy(to.pos); controls.target.copy(to.target); controls.update(); camTween = null; }
    else camTween = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t: 0 };
  }

  function applyState(next, { instant = false } = {}) {
    const clean = validState({ ...state, ...next });
    if (!clean) return false;
    const viewChanged = clean.view !== state.view;
    state = clean;
    if (instant || reduceMotion) now.inside = clean.inside;
    if (clean.view !== "free" && (viewChanged || instant)) goView(clean.view, instant);
    return true;
  }

  let userDragging = false;
  controls.addEventListener("start", () => { userDragging = true; camTween = null; });
  controls.addEventListener("end", () => {
    if (userDragging && state.view !== "free") { state = { ...state, view: "free" }; onUserMove?.(state); }
    userDragging = false;
  });

  const kb = (bps) => (bps == null ? "–" : bps >= 1e6 ? `${(bps / 1e6).toFixed(1)} Mbps` : `${Math.round(bps / 1e3)} kbps`);
  function setLive(next) {
    live = { ...live, ...next };
    const rxb = live.rx == null ? null : live.rx * 8, txb = live.tx == null ? null : live.tx * 8;
    net.rate = { down: pulseRate(live.online ? rxb : null), up: pulseRate(live.online ? txb : null) };
    labels.cpu.userData.draw(`Processor ${live.cpu == null ? "–" : Math.round(live.cpu)}%, ${live.temp == null ? "–" : Math.round(live.temp)} °C`);
    labels.mem.userData.draw(`Memory ${live.mem == null ? "–" : Math.round(live.mem)}%`);
    labels.net.userData.draw(`Network ↓${kb(rxb)} ↑${kb(txb)}`);
    labels.sd.userData.draw(`microSD ${live.disk == null ? "–" : Math.round(live.disk)}% full`);
  }
  setLive({});

  // ── loop ──
  const clock = new THREE.Clock();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function placePulses(c, t) {
    let k = 0;
    for (const dir of ["down", "up"]) {
      const r = c.rate[dir];
      for (let i = 0; i < 4; i++, k++) {
        const p = c.pulses[k];
        p.visible = !reduceMotion && r.n > i;
        if (!p.visible) continue;
        let f = ((t / r.dur) + i / r.n + (dir === "up" ? 0.5 / r.n : 0)) % 1;
        if (dir === "down") f = 1 - f; // what the Pi receives travels in, toward the port
        c.curve.getPointAt(f, p.position);
      }
    }
  }
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 9);
    now.inside += (state.inside - now.inside) * k;
    if (Math.abs(state.inside - now.inside) < 0.002) now.inside = state.inside;
    heatsink.position.y = TOP + 0.26 + now.inside * 3.2;
    heatsink.rotation.z = now.inside * 0.25;
    for (const s of Object.values(labels)) { s.visible = now.inside > 0.15; s.material.opacity = Math.min(1, (now.inside - 0.15) * 2); }

    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt / 0.7);
      const e = ease(camTween.t);
      camera.position.lerpVectors(camTween.from.pos, camTween.to.pos, e);
      controls.target.lerpVectors(camTween.from.target, camTween.to.target, e);
      if (camTween.t >= 1) camTween = null;
    }
    controls.update();

    // the processor glows warmer from 40 °C to 75 °C
    const heat = live.temp == null ? 0 : Math.min(1, Math.max(0, (live.temp - 40) / 35));
    now.heat += (heat - now.heat) * k;
    socMat.emissiveIntensity = now.heat * 1.4;
    hsMat.emissiveIntensity = now.heat * 0.35;

    // LEDs: red power; green status beats faster when the processor is busier (like Armbian's heartbeat)
    pwrLed.material.emissiveIntensity = 2.4; pwrLed.material.color.setHex(C.pwr);
    const beat = live.cpu == null || reduceMotion ? 0 : Math.max(0.35, 1.4 - live.cpu / 80);
    const on = !beat || (t % beat) / beat < 0.18;
    statusLed.material.emissiveIntensity = on ? 2.4 : 0.2;
    statusLed.material.color.setHex(on ? C.status : C.off);
    linkLed.material.emissiveIntensity = live.online ? 2.2 : 0;
    linkLed.material.color.setHex(live.online ? C.link : C.off);
    const actP = blinkPeriod(live.rx == null ? null : (live.rx + live.tx) * 8);
    const act = live.online && (!actP || reduceMotion ? !!actP : Math.sin((t / actP) * Math.PI * 2) > 0);
    actLed.material.emissiveIntensity = act ? 2.2 : 0;
    actLed.material.color.setHex(act ? C.act : C.off);

    placePulses(net, t);
    placePulses(pwrCable, t);
    renderer.render(scene, camera);
  }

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
    camera.fov = w / h < 1.1 ? 42 : 32;
    camera.updateProjectionMatrix();
    if (state.view !== "free") goView(state.view, true);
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
    envRT.dispose(); pmrem.dispose();
    renderer.dispose();
  }

  goView(DEFAULTS.view, true);
  sync();
  return {
    applyState, setLive, resize, dispose, getState: () => ({ ...state }),
    parts: { board, heatsink, soc, ram, rj45, usb, gpio: gpioBase, leds: { power: pwrLed, status: statusLed, link: linkLed, act: actLed }, labels, cable: net.tube },
  };
}
