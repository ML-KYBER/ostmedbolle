import * as THREE from './three/three.module.min.js';
import { GLTFLoader } from './three/GLTFLoader.js';

const UPPERARM = ['group1907831520', 'group139908371', 'group1310595050', 'group1369611446', 'group450518597'];
const FOREARM = [
  'group1138436095', 'group734772326', 'group1167954657', 'group2060591166', 'group1934812181', 'group828877529',
  'group1572698854', 'group1042580755', 'group925645544', 'group1217407763', 'group1163682321', 'group1423311402',
  'group104451256', 'group1188494358', 'group1921399779', 'group584895319', 'group11481041', 'group1679735649'
];
const LEFTARM = [
  'group282412729', 'group1707873932', 'group1506934965', 'group762855551', 'group1514672780', 'group1203591074',
  'group276692338', 'group505957385', 'group2143627782', 'group279303741', 'group1564631837', 'group2056735301',
  'group1015039822', 'group1437890092', 'group2057329393', 'group1585682906', 'group986243464', 'group790332696',
  'group456711604', 'group654761556', 'group1852607879', 'group1614853819', 'group332540088'
];
const LEFTLEG = [
  'group1440063915', 'group503988050', 'group332686008', 'group797940765', 'group989277149', 'group255140077',
  'group1808813520', 'group524469484', 'group279101508', 'group954316612', 'group724382726', 'group1277767469'
];
const RIGHTLEG = [
  'group42438703', 'group247475039', 'group1602554113', 'group1896148415', 'group991616414', 'group314405485',
  'group1481515652', 'group1830018461', 'group2129567275', 'group373555577', 'group781958242', 'group1596727529'
];
const HEAD = ['group666895494', 'group1307457211', 'group638132290'];
const JOINTS = { shoulder: [0.06, 0.25, 0.19], elbow: [0.16, 0.12, 0.21], larm: [-0.2, 0.24, -0.1], lleg: [-0.25, -0.2, 0.05], rleg: [0.11, -0.18, 0.12], head: [-0.05, 0.32, -0.02] };
const FACE = 3.83;

const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };

const makeStars = n => {
  const pos = new Float32Array(n * 3), size = new Float32Array(n), seed = new Float32Array(n), tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 60, s = Math.sqrt(1 - u * u), c = Math.random();
    pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    size[i] = 0.8 + Math.pow(Math.random(), 7) * 3.4;
    seed[i] = Math.random() * 100;
    tint.set(c < 0.14 ? [1, 0.86, 0.7] : c < 0.34 ? [0.76, 0.86, 1] : [1, 1, 1], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uFade: { value: 0 } },
    vertexShader: 'attribute float size;attribute float seed;attribute vec3 tint;uniform float uTime;uniform float uPx;varying vec3 vT;varying float vA;'
      + 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);vA=0.62+0.38*sin(uTime*(0.5+fract(seed)*1.6)+seed);vT=tint;gl_PointSize=size*uPx;}',
    fragmentShader: 'uniform float uFade;varying vec3 vT;varying float vA;'
      + 'void main(){float r=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,r);gl_FragColor=vec4(vT,a*a*vA*uFade);}',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return new THREE.Points(geo, mat);
};

const makeDust = n => {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(Math.random() * 2 - 1) * 14, (Math.random() * 2 - 1) * 9, -18 + Math.random() * 22], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbcd0ff, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
};

export function create(canvas, still, url) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x0a0a12, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(2.5, 4, 4);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 0.9);
  rim.position.set(-3, 1.5, -4);
  const holder = new THREE.Group(), stars = makeStars(1700), dust = makeDust(220);
  scene.add(key, rim, holder, stars, dust);
  const rig = {}, mats = [], look = new THREE.Vector3(), prev = new THREE.Vector3(), vel = new THREE.Vector3();
  let raf = 0, t0 = null, last = null, born = -1, solid = false, yaw = 0, pitch = 0, drag = null, primed = false;

  const ready = new Promise((ok, no) => new GLTFLoader().load(url, gltf => {
    const obj = gltf.scene, box = new THREE.Box3().setFromObject(obj), size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    obj.position.sub(center);
    const wrap = new THREE.Group();
    wrap.add(obj);
    wrap.scale.setScalar(2.6 / (size.y || 1));
    holder.add(wrap);
    obj.traverse(n => {
      if (!n.isMesh || !n.material) return;
      for (const m of Array.isArray(n.material) ? n.material : [n.material]) if (!mats.includes(m)) { m.transparent = true; m.opacity = 0; mats.push(m); }
    });
    obj.updateMatrixWorld(true);
    for (const [name, p] of Object.entries(JOINTS)) { const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); obj.add(g); rig[name] = g; }
    obj.updateMatrixWorld(true);
    const attach = (pivot, names) => names.forEach(nm => { const m = obj.getObjectByName(nm); if (m) pivot.attach(m); });
    attach(rig.elbow, FOREARM);
    attach(rig.shoulder, UPPERARM);
    rig.shoulder.attach(rig.elbow);
    attach(rig.larm, LEFTARM);
    attach(rig.lleg, LEFTLEG);
    attach(rig.rleg, RIGHTLEG);
    attach(rig.head, HEAD);
    born = performance.now();
    ok();
  }, undefined, no));

  canvas.addEventListener('pointerdown', e => {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.classList.add('grab');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    yaw += (e.clientX - drag.x) * 0.006;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - drag.y) * 0.004));
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const release = e => { if (drag && drag.id === e.pointerId) { drag = null; canvas.classList.remove('grab'); } };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const resize = () => {
    const w = innerWidth, h = innerHeight, px = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(px);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    stars.material.uniforms.uPx.value = px;
  };

  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (t0 === null) t0 = now;
    const dt = last === null ? 0.016 : Math.min(0.05, (now - last) / 1000), run = (now - t0) / 1000, t = run * (still ? 0.4 : 1) + 7;
    last = now;
    const k = still ? 0.35 : 1, asp = camera.aspect, hw = 6 * Math.tan(THREE.MathUtils.degToRad(21)) * Math.min(asp, 1.8);
    stars.material.uniforms.uTime.value = t;
    stars.material.uniforms.uFade.value = smooth(run / 1.2);
    dust.material.opacity = 0.32 * smooth(run / 2);
    dust.rotation.y += dt * 0.012;
    dust.rotation.x += dt * 0.005;

    holder.position.set(
      (Math.sin(t * 0.21) * 0.75 + Math.sin(t * 0.13 + 1.2) * 0.25) * hw * 0.55 * k,
      (Math.sin(t * 0.17 + 0.8) * 0.7 + Math.sin(t * 0.09) * 0.3) * 0.75 * k,
      (Math.sin(t * 0.11 + 2.0) * 1.1 - 0.4) * k
    );
    if (primed) vel.lerp(holder.position.clone().sub(prev).divideScalar(dt), Math.min(1, dt * 2));
    prev.copy(holder.position);
    primed = true;
    if (!drag) { yaw += (0 - yaw) * Math.min(1, dt * 0.8); pitch += (0 - pitch) * Math.min(1, dt * 0.8); }
    holder.rotation.set(
      Math.sin(t * 0.12 + 0.7) * 0.16 + Math.cos(t * 0.2) * 0.05 - vel.y * 0.25 + pitch,
      FACE + Math.sin(t * 0.16) * 0.3 + Math.sin(t * 0.093 + 1.3) * 0.12 + vel.x * 0.35 + yaw,
      Math.sin(t * 0.1 + 2.0) * 0.1 - vel.x * 0.22
    );
    holder.scale.setScalar(0.78 * Math.min(1, 0.62 + asp * 0.45));

    if (rig.shoulder) {
      const lf = 0.2, sp = 2.0, rest = 0.6, legAmp = lf * rest, swim = (0.25 + Math.min(0.35, vel.length() * 0.6)) * k;
      const armFloat = lf * rest * (Math.sin(t * sp * 1.2 + 0.9) + 0.4 * Math.sin(t * sp * 2.1 + 2.2)), kick = Math.sin(t * 3.0);
      rig.shoulder.rotation.set(armFloat + swim * Math.sin(t * 1.9 + 1.0) * 0.4, lf * 0.5 * Math.sin(t * sp * 0.9 + 1.2), armFloat * 0.6 + swim * (Math.sin(t * 2.2) * 0.5 + 0.35));
      rig.elbow.rotation.set(armFloat * 0.5, 0, armFloat * 0.4 + swim * (Math.sin(t * 2.2 + 0.8) * 0.45 + 0.4));
      rig.larm.rotation.set(-0.8 + legAmp * (Math.sin(t * sp * 1.3 + 0.4) + 0.5 * Math.sin(t * sp * 2.4 + 1.1)) + swim * (Math.sin(t * 2.0 + 1.5) * 0.45 - 0.3), 1.0, legAmp * 0.7 * Math.sin(t * sp + 1.7) + swim * Math.sin(t * 1.8 + 0.5) * 0.4);
      rig.lleg.rotation.set(legAmp * (Math.sin(t * sp * 1.1 + 2.1) + 0.4 * Math.sin(t * sp * 2.0 + 0.3)) + swim * kick * 0.7, 0, legAmp * 0.5 * Math.sin(t * sp * 1.3 + 0.6) + swim * Math.sin(t * 3.0 + 0.5) * 0.22);
      rig.rleg.rotation.set(legAmp * (Math.sin(t * sp * 1.2 + 3.4) + 0.4 * Math.sin(t * sp * 2.2 + 1.5)) - swim * kick * 0.7, 0, legAmp * 0.5 * Math.sin(t * sp * 1.25 + 2.8) - swim * Math.sin(t * 3.0 + 0.5) * 0.22);
      rig.head.rotation.set(0.072 * Math.sin(t * 0.9 + 1.1) + swim * 0.2, 0.09 * Math.sin(t * 0.7 + 0.3), 0.045 * Math.sin(t * 0.5 + 2.0));
    }
    if (born > 0 && !solid) {
      const o = smooth((now - born) / 1400);
      for (const m of mats) m.opacity = o;
      if (o >= 1) { solid = true; for (const m of mats) { m.transparent = false; m.needsUpdate = true; } }
    }

    const az = (Math.sin(t * 0.13) * 0.55 + Math.sin(t * 0.071 + 1.0) * 0.28) * k, el = Math.sin(t * 0.09 + 0.5) * 0.16 * k, rad = 6 + 4 * (1 - smooth(run / 2.4));
    camera.position.set(Math.sin(az) * Math.cos(el) * rad, Math.sin(el) * rad, Math.cos(az) * Math.cos(el) * rad);
    look.lerp(holder.position.clone().multiplyScalar(0.35), Math.min(1, dt * 1.5));
    camera.lookAt(look);
    renderer.render(scene, camera);
  };

  resize();
  return {
    ready,
    resize,
    start() {
      if (raf) return;
      t0 = null; last = null; primed = false;
      vel.set(0, 0, 0);
      look.set(0, 0, 0);
      addEventListener('resize', resize);
      resize();
      raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      drag = null;
      removeEventListener('resize', resize);
    }
  };
}
