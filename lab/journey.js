// The lab, up close: scroll flies the camera forward (along -Z) through a black void; each device waits at its own
// station, hero-lit, and a card tells its story. Thin see-through lines run from device to device with pulses
// travelling along them. Screens play their real content (the Flipper plays Ilan's turntable animation).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
RectAreaLightUniformsLib.init();

const $ = (s) => document.querySelector(s);
const V = (a) => new THREE.Vector3(...a);
const WALL_SWAP = [];   // the TV wall mesh, swapped for the polygon net once the model is in
const NET_MATS = {}, NET_LEDS = [], NET = [], NET_BASE = new THREE.Color(0x8394a8), NET_HOT = new THREE.Color(0xf3c31c), NET_C = new THREE.Color();   // the TV wall net
// near-black parts that must read black, not grey: name -> [colour, roughness, metalness, env, specular (default 0.35)];
// the big flat matte faces (tray, lid) take less specular: the key light's broad sheen on them was what read grey
const DEEP = {
  dash_pla: [0x040405, 0.7, 0, 0.15, 0.12], dash_argon: [0x060607, 0.4, 0.3, 0.3], dash_rim: [0x0c0c0e, 0.34, 0.6, 0.45],
  neo_body: [0x050506, 0.5, 0, 0.3], neo_keybezel: [0x030304, 0.21, 0, 0.3],
  tc_chassis: [0x040405, 0.5, 0.1, 0.15, 0.15], tc_cover: [0x040405, 0.5, 0.1, 0.15, 0.12], tc_caddy: [0x050506, 0.5, 0.1, 0.15, 0.15],
  tc_plastic: [0x060607, 0.55, 0, 0.3], tc_bezel: [0x040405, 0.5, 0, 0.3], tc_shroud: [0x060607, 0.62, 0, 0.3],
  tc_fan: [0x060607, 0.55, 0, 0.3], tc_hub: [0x08080a, 0.5, 0, 0.3], tc_labelbk: [0x060607, 0.5, 0, 0.3],
};
const WIFI = { shells: [] };   // station 08's Wi-Fi waves, rising off the Cudy
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- stations (public facts only)
const STATIONS = [
  // order (Ilan 5.12): the desk first - the person - then what he sees, what runs behind it, the house, and the
  // Flipper last, where Claude reaches into the room. Each device keeps its own rot/eye/look; only the slot moves.
  {
    id: 'desk', glb: 'models/desk.glb?v=6', size: 1.45, pos: [0, -0.15, 0], rot: [0, -0.22, 0], eye: [0.05, 1.0, 3.35], look: [0, 0, 0], accent: '#9ec5ff',
    name: 'The desk set', role: 'Where the work happens',
    text: 'A MacBook Pro that never sleeps. Claude Code runs here and reaches every other device in the lab. An MX Keys and an MX Master 3S are how a human gets a word in.',
    facts: ['MacBook Pro 16', 'MX Keys', 'MX Master 3S', 'Claude Code'],
    projects: [
      { name: 'Mind', line: 'my work as a 3D galaxy you can talk to', url: 'https://mind.ilans.net' },
      { name: 'Talk to Ilan', line: 'an AI version of me, with my voice', url: 'https://talk.ilans.net' },
      { name: 'The lab, up close', line: 'this page, modelled and coded here' },
    ],
  },
  {
    id: 'dashboard', glb: 'models/dashboard.glb?v=17', size: 1.15, pos: [2.3, -0.1, -9.5], rot: [0, 0.2, 0], eye: [-0.05, 1.0, 3.0], look: [0.09, 0.02, 0], accent: '#7fd1c4',
    name: 'The dashboard', role: 'Glanceable, by design',
    text: 'A Raspberry Pi 5 drives a 7-inch screen in a tray I printed: what the house is doing, and which Claude sessions are waiting for me. Beside it, a Stream Deck Neo. One press runs an action, and mid-task Claude can put a question on its keys for me to answer.',
    facts: ['Raspberry Pi 5', '7-inch HDMI', 'Stream Deck Neo', '3D printed'],
    projects: [
      { name: 'pi-dash', line: 'the house and my Claude sessions at a glance' },
      { name: 'Stream Deck MCP', line: 'Claude asks, I press a key' },
      { name: 'House Pulse', line: 'the house\u2019s network traffic as living 3D art', url: 'https://pulse.ilans.net' },
    ],
  },
  {
    id: 'pi', glb: 'models/pi.glb?v=9', size: 0.95, pos: [-2.2, -0.1, -19], rot: [0, -0.45, 0], eye: [0.0, 2.0, 3.3], look: [0.05, 0.3, 0], accent: '#ff5a5f',
    name: 'Raspberry Pi 5', role: 'The quiet one that never switches off',
    text: 'A 16 GB Pi 5 in an Argon NEO 5: the black aluminium shell is the heatsink, with a small fan over the chip and a red base underneath. It runs the dashboard screen, keeps the Flipper on its USB for Claude, and watches the home server: if that stops answering, I hear about it on my phone.',
    facts: ['Pi 5 · 16 GB', 'Argon NEO 5 BRED', 'Active cooling', 'Always on'],
    projects: [
      { name: 'pi-dash', line: 'the kiosk behind the 7-inch screen' },
      { name: 'Flipper bridge', line: 'the Flipper lives on its USB, so Claude can reach it' },
      { name: 'Watchdog', line: 'checks the home server every minute, messages me if it falls' },
    ],
  },
  {
    id: 'thinkcentre', glb: 'models/thinkcentre.glb?v=12', size: 1.25, pos: [2.2, -0.1, -28.5], rot: [0, 0.34, 0], eye: [0.0, 2.0, 3.7], look: [0.2, -0.1, 0], accent: '#e8323e',
    name: 'ThinkCentre M920q', role: 'The home server',
    text: 'A Lenovo Tiny, about one litre of computer: a 6-core i5, 16 GB of RAM and a 512 GB NVMe, running Ubuntu Server. Whatever I push to git, it builds and serves a minute later. It watches everything else I run and messages me when something falls, and it reaches the internet through an outbound tunnel, with no port open at home.',
    facts: ['i5-8500T · 6 cores', '16 GB · 512 GB NVMe', 'Ubuntu Server', 'No open ports'],
    projects: [
      { name: 'ilanlab.dev', line: 'its public face: a live pulse of the server itself', url: 'https://ilanlab.dev' },
      { name: 'Push to deploy', line: 'Coolify builds whatever lands in git' },
      { name: 'Uptime watch', line: '35 checks on everything I run, alerts on my phone' },
    ],
  },
  {
    id: 'pc', glb: 'models/pc.glb?v=11', size: 1.5, pos: [-2.2, -0.1, -38], rot: [0, 0.62, 0], eye: [0.0, 1.3, 3.9], look: [0.0, 0.0, 0], accent: '#3d6bff',
    name: 'The AI PC', role: 'Where the models run',
    text: 'A white FSP S380 with curved glass, an RTX 3060 with 12 GB of video memory and 32 GB of RAM. This is where AI runs at home: open chat models, image and video generation, small models trained overnight. Nothing leaves the room unless I send it, and the Mac drives it from across the desk.',
    facts: ['RTX 3060 · 12 GB', '32 GB RAM', 'Ollama · ComfyUI', 'Runs models locally'],
    projects: [
      { name: 'AI Studio', line: 'my image and video tools, running on this GPU', url: 'https://studio.ilans.net' },
      { name: 'Local chat', line: 'open models answering at home, no cloud' },
      { name: 'LoRA training', line: 'small custom models, trained overnight' },
      { name: 'INSIDE', line: 'imaging and AI, drawn with a pen on the Cintiq', url: 'https://inside.ilans.net' },
    ],
  },
  {
    id: 'netcab', glb: 'models/netcab.glb?v=6', size: 1.3, pos: [2.2, -0.1, -47.5], rot: [0, -0.3, 0], eye: [0.0, 1.3, 3.5], look: [0.12, 0.0, 0], accent: '#5fd38d',
    name: 'The network cabinet', role: 'Where the internet comes in',
    text: 'The cabinet where the fiber comes into the house. The Cudy is the router and the Wi-Fi. Next to it, a Banana Pi R3 with eight antennas runs OpenWrt and AdGuard Home: it answers the DNS for every device in the house, blocks ads and trackers before they load, and runs a small dashboard I wrote that shows who is on the network and who just joined.',
    facts: ['Banana Pi R3 · OpenWrt', 'AdGuard Home', 'No ads on any device', 'Eight antennas'],
    projects: [
      { name: 'AdGuard for the house', line: 'one DNS for every device, ads blocked at the door' },
      { name: 'r3dash', line: 'my dashboard of who is on the network' },
      { name: 'Network audit', line: 'the open doors the old setup left, found and closed' },
      { name: 'dnswatch', line: 'every lookup in the house, read by a local AI', url: 'https://dnswatch.ilans.net' },
    ],
  },
  {
    id: 'tv', glb: 'models/tv.glb?v=3', size: 2.0, pos: [-2.2, -0.1, -57], rot: [0, 0.38, 0], eye: [0.0, 0.7, 4.3], look: [0.1, 0.05, 0], accent: '#f3c31c',
    name: 'The TV wall', role: 'The screen that talks back',
    text: 'An old Samsung on the wall and a Mi Box S on a shelf I printed. The box runs an Android app I wrote: a wall dashboard for the house, with the network, the vacuum, the weather and the day ahead, and an AI that lives on it. I ask from my phone, it answers out loud on the TV and can open an app or play something for me.',
    facts: ['Mi Box S · Android TV', 'My own TV app', 'Answers out loud', '3D printed shelf'],
    projects: [
      { name: 'Home Dash', line: 'the wall dashboard, a kiosk app on the box', url: 'https://tvbox.ilans.net' },
      { name: 'The TV AI', line: 'ask from the phone, hear the answer from the TV' },
      { name: 'Phone remote', line: 'remote, apps and the AI in one phone app' },
      { name: 'TV test', line: 'full-screen patterns to check a used TV', url: 'https://tv.ilans.net' },
    ],
  },
  {
    id: 'flipper', glb: 'models/flipper.glb?v=15', size: 1.0, pos: [2.2, 0, -66.5], rot: [0, -0.32, 0], eye: [0.1, 0.5, 4.9], look: [0, 0.36, 0], accent: '#ff8b20',
    name: 'Flipper Zero', role: 'Claude’s remote control',
    text: 'Unleashed firmware and an add-on board with Wi-Fi, NRF24 and a CC1101 radio. An MCP server lets Claude use it: it switches the TV and sets the air conditioner in infrared. On its screen, a turntable of me, drawn pixel by pixel.',
    facts: ['Unleashed', 'Infrared', 'MCP', 'Receive-only Sub-GHz'],
    projects: [
      { name: 'Flipper MCP', line: 'Claude turns on the TV and sets the AC, by infrared' },
      { name: 'Pixel turntable', line: 'a 128 x 64 animation of me for its screen' },
      { name: 'Wi-Fi scan', line: 'the add-on board lists the networks around it for Claude' },
    ],
  },
];
// links: thin see-through lines from device to device, a soft pulse running along them (no text)
const LINKS = [[0, 1, [-1.5, -0.6]], [0, 1, [-0.9, 0.9]], [1, 2, [1.4, -0.7]], [1, 2, [0.6, 1.0]], [2, 3, [-1.3, -0.7]], [2, 3, [-0.5, 0.9]], [3, 4, [1.3, -0.7]], [3, 4, [0.5, 0.9]], [4, 5, [-1.3, -0.7]], [4, 5, [-0.5, 0.9]], [5, 6, [1.3, -0.7]], [5, 6, [0.5, 0.9]], [6, 7, [-1.3, -0.7]], [6, 7, [-0.5, 0.9]], [7, 'out', [1.8, -0.8]]];

// the arrow points INTO the scene, not down the page (Ilan 5.12): two chevrons in perspective, the far one smaller,
// lit one after the other so it travels away into depth; on the last station it turns round and comes back out
const INTO = '<svg viewBox="0 0 20 16" width="20" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path class="c1" d="M3 13.5 10 9l7 4.5"/><path class="c2" d="M6 7.2 10 4.8l4 2.4"/></svg>';

// ---------------------------------------------------------------- renderer, scene, post
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// 1.5x on retina, not 2x (5.12): the scene is fill-bound (mirrors, glass, AO, bloom) and ran ~22 fps at 2x; the text is
// HTML and stays sharp, the 3D barely softens
const DPR = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(DPR);
// the screen height everything is sized by: the LARGE viewport (100lvh), not innerHeight - on phones innerHeight changes
// every time the browser's address bar slides in or out while you scroll, which would resize the 3D buffers mid-scroll and
// shift every scroll position (the track is in vh, which is the large viewport too)
const vhProbe = document.body.appendChild(Object.assign(document.createElement('div'),
  { style: 'position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none' }));
const VH = () => vhProbe.offsetHeight || innerHeight;
renderer.setSize(innerWidth, VH());
renderer.toneMapping = THREE.NeutralToneMapping;      // keeps product colours true (ACES turned the orange yellow)
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x000000, 5.6, 12.5);
const camera = new THREE.PerspectiveCamera(30, innerWidth / VH(), 0.2, 60);   // near 0.05 z-fought the laptop screen seen small on the intro
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// ambient occlusion (Ilan 5.12): the studio light reached every corner equally, so the inside of the PC, the gaps
// between parts and the foot of each device on the mirror floor all looked flat. GTAO darkens where surfaces crowd
// each other. Glass and other see-through parts are left out of its depth, or the PC's interior would sit "behind" glass.
const AO = true;
const gtao = new GTAOPass(scene, camera, innerWidth, VH());
gtao.updateGtaoMaterial({ radius: 0.2, distanceExponent: 1.4, thickness: 1.5, scale: 1.6, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
gtao.blendIntensity = 1;
const gtaoHide = gtao.overrideVisibility.bind(gtao);
gtao.overrideVisibility = function () {
  gtaoHide();
  scene.traverse((o) => {
    const m = o.material;
    if (o.isMesh && m && (m.transmission > 0 || (m.transparent && m.opacity < 0.98) || m.depthWrite === false || o.userData.noAO) && !o.userData.aoCatch) o.visible = false;
  });
};
const gtaoSize = gtao.setSize.bind(gtao);   // the AO itself at half resolution: it is soft anyway, and it was a third of the frame
gtao.setSize = (w, h) => gtaoSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
gtao.enabled = AO;
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, VH()), 0.35, 0, 0.85);
// tight glow only: the two coarsest blur levels drew a big stepped halo round each device on the black, so they are off
bloom.compositeMaterial.uniforms.bloomFactors.value = [1.0, 0.55, 0.12, 0.0, 0.0];
composer.addPass(bloom);
composer.addPass(new OutputPass());
// antialiasing (6.12, a viewer noticed the jagged edges): the composer renders into its own targets, so the renderer's
// antialias flag does nothing. Modes: 'msaa' = 4x MSAA always, 'smaa' = 4x MSAA on the intro + SMAA (a cheap edge pass on
// the final image) at the stations, 'intro' = the old MSAA-on-the-intro-only. MSAA it is (Ilan 6.12): SMAA alone left
// dashed lines between the keyboard keys and steps on the Pi's heatsink fins on a retina screen. It costs 3-5 ms a
// frame, so a machine that cannot hold ~40 fps with it drops to SMAA for the rest of the visit (AA_FALL in frame())
const AA_MODE = 'msaa';
const AA_FALL = { ema: 1 / 60, slow: 0, on: false };
// shadow lift (Ilan 6.12): on other people's screens the dark parts of each device sank into the black. A gentle curve on
// the final image lifts the darks a touch (sRGB 0.05 -> ~0.065) while pure black stays pure black and white stays white,
// so the background and the fog are unchanged
const LIFT = 0.92;
const lift = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, g: { value: LIFT } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float g; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(pow(max(c.rgb, 0.0), vec3(g)), c.a); }',
});
lift.enabled = LIFT !== 1;
composer.addPass(lift);
const smaa = new SMAAPass(innerWidth * DPR, VH() * DPR);
smaa.enabled = false;
composer.addPass(smaa);

// ---------------------------------------------------------------- loading
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader().setDRACOLoader(draco);
const [hdr, sheet, ...gltfs] = await Promise.all([
  new RGBELoader().loadAsync('tex/studio_small_09_1k.hdr'),   // Poly Haven, CC0 (compared with 08 / loft hall / white home studio, 5.12)
  new THREE.TextureLoader().loadAsync('tex/flipper_sheet.png'),
  ...STATIONS.map((s) => gltfLoader.loadAsync(s.glb)),
]);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(hdr).texture;
scene.environmentIntensity = 0.6;   // 0.42 lost the dark cases (Argon, ThinkCentre); 0.8 blooms the whites
scene.environmentRotation.set(0, 1.9, 0);
hdr.dispose();

// ---------------------------------------------------------------- screens
sheet.colorSpace = THREE.SRGBColorSpace;
sheet.magFilter = THREE.NearestFilter; sheet.minFilter = THREE.LinearFilter; sheet.generateMipmaps = false;
const FLIPPER_ORDER_LEN = 24;   // slots in play order (sheet is already ordered), 6 x 4, 8 fps
const flipperScreen = new THREE.ShaderMaterial({
  uniforms: { map: { value: sheet }, frame: { value: 0 }, glow: { value: 1.1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D map; uniform float frame; uniform float glow; varying vec2 vUv;
    void main(){
      vec3 bezel = vec3(0.012, 0.010, 0.009);
      if (vUv.x < 0. || vUv.x > 1. || vUv.y < 0. || vUv.y > 1.) { gl_FragColor = vec4(bezel, 1.); return; }
      float col = mod(frame, 6.), row = floor(frame / 6.);
      vec2 s = vec2((col + vUv.x) / 6., 1. - (row + vUv.y) / 4.);
      vec3 c = texture2D(map, s).rgb;
      // LCD: soft vignette of the backlight toward the edges
      float v = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x) * smoothstep(0., .22, vUv.y) * smoothstep(1., .78, vUv.y);
      gl_FragColor = vec4(c * glow * mix(.82, 1., v), 1.);
      #include <colorspace_fragment>
    }`,
  toneMapped: false,
});

// the MacBook's display: Claude Code, the one at the keys, front and centre - a session typing out (demo content)
const CLAUDE = '#d97757';
const MAC_LINES = [   // [kind, text]: u = the user's prompt, s = Claude says, t = tool call, r = tool result
  ['u', 'Build the lab case study, one device at a time'],
  ['s', 'Starting with the Flipper and the desk set.'],
  ['t', 'Read(blender/products.py)'],
  ['r', 'Read 412 lines'],
  ['t', 'Bash(blender -b -P export_stations.py)'],
  ['r', 'flipper.glb 407 KB · desk.glb 2.3 MB'],
  ['s', 'Two stations are ready. Open the browser to review.'],
];
const macCv = document.createElement('canvas'); macCv.width = 1600; macCv.height = 1000;
const macTex = new THREE.CanvasTexture(macCv); macTex.colorSpace = THREE.SRGBColorSpace; macTex.flipY = false; macTex.anisotropy = 8;
const macScreen = new THREE.MeshBasicMaterial({ map: macTex, toneMapped: false, color: 0xe6e6e6, side: THREE.DoubleSide });  // the model's display faces point inward
const mono = (w, px) => `${w} ${px}px "JetBrains Mono", ui-monospace, monospace`;
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function drawMac(t) {
  const g = macCv.getContext('2d'), W = macCv.width, H = macCv.height, X = 64;
  g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#17171a'; g.fillRect(0, 0, W, 58);                                       // window bar (the notch sits over it)
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(40 + i * 32, 29, 9.5, 0, 7); g.fill(); });
  g.textBaseline = 'middle';
  // welcome card: Claude's place of honour
  rrect(g, X - 12, 96, W - 2 * X + 24, 196, 22); g.strokeStyle = CLAUDE; g.lineWidth = 3.5; g.stroke();
  g.fillStyle = CLAUDE; g.font = mono(500, 92); g.fillText('✻', X + 26, 194);
  g.fillStyle = '#f4f1ea'; g.font = '600 56px Inter, system-ui, sans-serif'; g.fillText('Welcome to Claude Code', X + 136, 170);
  g.fillStyle = 'rgba(244,241,234,.55)'; g.font = mono(400, 27); g.fillText('/help for help  ·  cwd: ~/lab-case', X + 138, 232);
  // the session, typed live
  const cps = 40, cycle = 18, k = (t % cycle) * cps;
  let used = 0, y = 366, typing = false;
  for (const [kind, line] of MAC_LINES) {
    const n = Math.max(0, Math.min(line.length, k - used)); used += line.length + 18;
    if (n <= 0) { typing = true; break; }
    if (n < line.length) typing = true;
    const txt = line.slice(0, n);
    if (kind === 'u') {
      g.fillStyle = 'rgba(244,241,234,.07)'; rrect(g, X - 12, y - 30, W - 2 * X + 24, 60, 10); g.fill();
      g.fillStyle = 'rgba(244,241,234,.5)'; g.font = mono(400, 30); g.fillText('>', X + 8, y);
      g.fillStyle = '#f4f1ea'; g.font = mono(500, 30); g.fillText(txt, X + 46, y); y += 76;
    } else if (kind === 'r') {
      g.fillStyle = 'rgba(244,241,234,.38)'; g.font = mono(400, 28); g.fillText('⎿', X + 34, y - 4);
      g.fillStyle = 'rgba(244,241,234,.6)'; g.fillText(txt, X + 76, y); y += 56;
    } else {
      g.fillStyle = kind === 't' ? '#6fd39a' : '#f4f1ea'; g.font = mono(400, 26); g.fillText('⏺', X + 4, y);
      g.font = mono(kind === 't' ? 600 : 400, 30); g.fillStyle = '#e9e6df';
      if (kind === 't') { const i = txt.indexOf('('); g.fillText(i < 0 ? txt : txt.slice(0, i), X + 46, y);
        if (i >= 0) { const w = g.measureText(txt.slice(0, i)).width; g.font = mono(400, 30); g.fillStyle = 'rgba(244,241,234,.62)'; g.fillText(txt.slice(i), X + 46 + w, y); } }
      else g.fillText(txt, X + 46, y);
      y += kind === 't' ? 46 : 62;
    }
  }
  // status line, input box, hint
  if (typing) {
    const sp = '·✢✳✶✻✽'[Math.floor(t * 6) % 6];
    g.fillStyle = CLAUDE; g.font = mono(500, 28);
    g.fillText(`${sp} ${['Thinking', 'Building', 'Rendering'][Math.floor(t / 3) % 3]}…`, X + 4, H - 168);
    g.fillStyle = 'rgba(244,241,234,.38)'; g.font = mono(400, 24); g.fillText('(esc to interrupt)', X + 300, H - 168);
  }
  rrect(g, X - 12, H - 128, W - 2 * X + 24, 70, 14); g.strokeStyle = 'rgba(244,241,234,.3)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(244,241,234,.75)'; g.font = mono(400, 30); g.fillText('>', X + 10, H - 93);
  if (Math.floor(t * 2.2) % 2 === 0) { g.fillStyle = '#f4f1ea'; g.fillRect(X + 44, H - 112, 16, 36); }
  g.fillStyle = 'rgba(244,241,234,.35)'; g.font = mono(400, 22); g.fillText('? for shortcuts', X, H - 30);
  macTex.needsUpdate = true;
}

// a lived-in white for the PC case (Ilan, 5.12: "a little texture, maybe fine scratches"): one 1024 px canvas,
// R = hairline scratches, G = powder-coat grain, B = soft handling marks. The case STLs have no UVs, so it is laid on
// triplanar in object space (metres) and only nudges colour and roughness - read up close, gone from afar.
const WORN = (() => {
  const N = 1024, cv = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = cv.getContext('2d', { willReadFrequently: true });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const layer = (draw) => { g.fillStyle = '#000'; g.fillRect(0, 0, N, N); draw(); return g.getImageData(0, 0, N, N).data; };
  const scratches = layer(() => {
    g.lineCap = 'round';
    for (let i = 0; i < 340; i++) {                    // short hairlines, mostly along two wipe directions, a few strays
      const a = (rnd() < 0.7 ? (rnd() < 0.5 ? 0.35 : 2.2) : rnd() * Math.PI) + (rnd() - 0.5) * 0.25, L = 8 + rnd() ** 2 * 120;
      const x = rnd() * N, y = rnd() * N, bend = (rnd() - 0.5) * 0.15;
      g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.55})`; g.lineWidth = 0.5 + rnd() * 0.9;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {   // drawn 9x so the tile wraps without seams
        g.beginPath(); g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + Math.cos(a + bend) * L / 2, y + oy + Math.sin(a + bend) * L / 2, x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke();
      }
    }
  });
  const marks = layer(() => {
    for (let i = 0; i < 26; i++) {
      const x = rnd() * N, y = rnd() * N, r = 30 + rnd() * 140;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, `rgba(255,255,255,${0.12 + rnd() * 0.2})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
      }
    }
  });
  const out = g.createImageData(N, N);
  for (let i = 0; i < N * N * 4; i += 4) { out.data[i] = scratches[i]; out.data[i + 1] = 128 + (rnd() - 0.5) * 70; out.data[i + 2] = marks[i]; out.data[i + 3] = 255; }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
})();
function wornWhite(m) {
  m.userData.worn = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.wornMap = { value: WORN };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWornP; varying vec3 vWornN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWornP = position; vWornN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D wornMap; varying vec3 vWornP; varying vec3 vWornN;
vec3 wornTri() {                                   // triplanar, a tile every 0.22 m
  vec3 w = pow(abs(normalize(vWornN)), vec3(4.0)); w /= (w.x + w.y + w.z);
  vec3 p = vWornP * 4.5;
  return texture2D(wornMap, p.yz).rgb * w.x + texture2D(wornMap, p.xz).rgb * w.y + texture2D(wornMap, p.xy).rgb * w.z;
}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 worn = wornTri();
diffuseColor.rgb *= 1.0 + (worn.g - 0.5) * 0.08 - worn.r * 0.22 - worn.b * 0.05;   // grain, hairlines a touch darker, marks   // grain, hairlines a touch darker, marks
roughnessFactor = clamp(roughnessFactor + (worn.g - 0.5) * 0.08 - worn.r * 0.3 - worn.b * 0.14, 0.18, 1.0);  // scratches catch light`);
  };
  m.customProgramCacheKey = () => 'wornWhite';
  m.needsUpdate = true;
}

// the dashboard station: the real screens, shot from the real code on demo data (see ../screens/: serve.py + capture.py
// run pi-dash and House Pulse on an invented day, neo.py draws the Neo's keys the way deck.py does).
// The Pi 5 screen: House Pulse (a video of the anonymized demo day), then pi-dash's home, Claude and mail pages.
const imgTex = (url) => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t; };
const screenMat = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false, color: 0xffffff });
const pulseVideo = Object.assign(document.createElement('video'), { src: 'screens/pulse.mp4', muted: true, playsInline: true, loop: false, preload: 'auto' });
pulseVideo.setAttribute('playsinline', '');
const pulseTex = new THREE.VideoTexture(pulseVideo); pulseTex.colorSpace = THREE.SRGBColorSpace; pulseTex.flipY = false;
const PI_PAGES = [[pulseTex, 10], [imgTex('screens/home.jpg'), 9], [imgTex('screens/claude.jpg'), 7], [imgTex('screens/agenda.jpg'), 7]];
const PI_CYCLE = PI_PAGES.reduce((s, p) => s + p[1], 0);
const piMat = screenMat(pulseTex);
// the Neo, as it runs on the desk: the touch points flip pages (Main, Tools, Capture; the keys repaint one after
// another and the bar names the page), keys get pressed (deck.py shrinks a pressed icon), and mid-task Claude puts a
// question on the keys (deck_ask: the options fill the last keys, the question on the bar) - here it is answered.
// neo-keys.png: rows of 4 keys, 2 rows per layout (0 Main, 1 Tools, 2 Capture, 3 the question), row 8 = 'Ship it' pressed.
// neo-bar.png: 116 px bars: 0-2 the clock on page 0-2, 3-5 the page's name after a flip, 6 the question.
const keysImg = new Image(); keysImg.src = 'screens/neo-keys.png';
const barImg = new Image(); barImg.src = 'screens/neo-bar.png';
const canvasTex = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8; return { cv, tex }; };
const keysC = canvasTex(1024, 512), barC = canvasTex(512, 116);
const phoneC = canvasTex(1600, 720);
const DASH = { SCREEN_phone: { mat: screenMat(phoneC.tex) }, SCREEN_pidash: { mat: piMat }, SCREEN_sdkeys: { mat: screenMat(keysC.tex) }, SCREEN_sdbar: { mat: screenMat(barC.tex) } };
const NEO_TOUCH = [], TOUCH_RGB = [[110, 110, 120], [0, 110, 255], [170, 60, 255]];   // profile.json touch_colors
// one 24 s loop: [from, layout shown, bar, a key pressed (or -1), touch tapped (-1 none, 0 left, 1 right)]
const NEO_LOOP = 24, NEO_STEPS = [
  [0, 0, 0, -1, -1], [2, 0, 0, 3, -1], [2.3, 0, 0, -1, -1], [4.6, 0, 0, 4, -1], [4.9, 0, 0, -1, -1],
  [7, 1, 4, -1, 1], [8.5, 1, 1, -1, -1], [9.5, 1, 1, 2, -1], [9.8, 1, 1, -1, -1], [11, 1, 1, 7, -1], [11.3, 1, 1, -1, -1],
  [12, 2, 5, -1, 1], [13.5, 2, 2, -1, -1], [14, 2, 2, 0, -1], [14.3, 2, 2, -1, -1],
  [15, 3, 6, -1, -1], [19, 3, 6, 5, -1], [19.4, 2, 2, -1, -1],
  [21, 0, 3, -1, -1], [22.5, 0, 0, -1, -1]];
let keysSig = '', barShown = -1;
function neoStep(c) { let i = 0; while (i + 1 < NEO_STEPS.length && c >= NEO_STEPS[i + 1][0]) i++; return i; }
function drawNeo(t) {
  if (!keysImg.complete || !barImg.complete) return;
  const c = t % NEO_LOOP, i = neoStep(c), [, lay, bar, key, tap] = NEO_STEPS[i];
  // the last repaint: the step where the layout changed, and what was there before
  let j = i; while (j > 0 && NEO_STEPS[j - 1][1] === lay) j--;
  const prev = j > 0 ? NEO_STEPS[j - 1][1] : NEO_STEPS[NEO_STEPS.length - 1][1], since = c - NEO_STEPS[j][0];
  // keys: the new layout paints in key by key (35 ms apart), each fading up from black
  const wipe = since < 0.45, sig = `${lay}|${key}|${wipe ? Math.floor(since * 60) : 'x'}`;
  if (sig !== keysSig) {
    keysSig = sig;
    const g = keysC.cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512);
    for (let k = 0; k < 8; k++) {
      const x = (k % 4) * 256, y = Math.floor(k / 4) * 256, at = since - k * 0.035;
      const L = at < 0 ? prev : lay, a = at < 0 ? 1 : Math.min(1, 0.25 + at / 0.12);
      let sx = x, sy = (2 * L + Math.floor(k / 4)) * 256, s = 1;
      if (k === key && L === lay) { if (lay === 3) { sx = 0; sy = 2048; } else { s = 72 / 84; g.fillStyle = '#2c2c2e'; g.fillRect(x, y, 256, 256); } }
      g.globalAlpha = a; g.drawImage(keysImg, sx, sy, 256, 256, x + 128 * (1 - s), y + 128 * (1 - s), 256 * s, 256 * s); g.globalAlpha = 1;
    }
    keysC.tex.needsUpdate = true;
  }
  if (bar !== barShown) {
    barShown = bar; barC.cv.getContext('2d').drawImage(barImg, 0, bar * 116, 512, 116, 0, 0, 512, 116); barC.tex.needsUpdate = true;
  }
  // touch points: both take the page's colour; the one tapped flares
  if (NEO_TOUCH.length) {
    const rgb = TOUCH_RGB[lay === 3 ? 2 : lay], tapT = NEO_STEPS.slice(0, i + 1).reverse().find((s) => s[4] >= 0);
    NEO_TOUCH.forEach((o, side) => {
      const m = o.material, f = tapT && tapT[4] === side ? Math.max(0, 1 - (c - tapT[0]) / 0.5) : 0;
      m.emissive.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace); m.color.copy(m.emissive);
      m.emissiveIntensity = m.userData.base * (1 + 2.5 * f);
    });
  }
}
let piPage = -1;
// the TV wall: home-dash, the real page on the same invented day (screens/serve.py + capture.py tv), its four pages in turn
// the TV: the home-dash pages, and between them 13 s of Ilan's own film (Apocalypse Riders, AI-made, 5.12) so it reads as
// a TV too. The cycle restarts on arrival: a moment of the dashboard, then the film, then the rest of the pages.
const filmVideo = Object.assign(document.createElement('video'), { src: 'screens/tv-film.mp4?v=2', muted: true, playsInline: true, loop: false, preload: 'auto' });
filmVideo.setAttribute('playsinline', '');
const filmTex = new THREE.VideoTexture(filmVideo); filmTex.colorSpace = THREE.SRGBColorSpace; filmTex.flipY = false;
const TV_PAGES = [['home', 6], ['film', 13], ['weather', 7], ['news', 9], ['cal', 7]]
  .map(([n, d]) => [n === 'film' ? filmTex : imgTex(`screens/tv-${n}.jpg`), d, n]);
const TV_CYCLE = TV_PAGES.reduce((a, p) => a + p[1], 0);
const tvMat = screenMat(TV_PAGES[0][0]); let tvPage = 0, tvT0 = 0, tvHere = false;
DASH.SCREEN_tv = { mat: tvMat };
function drawTv(t, here) {
  if (here && !tvHere) { tvT0 = t; tvPage = -1; }
  tvHere = here;
  const c = (t - tvT0) % TV_CYCLE; let i = 0, t0 = 0;
  while (c >= t0 + TV_PAGES[i][1]) t0 += TV_PAGES[i++][1];
  if (i !== tvPage) {
    tvPage = i; tvMat.map = TV_PAGES[i][0]; tvMat.needsUpdate = true;
    if (TV_PAGES[i][2] === 'film') { filmVideo.currentTime = 0; filmVideo.play().catch(() => {}); } else filmVideo.pause();
  }
  const k = c - t0, left = TV_PAGES[i][1] - k, fade = Math.min(1, k / 0.5, left / 0.4);
  tvMat.color.setScalar(0.95 * Math.max(0.1, fade));
}

function drawDash(t) {
  // -- Pi: which page, and pi-dash's own fade between pages
  const c = t % PI_CYCLE; let i = 0, t0 = 0;
  while (c >= t0 + PI_PAGES[i][1]) t0 += PI_PAGES[i++][1];
  if (i !== piPage) {
    piPage = i; piMat.map = PI_PAGES[i][0]; piMat.needsUpdate = true;
    if (i === 0) { pulseVideo.currentTime = 0; pulseVideo.play().catch(() => {}); }
  }
  const k = c - t0, left = PI_PAGES[i][1] - k, fade = Math.min(1, k / 0.45, left / 0.35);
  piMat.color.setScalar(1.12 * Math.max(0.08, fade));
  drawNeo(t);
}

// mirror floor shader: the reflection darkens, blurs with distance from the contact, and fades out radially
const FadeMirror = {
  name: 'FadeMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.5 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vLocal;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){ vUv = textureMatrix * vec4(position, 1.); vLocal = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec4 vUv; varying vec2 vLocal;
    #include <logdepthbuf_pars_fragment>
    void main(){
      #include <logdepthbuf_fragment>
      float r = length(vLocal - .5) * 2.;
      float rad = (.002 + .02 * r) * vUv.w;
      // sample only inside the reflection image: outside it the texture would repeat its edge pixels into a streak
      vec2 p0 = vUv.xy / vUv.w; vec2 o;
      vec3 c = texture2D(tDiffuse, p0).rgb * .2;
      for (int i = 0; i < 8; i++) { float a = float(i) * .785398; o = p0 + vec2(cos(a), sin(a)) * rad / vUv.w;
        float inside = step(0., o.x) * step(o.x, 1.) * step(0., o.y) * step(o.y, 1.);
        c += texture2D(tDiffuse, clamp(o, 0., 1.)).rgb * .1 * inside; }
      c *= step(0., vUv.w) * step(0., p0.x) * step(p0.x, 1.) * step(0., p0.y) * step(p0.y, 1.);
      float fade = 1. - smoothstep(.03, .42, r);           // only near the device: no floor edge, no grazing smear
      gl_FragColor = vec4(c * strength * fade * fade, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// ---------------------------------------------------------------- the Pi: the case opens when you arrive
// the cover lifts off first, then the heatsink body with its fan, and the board sits there in the red base
const PI = { open: 0 };
function drawPi(dt, t, isHere) {
  if (!PI.cover) return;
  PI.open += ((isHere ? 1 : 0) - PI.open) * (REDUCED ? 1 : 1 - Math.exp(-dt * 1.6));
  const cl = (x) => Math.min(1, Math.max(0, x));
  const e1 = ease(cl(PI.open * 1.7)), e2 = ease(cl((PI.open - 0.2) / 0.8));
  const bob = REDUCED ? 0 : Math.sin(t * 1.1) * 0.0015 * e2;
  PI.body.position.y = 0.048 * e2 + bob;
  PI.cover.position.y = 0.048 * e2 + 0.044 * e1 + bob * 1.6;
  PI.cover.rotation.x = -0.05 * e1;                     // tips a touch toward you as it lifts
  if (PI.fan_hub) PI.fan_hub.rotation.y -= dt * (REDUCED ? 0 : 14);
}

// ---------------------------------------------------------------- the desk phone on the server: the server's own vitals
// DEMO numbers only (no host names, addresses or ports): load, memory, the uptime checks, the containers, a deploy every 24 s
const VIT = { cpu: Array.from({ length: 90 }, (_, i) => 6 + 4 * Math.sin(i * 0.35) + 3 * Math.sin(i * 1.7)), last: -1 };
const CONTAINERS = ['coolify', 'traefik', 'uptime-kuma', 'ilanlab-site', 'postgres', 'redis', 'pulse-api'];
function drawPhone(t) {
  const g = phoneC.cv.getContext('2d'), W = 1600, H = 720, GOOD = '#5fe08f', ACC = '#7fb6ff', ink = '#eef1f5', dim = 'rgba(238,241,245,.52)';
  const step = Math.floor(t * 2);
  if (step !== VIT.last) { VIT.last = step; VIT.cpu.push(Math.max(2, 7 + 5 * Math.sin(t * 0.31) + 3 * Math.sin(t * 1.3) + (Math.sin(t * 7.1) > 0.93 ? 30 : 0))); VIT.cpu.shift(); }
  const cpu = VIT.cpu[VIT.cpu.length - 1], mem = 5.8 + 0.25 * Math.sin(t * 0.2);
  const dc = t % 24, building = dc > 14 && dc < 19.5, cpuShow = building ? Math.min(78, cpu + 52) : cpu;
  g.fillStyle = '#0b0e12'; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const card = (x, y, w, h) => { g.fillStyle = 'rgba(255,255,255,.045)'; rrect(g, x, y, w, h, 22); g.fill(); g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; g.stroke(); };
  const bar = (x, y, w, f, c) => { g.fillStyle = 'rgba(255,255,255,.08)'; rrect(g, x, y, w, 10, 5); g.fill(); g.fillStyle = c; rrect(g, x, y, Math.max(10, w * f), 10, 5); g.fill(); };
  // top: clock + battery (the waterdrop notch sits at the left edge, mid-height)
  const d = new Date(), hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
  g.fillStyle = ink; g.font = '600 56px Inter, system-ui, sans-serif'; g.fillText(`${hh}:${mm}`, 100, 62);
  g.strokeStyle = GOOD; g.lineWidth = 3; rrect(g, 270, 46, 52, 30, 7); g.stroke(); g.fillStyle = GOOD; rrect(g, 276, 52, 40, 18, 4); g.fill();
  g.fillStyle = dim; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('100%', 336, 62);
  g.textAlign = 'right'; g.fillStyle = ink; g.font = '700 40px Inter, system-ui, sans-serif'; g.fillText('Home server', W - 60, 58);
  g.fillStyle = dim; g.font = '500 24px Inter, system-ui, sans-serif'; g.fillText('Ubuntu Server 24.04  ·  up 12 days', W - 60, 98); g.textAlign = 'left';
  // left column: CPU, memory, disk
  card(60, 120, 470, 170);
  g.fillStyle = dim; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('CPU · 6 cores', 90, 158);
  g.fillStyle = ink; g.font = '600 64px Inter, system-ui, sans-serif'; g.fillText(`${Math.round(cpuShow)}%`, 90, 226);
  for (let i = 0; i < 6; i++) { const f = Math.min(1, (cpuShow / 100) * (0.6 + 0.8 * Math.abs(Math.sin(t * 0.9 + i * 1.3)))); bar(290, 150 + i * 21, 210, f, ACC); }
  card(60, 306, 470, 120);
  g.fillStyle = dim; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('Memory', 90, 342);
  g.fillStyle = ink; g.font = '600 40px Inter, system-ui, sans-serif'; g.fillText(`${mem.toFixed(1)} / 16 GB`, 90, 388);
  bar(330, 382, 170, mem / 16, ACC);
  card(60, 442, 470, 120);
  g.fillStyle = dim; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('NVMe', 90, 478);
  g.fillStyle = ink; g.font = '600 40px Inter, system-ui, sans-serif'; g.fillText('148 / 512 GB', 90, 524);
  bar(330, 518, 170, 148 / 512, ACC);
  // middle: containers + the last deploy
  card(550, 120, 500, 442);
  g.fillStyle = dim; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('Containers', 580, 158);
  g.textAlign = 'right'; g.fillStyle = GOOD; g.fillText(`${CONTAINERS.length} running`, 1020, 158); g.textAlign = 'left';
  CONTAINERS.forEach((n, i) => {
    const y = 210 + i * 48, busy = building && n === 'ilanlab-site';
    g.fillStyle = busy ? '#ffb02e' : GOOD; g.beginPath(); g.arc(592, y, 8, 0, 7); g.fill();
    g.fillStyle = ink; g.font = '500 30px "JetBrains Mono", ui-monospace, monospace'; g.fillText(n, 616, y);
    if (busy) { g.textAlign = 'right'; g.fillStyle = '#ffb02e'; g.font = '500 24px Inter, system-ui, sans-serif'; g.fillText('building', 1020, y); g.textAlign = 'left'; }
  });
  // right: the uptime checks ring
  card(1070, 120, 470, 442);
  const cx = 1305, cy = 330, r = 150, up = 35;
  g.lineCap = 'round'; g.lineWidth = 22; g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(cx, cy, r, 0.75 * Math.PI, 2.25 * Math.PI); g.stroke();
  g.strokeStyle = GOOD; g.beginPath(); g.arc(cx, cy, r, 0.75 * Math.PI, 0.75 * Math.PI + 1.5 * Math.PI * (up / 35)); g.stroke(); g.lineCap = 'butt';
  g.textAlign = 'center'; g.fillStyle = ink; g.font = '700 84px Inter, system-ui, sans-serif'; g.fillText(`${up}/35`, cx, cy - 4);
  g.fillStyle = dim; g.font = '500 28px Inter, system-ui, sans-serif'; g.fillText('checks up', cx, cy + 58);
  const tiles = [['41°C', 'CPU temp'], ['9 W', 'power'], ['0', 'open ports']];
  tiles.forEach(([v, k], i) => { const x = 1135 + i * 140; g.fillStyle = ink; g.font = '600 34px Inter, system-ui, sans-serif'; g.fillText(v, x + 34, 498); g.fillStyle = dim; g.font = '500 20px Inter, system-ui, sans-serif'; g.fillText(k, x + 34, 532); });
  g.textAlign = 'left';
  // bottom: CPU over the last minutes + the deploy line
  card(60, 580, 1480, 110);
  g.strokeStyle = ACC; g.lineWidth = 3; g.beginPath();
  VIT.cpu.forEach((v, i) => { const x = 90 + i * (900 / (VIT.cpu.length - 1)), y = 668 - Math.min(1, v / 60) * 66; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  g.fillStyle = dim; g.font = '500 22px Inter, system-ui, sans-serif'; g.fillText('CPU · last 45 s', 92, 604);
  const msg = building ? ['git push received', 'building ilanlab-site…', '#ffb02e'] : dc >= 19.5 ? ['deployed ilanlab-site', `live · built in 38 s · ${Math.floor(dc - 19.5)} s ago`, GOOD] : ['last deploy', 'ilanlab-site · 38 s · live', dim];
  g.fillStyle = msg[2]; g.beginPath(); g.arc(1030, 634, 9, 0, 7); g.fill();
  g.fillStyle = ink; g.font = '600 30px Inter, system-ui, sans-serif'; g.fillText(msg[0], 1054, 618);
  g.fillStyle = dim; g.font = '500 24px Inter, system-ui, sans-serif'; g.fillText(msg[1], 1054, 656);
  // the notch
  g.fillStyle = '#000'; g.beginPath(); g.arc(0, H / 2, 34, -Math.PI / 2, Math.PI / 2); g.fill();
  phoneC.tex.needsUpdate = true;
}

// ---------------------------------------------------------------- the ThinkCentre: the cover slides off, the drive bracket lifts out
// as on the real thing: the cover slides back off its rails, then rises; the empty 2.5" bracket comes up after it,
// and the RAM and the NVMe underneath come into view. The blower turns all the time (it is a server).
const TC = { open: 0, pivot: new THREE.Vector3(0, 0.029, -0.036) };
const XAXIS = new THREE.Vector3(1, 0, 0);
function drawTc(dt, t, isHere) {
  if (TC.fan_hub) TC.fan_hub.rotation.y -= dt * (REDUCED ? 0 : 11);
  if (!TC.cover) return;
  TC.open += ((isHere ? 1 : 0) - TC.open) * (REDUCED ? 1 : 1 - Math.exp(-dt * 1.3));
  const cl = (x) => Math.min(1, Math.max(0, x));
  const e1 = ease(cl(TC.open * 1.7)), e3 = ease(cl((TC.open - 0.4) / 0.6));
  const bob = REDUCED ? 0 : Math.sin(t * 1.0) * 0.0012 * e3;
  TC.cover.position.z = -0.125 * e1;                   // slides back on its rails
  TC.cover.position.y = bob * 1.5;
  // the empty drive bracket swings up on its rear edge (the hinge line: y 29 mm, 36 mm back of centre), RAM + NVMe show
  const a_ = -0.9 * e3, P_ = TC.pivot;
  TC.caddy.rotation.x = a_;
  TC.caddy.position.copy(P_).sub(P_.clone().applyAxisAngle(XAXIS, a_));
  TC.caddy.position.y += bob;
}

// ---------------------------------------------------------------- the PC: the curved glass lifts away, the GPU wakes up
// The case fans and the CPU fan turn all the time; the card sits at 0 rpm (as it does idle) and spins up when you
// arrive, its RGB logo coming on with it, as if a model just started generating.
const PCS = { open: 0, gpu: 0, mats: {} };
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const PC_SPIN = [['fan_s1', 'x', 9], ['fan_s2', 'x', 9], ['fan_r', 'z', 9], ['cfan', 'x', 12], ['gfan1', 'y', -1], ['gfan2', 'y', -1], ['gfan3', 'y', -1]];
function drawPc(dt, t, isHere) {
  if (!PCS.glass) return;
  const k = REDUCED ? 0 : 1;
  PCS.open += ((PCS.hold ?? (isHere ? 1 : 0)) - PCS.open) * (REDUCED ? 1 : 1 - Math.exp(-dt * 1.2));
  PCS.gpu += ((isHere ? 1 : 0) - PCS.gpu) * (1 - Math.exp(-dt * (isHere ? 0.7 : 1.6)));
  const cl = (x) => Math.min(1, Math.max(0, x)), e = ease(cl(PCS.open * 1.25));
  PC_SPIN.forEach(([n, a, w]) => {
    const o = PCS[n]; if (!o) return;
    const speed = w < 0 ? 14 * PCS.gpu : w;               // GPU fans: 0 rpm until the card is put to work
    o.rotateOnAxis(AX[a], -dt * speed * k);
  });
  // the curved glass stays on (Ilan: the case looks right closed); you look in through it
  if (PCS.mats.led) PCS.mats.led.emissiveIntensity = 2.2 + Math.sin(t * 1.6) * 0.8 * k;
  if (PCS.mats.rgb) {
    PCS.mats.rgb.emissive.setHSL((t * 0.06) % 1, 0.85, 0.55);
    PCS.mats.rgb.emissiveIntensity = 0.25 + 2.6 * PCS.gpu;
  }
}

// ---------------------------------------------------------------- stations: model + its own light rig
const stations = STATIONS.map((s, i) => {
  const holder = new THREE.Group(); holder.position.fromArray(s.pos); scene.add(holder);
  const spin = new THREE.Group(); holder.add(spin);                 // idle motion lives here
  const model = gltfs[i].scene;
  // frame the device by its body: antennas ('aio_ant*') and cables ('cable_*') reach out past it and are left out of the fit
  const box = new THREE.Box3(); model.updateMatrixWorld(true);
  model.traverse((o) => { if (o.isMesh && !o.name.startsWith('aio_ant') && !o.name.startsWith('cable_')) box.expandByObject(o); });
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const k = s.size / Math.max(sz.x, sz.y, sz.z);
  model.position.copy(c).multiplyScalar(-k); model.scale.setScalar(k);
  const tilt = new THREE.Group(); tilt.rotation.set(...s.rot); tilt.add(model); spin.add(tilt);
  if (s.id === 'pi') ['cover', 'body', 'board', 'base', 'fan_hub'].forEach((n) => { PI[n] = model.getObjectByName('pi_' + n); });
  if (s.id === 'thinkcentre') ['cover', 'caddy', 'base', 'stand', 'fan_hub'].forEach((n) => { TC[n] = model.getObjectByName('tc_' + n); });
  if (s.id === 'pc') ['glass', ...PC_SPIN.map((p) => p[0])].forEach((n) => { PCS[n] = model.getObjectByName('pc_' + n); });
  WALL_SWAP.length = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    if (m.name === 'SCREEN_flipper') { o.material = flipperScreen; o.castShadow = false; }
    else if (m.name === 'SCREEN_mac') { o.material = macScreen; o.castShadow = false; }
    else if (m.name in DASH) { o.material = DASH[m.name].mat; o.castShadow = false; }
    else if (m.name === 'neo_touch') {        // the Neo's two touch points: own materials, left first (they flip pages)
      o.material = m.clone(); o.material.userData.base = m.emissiveIntensity || 1; o.geometry.computeBoundingBox();
      NEO_TOUCH.push(o); NEO_TOUCH.sort((p, q) => p.geometry.boundingBox.min.x - q.geometry.boundingBox.min.x);
    }
    else if (m.name === 'Glass_Clear') o.visible = false;
    else if (m.name === 'mac_logo') o.userData.logo = true;   // no brand marks (Ilan): painted over with the lid's metal below
    else if (m.name === 'pc_glass') {         // the S380's curved glass: real tempered glass - you see straight through it,
      // it reflects the room at a glancing angle (fresnel), the bend catches a highlight, a faint cool tint
      o.material = PCS.mats.glass ||= new THREE.MeshPhysicalMaterial({ name: m.name, color: 0xeef4f6, metalness: 0, roughness: 0.03,
        transmission: 1, thickness: 0, ior: 1.52, specularIntensity: 1, specularColor: 0xffffff, envMapIntensity: 2.2,   // thin: no refraction shift, so the AO lines up with the parts behind it (5.12)
        clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 1, depthWrite: false, side: THREE.FrontSide });
      o.castShadow = false; o.renderOrder = 4;
    }
    else if (m.name === 'pc_perf') {          // white perforated steel as a plain texture (Ilan's idea, 5.12): unlit, opaque,
      // white steel with dark hex holes. The lit version came out a flat black/grey floor through the glass whatever the
      // light did; a painted, unlit panel reads as the white mesh in his photo and costs the least to draw.
      o.material = PCS.mats.perf ||= new THREE.MeshBasicMaterial({ name: m.name, map: m.map, color: 0xc4c7cc, side: THREE.DoubleSide });
      if (m.map) { m.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); m.map.needsUpdate = true; }
      o.receiveShadow = false;
    }
    else if (m.name === 'pc_led') PCS.mats.led = m;
    else if (['pc_white', 'pc_fan', 'pc_blade'].includes(m.name)) {       // white powder coat: kept under the bloom threshold
      m.color.set({ pc_white: 0x7d8187, pc_fan: 0x868a90, pc_blade: 0x92969c }[m.name]); m.roughness = 0.62; m.envMapIntensity = 0.4;
      if (m.name === 'pc_white' && !m.userData.worn) wornWhite(m);
    }
    else if (m.name === 'pc_rgb') { PCS.mats.rgb = m; o.castShadow = false; }
    else if (m.name === 'tv_rim') {           // the Samsung's clear crystal rim around the bezel
      o.material = PCS.mats.rim ||= new THREE.MeshPhysicalMaterial({ name: m.name, color: 0xeef4f6, metalness: 0, roughness: 0.04,
        transmission: 1, thickness: 0.01, ior: 1.49, specularIntensity: 1, envMapIntensity: 2.0, clearcoat: 1, clearcoatRoughness: 0.03 });
      o.castShadow = false;
    }
    else if (m.name === 'net_led') {          // the boxes' blue status LEDs: each its own, blinking like traffic
      o.material = m.clone(); o.castShadow = false; NET_LEDS.push({ m: o.material, base: m.emissiveIntensity || 1, ph: Math.random() * 40, sp: 0.6 + Math.random() * 2.4 });
    }
    else if (m.name === 'net_plug') { m.color.set(0x6a6f74); m.roughness = 0.2; m.envMapIntensity = 0.8; o.castShadow = false; }
    else if (m.name === 'net_cable') { m.color.set(0x54575b); m.roughness = 0.6; }
    else if (m.name === 'net_sma') { m.envMapIntensity = 1.2; }
    else if (m.name in DEEP) {                // deep black (Ilan 5.12: the dashboard tray, the Neo and the ThinkCentre read
      // "too grey"): the studio lights' sheen turns a plain near-black grey, so a weak specular and little env; maps kept
      const [col, rough, metal, env, spec = 0.35] = DEEP[m.name];
      o.material = NET_MATS[m.name] ||= new THREE.MeshPhysicalMaterial({ name: m.name, color: col, roughness: rough, metalness: metal,
        map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, specularIntensity: spec, envMapIntensity: env });
    }
    else if (['net_r3', 'net_cudy', 'net_ant', 'net_gloss'].includes(m.name)) {   // deep black (Ilan 5.12): the studio lights'
      // sheen turned a plain near-black into grey, so these get a weak specular and little env
      const g = m.name === 'net_gloss';
      o.material = NET_MATS[m.name] ||= new THREE.MeshPhysicalMaterial({ name: m.name, color: g ? 0x020202 : 0x050506,
        metalness: m.name === 'net_r3' ? 0.1 : 0, roughness: { net_r3: 0.36, net_cudy: 0.48, net_ant: 0.5, net_gloss: 0.08 }[m.name],
        specularIntensity: g ? 0.9 : 0.35, envMapIntensity: g ? 0.8 : 0.3 });
    }
    else if (m.name === 'tv_shelf') { m.color.set(0xb98d0c); m.roughness = 0.55; m.envMapIntensity = 0.4; }   // yellow PLA, under the bloom
    else if (m.name === 'tv_bezel') { m.roughness = 0.14; m.envMapIntensity = 1.3; }     // piano-black, catches the room
    else if (m.name === 'tv_wall') WALL_SWAP.push(o);                                    // becomes the polygon net (Ilan, 5.12)
    else if (m.name === 'tv_board') { m.color.set(0x7d8187); m.roughness = 0.66; m.envMapIntensity = 0.35; }   // white, under the bloom
    else if (['gpu_backplate', 'gpu_material', 'gpu_gpu_front', 'gpu_gpu_bottom', 'gpu_black'].includes(m.name)) {
      m.color.setScalar(0.2); m.roughness = 0.62; m.envMapIntensity = 0.35;   // the downloaded card's photo textures read silver: Ilan's is matte black
    }
    else if (m.name === 'pc_glow') o.castShadow = false;   // the Mac's screen glass only veiled the screen and lit its edges as a dotted frame
    else if (m.name === 'New_material_010') {
      // clear window over a screen: you see straight through it, only a fresnel sheen of the lights (as in the Cycles render)
      o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0,
        ior: 1.5, specularIntensity: 1, envMapIntensity: 1.6, transparent: true, opacity: 1 });
      o.castShadow = false; o.renderOrder = 3;
    }
    else if (m.isMeshStandardMaterial) {
      m.envMapIntensity = 1.0;
      if (m.name.startsWith('Texture')) { m.metalness = 0.05; m.roughness = 0.62; }          // MX Keys: matte plastic, not chrome
      if (m.name.startsWith('Aluminum')) { m.color.set(0xa4a6aa); m.metalness = 0.75; m.roughness = 0.38; } // space grey over the silver texture
      if (m.name === 'New_material_003') { m.color.set(0xbfc2c6); m.roughness = 0.5; }   // white Flipper shell: keep it under the bloom threshold
      if (m.name === 'pi_pcb' || m.name === 'tc_pcb') {                       // solder mask: a thin glossy coat over the board's colour and relief
        o.material = new THREE.MeshPhysicalMaterial({ name: m.name, map: m.map, normalMap: m.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
          roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, roughness: 1, metalness: 1, clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 1.0 });
      }
      if (m.name.startsWith('neo5_') || ['tc_cover', 'tc_chassis', 'tc_bezel', 'tc_caddy', 'tc_shroud', 'tc_fan', 'tc_stand_pla', 'pc_white', 'pc_filter', 'pc_shroud', 'pc_blade', 'pc_gblade', 'pc_cfan', 'pc_fan'].includes(m.name)) m.side = THREE.DoubleSide;        // the case seen in the floor's mirror: no see-through faces
      if (m.name === 'pi_white' || m.name === 'pi_ffc') m.color.multiplyScalar(0.62);   // small white connectors: stay under the bloom
      if (m.name === 'tc_stand_pla') {                    // Ilan's stand is black PLA: a weak, tight sheen so the rims don't wash it grey
        o.material = new THREE.MeshPhysicalMaterial({ name: m.name, color: 0x000000, roughness: 0.5, metalness: 0,
          specularIntensity: 0.25, envMapIntensity: 0.12, side: THREE.DoubleSide });
      }
      if (m.name === 'stand_pla') { m.color.set(0x8c8d8a); m.roughness = 0.78; }         // white printed stand: same, stays matte white
    }
  });
  WALL_SWAP.forEach((o) => polyWall(o));
  {   // the MacBook's lid logo takes the lid's own metal: blank lid when the intro desk turns round (no brand marks, Ilan)
    let alu = null, logos = [];
    model.traverse((o) => { if (o.material?.name === 'mac_alu') alu = o.material; if (o.userData.logo) logos.push(o); });
    if (alu) logos.forEach((o) => { o.material = alu; });
  }
  // hero rig: warm key with soft shadows, two coloured rims from behind, two long strip lights
  const key = new THREE.DirectionalLight(0xfff3e6, 2.4); key.position.set(-1.6, 2.4, 2.6); key.target = holder;
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.5, far: 8 });
  const rimL = new THREE.SpotLight(0x8fb8ff, 26, 7, 0.55, 1, 2); rimL.position.set(-2.2, 1.3, -1.8); rimL.target = holder;
  const rimR = new THREE.SpotLight(new THREE.Color(s.accent), 20, 7, 0.55, 1, 2); rimR.position.set(2.3, 0.9, -1.6); rimR.target = holder;
  // glossy black floor right under the device: a soft, fading reflection (as in the Cycles hero render)
  holder.updateMatrixWorld(true);
  const floorY = new THREE.Box3().setFromObject(tilt).min.y - holder.position.y;
  const dpr = DPR;
  const mirror = new Reflector(new THREE.PlaneGeometry(s.size * 6, s.size * 6), {
    textureWidth: Math.round(innerWidth * dpr * 0.35), textureHeight: Math.round(VH() * dpr * 0.35), clipBias: 0.002, shader: FadeMirror });   // 0.35 (5.12): each mirror re-renders the scene
  mirror.material.uniforms.strength.value = s.mirror ?? 0.5;
  Object.assign(mirror.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = floorY - 0.001; holder.add(mirror);
  // the device's shadow on the floor (key light) and, through the AO pass, a soft contact shadow where it stands;
  // the plane draws nothing itself, it only darkens the floor reflection under it (Ilan 5.12: shadows under every model)
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(s.size * 3, s.size * 3),
    new THREE.ShadowMaterial({ opacity: 0.55, transparent: true, depthWrite: false }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = floorY + 0.0004; catcher.receiveShadow = true;
  catcher.renderOrder = 2; catcher.userData.aoCatch = true; holder.add(catcher);
  if (s.id === 'pi') {          // the GPIO pins stand above the base's walls and glared in the floor: the mirror leaves the board out
    const own = mirror.onBeforeRender;
    mirror.onBeforeRender = function (...a) { if (PI.board) PI.board.visible = false; own.apply(this, a); if (PI.board) PI.board.visible = true; };
  }
  const strip = (x, z, col, i) => { const l = new THREE.RectAreaLight(col, i, 0.06 * s.size, 1.6 * s.size);
    l.position.set(x * s.size, 0.25 * s.size, z * s.size); l.lookAt(V(s.pos)); return l; };
  holder.add(key, rimL, rimR);
  const strips = [strip(-1.15, -0.25, 0xffffff, 9), strip(1.2, -0.1, 0xdfe8ff, 7)];
  strips.forEach((l) => { l.position.add(V(s.pos)); scene.add(l); l.lookAt(V(s.pos)); });
  const rig = [key, rimL, rimR, ...strips]; rig.forEach((l) => { l.userData.base = l.intensity; });
  if (s.id === 'netcab') {                   // the waves stay out of the floor's reflection, or each dome mirrored into a full bubble
    wifiWaves(model, tilt);
    const own = mirror.onBeforeRender;
    mirror.onBeforeRender = function (...a) { WIFI.shells.forEach((m) => { m.visible = false; }); own.apply(this, a); WIFI.shells.forEach((m) => { m.visible = true; }); };
  }
  return { ...s, holder, spin, mirror, rig, phase: i * 1.7 };
});

// the six station keys all shine the same way, so each station was lit by all six (its own with shadows, five without).
// Only two rigs stay on now: this one shadowless light from the same direction makes up the rest, so the look holds.
const KEY_TOTAL = 2.4 * stations.length;
const fill = new THREE.DirectionalLight(0xfff3e6, 0); fill.position.set(-1.6, 2.4, 2.6); scene.add(fill);

// ---------------------------------------------------------------- the flight path
// anchors: start, one view per station, end. Between two stations the camera swings out past the side of the first
// device (never through it) while it already looks ahead to the next one emerging from the dark.
const view = (s) => V(s.pos).add(V(s.eye));
const first = stations[0], last = stations[stations.length - 1];
const aim = (s) => V(s.pos).add(V(s.look));
// the opening view (Ilan 5.12): close enough that the desk set shows small and dim through the fog behind the title,
// a hint of what is coming; it was 16 m back and the first screen was plain black
const INTRO_Z = 10;
let introAA = false;
const INTRO_SPIN = { a: 0, w: Math.PI * 2 / 26, lock: null };              // intro desk: one turn every 26 s
const IZ_DROP = 0.14;
const camKeys = [V(first.pos).add(new THREE.Vector3(-0.3, 0.75, INTRO_Z))], lookKeys = [aim(first).add(new THREE.Vector3(0, 0.12, 0))], anchorKey = [0];
stations.forEach((s, i) => {
  camKeys.push(view(s)); lookKeys.push(aim(s)); anchorKey.push(camKeys.length - 1);
  const nx = stations[i + 1];
  if (nx) {
    const side = Math.sign(nx.pos[0] - s.pos[0]) || 1;
    camKeys.push(V(s.pos).add(new THREE.Vector3(side * 1.7 * s.size, 0.85 * s.size, -0.4)));   // above the device, never at floor level
    lookKeys.push(aim(s).lerp(aim(nx), 0.55));
  }
});
camKeys.push(V(last.pos).add(new THREE.Vector3(-0.7, 0.25, -6))); lookKeys.push(V(last.pos).add(new THREE.Vector3(-0.9, 0, -14)));
anchorKey.push(camKeys.length - 1);
const camCurve = new THREE.CatmullRomCurve3(camKeys, false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(lookKeys, false, 'centripetal');
const anchorT = anchorKey.map((k) => k / (camKeys.length - 1));
const SEGMENTS = anchorT.length - 1;                  // scroll legs
const SEG_VH = 140;                                   // scroll length of one leg, in vh
const DWELL = 0.15;                                   // first part of each leg: hold still at the station (0.3 felt stuck, 5.12)
// the page ends at the last station: the flight on past it into the dark was an empty stretch to scroll through (5.12)
$('#track').style.height = `${(SEGMENTS - 1 + DWELL) * SEG_VH + 100}vh`;
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
function legT(p) {                                    // scroll progress (legs) -> curve parameter, with dwell
  const i = Math.min(Math.floor(p), SEGMENTS - 1), x = p - i;
  const e = i === 0 ? ease(x) : x < DWELL ? 0 : ease((x - DWELL) / (1 - DWELL));
  return anchorT[i] + (anchorT[i + 1] - anchorT[i]) * e;
}

// ---------------------------------------------------------------- links between devices
const linkMat = (seed) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, fade: { value: 0 }, farAdd: { value: 0 }, seed: { value: seed }, res: { value: new THREE.Vector2(1, 1) }, mask: { value: 0 }, len: { value: 1 }, ra: { value: 0 }, rb: { value: 0 },
    fa: { value: new THREE.Vector4(0, -99, 0, 0) }, fb: { value: new THREE.Vector4(0, -99, 0, 0) },
    ca: { value: new THREE.Color(0x3d6bff) }, cb: { value: new THREE.Color(0x3d6bff) } },
  vertexShader: 'varying vec2 vUv; varying float vD; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.)).xyz; vec4 mv = modelViewMatrix * vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `uniform float time, fade, farAdd, seed, mask, len, ra, rb; uniform vec2 res; uniform vec4 fa, fb; uniform vec3 ca, cb; varying vec2 vUv; varying float vD; varying vec3 vW;
    float under(vec4 f){ return smoothstep(0., .04, f.y - vW.y) * (1. - smoothstep(f.w * .8, f.w, distance(vW.xz, vec2(f.x, f.z)))); }
    void main(){
      // data packets (Ilan 5.12: faster, energy, then colour): each packet leaves in the colour of the device it comes from
      // and turns into the colour of the one it reaches, a white-hot head in front; two streams at different speeds
      // smooth (5.12): a wide soft head and a long eased tail, so a packet glides instead of hopping frame to frame
      float x = vUv.x * len * .55 - time * .85 + seed * 7.;
      float f = fract(x), cut = 1. - smoothstep(.975, 1., f);
      float head = smoothstep(.86, .975, f) * cut, tail = pow(smoothstep(.35, .975, f), 2.5) * cut;
      float f2 = fract(vUv.x * len * .3 - time * .52 + seed * 3.1), tail2 = pow(smoothstep(.55, .985, f2), 3.) * (1. - smoothstep(.985, 1., f2));
      float pulse = max(tail, tail2 * .6);
      float ends = smoothstep(ra * 1.1, ra * 2.2, vUv.x * len) * smoothstep(rb * 1.1, rb * 2.2, (1. - vUv.x) * len)
        * (1. - max(under(fa), under(fb)));   // never seen through a device's glossy floor from below (5.12: a line under the Flipper)   // gone well before it reaches a device (5.12: it lay on the floor under the Flipper)
      float far = 1. - smoothstep(7. + farAdd, 13. + farAdd * 1.4, vD), near = smoothstep(1.8, 4.2, vD);
      vec2 q = gl_FragCoord.xy / res;                             // keep clear of the story card (bottom left)
      float card = (1. - smoothstep(.36, .5, q.x)) * (1. - smoothstep(.5, .66, q.y));
      vec3 hue = mix(ca, cb, smoothstep(.12, .88, vUv.x));          // from this device's colour to the next one's
      vec3 col = mix(hue * .6 + .03, hue * 1.7, pulse) + mix(hue, vec3(1.), .55) * head * head;   // dim line, saturated tail, a hot head tinted by its colour
      gl_FragColor = vec4(col, (.05 + .85 * pulse + .6 * head) * ends * far * near * fade * (1. - mask * card));
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const links = LINKS.map(([a, b, [bx, by]], j) => {
  const pa = a === 'in' ? V(first.pos).add(new THREE.Vector3(-2.5, -1.4, 13)) : V(stations[a].pos).add(new THREE.Vector3(0, -0.35 * stations[a].size, 0));
  const pb = b === 'out' ? V(last.pos).add(new THREE.Vector3(-3.5, -1.2, -16)) : V(stations[b].pos).add(new THREE.Vector3(0, -0.35 * stations[b].size, 0));
  const m1 = pa.clone().lerp(pb, 0.33).add(new THREE.Vector3(bx, by, 0)), m2 = pa.clone().lerp(pb, 0.66).add(new THREE.Vector3(bx * 0.8, by * 0.9, 0));
  const curve = new THREE.CatmullRomCurve3([pa, m1, m2, pb]);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 220, 0.0045, 6, false), linkMat(j * 0.37));
  const L = curve.getLength(), u = mesh.material.uniforms;
  const flo = (k) => { const st = stations[k], w = new THREE.Vector3(); st.mirror.getWorldPosition(w); return new THREE.Vector4(w.x, w.y, w.z, st.size * 3); };
  if (a !== 'in') u.fa.value = flo(a); if (b !== 'out') u.fb.value = flo(b);
  u.ca.value.set(stations[a === 'in' ? 0 : a].accent); u.cb.value.set(b === 'out' ? stations[a].accent : stations[b].accent);
  u.len.value = L; u.ra.value = a === 'in' ? L * 0.06 / 2.2 : stations[a].size; u.rb.value = b === 'out' ? L * 0.06 / 2.2 : stations[b].size;
  mesh.renderOrder = 2; scene.add(mesh);
  return { mesh, a, b };
});
// the opening screen's energy lines (Ilan 5.12): the same feel as the links at every station - a few thin lines in big
// swoops, pulses in the stations' colours - scaled to the far opening view: two rise from below the bottom of the screen,
// close to the camera, past the small desk; one leaves the desk itself; all arc away behind the title, wider than it.
// They fade as you fly in.
const BACK_LINES = [
  // control points (desk at the origin, the opening camera at z = 10), colour from/to (station index), start fade
  [[[-1.4, -1.1, 8.0], [-1.9, 0.0, 3.0], [-1.2, 1.6, -3.5], [1.5, 2.3, -8], [5, 1.6, -13]], 0, 2, 0],
  [[[1.0, -1.2, 7.5], [1.9, -0.3, 3.5], [2.6, 0.7, -1], [4.6, 1.5, -6], [9, 1.3, -10]], 3, 5, 0],
  [[[-0.2, -0.12, -0.5], [-1.6, 0.6, -3], [-4.5, 1.3, -7], [-9, 1.0, -11]], 0, 1, 0.5],
];
const backLines = BACK_LINES.map(([P, ca, cb, r0], j) => {
  const curve = new THREE.CatmullRomCurve3(P.map((q) => new THREE.Vector3(...q)), false, 'centripetal');
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 320, 0.0042, 6, false), linkMat(3 + j * 0.61));
  const L = curve.getLength(), u = mesh.material.uniforms;
  u.ca.value.set(STATIONS[ca].accent); u.cb.value.set(STATIONS[cb].accent);
  u.len.value = L; u.ra.value = r0 || L * 0.04; u.rb.value = L * 0.05;
  u.farAdd.value = 20;                                   // reaches ~20 m back from the opening screen
  mesh.renderOrder = 1; mesh.frustumCulled = false; scene.add(mesh);
  return mesh;
});

// ---------------------------------------------------------------- UI: cards + station nav
const cards = STATIONS.map((s, i) => {
  const el = document.createElement('article'); el.className = 'card'; el.setAttribute('aria-hidden', 'true'); el.inert = true;
  const last = i === STATIONS.length - 1;
  el.innerHTML = `<div class="idx"><span><b>${String(i + 1).padStart(2, '0')}</b> / ${String(STATIONS.length).padStart(2, '0')}</span><button type="button" class="nx${last ? ' up' : ''}">${last ? 'Start' : 'Next'}<i aria-hidden="true">${INTO}</i></button></div>
    <h2>${s.name}</h2><p class="role">${s.role}</p><p>${s.text}</p><ul>${s.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
    <div class="built"><span>Built here</span>${s.projects.map((p) => p.url
      ? `<a href="${p.url}" target="_blank" rel="noopener"><b>${p.name}</b><em>${p.line}</em><i aria-hidden="true">↗</i></a>`
      : `<div><b>${p.name}</b><em>${p.line}</em></div>`).join('')}</div>`;
  el.querySelector('.nx').onclick = () => goOn(i);
  $('#cards').append(el); return el;
});
const navBtns = STATIONS.map((s, i) => {
  const b = document.createElement('button'); b.textContent = s.name; b.setAttribute('aria-label', `Go to ${s.name}`);
  b.onclick = () => goTo(i + 1);
  $('#nav').append(b); return b;
});

// ---------------------------------------------------------------- loop
let pTarget = 0, p = 0;
const mouse = new THREE.Vector2(), mouseS = new THREE.Vector2();
addEventListener('scroll', () => { pTarget = scrollY / (VH() * SEG_VH / 100); armSnap(); }, { passive: true });

// snap (Ilan 5.12): stopping between two stations left you in the dark with no text. When the scroll comes to rest, the
// page glides on to the next station in the direction you were going, or back if it was only a nudge; the intro is a
// stop too. Waits while a finger is still on the screen, and for trackpad momentum to die out.
const LEG_PX = () => VH() * SEG_VH / 100;
const SNAPS = [0, ...STATIONS.map((_, i) => i + 1 + DWELL / 2)];          // in legs: the intro, then each station
let snapFrom = 0, snapTimer = 0, touching = false, lastY = 0, dir = 0;
function goTo(j) {
  snapFrom = j;
  scrollTo({ top: Math.min(SNAPS[j] * LEG_PX(), document.documentElement.scrollHeight - innerHeight), behavior: REDUCED ? 'auto' : 'smooth' });
}
function settle() {
  if (touching) return;
  const at = scrollY / LEG_PX(), here = SNAPS[snapFrom];
  if (Math.abs(at - here) < 0.01) return;                                  // already there (our own glide ending)
  const near = SNAPS.findIndex((v) => Math.abs(v - at) < 0.03);
  if (near >= 0) { snapFrom = near; return; }                              // resting on a station already
  if (Math.abs(at - here) < 0.08) return goTo(snapFrom);                   // a nudge: back to where you were
  if (dir >= 0) { const j = SNAPS.findIndex((v) => v > at); goTo(j < 0 ? SNAPS.length - 1 : j); }
  else { let j = 0; SNAPS.forEach((v, k) => { if (v < at) j = k; }); goTo(j); }
}
function armSnap() {
  const y = scrollY; if (y !== lastY) dir = Math.sign(y - lastY); lastY = y;
  clearTimeout(snapTimer); snapTimer = setTimeout(settle, 180);
}
addEventListener('touchstart', () => { touching = true; clearTimeout(snapTimer); }, { passive: true });
addEventListener('touchend', () => { touching = false; armSnap(); }, { passive: true });
addEventListener('pointermove', (e) => mouse.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1));
// the way on (Ilan 5.12): from the opening screen click the small desk or the title; at a station click the device, or the
// "Next" button, and the page glides one station further; from the last one back to the start. Device clicks are for a
// mouse only: on a touch screen a tap on the model is too often the start of a scroll.
const goOn = (i) => goTo(i === STATIONS.length - 1 ? 0 : i + 2);   // SNAPS: 0 = the opening screen, i + 1 = station i
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitBox = new THREE.Box3(), atIntro = () => p < 0.25;
const atStation = () => active >= 0 && Math.abs(p - SNAPS[active + 1]) < 0.12;
const target = () => (atIntro() ? 0 : atStation() ? active : -1);   // the device a click would act on, -1 for none
const onDevice = (e, i) => {
  if (i < 0) return false;
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // the whole space the turning device takes, with a margin: side-on the desk is a sliver, and a click should not need aim
  return ray.ray.intersectsBox(hitBox.setFromObject(stations[i].spin).expandByScalar(0.06 * stations[i].size + 0.04));
};
let downType = 'mouse';
canvas.addEventListener('pointerdown', (e) => { downType = e.pointerType; });
canvas.addEventListener('click', (e) => {
  const i = target();
  if (i < 0 || !onDevice(e, i)) return;
  if (i === 0 && atIntro()) goTo(1); else if (downType === 'mouse') goOn(i);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  canvas.style.cursor = onDevice(e, target()) ? 'pointer' : '';
});
const introBtn = $('#intro > div');
introBtn.tabIndex = 0; introBtn.setAttribute('role', 'button'); introBtn.setAttribute('aria-label', 'Start the journey');
introBtn.addEventListener('click', () => { if (atIntro()) goTo(1); });
introBtn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && atIntro()) { e.preventDefault(); goTo(1); } });
let introLive = true;
const nextBtn = $('#next'); nextBtn.querySelector('i').innerHTML = INTO;
nextBtn.onclick = () => { if (active >= 0) goOn(active); };
// two layouts, by the shape of the screen (the same query as the CSS): wide = the model right of centre and the story card
// on the left; tall (phones, portrait tablets) = the model in the upper part, zoomed out to fit the narrow width, and the
// card a sheet along the bottom (Ilan 5.12: responsive)
const STACK = matchMedia('(max-aspect-ratio: 23/20)');
let lastW = 0, lastH = 0;
function layout() {
  const W = innerWidth, H = VH();
  if (W === lastW && H === lastH) return;       // the address bar moving only changes innerHeight: nothing to redo
  lastW = W; lastH = H;
  camera.aspect = W / H;
  camera.fov = STACK.matches ? 30 : 30 * Math.min(1.7, Math.max(1, 1.55 / camera.aspect));   // wide but short: a touch wider
  viewShift(-1);
  renderer.setSize(W, H); composer.setSize(W, H);
}
// wide: the scene sits right of centre to leave the story card room; tall: it sits in the upper part, above the card
// sheet, zoomed out. On the opening screen there is no card: the desk sits small under the title (Ilan 5.12: below the
// text, not behind it), and the station framing eases in as you fly to it
let shiftNow = -1;
function viewShift(k) {
  if (k < 0) k = shiftNow < 0 ? 0 : shiftNow;
  shiftNow = k;
  const W = innerWidth, H = VH(), a = W / H, L = THREE.MathUtils.lerp;
  const drop = Math.max(IZ_DROP, 110 / H);   // short screens: the title does not shrink with the scene, keep the desk clear of it
  let x = 0, y, zoom;
  if (STACK.matches) {
    y = L(-H * drop, H * 0.22, k);
    zoom = L(Math.min(1, a / 0.8), Math.min(1, a / 1.32), k);
  } else {           // wide: a little smaller when the screen is short (phone sideways) or not very wide (tablet), so the
    x = -W * 0.17 * k; y = -H * drop * (1 - k);   // model stays clear of the card and the station list
    zoom = L(1, Math.min(1, H / 600, a / 1.5), k);
  }
  camera.zoom = zoom;
  camera.setViewOffset(W, H, x, y, W, H);
  camera.updateProjectionMatrix();
}
addEventListener('resize', layout); STACK.addEventListener('change', () => { lastW = 0; layout(); }); layout();
const clock = new THREE.Clock();
let active = -1, macTick = -1, phoneTick = -1, cardMask = 0;
const bufSize = new THREE.Vector2();
function frame() {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = clock.elapsedTime;
  if (AA_MODE === 'msaa' && !AA_FALL.on && !document.hidden && raw < 0.5) {   // a hidden tab or a stall is not "slow"
    AA_FALL.ema += (raw - AA_FALL.ema) * 0.05;
    AA_FALL.slow = AA_FALL.ema > 1 / 40 ? AA_FALL.slow + raw : 0;
    if (AA_FALL.slow > 3) AA_FALL.on = true;                                    // 3 s in a row under ~40 fps
  }
  p += (pTarget - p) * (REDUCED ? 1 : 1 - Math.exp(-dt * 4.5));
  const pc = Math.max(0, Math.min(p, SEGMENTS - 1e-4)), u = legT(pc);
  mouseS.lerp(mouse, 1 - Math.exp(-dt * 3));
  camera.position.copy(camCurve.getPoint(u)).add(new THREE.Vector3(mouseS.x * 0.12, -mouseS.y * 0.08, 0));
  camera.lookAt(lookCurve.getPoint(u));
  const k = THREE.MathUtils.smoothstep(pc, 0.15, 0.85);
  if (Math.abs(k - shiftNow) > 1e-4) viewShift(k);

  // which station is "here": near its key and inside the dwell
  let here = -1;
  stations.forEach((s, i) => { if (Math.abs(pc - (i + 1)) < DWELL * 0.9 || (i === 0 && pc > 0.92 && pc < 1 + DWELL)) here = i; });
  if (here !== active) {
    cards.forEach((c, i) => { c.classList.toggle('on', i === here); c.setAttribute('aria-hidden', i === here ? 'false' : 'true'); c.inert = i !== here; });
    navBtns.forEach((b, i) => b.classList.toggle('on', i === here));
    if (here >= 0) document.documentElement.style.setProperty('--accent', STATIONS[here].accent);
    active = here;
    if (here >= 0) {
      const last = here === STATIONS.length - 1;
      nextBtn.querySelector('span').textContent = last ? 'Back to the start' : `Next · ${STATIONS[here + 1].name}`;
      nextBtn.classList.toggle('up', last);
    }
    nextBtn.classList.toggle('on', here >= 0); nextBtn.tabIndex = here >= 0 ? 0 : -1;
    document.body.classList.toggle('st', here >= 0);   // index.html hides the credits link under the card sheet on tall screens
  }
  $('#intro').style.opacity = Math.max(0, 1 - pc * 2.2);
  if (atIntro() !== introLive) { introLive = atIntro(); introBtn.classList.toggle('live', introLive); introBtn.tabIndex = introLive ? 0 : -1; }
  // 4x MSAA only around the intro, where the small turning desk's keys and screen text sparkled without it; off for the
  // stations (fill-bound there). Hysteresis so it does not flip back and forth; each switch reallocates the targets once
  const wantAA = (AA_MODE === 'msaa' && !AA_FALL.on) || pc < (introAA ? 0.45 : 0.35);
  if (wantAA !== introAA) { introAA = wantAA; [composer.renderTarget1, composer.renderTarget2].forEach((r) => { r.samples = wantAA ? 4 : 0; r.dispose(); }); }
  smaa.enabled = (AA_MODE === 'smaa' || AA_FALL.on) && !introAA;
  $('#hint').style.opacity = pc < 0.05 ? 1 : 0;

  // products turn slowly on their glossy floor, and toward the pointer when they are the one in front
  stations.forEach((s, i) => {
    const near = i === here ? 1 : 0;
    const sway = Math.sin(t * 0.3 + s.phase) * 0.09 + mouseS.x * 0.16 * near;   // turns on the spot, stays on its floor
    if (i !== 0) { s.spin.rotation.y = sway; return; }
    // the desk, small under the intro title, turns full circles (Ilan 5.12); as you fly in it eases to the nearest whole
    // turn (fixed when the flight starts, so it never jumps) plus the usual sway: at most half a turn on the way
    const k = THREE.MathUtils.smoothstep(pc, 0.15, 0.9);
    if (!REDUCED && k < 1) INTRO_SPIN.a += dt * INTRO_SPIN.w * (1 - k);
    if (k <= 0.001) { INTRO_SPIN.lock = null; s.spin.rotation.y = INTRO_SPIN.a; return; }
    INTRO_SPIN.lock ??= Math.round(INTRO_SPIN.a / (Math.PI * 2)) * Math.PI * 2;
    s.spin.rotation.y = THREE.MathUtils.lerp(INTRO_SPIN.a, INTRO_SPIN.lock + sway, k);
  });
  // only the two stations around the camera are lit (and mirrored): every rig costs light maths on every pixel and the
  // keys render shadow maps, so six live rigs got heavy. Always exactly two on, so the shaders never recompile;
  // a rig fades out as you leave its station and in as you near the next.
  const pair = Math.min(Math.max(Math.floor(pc - 1), 0), stations.length - 2);
  stations.forEach((s, i) => {
    const on = i === pair || i === pair + 1;
    const f = !on ? 0 : (i === 0 && pc < 1) ? 1 : 1 - THREE.MathUtils.smoothstep(Math.abs(pc - 1 - i), 0.55, 1.0);
    s.rig.forEach((l) => { l.visible = on; l.intensity = l.userData.base * f; });
    // one mirror at a time (5.12): each re-renders the scene, two at once held the flight near 30 fps. The one you leave
    // fades out by mid-flight, the next fades in after it, so they cross through zero and never pop
    const w = (i === 0 && pc < 1) ? 1 : 1 - THREE.MathUtils.smoothstep(Math.abs(pc - 1 - i), 0.3, 0.5);
    s.mirror.material.uniforms.strength.value = (s.mirrorBase ??= s.mirror.material.uniforms.strength.value) * w;
    s.mirror.visible = on && w > 0.01 && camera.position.distanceTo(s.holder.position) < 9;
  });
  fill.intensity = KEY_TOTAL - stations.reduce((a, s) => a + s.rig[0].intensity, 0);
  flipperScreen.uniforms.frame.value = Math.floor(t * 8) % FLIPPER_ORDER_LEN;
  // links: pulses run along them; each fades in only around its own leg
  renderer.getDrawingBufferSize(bufSize);
  cardMask += ((here >= 0 && innerWidth > 900 ? 1 : 0) - cardMask) * (1 - Math.exp(-dt * 4));
  links.forEach((l) => {
    const u_ = l.mesh.material.uniforms; u_.time.value = REDUCED ? 0 : t; u_.res.value.copy(bufSize); u_.mask.value = cardMask;
    const a = l.a === 'in' ? 0 : l.a + 1, b = l.b === 'out' ? SEGMENTS : l.b + 1;
    const vis = pc > a - 0.7 && pc < b + 0.4 ? 1 : 0;
    u_.fade.value += (vis - u_.fade.value) * (1 - Math.exp(-dt * 2.5));
  });
  const backFade = 0.22 * (1 - THREE.MathUtils.smoothstep(pc, 0.04, 0.4));
  backLines.forEach((m) => { const u_ = m.material.uniforms; u_.time.value = REDUCED ? 0 : t * 0.5; u_.res.value.copy(bufSize); u_.fade.value = backFade; m.visible = backFade > 0.002; });
  if (Math.floor(t * 20) !== macTick) { macTick = Math.floor(t * 20); drawMac(t); }
  drawDash(t);
  drawTv(t, here >= 0 && STATIONS[here].id === 'tv');
  if (NET.length) drawNet(t);
  if (WIFI.shells.length) drawWifi(t);
  for (const l of NET_LEDS) {                              // link LEDs: mostly on, short irregular flickers
    const x = Math.sin(t * l.sp * 7 + l.ph) * Math.sin(t * l.sp * 3.1 + l.ph * 2);
    l.m.emissiveIntensity = l.base * (x > 0.55 ? 0.15 : 1);
  }
  drawPi(dt, t, here >= 0 && STATIONS[here].id === 'pi');
  drawTc(dt, t, here >= 0 && STATIONS[here].id === 'thinkcentre');
  drawPc(dt, t, here >= 0 && STATIONS[here].id === 'pc');
  if (Math.floor(t * 4) !== phoneTick) { phoneTick = Math.floor(t * 4); drawPhone(t); }
  composer.render();
  requestAnimationFrame(frame);
}
$('#load').classList.add('done');
frame();

// The TV wall as a low-poly wire net (Ilan, 5.12): jittered triangles on the wall's front face, fading out from the
// middle; every few seconds a soft ring leaves the TV and runs out along the lines, the screen that talks back.
function polyWall(o) {
  o.geometry.computeBoundingBox();
  const b = o.geometry.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2;
  const NX = 16, NY = 11, rnd = ((a) => () => ((a = Math.imul(a ^ (a >>> 15), 2246822507) ^ (a + 0x9e3779b9)) >>> 0) / 4294967296)(7);
  const P = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const edge = i === 0 || j === 0 || i === NX || j === NY;
    const x = (i / NX - 0.5) * w + (edge ? 0 : (rnd() - 0.5) * w / NX * 0.7), y = (j / NY - 0.5) * h + (edge ? 0 : (rnd() - 0.5) * h / NY * 0.7);
    P.push([cx + x, cy + y, b.max.z + 0.001]);
  }
  // the ring starts at the TV (its screen centre sits right of and above the wall's centre), the fade is around the wall's
  const tx = cx + 0.11 * (w / 1.36), ty = cy + 0.12 * (h / 0.9);
  const rr = (p) => Math.hypot((p[0] - tx) / w, (p[1] - ty) / w);
  const fade = (p) => { const r = Math.hypot((p[0] - cx) / (w * 0.5), (p[1] - cy) / (h * 0.5)); return Math.max(0, 1 - r * r) ** 1.3; };
  const mk = (pts, Obj, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pts.length * 3), 3));
    const x = new Obj(g, mat); x.position.copy(o.position); x.quaternion.copy(o.quaternion); x.scale.copy(o.scale); o.parent.add(x);
    NET.push({ col: g.attributes.color, f: pts.map(fade), r: pts.map(rr) });
  };
  const seg = [], id = (i, j) => j * (NX + 1) + i, add = (a, c) => seg.push(P[a], P[c]);
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    if (i < NX) add(id(i, j), id(i + 1, j));
    if (j < NY) add(id(i, j), id(i, j + 1));
    if (i < NX && j < NY) (i + j) % 2 ? add(id(i, j), id(i + 1, j + 1)) : add(id(i + 1, j), id(i, j + 1));
  }
  const glow = { vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };
  mk(seg, THREE.LineSegments, new THREE.LineBasicMaterial(glow));
  mk(P.filter((p) => fade(p) > 0.02), THREE.Points, new THREE.PointsMaterial({ ...glow, size: 3, sizeAttenuation: false }));
  o.visible = false;
  drawNet(0);
}
function drawNet(t) {
  const ring = REDUCED ? -1 : ((t % 6.5) / 6.5) * 0.95 - 0.05;
  for (const n of NET) {
    const a = n.col.array;
    for (let k = 0; k < n.f.length; k++) {
      const d = (n.r[k] - ring) / 0.045, hot = ring < 0 ? 0 : Math.exp(-d * d) * (1 - ring);
      NET_C.copy(NET_BASE).lerp(NET_HOT, Math.min(1, hot * 1.2)).multiplyScalar(n.f[k] * (0.85 + 2.2 * hot));
      a[k * 3] = NET_C.r; a[k * 3 + 1] = NET_C.g; a[k * 3 + 2] = NET_C.b;
    }
    n.col.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- station 08: Wi-Fi waves (Ilan 5.12)
// Thin domes that rise off the Cudy and widen into the dark, one every ~0.9 s: only the dome's outline glows (fresnel),
// so each reads as an arc of signal, in the links' electric blue. Only the Cudy: it is the house's Wi-Fi; the R3 is the
// DNS gate and broadcasts nothing. Additive and depth-free, so they stay out of the AO and never hide the devices.
function wifiWaves(model, tilt) {
  const cu = model.getObjectByName('net_cudy'); if (!cu) return;
  tilt.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(cu), w = b.max.x - b.min.x;
  // behind the Cudy, low (Ilan 5.12: "much softer, further back, almost a background")
  const top = tilt.worldToLocal(new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + (b.max.y - b.min.y) * 0.3, b.min.z - (b.max.z - b.min.z) * 0.9));
  const geo = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2);   // the upper half
  for (let k = 0; k < 3; k++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { a: { value: 0 } },
      vertexShader: `varying vec3 vN, vV; varying float vY;
        void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz);
          vY = position.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float a; varying vec3 vN, vV; varying float vY;
        void main(){ float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 7.);   // only the outline: a thin arc
          float foot = smoothstep(.05, .4, vY);                    // no hard line where the dome meets the box
          gl_FragColor = vec4(vec3(.25, .58, 1.), a * rim * foot); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    });
    const m = new THREE.Mesh(geo, mat); m.position.copy(top); m.renderOrder = 0; m.userData.noAO = true; m.castShadow = false;
    tilt.add(m); WIFI.shells.push(m);
  }
  Object.assign(WIFI, { r0: w * 0.5, r1: w * 2.6 });
}
function drawWifi(t) {
  WIFI.shells.forEach((m, k) => {
    const ph = REDUCED ? 0.25 + k * 0.25 : (t / 2.7 + k / 3) % 1;
    const r = WIFI.r0 + (WIFI.r1 - WIFI.r0) * Math.pow(ph, 0.8);
    m.scale.set(r, r * 0.8, r);                                  // a little flattened, like a lobe off the antennas
    m.material.uniforms.a.value = 0.022 * Math.pow(1 - ph, 1.4) * THREE.MathUtils.smoothstep(ph, 0, 0.08);
  });
}
