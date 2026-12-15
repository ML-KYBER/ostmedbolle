import * as THREE from '../assets/three/three.module.min.js';

const PALETTES = {
  floede: [
    [249, 243, 232],
    [238, 224, 196],
    [222, 205, 170],
    [255, 250, 240],
    [210, 190, 150],
  ],
  ost: [
    [255, 180, 63],
    [255, 205, 110],
    [224, 150, 40],
    [250, 225, 150],
    [200, 130, 30],
  ],
  orange: [
    [255, 99, 44],
    [224, 80, 29],
    [255, 140, 80],
    [190, 70, 30],
    [255, 170, 110],
  ],
  skorpe: [
    [130, 76, 40],
    [160, 104, 56],
    [100, 56, 28],
    [180, 100, 60],
    [80, 46, 24],
  ],
  ukendt: [
    [120, 116, 130],
    [150, 144, 158],
    [96, 92, 108],
    [170, 164, 176],
    [84, 80, 96],
  ],
};

const PLANET_VERTEX =
  'varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.0);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);vL=normalize(-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}';
const PLANET_FRAGMENT =
  'uniform sampler2D uMap;varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vec3 n=normalize(vN);vec3 c=texture2D(uMap,vUv).rgb;float d=dot(n,normalize(vL));float l=smoothstep(-0.08,0.7,d);float rim=pow(1.0-max(dot(n,normalize(vV)),0.0),3.0)*smoothstep(-0.3,0.5,d);' +
  'gl_FragColor=vec4(c*(0.05+1.05*l)+vec3(1.0,0.62,0.35)*rim*0.55,1.0);\n#include <colorspace_fragment>\n}';
const ATMOSPHERE_FRAGMENT =
  'varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vec3 n=normalize(vN);float g=pow(clamp(-dot(n,normalize(vV))/0.42,0.0,1.0),1.8);float l=smoothstep(-0.4,0.6,dot(n,normalize(vL)));gl_FragColor=vec4(vec3(1.0,0.6,0.32)*g*l*1.1,1.0);}';

const seededRandom = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const gauss = random =>
  Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(Math.PI * 2 * random());

const blob = (ctx, x, y, radius, color) => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const textureOf = canvas => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

const glowTexture = () => {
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
  return textureOf(canvas);
};

const skyTexture = () => {
  const random = seededRandom(11),
    width = 2048,
    height = 1024,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d'),
    band = x =>
      height * (0.3 + 0.12 * Math.sin((x / width) * Math.PI * 2)) +
      Math.sin((x / width) * 14 + 0.6) * height * 0.03;
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, radius, color] of [
    [0.3, 0.42, 0.3, 'rgba(60,30,110,.16)'],
    [0.7, 0.3, 0.26, 'rgba(150,40,110,.09)'],
    [0.55, 0.36, 0.18, 'rgba(255,99,44,.05)'],
    [0.18, 0.25, 0.22, 'rgba(40,60,130,.14)'],
    [0.9, 0.5, 0.2, 'rgba(40,60,130,.1)'],
  ])
    blob(ctx, x * width, y * height, radius * width, color);
  for (let i = 0; i < 380; i++) {
    const x = random() * width;
    blob(
      ctx,
      x,
      band(x) + gauss(random) * height * 0.05,
      30 + random() * 110,
      `rgba(255,232,210,${0.018 + random() * 0.03})`,
    );
  }
  for (let i = 0; i < 15000; i++) {
    const x = random() * width,
      inBand = random() < 0.86,
      y = inBand ? band(x) + gauss(random) * height * 0.06 : random() * height,
      dotSize = random() < 0.06 ? 2 : 1;
    ctx.fillStyle = `rgba(255,${(235 + random() * 20) | 0},${(215 + random() * 40) | 0},${inBand ? 0.18 + random() * 0.35 : 0.05 + random() * 0.18})`;
    ctx.fillRect(x, y, dotSize, dotSize);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 120; i++) {
    const x = random() * width;
    blob(ctx, x, band(x) + gauss(random) * height * 0.015, 16 + random() * 60, 'rgba(3,4,10,.32)');
  }
  return textureOf(canvas);
};

const planetTexture = (palette, seed) => {
  const random = seededRandom(seed),
    width = 512,
    height = 256,
    canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d'),
    image = ctx.createImageData(width, height),
    pixels = image.data,
    phases = Array.from({ length: 5 }, () => random() * 6.283),
    spotAt = random() * 6.283;
  for (let y = 0; y < height; y++) {
    const lat = y / height;
    for (let x = 0; x < width; x++) {
      const lon = (x / width) * 6.283;
      let value =
        lat * 11 +
        0.42 * Math.sin(lon * 2 + phases[0] + lat * 9) * Math.sin(lat * 21 + phases[1]) +
        0.14 * Math.sin(lon * 7 + lat * 46 + phases[2]) +
        0.05 * Math.sin(lon * 23 + lat * 90 + phases[3]);
      const spotX = (lon - spotAt) / 0.42,
        spotY = (lat - 0.63) / 0.045,
        spot = spotX * spotX + spotY * spotY;
      if (spot < 1) value += (1 - spot) * 1.6 * Math.sin(Math.atan2(spotY, spotX) * 2 + spot * 5);
      const index = Math.floor(value),
        fraction = value - index,
        blend = fraction * fraction * (3 - 2 * fraction),
        a = palette[((index % palette.length) + palette.length) % palette.length],
        b = palette[(((index + 1) % palette.length) + palette.length) % palette.length],
        grain = 1 + 0.035 * Math.sin(lat * 90 + lon * 3 + phases[4]),
        offset = (y * width + x) * 4;
      for (let k = 0; k < 3; k++)
        pixels[offset + k] = Math.min(255, (a[k] + (b[k] - a[k]) * blend) * grain);
      pixels[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return textureOf(canvas);
};

const makeStars = count => {
  const random = seededRandom(5),
    position = new Float32Array(count * 3),
    size = new Float32Array(count),
    seed = new Float32Array(count),
    tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = random() * 2 - 1,
      angle = random() * Math.PI * 2,
      ring = Math.sqrt(1 - u * u),
      roll = random();
    position.set([Math.cos(angle) * ring * 420, u * 420, Math.sin(angle) * ring * 420], i * 3);
    size[i] = 1.3 + Math.pow(random(), 6) * 3.8;
    seed[i] = random() * 100;
    tint.set(roll < 0.14 ? [1, 0.86, 0.7] : roll < 0.34 ? [0.76, 0.86, 1] : [1, 1, 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader:
      'attribute float size;attribute float seed;attribute vec3 tint;uniform float uTime;uniform float uPx;varying vec3 vT;varying float vA;' +
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);vA=0.62+0.38*sin(uTime*(0.5+fract(seed)*1.6)+seed);vT=tint;gl_PointSize=size*uPx;}',
    fragmentShader:
      'varying vec3 vT;varying float vA;void main(){float r=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,r);gl_FragColor=vec4(vT,a*a*vA);}',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  return stars;
};

const makeSun = () => {
  const glow = glowTexture(),
    sun = new THREE.Group(),
    core = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc95c }),
    ),
    sprite = (color, opacity, scale) => {
      const item = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color,
          opacity,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      item.scale.setScalar(scale);
      return item;
    };
  sun.add(sprite(0xff8a3c, 0.55, 10), sprite(0xffffff, 1, 5.5), core);
  sun.scale.setScalar(3.6);
  return sun;
};

const makeRing = radius => {
  const points = Array.from({ length: 193 }, (_, i) => {
    const angle = (i / 192) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  });
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0xf9f3e8, transparent: true, opacity: 0.2 }),
  );
};

export const createScene = (canvas, galaxy, { antialias, pixelRatio, still }) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(pixelRatio);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1400),
    sky = new THREE.Mesh(
      new THREE.SphereGeometry(600, 48, 24),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false }),
    ),
    stars = makeStars(2600),
    sun = makeSun(),
    sunBase = sun.scale.x;
  scene.background = new THREE.Color(0x03040a);
  sky.renderOrder = -2;
  stars.renderOrder = -1;
  scene.add(sky, stars, sun);
  for (const ring of galaxy.rings) scene.add(makeRing(ring.radius));

  const textures = {},
    materials = {},
    bodyGeometry = new THREE.SphereGeometry(1, 48, 32),
    moonGeometry = new THREE.SphereGeometry(1, 20, 14),
    atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    materialFor = (priceClass, variant) => {
      const key = `${priceClass}${variant}`;
      textures[key] ??= planetTexture(PALETTES[priceClass], 100 + variant * 37 + priceClass.length);
      materials[key] ??= new THREE.ShaderMaterial({
        uniforms: { uMap: { value: textures[key] } },
        vertexShader: PLANET_VERTEX,
        fragmentShader: PLANET_FRAGMENT,
      });
      return materials[key];
    };

  const bodies = galaxy.planets.map(planet => {
    const group = new THREE.Group(),
      body = new THREE.Mesh(bodyGeometry, materialFor(planet.priceClass, planet.variant)),
      atmosphere = new THREE.Mesh(bodyGeometry, atmosphereMaterial),
      moons = [];
    body.scale.setScalar(planet.radius);
    atmosphere.scale.setScalar(planet.radius * 1.1);
    body.rotation.z = atmosphere.rotation.z = 0.3;
    group.add(body, atmosphere);
    for (let i = 0; i < planet.moons; i++) {
      const pivot = new THREE.Group(),
        moon = new THREE.Mesh(moonGeometry, materialFor('floede', 0));
      moon.scale.setScalar(Math.max(0.14, planet.radius * 0.24));
      moon.position.x = planet.radius * 1.9 + i * 0.6;
      pivot.rotation.set(0.5 * i, i * 2.1, 0.25);
      pivot.add(moon);
      group.add(pivot);
      moons.push({ pivot, speed: 0.5 / (1 + i * 0.4) });
    }
    scene.add(group);
    return { group, body, moons };
  });

  const selection = new THREE.Mesh(
    new THREE.RingGeometry(1.3, 1.37, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffb43f,
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
    }),
  );
  selection.renderOrder = 5;
  selection.visible = false;
  scene.add(selection);

  let time = 0,
    lift = { x: 0, y: 0 },
    liftGoal = { x: 0, y: 0 },
    width = 1,
    height = 1,
    selected = -1;
  const scratch = new THREE.Vector3(),
    placeOf = (index, out) => {
      const planet = galaxy.planets[index],
        ring = galaxy.rings[planet.ringIndex],
        angle = planet.angle + ring.speed * time;
      return out.set(Math.cos(angle) * ring.radius, planet.height, Math.sin(angle) * ring.radius);
    };

  const resize = (w, h) => {
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyLift();
    stars.material.uniforms.uPx.value = pixelRatio;
  };

  const applyLift = () => {
    if (Math.abs(lift.x) < 0.5 && Math.abs(lift.y) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(width, height, lift.x, lift.y, width, height);
  };

  const lifting = () => Math.abs(liftGoal.x - lift.x) > 0.1 || Math.abs(liftGoal.y - lift.y) > 0.1;

  const update = (dt, orbit = true) => {
    if (lifting()) {
      const mix = still ? 1 : 1 - Math.exp(-dt * 4);
      lift = {
        x: lift.x + (liftGoal.x - lift.x) * mix,
        y: lift.y + (liftGoal.y - lift.y) * mix,
      };
      applyLift();
    }
    const moves = orbit && !still;
    if (moves) time += dt;
    galaxy.planets.forEach((planet, i) => {
      const entry = bodies[i];
      placeOf(i, entry.group.position);
      if (moves) {
        entry.body.rotation.y += planet.spin * dt;
        for (const moon of entry.moons) moon.pivot.rotation.y += moon.speed * dt;
      }
    });
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    stars.material.uniforms.uTime.value = still ? 0 : time;
    sun.scale.setScalar(sunBase * (still ? 1 : 1 + Math.sin(time * 1.3) * 0.015));
    if (selected >= 0) {
      const planet = galaxy.planets[selected];
      placeOf(selected, selection.position);
      selection.scale.setScalar(
        Math.max(planet.radius, selection.position.distanceTo(camera.position) * 0.012),
      );
      selection.quaternion.copy(camera.quaternion);
    }
    renderer.render(scene, camera);
  };

  const project = (index, out) => {
    placeOf(index, scratch);
    const distance = scratch.distanceTo(camera.position),
      radius = galaxy.planets[index].radius;
    scratch.project(camera);
    out.x = ((scratch.x + 1) / 2) * width;
    out.y = ((1 - scratch.y) / 2) * height;
    out.distance = distance;
    out.radius = (radius * height) / (2 * distance * Math.tan((camera.fov * Math.PI) / 360));
    out.visible = scratch.z < 1 && Math.abs(scratch.x) < 1.15 && Math.abs(scratch.y) < 1.15;
    return out;
  };

  const projectPoint = (point, out) => {
    scratch.copy(point);
    out.distance = scratch.distanceTo(camera.position);
    scratch.project(camera);
    out.x = ((scratch.x + 1) / 2) * width;
    out.y = ((1 - scratch.y) / 2) * height;
    out.visible = scratch.z < 1 && Math.abs(scratch.x) < 1.15 && Math.abs(scratch.y) < 1.15;
    return out;
  };

  return {
    camera,
    resize,
    update,
    project,
    projectPoint,
    planetPosition: (index, out) => placeOf(index, out),
    setLift: (y, x = 0) => {
      const sheet = document.getElementById('forklaring');
      if (x === 0 && y > 0 && sheet && !sheet.hidden) {
        const top = sheet.getBoundingClientRect().top;
        if (top > 0) y = Math.max(y, (height - top) / 2);
      }
      liftGoal = { x, y };
    },
    moving: lifting,
    setSelected: index => {
      selected = index;
      selection.visible = index >= 0;
    },
    dispose: () => renderer.dispose(),
  };
};
