import * as THREE from './three/three.module.min.js';
import { GLTFLoader } from './three/GLTFLoader.js';

const UPPERARM = [
  'group1907831520',
  'group139908371',
  'group1310595050',
  'group1369611446',
  'group450518597',
];
const FOREARM = [
  'group1138436095',
  'group734772326',
  'group1167954657',
  'group2060591166',
  'group1934812181',
  'group828877529',
  'group1572698854',
  'group1042580755',
  'group925645544',
  'group1217407763',
  'group1163682321',
  'group1423311402',
  'group104451256',
  'group1188494358',
  'group1921399779',
  'group584895319',
  'group11481041',
  'group1679735649',
];
const LEFTARM = [
  'group282412729',
  'group1707873932',
  'group1506934965',
  'group762855551',
  'group1514672780',
  'group1203591074',
  'group276692338',
  'group505957385',
  'group2143627782',
  'group279303741',
  'group1564631837',
  'group2056735301',
  'group1015039822',
  'group1437890092',
  'group2057329393',
  'group1585682906',
  'group986243464',
  'group790332696',
  'group456711604',
  'group654761556',
  'group1852607879',
  'group1614853819',
  'group332540088',
];
const LEFTLEG = [
  'group1440063915',
  'group503988050',
  'group332686008',
  'group797940765',
  'group989277149',
  'group255140077',
  'group1808813520',
  'group524469484',
  'group279101508',
  'group954316612',
  'group724382726',
  'group1277767469',
];
const RIGHTLEG = [
  'group42438703',
  'group247475039',
  'group1602554113',
  'group1896148415',
  'group991616414',
  'group314405485',
  'group1481515652',
  'group1830018461',
  'group2129567275',
  'group373555577',
  'group781958242',
  'group1596727529',
];
const HEAD = ['group666895494', 'group1307457211', 'group638132290'];
const JOINTS = {
  shoulder: [0.06, 0.25, 0.19],
  elbow: [0.16, 0.12, 0.21],
  larm: [-0.2, 0.24, -0.1],
  lleg: [-0.25, -0.2, 0.05],
  rleg: [0.11, -0.18, 0.12],
  head: [-0.05, 0.32, -0.02],
};
const FACE = 3.83;
const BRAND = {
  mat21: 0xfff6e0,
  mat15: 0xfbe7c6,
  mat16: 0xd9a066,
  mat5: 0xff632c,
  mat17: 0x2b1d14,
  mat23: 0x24170f,
  mat18: 0xffb43f,
  mat13: 0xe0501d,
};

const smooth = v => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};

const makeStars = n => {
  const pos = new Float32Array(n * 3),
    size = new Float32Array(n),
    seed = new Float32Array(n),
    tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1,
      a = Math.random() * Math.PI * 2,
      r = 150 + Math.random() * 60,
      s = Math.sqrt(1 - u * u),
      c = Math.random();
    pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
    size[i] = 1.3 + Math.pow(Math.random(), 6) * 3.8;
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
    vertexShader:
      'attribute float size;attribute float seed;attribute vec3 tint;uniform float uTime;uniform float uPx;varying vec3 vT;varying float vA;' +
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);vA=0.62+0.38*sin(uTime*(0.5+fract(seed)*1.6)+seed);vT=tint;gl_PointSize=size*uPx;}',
    fragmentShader:
      'uniform float uFade;varying vec3 vT;varying float vA;' +
      'void main(){float r=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,r);gl_FragColor=vec4(vT,a*a*vA*uFade);}',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
};

const makeDust = n => {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    pos.set(
      [(Math.random() * 2 - 1) * 14, (Math.random() * 2 - 1) * 9, -18 + Math.random() * 25],
      i * 3,
    );
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color: 0xbcd0ff,
      size: 0.05,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
};

const glowTex = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'),
    rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,246,214,1)');
  rg.addColorStop(0.16, 'rgba(255,214,120,.95)');
  rg.addColorStop(0.42, 'rgba(255,140,50,.42)');
  rg.addColorStop(1, 'rgba(255,99,44,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const gauss = () =>
  Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(Math.PI * 2 * Math.random());

const blob = (g, x, y, r, col) => {
  const rg = g.createRadialGradient(x, y, 0, x, y, r);
  rg.addColorStop(0, col);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};

const skyTex = () => {
  const W = 2048,
    H = 1464,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    band = x => H * (0.12 + (0.42 * x) / W) + Math.sin((x / W) * 5.2 + 0.6) * H * 0.04;
  g.fillStyle = '#03040a';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, r, col] of [
    [0.3, 0.42, 0.34, 'rgba(60,30,110,.16)'],
    [0.7, 0.24, 0.3, 'rgba(150,40,110,.09)'],
    [0.55, 0.36, 0.2, 'rgba(255,99,44,.05)'],
    [0.18, 0.2, 0.26, 'rgba(40,60,130,.14)'],
  ])
    blob(g, x * W, y * H, r * W, col);
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * W;
    blob(
      g,
      x,
      band(x) + gauss() * H * 0.045,
      30 + Math.random() * 120,
      `rgba(255,232,210,${0.018 + Math.random() * 0.03})`,
    );
  }
  for (let i = 0; i < 13000; i++) {
    const x = Math.random() * W,
      inBand = Math.random() < 0.86,
      y = inBand ? band(x) + gauss() * H * 0.05 : Math.random() * H,
      s = Math.random() < 0.06 ? 2 : 1;
    g.fillStyle = `rgba(255,${(235 + Math.random() * 20) | 0},${(215 + Math.random() * 40) | 0},${inBand ? 0.18 + Math.random() * 0.35 : 0.05 + Math.random() * 0.18})`;
    g.fillRect(x, y, s, s);
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * W;
    blob(g, x, band(x) + gauss() * H * 0.012, 16 + Math.random() * 60, 'rgba(3,4,10,.32)');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const envTex = () => {
  const W = 256,
    H = 128,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#05060c';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  blob(g, W * 0.2, H * 0.3, 38, 'rgba(255,214,150,.95)');
  blob(g, W * 0.2, H * 0.3, 10, 'rgba(255,250,235,1)');
  blob(g, W * 0.35, H * 0.82, 70, 'rgba(255,140,70,.35)');
  blob(g, W * 0.75, H * 0.45, 90, 'rgba(70,90,160,.25)');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
};

const planetTex = () => {
  const W = 768,
    H = 384,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    img = g.createImageData(W, H),
    d = img.data;
  const pal = [
    [201, 132, 67],
    [217, 160, 102],
    [139, 90, 43],
    [243, 217, 164],
    [190, 98, 48],
    [224, 80, 29],
    [160, 82, 45],
    [217, 160, 102],
  ];
  const ph = Array.from({ length: 5 }, () => Math.random() * 6.283);
  for (let y = 0; y < H; y++) {
    const lat = y / H;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * 6.283;
      let w =
        lat * 11 +
        0.42 * Math.sin(lon * 2 + ph[0] + lat * 9) * Math.sin(lat * 21 + ph[1]) +
        0.14 * Math.sin(lon * 7 + lat * 46 + ph[2]) +
        0.05 * Math.sin(lon * 23 + lat * 90 + ph[3]);
      const sx = (lon - 4.1) / 0.42,
        sy = (lat - 0.63) / 0.045,
        so = sx * sx + sy * sy;
      if (so < 1) w += (1 - so) * 1.6 * Math.sin(Math.atan2(sy, sx) * 2 + so * 5);
      const i = Math.floor(w),
        f = w - i,
        fs = f * f * (3 - 2 * f),
        a = pal[((i % pal.length) + pal.length) % pal.length],
        b = pal[(((i + 1) % pal.length) + pal.length) % pal.length];
      const grain = 1 + 0.05 * Math.sin(lat * 260 + lon * 3 + ph[4]),
        o = (y * W + x) * 4;
      d[o] = Math.min(255, (a[0] + (b[0] - a[0]) * fs) * grain);
      d[o + 1] = Math.min(255, (a[1] + (b[1] - a[1]) * fs) * grain);
      d[o + 2] = Math.min(255, (a[2] + (b[2] - a[2]) * fs) * grain);
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const makePlanet = () => {
  const light = new THREE.Vector3(-0.8, 0.55, 0.25);
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: planetTex() }, uLight: { value: light } },
      vertexShader:
        'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.0);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader:
        'uniform sampler2D uMap;uniform vec3 uLight;varying vec2 vUv;varying vec3 vN;varying vec3 vV;' +
        'void main(){vec3 n=normalize(vN);vec3 c=texture2D(uMap,vUv).rgb;float d=dot(n,uLight);float l=smoothstep(-0.08,0.7,d);float rim=pow(1.0-max(dot(n,normalize(vV)),0.0),3.0)*smoothstep(-0.3,0.5,d);' +
        'gl_FragColor=vec4(c*(0.012+1.05*l)+vec3(1.0,0.62,0.35)*rim*0.55,1.0);\n#include <colorspace_fragment>\n}',
    }),
  );
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uLight: { value: light } },
      vertexShader:
        'varying vec3 vN;varying vec3 vV;void main(){vec4 w=modelMatrix*vec4(position,1.0);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader:
        'uniform vec3 uLight;varying vec3 vN;varying vec3 vV;' +
        'void main(){vec3 n=normalize(vN);float g=pow(clamp(-dot(n,normalize(vV))/0.42,0.0,1.0),1.8);float l=smoothstep(-0.4,0.6,dot(n,uLight));gl_FragColor=vec4(vec3(1.0,0.6,0.32)*g*l*1.1,1.0);}',
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const planet = new THREE.Group();
  planet.add(body, atmo);
  body.rotation.z = atmo.rotation.z = 0.32;
  return { planet, body, light };
};

const makeRock = () => {
  const geo = new THREE.IcosahedronGeometry(1, 1),
    p = geo.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
    v.multiplyScalar(0.72 + 0.5 * (h - Math.floor(h)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: 0x7a4a34,
      emissive: 0x3a1206,
      emissiveIntensity: 0.6,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    }),
  );
};

const makeTrail = n => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('life', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('sz', new THREE.BufferAttribute(new Float32Array(n), 1));
  const pts = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader:
        'attribute float life;attribute float sz;uniform float uPx;varying float vL;' +
        'void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;vL=life;gl_PointSize=sz*uPx*life*(220.0/max(0.5,-mv.z));}',
      fragmentShader:
        'varying float vL;void main(){float r=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,r)*vL;gl_FragColor=vec4(mix(vec3(1.0,0.32,0.08),vec3(1.0,0.9,0.62),vL),a);}',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  pts.frustumCulled = false;
  return pts;
};

export function create(canvas, still, url, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  scene.background = new THREE.Color(0x03040a);
  const pm = new THREE.PMREMGenerator(renderer),
    env = envTex();
  scene.environment = pm.fromEquirectangular(env).texture;
  pm.dispose();
  env.dispose();
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a0f0a, 0.32));
  const key = new THREE.DirectionalLight(0xfff2e2, 2.1);
  key.position.set(-3, 3.5, 5);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 0.8);
  rim.position.set(3, 1.5, -4);
  const bounce = new THREE.DirectionalLight(0xffa36b, 0.5);
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 400),
    new THREE.MeshBasicMaterial({ map: skyTex(), depthWrite: false }),
  );
  sky.position.set(0, -60, -175);
  sky.renderOrder = -1;
  const { planet, body: planetBody, light: planetLight } = makePlanet(),
    planetPos = new THREE.Vector3();
  const holder = new THREE.Group(),
    stars = makeStars(2400),
    dust = makeDust(420);
  const tex = glowTex(),
    sun = new THREE.Group(),
    core = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc95c }),
    );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      color: 0xff8a3c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sun.add(corona, halo, core);
  const sunLight = new THREE.DirectionalLight(0xffa860, 1.6),
    rock = makeRock(),
    trail = makeTrail(160);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.22, 72),
    new THREE.MeshBasicMaterial({
      color: 0xffb43f,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shardGeo = new THREE.TetrahedronGeometry(1),
    shards = [];
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(
      shardGeo,
      new THREE.MeshBasicMaterial({
        color: i % 3 ? 0xff8a2c : 0xffd36b,
        transparent: true,
        depthWrite: false,
      }),
    );
    m.visible = false;
    shards.push({ m, v: new THREE.Vector3(), r: new THREE.Vector3() });
    scene.add(m);
  }
  scene.add(sky, planet, key, rim, bounce, sunLight, sun, holder, stars, dust, rock, trail, ring);
  const rig = {},
    mats = [],
    look = new THREE.Vector3(),
    prev = new THREE.Vector3(),
    vel = new THREE.Vector3();
  const sunPos = new THREE.Vector3(),
    from = new THREE.Vector3(),
    push = new THREE.Vector3(),
    pushV = new THREE.Vector3(),
    SUN = new THREE.Color(0xffc95c),
    WHITE = new THREE.Color(0xffffff);
  const tPos = trail.geometry.attributes.position,
    tLife = trail.geometry.attributes.life,
    tSz = trail.geometry.attributes.sz;
  let raf = 0,
    t0 = null,
    last = null,
    born = -1,
    solid = false,
    yaw = 0,
    pitch = 0,
    drag = null,
    primed = false;
  let seq = 0,
    seqAt = 0,
    hitAt = 0,
    sunR = 2,
    spin = 0,
    kick = 0,
    head = 0,
    hover = null,
    hoverAt = 0,
    wi = 0;
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    fwd = new THREE.Vector3(),
    hitP = new THREE.Vector3(),
    away = new THREE.Vector3();
  const shove = new THREE.Vector3(),
    shoveV = new THREE.Vector3(),
    twist = new THREE.Vector3(),
    twistV = new THREE.Vector3();
  const waves = Array.from({ length: 4 }, () => ({ at: -1, x: 0, y: 0, r: 0, s: 0 })),
    hits = [];
  const uW = waves.map(() => new THREE.Vector4()),
    uX = waves.map(() => new THREE.Vector2()),
    flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    origin = new THREE.Vector2(),
    buf = new THREE.Vector2();
  let grab = null;
  const post = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        uAsp: { value: 1 },
        uW: { value: uW },
        uX: { value: uX },
      },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tScene;
uniform float uAsp;
uniform vec4 uW[4];
uniform vec2 uX[4];
varying vec2 vUv;
void main() {
  vec2 off = vec2(0.0);
  float glow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 w = uW[i];
    if (w.w <= 0.0 && uX[i].y <= 0.0) continue;
    vec2 d = (vUv - w.xy) * vec2(uAsp, 1.0);
    float l = length(d), x = (l - w.z) / uX[i].x;
    off += (l > 0.0001 ? d / l : vec2(0.0)) * x * exp(-x * x) * w.w * uX[i].x * 0.7;
    glow += exp(-x * x * 4.0) * w.w * 0.1 + exp(-l * l / 0.0016) * uX[i].y;
  }
  off /= vec2(uAsp, 1.0);
  vec3 c = vec3(texture2D(tScene, vUv - off * 1.35).r, texture2D(tScene, vUv - off).g, texture2D(tScene, vUv - off * 0.65).b);
  gl_FragColor = vec4(c + vec3(1.0, 0.8, 0.55) * glow, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  post.frustumCulled = false;
  const WAVE = 1100,
    span = () => 6 * Math.tan(THREE.MathUtils.degToRad(21)) * Math.min(camera.aspect, 1.8);

  const placeSun = () => {
    const tv = Math.tan(THREE.MathUtils.degToRad(21)),
      asp = camera.aspect,
      wide = asp >= 1,
      D = 70;
    sunPos.set((wide ? -0.36 : -0.18) * D * tv * asp, (wide ? 0.42 : 0.5) * D * tv, 6 - D);
    sunR = D * tv * (wide ? 0.075 : 0.06);
    sun.position.copy(sunPos);
    sun.scale.setScalar(sunR);
    sunLight.position.copy(sunPos);
    const P = 95,
      pw = wide ? [0.9, -1.25, 0.85] : [1.0, 1.12, 0.55];
    planetPos.set(pw[0] * P * tv * asp, pw[1] * P * tv, 6 - P);
    planet.position.copy(planetPos);
    planet.scale.setScalar(P * tv * pw[2]);
    planetLight.copy(sunPos).sub(planetPos).normalize();
    planetLight.z -= 1.6;
    planetLight.normalize();
    bounce.position.copy(planetPos).normalize().multiplyScalar(10);
  };
  const launch = () => {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements,
      tv = Math.tan(THREE.MathUtils.degToRad(21)),
      d = 3.2;
    from
      .copy(camera.position)
      .addScaledVector(new THREE.Vector3(-e[8], -e[9], -e[10]), d)
      .addScaledVector(new THREE.Vector3(e[0], e[1], e[2]), 1.3 * d * tv * camera.aspect)
      .addScaledVector(new THREE.Vector3(e[4], e[5], e[6]), -1.05 * d * tv);
    rock.position.copy(from);
    rock.scale.setScalar(0.3);
    rock.visible = true;
    if (hooks.launch) hooks.launch();
  };
  const boom = () => {
    const toCam = camera.position.clone().sub(sunPos).normalize();
    for (const s of shards) {
      s.m.visible = true;
      s.m.position.copy(sunPos);
      s.v
        .set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
        .normalize()
        .addScaledVector(toCam, 1.3)
        .normalize()
        .multiplyScalar(20 + Math.random() * 28);
      s.r.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      s.m.scale.setScalar(sunR * (0.25 + Math.random() * 0.5));
      s.m.material.opacity = 1;
    }
    ring.visible = true;
    ring.position.copy(sunPos);
    pushV.copy(holder.position).sub(sunPos).normalize().multiplyScalar(2.4);
    kick = 1;
    if (hooks.boom) {
      const p = sunPos.clone().project(camera);
      hooks.boom(((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight);
    }
  };
  const reset = () => {
    seq = 0;
    spin = 0;
    kick = 0;
    rock.visible = false;
    ring.visible = false;
    for (const s of shards) s.m.visible = false;
    tLife.array.fill(0);
    tLife.needsUpdate = true;
    core.material.color.copy(SUN);
    halo.scale.setScalar(5.5);
    corona.scale.setScalar(11);
    corona.material.opacity = 0.55;
    sunLight.intensity = 1.6;
    push.set(0, 0, 0);
    pushV.set(0, 0, 0);
    shove.set(0, 0, 0);
    shoveV.set(0, 0, 0);
    twist.set(0, 0, 0);
    twistV.set(0, 0, 0);
    for (const w of waves) w.at = -1;
    hits.length = 0;
  };

  const ready = new Promise((ok, no) => {
    const L = new GLTFLoader(),
      got = gltf => {
        const obj = gltf.scene,
          box = new THREE.Box3().setFromObject(obj),
          size = new THREE.Vector3(),
          center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        obj.position.sub(center);
        const wrap = new THREE.Group();
        wrap.add(obj);
        wrap.scale.setScalar(2.6 / (size.y || 1));
        holder.add(wrap);
        obj.traverse(n => {
          if (!n.isMesh || !n.material) return;
          for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
            if (mats.includes(m)) continue;
            if (BRAND[m.name] !== undefined) m.color.setHex(BRAND[m.name]);
            m.envMapIntensity = 0.6;
            if (m.name === 'mat23') {
              m.color.setHex(0x2a1d12);
              m.roughness = 0.1;
              m.metalness = 0.9;
              m.envMapIntensity = 2.2;
            }
            m.transparent = true;
            m.opacity = 0;
            mats.push(m);
          }
        });
        obj.updateMatrixWorld(true);
        for (const [name, p] of Object.entries(JOINTS)) {
          const g = new THREE.Group();
          g.position.set(p[0], p[1], p[2]);
          obj.add(g);
          rig[name] = g;
        }
        obj.updateMatrixWorld(true);
        const attach = (pivot, names) =>
          names.forEach(nm => {
            const m = obj.getObjectByName(nm);
            if (m) pivot.attach(m);
          });
        attach(rig.elbow, FOREARM);
        attach(rig.shoulder, UPPERARM);
        rig.shoulder.attach(rig.elbow);
        attach(rig.larm, LEFTARM);
        attach(rig.lleg, LEFTLEG);
        attach(rig.rleg, RIGHTLEG);
        attach(rig.head, HEAD);
        born = performance.now();
        ok();
      };
    Promise.resolve(url).then(
      u => (typeof u === 'string' ? L.load(u, got, undefined, no) : L.parse(u, '', got, no)),
      no,
    );
  });

  const aim = (x, y) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, ((r.top - y) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  const onHim = (x, y) => {
    if (born < 0) return false;
    aim(x, y);
    return ray.intersectObject(holder, true).length > 0;
  };
  const shock = (x, y) => {
    aim(x, y);
    camera.getWorldDirection(fwd);
    away.copy(holder.position).sub(ray.ray.origin);
    const D = fwd.dot(away);
    hitP.copy(ray.ray.origin).addScaledVector(ray.ray.direction, D / fwd.dot(ray.ray.direction));
    const s = span(),
      now = performance.now(),
      R = s * 0.5,
      rs = R / (2 * Math.max(D, 1) * Math.tan(THREE.MathUtils.degToRad(21)));
    for (let j = 0; j < 2; j++) {
      const w = waves[wi];
      wi = (wi + 1) % waves.length;
      Object.assign(w, {
        at: now + j * 140,
        x: x / innerWidth,
        y: 1 - y / innerHeight,
        r: rs * (1 - j * 0.3),
        s: (still ? 0.5 : 1) * (1 - j * 0.55),
      });
    }
    away.copy(holder.position).sub(hitP);
    const dist = away.length(),
      tw = (still ? 0.4 : 1) * Math.max(0.3, 1 - dist / (R * 1.4));
    if (dist > 0.25) away.divideScalar(dist);
    else away.set(0, 0, 0);
    away.addScaledVector(fwd, 0.5).normalize();
    hits.push({
      at: now + WAVE * Math.min(0.45, 1 - Math.cbrt(Math.max(0, 1 - dist / R))),
      v: away.clone().multiplyScalar(Math.max(s, 1.5) * 2.6 * tw),
      r: new THREE.Vector3(-away.y * 2.4, away.x * 1.6, -away.x * 3).multiplyScalar(tw),
    });
  };
  canvas.addEventListener('pointerdown', e => {
    const him = onHim(e.clientX, e.clientY);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      at: e.timeStamp,
      far: false,
      him,
    };
    if (him) canvas.classList.add('grab');
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') hover = [e.clientX, e.clientY];
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) drag.far = true;
    if (drag.him) {
      yaw += (e.clientX - drag.x) * 0.006;
      pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - drag.y) * 0.004));
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    canvas.classList.remove('gribbar');
  });
  const release = e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (e.type === 'pointerup' && !drag.far && e.timeStamp - drag.at < 600)
      shock(e.clientX, e.clientY);
    drag = null;
    canvas.classList.remove('grab');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const resize = () => {
    const w = innerWidth,
      h = innerHeight,
      px = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(px);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(buf);
    if (grab) grab.dispose();
    grab = new THREE.FramebufferTexture(buf.x, buf.y);
    grab.minFilter = grab.magFilter = THREE.LinearFilter;
    post.material.uniforms.tScene.value = grab;
    post.material.uniforms.uAsp.value = w / h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    stars.material.uniforms.uPx.value = px;
    trail.material.uniforms.uPx.value = px;
    placeSun();
  };

  const tick = now => {
    raf = requestAnimationFrame(tick);
    if (t0 === null) t0 = now;
    const dt = last === null ? 0.016 : Math.min(0.05, (now - last) / 1000),
      run = (now - t0) / 1000,
      t = run * (still ? 0.4 : 1) + 7;
    last = now;
    const k = still ? 0.35 : 1,
      asp = camera.aspect,
      hw = 6 * Math.tan(THREE.MathUtils.degToRad(21)) * Math.min(asp, 1.8);
    stars.material.uniforms.uTime.value = t;
    stars.material.uniforms.uFade.value = smooth(run / 1.8);
    dust.material.opacity = 0.45 * smooth(run / 2);
    planetBody.rotation.y += dt * 0.006;
    dust.rotation.y += dt * 0.012;
    dust.rotation.x += dt * 0.005;
    if (seq < 2) corona.scale.setScalar(11 * (1 + 0.04 * Math.sin(t * 0.8)));
    if (!seq && born > 0 && now - born > 3500 && run > 9.5) {
      seq = 1;
      seqAt = run;
      launch();
    }
    if (seq === 1) {
      const u = Math.min(1, (run - seqAt) / 3.8);
      rock.position.lerpVectors(from, sunPos, Math.pow(u, 1.7));
      rock.rotation.x += dt * 2.1;
      rock.rotation.y += dt * 1.4;
      for (let j = 0; j < 3; j++) {
        head = (head + 1) % tLife.count;
        tPos.setXYZ(
          head,
          rock.position.x + (Math.random() - 0.5) * 0.12,
          rock.position.y + (Math.random() - 0.5) * 0.12,
          rock.position.z + (Math.random() - 0.5) * 0.12,
        );
        tLife.array[head] = 1;
        tSz.array[head] = 0.6 + Math.random() * 0.6;
      }
      tPos.needsUpdate = true;
      tSz.needsUpdate = true;
      if (u >= 1) {
        seq = 2;
        hitAt = run;
        rock.visible = false;
        boom();
      }
    } else if (seq === 2) {
      const b = run - hitAt,
        e = 1 - Math.pow(1 - Math.min(1, b / 1.1), 3);
      sun.scale.setScalar(sunR * (1 + 2.8 * e));
      halo.scale.setScalar(5.5 * (1 + 5 * e));
      corona.scale.setScalar(11 * (1 + 7 * e));
      corona.material.opacity = 0.55 + 0.45 * e;
      core.material.color.lerpColors(SUN, WHITE, Math.min(1, b * 2));
      sunLight.intensity = 1.6 + 4 * e;
      ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(sunR * (1.2 + 26 * e));
      ring.material.opacity = Math.max(0, 1 - b / 1.7);
      for (const sh of shards) {
        sh.m.position.addScaledVector(sh.v, dt);
        sh.m.rotation.x += sh.r.x * dt;
        sh.m.rotation.y += sh.r.y * dt;
        sh.m.rotation.z += sh.r.z * dt;
        sh.m.material.opacity = Math.max(0, 1 - b / 2.4);
      }
    }
    for (let i = 0; i < tLife.count; i++)
      if (tLife.array[i] > 0) tLife.array[i] = Math.max(0, tLife.array[i] - dt / 0.75);
    tLife.needsUpdate = true;

    holder.position.set(
      (Math.sin(t * 0.21) * 0.75 + Math.sin(t * 0.13 + 1.2) * 0.25) * hw * 0.55 * k,
      (Math.sin(t * 0.17 + 0.8) * 0.7 + Math.sin(t * 0.09) * 0.3) * 0.75 * k,
      (Math.sin(t * 0.11 + 2.0) * 1.1 - 0.4) * k,
    );
    if (primed) vel.lerp(holder.position.clone().sub(prev).divideScalar(dt), Math.min(1, dt * 2));
    prev.copy(holder.position);
    primed = true;
    push.addScaledVector(pushV, dt);
    pushV.multiplyScalar(Math.pow(0.35, dt));
    holder.position.add(push);
    for (let i = hits.length - 1; i >= 0; i--)
      if (hits[i].at <= now) {
        shoveV.add(hits[i].v).clampLength(0, Math.max(span(), 1.5) * 4);
        twistV.add(hits[i].r);
        hits.splice(i, 1);
      }
    shoveV.addScaledVector(shove, -1.5 * dt).multiplyScalar(Math.exp(-5 * dt));
    shove.addScaledVector(shoveV, dt);
    holder.position.add(shove);
    twistV.addScaledVector(twist, -1.5 * dt).multiplyScalar(Math.exp(-3 * dt));
    twist.addScaledVector(twistV, dt);
    spin += kick * dt * 2.4;
    kick *= Math.pow(0.45, dt);
    if (!drag || !drag.him) {
      yaw += (0 - yaw) * Math.min(1, dt * 0.8);
      pitch += (0 - pitch) * Math.min(1, dt * 0.8);
    }
    holder.rotation.set(
      Math.sin(t * 0.12 + 0.7) * 0.16 + Math.cos(t * 0.2) * 0.05 - vel.y * 0.25 + pitch,
      FACE + Math.sin(t * 0.16) * 0.3 + Math.sin(t * 0.093 + 1.3) * 0.12 + vel.x * 0.35 + yaw,
      Math.sin(t * 0.1 + 2.0) * 0.1 - vel.x * 0.22 + spin,
    );
    holder.rotation.x += spin * 0.7 + twist.x;
    holder.rotation.y += twist.y;
    holder.rotation.z += twist.z;
    holder.scale.setScalar(0.78 * Math.min(1, 0.62 + asp * 0.45));

    if (rig.shoulder) {
      const lf = 0.2,
        sp = 2.0,
        rest = 0.6,
        legAmp = lf * rest,
        swim =
          (0.25 + Math.min(0.35, vel.length() * 0.6) + Math.min(0.5, shoveV.length() * 0.12)) * k;
      const armFloat =
          lf * rest * (Math.sin(t * sp * 1.2 + 0.9) + 0.4 * Math.sin(t * sp * 2.1 + 2.2)),
        kick = Math.sin(t * 3.0);
      rig.shoulder.rotation.set(
        armFloat + swim * Math.sin(t * 1.9 + 1.0) * 0.4,
        lf * 0.5 * Math.sin(t * sp * 0.9 + 1.2),
        armFloat * 0.6 + swim * (Math.sin(t * 2.2) * 0.5 + 0.35),
      );
      rig.elbow.rotation.set(
        armFloat * 0.5,
        0,
        armFloat * 0.4 + swim * (Math.sin(t * 2.2 + 0.8) * 0.45 + 0.4),
      );
      rig.larm.rotation.set(
        -0.8 +
          legAmp * (Math.sin(t * sp * 1.3 + 0.4) + 0.5 * Math.sin(t * sp * 2.4 + 1.1)) +
          swim * (Math.sin(t * 2.0 + 1.5) * 0.45 - 0.3),
        1.0,
        legAmp * 0.7 * Math.sin(t * sp + 1.7) + swim * Math.sin(t * 1.8 + 0.5) * 0.4,
      );
      rig.lleg.rotation.set(
        legAmp * (Math.sin(t * sp * 1.1 + 2.1) + 0.4 * Math.sin(t * sp * 2.0 + 0.3)) +
          swim * kick * 0.7,
        0,
        legAmp * 0.5 * Math.sin(t * sp * 1.3 + 0.6) + swim * Math.sin(t * 3.0 + 0.5) * 0.22,
      );
      rig.rleg.rotation.set(
        legAmp * (Math.sin(t * sp * 1.2 + 3.4) + 0.4 * Math.sin(t * sp * 2.2 + 1.5)) -
          swim * kick * 0.7,
        0,
        legAmp * 0.5 * Math.sin(t * sp * 1.25 + 2.8) - swim * Math.sin(t * 3.0 + 0.5) * 0.22,
      );
      rig.head.rotation.set(
        0.072 * Math.sin(t * 0.9 + 1.1) + swim * 0.2,
        0.09 * Math.sin(t * 0.7 + 0.3),
        0.045 * Math.sin(t * 0.5 + 2.0),
      );
    }
    if (born > 0 && !solid) {
      const o = smooth((now - born) / 1400);
      for (const m of mats) m.opacity = o;
      if (o >= 1) {
        solid = true;
        for (const m of mats) {
          m.transparent = false;
          m.needsUpdate = true;
        }
      }
    }

    const amp = 0.265 * Math.min(1, asp) * k,
      az = (Math.sin(t * 0.13) * 0.55 + Math.sin(t * 0.071 + 1.0) * 0.28) * amp,
      el = Math.sin(t * 0.09 + 0.5) * 0.08 * k,
      rad = 6 + 4 * (1 - smooth(run / 5));
    camera.position.set(
      Math.sin(az) * Math.cos(el) * rad,
      Math.sin(el) * rad,
      Math.cos(az) * Math.cos(el) * rad,
    );
    if (!still) {
      camera.position.x += Math.sin(t * 0.83) * 0.018 + Math.sin(t * 2.1 + 1.0) * 0.006;
      camera.position.y += Math.sin(t * 0.67 + 2.0) * 0.014 + Math.sin(t * 1.7) * 0.005;
    }
    if (seq === 2 && !still) {
      const sh = Math.max(0, 1 - (run - hitAt) / 1.2) ** 2 * 0.2;
      camera.position.x += Math.sin(run * 71) * sh;
      camera.position.y += Math.cos(run * 83) * sh;
    }
    look.lerp(holder.position.clone().multiplyScalar(0.2), Math.min(1, dt * 1.5));
    camera.lookAt(look);
    if (!still) {
      camera.rotateX(-0.5 * (1 - smooth(run / 4.4)));
      camera.rotateZ(Math.sin(t * 0.23) * 0.012);
    }
    let live = false;
    waves.forEach((w, i) => {
      const a = w.at < 0 ? 1 : (now - w.at) / WAVE;
      if (a >= 1) w.at = -1;
      const on = w.at >= 0 && a >= 0;
      uW[i].set(
        w.x,
        w.y,
        w.r * (1 - (1 - Math.max(a, 0)) ** 3),
        on ? w.s * Math.min(1, a * 8) * (1 - a) ** 1.5 : 0,
      );
      uX[i].set(0.02 + w.r * 0.15, on ? w.s * 0.8 * Math.max(0, 1 - a * 6) ** 2 : 0);
      live = live || on;
    });
    if (hover && !drag && now - hoverAt > 120) {
      hoverAt = now;
      canvas.classList.toggle('gribbar', onHim(hover[0], hover[1]));
    }
    renderer.render(scene, camera);
    if (live) {
      renderer.copyFramebufferToTexture(origin, grab);
      renderer.render(post, flat);
    }
  };

  resize();
  return {
    ready,
    resize,
    start() {
      if (raf) return;
      t0 = null;
      last = null;
      primed = false;
      reset();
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
      hover = null;
      removeEventListener('resize', resize);
    },
  };
}
