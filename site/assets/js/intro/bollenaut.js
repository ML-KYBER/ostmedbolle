import * as THREE from '../../three/three.module.min.js';
import { GLTFLoader } from '../../three/GLTFLoader.js';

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

const smooth = value => {
  value = Math.max(0, Math.min(1, value));
  return value * value * (3 - 2 * value);
};

const makeStars = count => {
  const pos = new Float32Array(count * 3),
    size = new Float32Array(count),
    seed = new Float32Array(count),
    tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const randomY = Math.random() * 2 - 1,
      angle = Math.random() * Math.PI * 2,
      radius = 150 + Math.random() * 60,
      ringScale = Math.sqrt(1 - randomY * randomY),
      tintRoll = Math.random();
    pos.set(
      [
        Math.cos(angle) * ringScale * radius,
        randomY * radius,
        Math.sin(angle) * ringScale * radius,
      ],
      i * 3,
    );
    size[i] = 1.3 + Math.pow(Math.random(), 6) * 3.8;
    seed[i] = Math.random() * 100;
    tint.set(
      tintRoll < 0.14 ? [1, 0.86, 0.7] : tintRoll < 0.34 ? [0.76, 0.86, 1] : [1, 1, 1],
      i * 3,
    );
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

const makeDust = count => {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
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
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,246,214,1)');
  gradient.addColorStop(0.16, 'rgba(255,214,120,.95)');
  gradient.addColorStop(0.42, 'rgba(255,140,50,.42)');
  gradient.addColorStop(1, 'rgba(255,99,44,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

const gauss = () =>
  Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(Math.PI * 2 * Math.random());

const blob = (ctx, x, y, radius, color) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const skyTex = () => {
  const width = 2048,
    height = 1464,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d'),
    band = x =>
      height * (0.12 + (0.42 * x) / width) + Math.sin((x / width) * 5.2 + 0.6) * height * 0.04;
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, radius, color] of [
    [0.3, 0.42, 0.34, 'rgba(60,30,110,.16)'],
    [0.7, 0.24, 0.3, 'rgba(150,40,110,.09)'],
    [0.55, 0.36, 0.2, 'rgba(255,99,44,.05)'],
    [0.18, 0.2, 0.26, 'rgba(40,60,130,.14)'],
  ])
    blob(ctx, x * width, y * height, radius * width, color);
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * width;
    blob(
      ctx,
      x,
      band(x) + gauss() * height * 0.045,
      30 + Math.random() * 120,
      `rgba(255,232,210,${0.018 + Math.random() * 0.03})`,
    );
  }
  for (let i = 0; i < 13000; i++) {
    const x = Math.random() * width,
      inBand = Math.random() < 0.86,
      y = inBand ? band(x) + gauss() * height * 0.05 : Math.random() * height,
      dotSize = Math.random() < 0.06 ? 2 : 1;
    ctx.fillStyle = `rgba(255,${(235 + Math.random() * 20) | 0},${(215 + Math.random() * 40) | 0},${inBand ? 0.18 + Math.random() * 0.35 : 0.05 + Math.random() * 0.18})`;
    ctx.fillRect(x, y, dotSize, dotSize);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 110; i++) {
    const x = Math.random() * width;
    blob(ctx, x, band(x) + gauss() * height * 0.012, 16 + Math.random() * 60, 'rgba(3,4,10,.32)');
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

const envTex = () => {
  const width = 256,
    height = 128,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  blob(ctx, width * 0.2, height * 0.3, 38, 'rgba(255,214,150,.95)');
  blob(ctx, width * 0.2, height * 0.3, 10, 'rgba(255,250,235,1)');
  blob(ctx, width * 0.35, height * 0.82, 70, 'rgba(255,140,70,.35)');
  blob(ctx, width * 0.75, height * 0.45, 90, 'rgba(70,90,160,.25)');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
};

const planetTex = () => {
  const width = 768,
    height = 384,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d'),
    image = ctx.createImageData(width, height),
    pixels = image.data;
  const palette = [
    [201, 132, 67],
    [217, 160, 102],
    [139, 90, 43],
    [243, 217, 164],
    [190, 98, 48],
    [224, 80, 29],
    [160, 82, 45],
    [217, 160, 102],
  ];
  const phases = Array.from({ length: 5 }, () => Math.random() * 6.283);
  for (let y = 0; y < height; y++) {
    const lat = y / height;
    for (let x = 0; x < width; x++) {
      const lon = (x / width) * 6.283;
      let bandValue =
        lat * 11 +
        0.42 * Math.sin(lon * 2 + phases[0] + lat * 9) * Math.sin(lat * 21 + phases[1]) +
        0.14 * Math.sin(lon * 7 + lat * 46 + phases[2]) +
        0.05 * Math.sin(lon * 23 + lat * 90 + phases[3]);
      const spotX = (lon - 4.1) / 0.42,
        spotY = (lat - 0.63) / 0.045,
        spotDist = spotX * spotX + spotY * spotY;
      if (spotDist < 1)
        bandValue += (1 - spotDist) * 1.6 * Math.sin(Math.atan2(spotY, spotX) * 2 + spotDist * 5);
      const bandIndex = Math.floor(bandValue),
        bandFraction = bandValue - bandIndex,
        bandBlend = bandFraction * bandFraction * (3 - 2 * bandFraction),
        colorA = palette[((bandIndex % palette.length) + palette.length) % palette.length],
        colorB = palette[(((bandIndex + 1) % palette.length) + palette.length) % palette.length];
      const grain = 1 + 0.05 * Math.sin(lat * 260 + lon * 3 + phases[4]),
        offset = (y * width + x) * 4;
      pixels[offset] = Math.min(255, (colorA[0] + (colorB[0] - colorA[0]) * bandBlend) * grain);
      pixels[offset + 1] = Math.min(255, (colorA[1] + (colorB[1] - colorA[1]) * bandBlend) * grain);
      pixels[offset + 2] = Math.min(255, (colorA[2] + (colorB[2] - colorA[2]) * bandBlend) * grain);
      pixels[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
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
  const atmosphere = new THREE.Mesh(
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
  planet.add(body, atmosphere);
  body.rotation.z = atmosphere.rotation.z = 0.32;
  return { planet, body, light };
};

const makeRock = () => {
  const geo = new THREE.IcosahedronGeometry(1, 1),
    positions = geo.attributes.position,
    vertex = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    const hash = Math.sin(vertex.x * 12.9898 + vertex.y * 78.233 + vertex.z * 37.719) * 43758.5453;
    vertex.multiplyScalar(0.72 + 0.5 * (hash - Math.floor(hash)));
    positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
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

const makeTrail = count => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('life', new THREE.BufferAttribute(new Float32Array(count), 1));
  geo.setAttribute('sz', new THREE.BufferAttribute(new Float32Array(count), 1));
  const points = new THREE.Points(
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
  points.frustumCulled = false;
  return points;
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
  const pmremGenerator = new THREE.PMREMGenerator(renderer),
    env = envTex();
  scene.environment = pmremGenerator.fromEquirectangular(env).texture;
  pmremGenerator.dispose();
  env.dispose();
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a0f0a, 0.32));
  const keyLight = new THREE.DirectionalLight(0xfff2e2, 2.1);
  keyLight.position.set(-3, 3.5, 5);
  const rimLight = new THREE.DirectionalLight(0x8fb4ff, 0.8);
  rimLight.position.set(3, 1.5, -4);
  const bounceLight = new THREE.DirectionalLight(0xffa36b, 0.5);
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
  const glowTexture = glowTex(),
    sun = new THREE.Group(),
    sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc95c }),
    );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xff8a3c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sun.add(corona, halo, sunCore);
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
  const shardGeometry = new THREE.TetrahedronGeometry(1),
    shards = [];
  for (let i = 0; i < 36; i++) {
    const shardMesh = new THREE.Mesh(
      shardGeometry,
      new THREE.MeshBasicMaterial({
        color: i % 3 ? 0xff8a2c : 0xffd36b,
        transparent: true,
        depthWrite: false,
      }),
    );
    shardMesh.visible = false;
    shards.push({ m: shardMesh, v: new THREE.Vector3(), r: new THREE.Vector3() });
    scene.add(shardMesh);
  }
  scene.add(
    sky,
    planet,
    keyLight,
    rimLight,
    bounceLight,
    sunLight,
    sun,
    holder,
    stars,
    dust,
    rock,
    trail,
    ring,
  );
  const rig = {},
    materials = [],
    lookTarget = new THREE.Vector3(),
    previousPosition = new THREE.Vector3(),
    velocity = new THREE.Vector3();
  const sunPos = new THREE.Vector3(),
    launchOrigin = new THREE.Vector3(),
    pushOffset = new THREE.Vector3(),
    pushVelocity = new THREE.Vector3(),
    SUN_COLOR = new THREE.Color(0xffc95c),
    WHITE = new THREE.Color(0xffffff);
  const trailPositions = trail.geometry.attributes.position,
    trailLife = trail.geometry.attributes.life,
    trailSizes = trail.geometry.attributes.sz;
  let animationFrame = 0,
    startTime = null,
    lastFrameTime = null,
    bornAt = -1,
    isSolid = false,
    yaw = 0,
    pitch = 0,
    dragState = null,
    velocityPrimed = false;
  let sequenceStage = 0,
    sequenceStartedAt = 0,
    impactAt = 0,
    sunRadius = 2,
    spin = 0,
    explosionKick = 0,
    trailHead = 0,
    hoverPoint = null,
    hoverCheckedAt = 0,
    waveIndex = 0;
  const raycaster = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    cameraForward = new THREE.Vector3(),
    hitPoint = new THREE.Vector3(),
    awayDirection = new THREE.Vector3();
  const shoveOffset = new THREE.Vector3(),
    shoveVelocity = new THREE.Vector3(),
    twistRotation = new THREE.Vector3(),
    twistVelocity = new THREE.Vector3();
  const waves = Array.from({ length: 4 }, () => ({ at: -1, x: 0, y: 0, r: 0, s: 0 })),
    hits = [];
  const waveParams = waves.map(() => new THREE.Vector4()),
    waveGlowParams = waves.map(() => new THREE.Vector2()),
    screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    copyOrigin = new THREE.Vector2(),
    bufferSize = new THREE.Vector2();
  let grabTexture = null;
  const postMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        uAsp: { value: 1 },
        uW: { value: waveParams },
        uX: { value: waveGlowParams },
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
  postMesh.frustumCulled = false;
  const WAVE_MS = 1100,
    viewSpan = () => 6 * Math.tan(THREE.MathUtils.degToRad(21)) * Math.min(camera.aspect, 1.8);

  const placeSun = () => {
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(21)),
      aspect = camera.aspect,
      isWide = aspect >= 1,
      sunDistance = 70;
    sunPos.set(
      (isWide ? -0.36 : -0.18) * sunDistance * tanHalfFov * aspect,
      (isWide ? 0.42 : 0.5) * sunDistance * tanHalfFov,
      6 - sunDistance,
    );
    sunRadius = sunDistance * tanHalfFov * (isWide ? 0.075 : 0.06);
    sun.position.copy(sunPos);
    sun.scale.setScalar(sunRadius);
    sunLight.position.copy(sunPos);
    const planetDistance = 95,
      planetPlacement = isWide ? [0.9, -1.25, 0.85] : [1.0, 1.12, 0.55];
    planetPos.set(
      planetPlacement[0] * planetDistance * tanHalfFov * aspect,
      planetPlacement[1] * planetDistance * tanHalfFov,
      6 - planetDistance,
    );
    planet.position.copy(planetPos);
    planet.scale.setScalar(planetDistance * tanHalfFov * planetPlacement[2]);
    planetLight.copy(sunPos).sub(planetPos).normalize();
    planetLight.z -= 1.6;
    planetLight.normalize();
    bounceLight.position.copy(planetPos).normalize().multiplyScalar(10);
  };
  const launch = () => {
    camera.updateMatrixWorld();
    const cameraElements = camera.matrixWorld.elements,
      tanHalfFov = Math.tan(THREE.MathUtils.degToRad(21)),
      distance = 3.2;
    launchOrigin
      .copy(camera.position)
      .addScaledVector(
        new THREE.Vector3(-cameraElements[8], -cameraElements[9], -cameraElements[10]),
        distance,
      )
      .addScaledVector(
        new THREE.Vector3(cameraElements[0], cameraElements[1], cameraElements[2]),
        1.3 * distance * tanHalfFov * camera.aspect,
      )
      .addScaledVector(
        new THREE.Vector3(cameraElements[4], cameraElements[5], cameraElements[6]),
        -1.05 * distance * tanHalfFov,
      );
    rock.position.copy(launchOrigin);
    rock.scale.setScalar(0.3);
    rock.visible = true;
    if (hooks.launch) hooks.launch();
  };
  const boom = () => {
    const towardCamera = camera.position.clone().sub(sunPos).normalize();
    for (const shard of shards) {
      shard.m.visible = true;
      shard.m.position.copy(sunPos);
      shard.v
        .set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
        .normalize()
        .addScaledVector(towardCamera, 1.3)
        .normalize()
        .multiplyScalar(20 + Math.random() * 28);
      shard.r.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      shard.m.scale.setScalar(sunRadius * (0.25 + Math.random() * 0.5));
      shard.m.material.opacity = 1;
    }
    ring.visible = true;
    ring.position.copy(sunPos);
    pushVelocity.copy(holder.position).sub(sunPos).normalize().multiplyScalar(2.4);
    explosionKick = 1;
    if (hooks.boom) {
      const screenPoint = sunPos.clone().project(camera);
      hooks.boom(((screenPoint.x + 1) / 2) * innerWidth, ((1 - screenPoint.y) / 2) * innerHeight);
    }
  };
  const reset = () => {
    sequenceStage = 0;
    spin = 0;
    explosionKick = 0;
    rock.visible = false;
    ring.visible = false;
    for (const shard of shards) shard.m.visible = false;
    trailLife.array.fill(0);
    trailLife.needsUpdate = true;
    sunCore.material.color.copy(SUN_COLOR);
    halo.scale.setScalar(5.5);
    corona.scale.setScalar(11);
    corona.material.opacity = 0.55;
    sunLight.intensity = 1.6;
    pushOffset.set(0, 0, 0);
    pushVelocity.set(0, 0, 0);
    shoveOffset.set(0, 0, 0);
    shoveVelocity.set(0, 0, 0);
    twistRotation.set(0, 0, 0);
    twistVelocity.set(0, 0, 0);
    for (const wave of waves) wave.at = -1;
    hits.length = 0;
  };

  const ready = new Promise((resolve, reject) => {
    const loader = new GLTFLoader(),
      onLoaded = gltf => {
        const model = gltf.scene,
          box = new THREE.Box3().setFromObject(model),
          size = new THREE.Vector3(),
          center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        model.position.sub(center);
        const wrapper = new THREE.Group();
        wrapper.add(model);
        wrapper.scale.setScalar(2.6 / (size.y || 1));
        holder.add(wrapper);
        model.traverse(node => {
          if (!node.isMesh || !node.material) return;
          for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
            if (materials.includes(material)) continue;
            if (BRAND[material.name] !== undefined) material.color.setHex(BRAND[material.name]);
            material.envMapIntensity = 0.6;
            if (material.name === 'mat23') {
              material.color.setHex(0x2a1d12);
              material.roughness = 0.1;
              material.metalness = 0.9;
              material.envMapIntensity = 2.2;
            }
            material.transparent = true;
            material.opacity = 0;
            materials.push(material);
          }
        });
        model.updateMatrixWorld(true);
        for (const [name, jointPosition] of Object.entries(JOINTS)) {
          const jointGroup = new THREE.Group();
          jointGroup.position.set(jointPosition[0], jointPosition[1], jointPosition[2]);
          model.add(jointGroup);
          rig[name] = jointGroup;
        }
        model.updateMatrixWorld(true);
        const attach = (pivot, names) =>
          names.forEach(partName => {
            const part = model.getObjectByName(partName);
            if (part) pivot.attach(part);
          });
        attach(rig.elbow, FOREARM);
        attach(rig.shoulder, UPPERARM);
        rig.shoulder.attach(rig.elbow);
        attach(rig.larm, LEFTARM);
        attach(rig.lleg, LEFTLEG);
        attach(rig.rleg, RIGHTLEG);
        attach(rig.head, HEAD);
        bornAt = performance.now();
        resolve();
      };
    Promise.resolve(url).then(
      source =>
        typeof source === 'string'
          ? loader.load(source, onLoaded, undefined, reject)
          : loader.parse(source, '', onLoaded, reject),
      reject,
    );
  });

  const aim = (x, y) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, ((rect.top - y) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  };
  const isOverFigure = (x, y) => {
    if (bornAt < 0) return false;
    aim(x, y);
    return raycaster.intersectObject(holder, true).length > 0;
  };
  const shock = (x, y) => {
    aim(x, y);
    camera.getWorldDirection(cameraForward);
    awayDirection.copy(holder.position).sub(raycaster.ray.origin);
    const aimDistance = cameraForward.dot(awayDirection);
    hitPoint
      .copy(raycaster.ray.origin)
      .addScaledVector(
        raycaster.ray.direction,
        aimDistance / cameraForward.dot(raycaster.ray.direction),
      );
    const spanWidth = viewSpan(),
      now = performance.now(),
      shockRadius = spanWidth * 0.5,
      radiusScale =
        shockRadius / (2 * Math.max(aimDistance, 1) * Math.tan(THREE.MathUtils.degToRad(21)));
    for (let j = 0; j < 2; j++) {
      const wave = waves[waveIndex];
      waveIndex = (waveIndex + 1) % waves.length;
      Object.assign(wave, {
        at: now + j * 140,
        x: x / innerWidth,
        y: 1 - y / innerHeight,
        r: radiusScale * (1 - j * 0.3),
        s: (still ? 0.5 : 1) * (1 - j * 0.55),
      });
    }
    awayDirection.copy(holder.position).sub(hitPoint);
    const dist = awayDirection.length(),
      twistScale = (still ? 0.4 : 1) * Math.max(0.3, 1 - dist / (shockRadius * 1.4));
    if (dist > 0.25) awayDirection.divideScalar(dist);
    else awayDirection.set(0, 0, 0);
    awayDirection.addScaledVector(cameraForward, 0.5).normalize();
    hits.push({
      at: now + WAVE_MS * Math.min(0.45, 1 - Math.cbrt(Math.max(0, 1 - dist / shockRadius))),
      v: awayDirection.clone().multiplyScalar(Math.max(spanWidth, 1.5) * 2.6 * twistScale),
      r: new THREE.Vector3(
        -awayDirection.y * 2.4,
        awayDirection.x * 1.6,
        -awayDirection.x * 3,
      ).multiplyScalar(twistScale),
    });
  };
  canvas.addEventListener('pointerdown', e => {
    const grabbedFigure = isOverFigure(e.clientX, e.clientY);
    dragState = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      at: e.timeStamp,
      far: false,
      him: grabbedFigure,
    };
    if (grabbedFigure) canvas.classList.add('grab');
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') hoverPoint = [e.clientX, e.clientY];
    if (!dragState || dragState.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - dragState.x0, e.clientY - dragState.y0) > 8) dragState.far = true;
    if (dragState.him) {
      yaw += (e.clientX - dragState.x) * 0.006;
      pitch = Math.max(-1.1, Math.min(1.1, pitch + (e.clientY - dragState.y) * 0.004));
    }
    dragState.x = e.clientX;
    dragState.y = e.clientY;
  });
  canvas.addEventListener('pointerleave', () => {
    hoverPoint = null;
    canvas.classList.remove('gribbar');
  });
  const release = e => {
    if (!dragState || dragState.id !== e.pointerId) return;
    if (e.type === 'pointerup' && !dragState.far && e.timeStamp - dragState.at < 600)
      shock(e.clientX, e.clientY);
    dragState = null;
    canvas.classList.remove('grab');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const resize = () => {
    const w = innerWidth,
      h = innerHeight,
      pixelRatio = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(bufferSize);
    if (grabTexture) grabTexture.dispose();
    grabTexture = new THREE.FramebufferTexture(bufferSize.x, bufferSize.y);
    grabTexture.minFilter = grabTexture.magFilter = THREE.LinearFilter;
    postMesh.material.uniforms.tScene.value = grabTexture;
    postMesh.material.uniforms.uAsp.value = w / h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    stars.material.uniforms.uPx.value = pixelRatio;
    trail.material.uniforms.uPx.value = pixelRatio;
    placeSun();
  };

  const tick = now => {
    animationFrame = requestAnimationFrame(tick);
    if (startTime === null) startTime = now;
    const deltaSeconds =
        lastFrameTime === null ? 0.016 : Math.min(0.05, (now - lastFrameTime) / 1000),
      elapsedSeconds = (now - startTime) / 1000,
      t = elapsedSeconds * (still ? 0.4 : 1) + 7;
    lastFrameTime = now;
    const motionScale = still ? 0.35 : 1,
      aspect = camera.aspect,
      halfSpan = 6 * Math.tan(THREE.MathUtils.degToRad(21)) * Math.min(aspect, 1.8);
    stars.material.uniforms.uTime.value = t;
    stars.material.uniforms.uFade.value = smooth(elapsedSeconds / 1.8);
    dust.material.opacity = 0.45 * smooth(elapsedSeconds / 2);
    planetBody.rotation.y += deltaSeconds * 0.006;
    dust.rotation.y += deltaSeconds * 0.012;
    dust.rotation.x += deltaSeconds * 0.005;
    if (sequenceStage < 2) corona.scale.setScalar(11 * (1 + 0.04 * Math.sin(t * 0.8)));
    if (!sequenceStage && bornAt > 0 && now - bornAt > 3500 && elapsedSeconds > 9.5) {
      sequenceStage = 1;
      sequenceStartedAt = elapsedSeconds;
      launch();
    }
    if (sequenceStage === 1) {
      const progress = Math.min(1, (elapsedSeconds - sequenceStartedAt) / 3.8);
      rock.position.lerpVectors(launchOrigin, sunPos, Math.pow(progress, 1.7));
      rock.rotation.x += deltaSeconds * 2.1;
      rock.rotation.y += deltaSeconds * 1.4;
      for (let j = 0; j < 3; j++) {
        trailHead = (trailHead + 1) % trailLife.count;
        trailPositions.setXYZ(
          trailHead,
          rock.position.x + (Math.random() - 0.5) * 0.12,
          rock.position.y + (Math.random() - 0.5) * 0.12,
          rock.position.z + (Math.random() - 0.5) * 0.12,
        );
        trailLife.array[trailHead] = 1;
        trailSizes.array[trailHead] = 0.6 + Math.random() * 0.6;
      }
      trailPositions.needsUpdate = true;
      trailSizes.needsUpdate = true;
      if (progress >= 1) {
        sequenceStage = 2;
        impactAt = elapsedSeconds;
        rock.visible = false;
        boom();
      }
    } else if (sequenceStage === 2) {
      const sinceImpact = elapsedSeconds - impactAt,
        easeOut = 1 - Math.pow(1 - Math.min(1, sinceImpact / 1.1), 3);
      sun.scale.setScalar(sunRadius * (1 + 2.8 * easeOut));
      halo.scale.setScalar(5.5 * (1 + 5 * easeOut));
      corona.scale.setScalar(11 * (1 + 7 * easeOut));
      corona.material.opacity = 0.55 + 0.45 * easeOut;
      sunCore.material.color.lerpColors(SUN_COLOR, WHITE, Math.min(1, sinceImpact * 2));
      sunLight.intensity = 1.6 + 4 * easeOut;
      ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(sunRadius * (1.2 + 26 * easeOut));
      ring.material.opacity = Math.max(0, 1 - sinceImpact / 1.7);
      for (const shard of shards) {
        shard.m.position.addScaledVector(shard.v, deltaSeconds);
        shard.m.rotation.x += shard.r.x * deltaSeconds;
        shard.m.rotation.y += shard.r.y * deltaSeconds;
        shard.m.rotation.z += shard.r.z * deltaSeconds;
        shard.m.material.opacity = Math.max(0, 1 - sinceImpact / 2.4);
      }
    }
    for (let i = 0; i < trailLife.count; i++)
      if (trailLife.array[i] > 0)
        trailLife.array[i] = Math.max(0, trailLife.array[i] - deltaSeconds / 0.75);
    trailLife.needsUpdate = true;

    holder.position.set(
      (Math.sin(t * 0.21) * 0.75 + Math.sin(t * 0.13 + 1.2) * 0.25) * halfSpan * 0.55 * motionScale,
      (Math.sin(t * 0.17 + 0.8) * 0.7 + Math.sin(t * 0.09) * 0.3) * 0.75 * motionScale,
      (Math.sin(t * 0.11 + 2.0) * 1.1 - 0.4) * motionScale,
    );
    if (velocityPrimed)
      velocity.lerp(
        holder.position.clone().sub(previousPosition).divideScalar(deltaSeconds),
        Math.min(1, deltaSeconds * 2),
      );
    previousPosition.copy(holder.position);
    velocityPrimed = true;
    pushOffset.addScaledVector(pushVelocity, deltaSeconds);
    pushVelocity.multiplyScalar(Math.pow(0.35, deltaSeconds));
    holder.position.add(pushOffset);
    for (let i = hits.length - 1; i >= 0; i--)
      if (hits[i].at <= now) {
        shoveVelocity.add(hits[i].v).clampLength(0, Math.max(viewSpan(), 1.5) * 4);
        twistVelocity.add(hits[i].r);
        hits.splice(i, 1);
      }
    shoveVelocity
      .addScaledVector(shoveOffset, -1.5 * deltaSeconds)
      .multiplyScalar(Math.exp(-5 * deltaSeconds));
    shoveOffset.addScaledVector(shoveVelocity, deltaSeconds);
    holder.position.add(shoveOffset);
    twistVelocity
      .addScaledVector(twistRotation, -1.5 * deltaSeconds)
      .multiplyScalar(Math.exp(-3 * deltaSeconds));
    twistRotation.addScaledVector(twistVelocity, deltaSeconds);
    spin += explosionKick * deltaSeconds * 2.4;
    explosionKick *= Math.pow(0.45, deltaSeconds);
    if (!dragState || !dragState.him) {
      yaw += (0 - yaw) * Math.min(1, deltaSeconds * 0.8);
      pitch += (0 - pitch) * Math.min(1, deltaSeconds * 0.8);
    }
    holder.rotation.set(
      Math.sin(t * 0.12 + 0.7) * 0.16 + Math.cos(t * 0.2) * 0.05 - velocity.y * 0.25 + pitch,
      FACE + Math.sin(t * 0.16) * 0.3 + Math.sin(t * 0.093 + 1.3) * 0.12 + velocity.x * 0.35 + yaw,
      Math.sin(t * 0.1 + 2.0) * 0.1 - velocity.x * 0.22 + spin,
    );
    holder.rotation.x += spin * 0.7 + twistRotation.x;
    holder.rotation.y += twistRotation.y;
    holder.rotation.z += twistRotation.z;
    holder.scale.setScalar(0.78 * Math.min(1, 0.62 + aspect * 0.45));

    if (rig.shoulder) {
      const floatScale = 0.2,
        swimSpeed = 2.0,
        restFactor = 0.6,
        legAmp = floatScale * restFactor,
        swim =
          (0.25 +
            Math.min(0.35, velocity.length() * 0.6) +
            Math.min(0.5, shoveVelocity.length() * 0.12)) *
          motionScale;
      const armFloat =
          floatScale *
          restFactor *
          (Math.sin(t * swimSpeed * 1.2 + 0.9) + 0.4 * Math.sin(t * swimSpeed * 2.1 + 2.2)),
        legKick = Math.sin(t * 3.0);
      rig.shoulder.rotation.set(
        armFloat + swim * Math.sin(t * 1.9 + 1.0) * 0.4,
        floatScale * 0.5 * Math.sin(t * swimSpeed * 0.9 + 1.2),
        armFloat * 0.6 + swim * (Math.sin(t * 2.2) * 0.5 + 0.35),
      );
      rig.elbow.rotation.set(
        armFloat * 0.5,
        0,
        armFloat * 0.4 + swim * (Math.sin(t * 2.2 + 0.8) * 0.45 + 0.4),
      );
      rig.larm.rotation.set(
        -0.8 +
          legAmp *
            (Math.sin(t * swimSpeed * 1.3 + 0.4) + 0.5 * Math.sin(t * swimSpeed * 2.4 + 1.1)) +
          swim * (Math.sin(t * 2.0 + 1.5) * 0.45 - 0.3),
        1.0,
        legAmp * 0.7 * Math.sin(t * swimSpeed + 1.7) + swim * Math.sin(t * 1.8 + 0.5) * 0.4,
      );
      rig.lleg.rotation.set(
        legAmp * (Math.sin(t * swimSpeed * 1.1 + 2.1) + 0.4 * Math.sin(t * swimSpeed * 2.0 + 0.3)) +
          swim * legKick * 0.7,
        0,
        legAmp * 0.5 * Math.sin(t * swimSpeed * 1.3 + 0.6) + swim * Math.sin(t * 3.0 + 0.5) * 0.22,
      );
      rig.rleg.rotation.set(
        legAmp * (Math.sin(t * swimSpeed * 1.2 + 3.4) + 0.4 * Math.sin(t * swimSpeed * 2.2 + 1.5)) -
          swim * legKick * 0.7,
        0,
        legAmp * 0.5 * Math.sin(t * swimSpeed * 1.25 + 2.8) - swim * Math.sin(t * 3.0 + 0.5) * 0.22,
      );
      rig.head.rotation.set(
        0.072 * Math.sin(t * 0.9 + 1.1) + swim * 0.2,
        0.09 * Math.sin(t * 0.7 + 0.3),
        0.045 * Math.sin(t * 0.5 + 2.0),
      );
    }
    if (bornAt > 0 && !isSolid) {
      const fadeIn = smooth((now - bornAt) / 1400);
      for (const material of materials) material.opacity = fadeIn;
      if (fadeIn >= 1) {
        isSolid = true;
        for (const material of materials) {
          material.transparent = false;
          material.needsUpdate = true;
        }
      }
    }

    const amp = 0.265 * Math.min(1, aspect) * motionScale,
      azimuth = (Math.sin(t * 0.13) * 0.55 + Math.sin(t * 0.071 + 1.0) * 0.28) * amp,
      elevation = Math.sin(t * 0.09 + 0.5) * 0.08 * motionScale,
      orbitRadius = 6 + 4 * (1 - smooth(elapsedSeconds / 5));
    camera.position.set(
      Math.sin(azimuth) * Math.cos(elevation) * orbitRadius,
      Math.sin(elevation) * orbitRadius,
      Math.cos(azimuth) * Math.cos(elevation) * orbitRadius,
    );
    if (!still) {
      camera.position.x += Math.sin(t * 0.83) * 0.018 + Math.sin(t * 2.1 + 1.0) * 0.006;
      camera.position.y += Math.sin(t * 0.67 + 2.0) * 0.014 + Math.sin(t * 1.7) * 0.005;
    }
    if (sequenceStage === 2 && !still) {
      const shakeAmount = Math.max(0, 1 - (elapsedSeconds - impactAt) / 1.2) ** 2 * 0.2;
      camera.position.x += Math.sin(elapsedSeconds * 71) * shakeAmount;
      camera.position.y += Math.cos(elapsedSeconds * 83) * shakeAmount;
    }
    lookTarget.lerp(holder.position.clone().multiplyScalar(0.2), Math.min(1, deltaSeconds * 1.5));
    camera.lookAt(lookTarget);
    if (!still) {
      camera.rotateX(-0.5 * (1 - smooth(elapsedSeconds / 4.4)));
      camera.rotateZ(Math.sin(t * 0.23) * 0.012);
    }
    let live = false;
    waves.forEach((wave, i) => {
      const waveProgress = wave.at < 0 ? 1 : (now - wave.at) / WAVE_MS;
      if (waveProgress >= 1) wave.at = -1;
      const on = wave.at >= 0 && waveProgress >= 0;
      waveParams[i].set(
        wave.x,
        wave.y,
        wave.r * (1 - (1 - Math.max(waveProgress, 0)) ** 3),
        on ? wave.s * Math.min(1, waveProgress * 8) * (1 - waveProgress) ** 1.5 : 0,
      );
      waveGlowParams[i].set(
        0.02 + wave.r * 0.15,
        on ? wave.s * 0.8 * Math.max(0, 1 - waveProgress * 6) ** 2 : 0,
      );
      live = live || on;
    });
    if (hoverPoint && !dragState && now - hoverCheckedAt > 120) {
      hoverCheckedAt = now;
      canvas.classList.toggle('gribbar', isOverFigure(hoverPoint[0], hoverPoint[1]));
    }
    renderer.render(scene, camera);
    if (live) {
      renderer.copyFramebufferToTexture(copyOrigin, grabTexture);
      renderer.render(postMesh, screenCamera);
    }
  };

  resize();
  return {
    ready,
    resize,
    start() {
      if (animationFrame) return;
      startTime = null;
      lastFrameTime = null;
      velocityPrimed = false;
      reset();
      velocity.set(0, 0, 0);
      lookTarget.set(0, 0, 0);
      addEventListener('resize', resize);
      resize();
      animationFrame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      dragState = null;
      hoverPoint = null;
      removeEventListener('resize', resize);
    },
  };
}
