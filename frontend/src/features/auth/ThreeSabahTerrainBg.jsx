import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic elevation profile shared between JS (beacons/power lines)
 * and GLSL vertex shader so every transmission artery hugs the 3D ridges.
 */
function getStaticElevation(x, z) {
  const rightMask = smoothstep(-4.4, 4.0, x);
  const northPeak = Math.exp(-((x - 5.0) ** 2 * 0.062 + (z + 2.5) ** 2 * 0.082)) * 2.45;
  const southRidge = Math.exp(-((x - 2.3) ** 2 * 0.078 + (z - 2.6) ** 2 * 0.095)) * 1.65;
  const eastRidge = Math.exp(-((x - 8.0) ** 2 * 0.085 + (z - 0.9) ** 2 * 0.078)) * 1.95;
  const midHill = Math.exp(-((x - 0.8) ** 2 * 0.11 + (z + 0.4) ** 2 * 0.12)) * 0.95;
  const waves =
    Math.sin(x * 0.52 + z * 0.34) * 0.24 +
    Math.cos(x * 0.31 - z * 0.58) * 0.20 +
    Math.sin((x + z) * 0.92) * 0.085;
  return rightMask * (northPeak + southRidge + eastRidge + midHill + (waves + 0.36) * 0.82);
}

const TERRAIN_VERT = /* glsl */ `
  uniform float uTime;
  out vec3 vWorldPos;
  out float vElev;
  out vec2 vUvCoord;

  float getTerrainHeight(vec2 p, float t) {
    float rightMask = smoothstep(-4.4, 4.0, p.x);
    float northPeak = exp(-((p.x - 5.0) * (p.x - 5.0) * 0.062 + (p.y + 2.5) * (p.y + 2.5) * 0.082)) * 2.45;
    float southRidge = exp(-((p.x - 2.3) * (p.x - 2.3) * 0.078 + (p.y - 2.6) * (p.y - 2.6) * 0.095)) * 1.65;
    float eastRidge = exp(-((p.x - 8.0) * (p.x - 8.0) * 0.085 + (p.y - 0.9) * (p.y - 0.9) * 0.078)) * 1.95;
    float midHill = exp(-((p.x - 0.8) * (p.x - 0.8) * 0.11 + (p.y + 0.4) * (p.y + 0.4) * 0.12)) * 0.95;
    float waves =
      sin(p.x * 0.52 + p.y * 0.34) * 0.24 +
      cos(p.x * 0.31 - p.y * 0.58) * 0.20 +
      sin((p.x + p.y) * 0.92) * 0.085;
    float breathe = sin(t * 0.42 + p.x * 0.32 - p.y * 0.28) * 0.055 * rightMask;
    return rightMask * (northPeak + southRidge + eastRidge + midHill + (waves + 0.36) * 0.82) + breathe;
  }

  void main() {
    vec3 pos = position;
    vec4 worldBase = modelMatrix * vec4(pos, 1.0);
    float h = getTerrainHeight(worldBase.xz, uTime);
    worldBase.y += h;

    vWorldPos = worldBase.xyz;
    vElev = h;
    vUvCoord = uv;
    gl_Position = projectionMatrix * viewMatrix * worldBase;
  }
`;

const TERRAIN_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uTheme; // 0.0 = Light, 1.0 = Dark

  in vec3 vWorldPos;
  in float vElev;
  in vec2 vUvCoord;
  out vec4 fragColor;

  float contourLine(float val, float freq, float thickness) {
    float f = val * freq;
    float dist = abs(fract(f - 0.5) - 0.5);
    float fw = max(fwidth(f), 0.0001);
    return 1.0 - smoothstep(thickness - fw * 0.85, thickness + fw * 0.85, dist);
  }

  void main() {
    // Crisp architectural face normal via screen-space derivatives
    vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    if (n.y < 0.0) n = -n;

    vec3 lightDir = normalize(vec3(0.55, 0.82, 0.38));
    float diff = clamp(dot(n, lightDir), 0.0, 1.0);
    float rim = pow(1.0 - clamp(n.y, 0.0, 1.0), 1.8);

    // Dual-scale razor-sharp iso-contour lines
    float fineBand = contourLine(vElev, 5.2, 0.042);
    float majorBand = contourLine(vElev, 1.3, 0.036);

    // Sweeping emerald-cyan grid pulse travelling radially from the main peak
    float distFromHub = length(vWorldPos.xz - vec2(4.6, -1.6));
    float wavePhase = fract(distFromHub * 0.14 - uTime * 0.14);
    float pulse = smoothstep(0.0, 0.06, wavePhase) * (1.0 - smoothstep(0.06, 0.24, wavePhase));
    float pulseGlow = pulse * (0.28 + majorBand * 1.15 + fineBand * 0.45);

    // Dark theme palette (Obsidian + Emerald + Cyan)
    vec3 darkBase = mix(vec3(0.038, 0.065, 0.11), vec3(0.075, 0.145, 0.195), diff * 0.85);
    vec3 darkFine = vec3(0.14, 0.31, 0.39);
    vec3 darkMajor = vec3(0.063, 0.725, 0.506);
    vec3 darkPulse = vec3(0.176, 0.831, 0.749);
    vec3 darkCol = darkBase + rim * vec3(0.03, 0.14, 0.16);
    darkCol = mix(darkCol, darkFine, fineBand * 0.42);
    darkCol = mix(darkCol, darkMajor, majorBand * 0.72);
    darkCol += darkPulse * pulseGlow * 0.52;

    // Light theme palette (Alabaster + Slate + Emerald)
    vec3 lightBase = mix(vec3(0.84, 0.90, 0.89), vec3(0.955, 0.978, 0.973), diff * 0.92);
    vec3 lightFine = vec3(0.49, 0.58, 0.62);
    vec3 lightMajor = vec3(0.02, 0.588, 0.412);
    vec3 lightPulse = vec3(0.051, 0.58, 0.533);
    vec3 lightCol = mix(lightBase, vec3(0.76, 0.84, 0.83), rim * 0.35);
    lightCol = mix(lightCol, lightFine, fineBand * 0.34);
    lightCol = mix(lightCol, lightMajor, majorBand * 0.62);
    lightCol = mix(lightCol, lightPulse, clamp(pulseGlow * 0.42, 0.0, 0.68));

    vec3 color = mix(lightCol, darkCol, uTheme);

    // Smooth fade along left side & outer edges (no hard clipping box)
    float leftFade = smoothstep(-6.2, 0.2, vWorldPos.x);
    float edgeX = smoothstep(13.0, 9.8, vWorldPos.x);
    float edgeZ = smoothstep(10.0, 6.2, abs(vWorldPos.z));
    float elevFade = smoothstep(0.015, 0.18, vElev + majorBand * 0.12);
    float alpha = leftFade * edgeX * edgeZ * (0.28 + 0.72 * elevFade);

    fragColor = vec4(color, clamp(alpha, 0.0, 0.98));
  }
`;

const TUBE_VERT = /* glsl */ `
  out vec2 vUvCoord;
  void main() {
    vUvCoord = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TUBE_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uTheme;
  uniform float uSpeed;
  uniform float uPhase;

  in vec2 vUvCoord;
  out vec4 fragColor;

  void main() {
    float flow = fract(vUvCoord.x * 1.4 - uTime * uSpeed + uPhase);
    float packet = pow(smoothstep(0.0, 0.18, flow) * (1.0 - smoothstep(0.18, 0.34, flow)), 1.4);

    vec3 darkLine = vec3(0.10, 0.68, 0.50);
    vec3 darkPacket = vec3(0.66, 0.96, 0.84);
    vec3 lightLine = vec3(0.02, 0.55, 0.39);
    vec3 lightPacket = vec3(0.20, 0.83, 0.60);

    vec3 lineCol = mix(lightLine, darkLine, uTheme);
    vec3 pktCol = mix(lightPacket, darkPacket, uTheme);
    vec3 color = mix(lineCol, pktCol, packet);

    float endFade = smoothstep(0.0, 0.08, vUvCoord.x) * (1.0 - smoothstep(0.92, 1.0, vUvCoord.x));
    float alpha = (mix(0.46, 0.52, uTheme) + packet * 0.48) * endFade;
    fragColor = vec4(color, alpha);
  }
`;

const POINTS_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSeed;
  varying float vSeed;
  varying float vTwinkle;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;
    pos.y += sin(uTime * 0.6 + aSeed * 6.2831) * 0.06;
    vTwinkle = 0.68 + 0.32 * sin(uTime * 1.8 + aSeed * 12.566);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (14.0 / max(-mvPos.z, 1.0));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const POINTS_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTheme;
  uniform float uIsBeacon;
  varying float vSeed;
  varying float vTwinkle;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c) * 2.0;
    if (d > 1.0) discard;

    float core = 1.0 - smoothstep(0.0, 0.32, d);
    float halo = pow(1.0 - d, 2.4);

    vec3 darkCol = mix(vec3(0.06, 0.78, 0.55), vec3(0.65, 0.98, 0.88), core);
    vec3 lightCol = mix(vec3(0.02, 0.58, 0.41), vec3(0.06, 0.73, 0.51), core);
    vec3 color = mix(lightCol, darkCol, uTheme);

    float intensity = uIsBeacon > 0.5 ? (core * 0.95 + halo * 0.58) : (halo * 0.55);
    float alpha = intensity * vTwinkle * mix(0.75, 0.96, uTheme);
    gl_FragColor = vec4(color, alpha);
  }
`;

// Key Sabah substation coordinates on the right-side ridges
const BEACON_COORDS = [
  [-0.8, 0.9],
  [1.0, -0.3],
  [2.5, 2.3],
  [4.8, -2.3],
  [5.2, 0.6],
  [7.6, -1.0],
  [7.9, 1.6],
];

const ARTERY_PATHS = [
  [0, 1, 3, 5],
  [0, 2, 4, 6],
  [1, 4, 5],
  [2, 4, 3],
  [3, 5, 6],
];

function createMoteCoords(count) {
  const arr = [];
  for (let i = 0; i < count; i += 1) {
    // Deterministic pseudo-random distribution across the right-hand hills
    const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    const s3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);
    const x = -2.2 + r1 * 12.0;
    const z = -5.6 + r2 * 10.6;
    const y = getStaticElevation(x, z) + 0.25 + r3 * 1.45;
    arr.push([x, y, z, 0.45 + r3 * 0.55, r1]);
  }
  return arr;
}

export default function ThreeSabahTerrainBg({ isDark = false }) {
  const containerRef = useRef(null);
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const scene = new THREE.Scene();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    const baseCamPos = new THREE.Vector3(-1.3, 6.2, 11.4);
    const lookTarget = new THREE.Vector3(2.2, 0.45, -0.35);
    camera.position.copy(baseCamPos);
    camera.lookAt(lookTarget);

    const disposables = {
      geometries: [],
      materials: [],
    };

    const initialTheme = isDarkRef.current ? 1.0 : 0.0;

    // ── 1. Sculptural 3D Topographic Terrain ──
    const terrainGeo = new THREE.PlaneGeometry(26, 20, 140, 108);
    terrainGeo.rotateX(-Math.PI / 2);
    const terrainMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uTheme: { value: initialTheme },
      },
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrainMesh);
    disposables.geometries.push(terrainGeo);
    disposables.materials.push(terrainMat);

    // ── 2. Glowing Power Transmission Arteries ──
    const tubeUniformMaterials = [];
    ARTERY_PATHS.forEach((indices, pathIdx) => {
      const ctrlPts = [];
      for (let i = 0; i < indices.length - 1; i += 1) {
        const [x0, z0] = BEACON_COORDS[indices[i]];
        const [x1, z1] = BEACON_COORDS[indices[i + 1]];
        const steps = 6;
        for (let s = 0; s < (i === indices.length - 2 ? steps + 1 : steps); s += 1) {
          const t = s / steps;
          const x = x0 + (x1 - x0) * t;
          const z = z0 + (z1 - z0) * t;
          const y = getStaticElevation(x, z) + 0.075;
          ctrlPts.push(new THREE.Vector3(x, y, z));
        }
      }
      const curve = new THREE.CatmullRomCurve3(ctrlPts);
      const tubeGeo = new THREE.TubeGeometry(curve, 48, 0.024, 6, false);
      const tubeMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: TUBE_VERT,
        fragmentShader: TUBE_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uTheme: { value: initialTheme },
          uSpeed: { value: 0.22 + (pathIdx % 3) * 0.07 },
          uPhase: { value: pathIdx * 0.27 },
        },
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tubeMesh);
      tubeUniformMaterials.push(tubeMat);
      disposables.geometries.push(tubeGeo);
      disposables.materials.push(tubeMat);
    });

    // ── 3. Radiant Substation Beacons ──
    const beaconPositions = new Float32Array(BEACON_COORDS.length * 3);
    const beaconSizes = new Float32Array(BEACON_COORDS.length);
    const beaconSeeds = new Float32Array(BEACON_COORDS.length);
    BEACON_COORDS.forEach(([x, z], i) => {
      beaconPositions[i * 3] = x;
      beaconPositions[i * 3 + 1] = getStaticElevation(x, z) + 0.14;
      beaconPositions[i * 3 + 2] = z;
      beaconSizes[i] = i === 3 ? 28 : 20;
      beaconSeeds[i] = (i * 0.19) % 1;
    });
    const beaconGeo = new THREE.BufferGeometry();
    beaconGeo.setAttribute('position', new THREE.BufferAttribute(beaconPositions, 3));
    beaconGeo.setAttribute('aSize', new THREE.BufferAttribute(beaconSizes, 1));
    beaconGeo.setAttribute('aSeed', new THREE.BufferAttribute(beaconSeeds, 1));
    const beaconMat = new THREE.ShaderMaterial({
      vertexShader: POINTS_VERT,
      fragmentShader: POINTS_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTheme: { value: initialTheme },
        uPixelRatio: { value: dpr },
        uIsBeacon: { value: 1.0 },
      },
    });
    scene.add(new THREE.Points(beaconGeo, beaconMat));
    disposables.geometries.push(beaconGeo);
    disposables.materials.push(beaconMat);

    // ── 4. Subtle Drifting Energy Motes ──
    const motes = createMoteCoords(85);
    const motePos = new Float32Array(motes.length * 3);
    const moteSizes = new Float32Array(motes.length);
    const moteSeeds = new Float32Array(motes.length);
    motes.forEach(([x, y, z, size, seed], i) => {
      motePos[i * 3] = x;
      motePos[i * 3 + 1] = y;
      motePos[i * 3 + 2] = z;
      moteSizes[i] = size * 11;
      moteSeeds[i] = seed;
    });
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    moteGeo.setAttribute('aSize', new THREE.BufferAttribute(moteSizes, 1));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));
    const moteMat = new THREE.ShaderMaterial({
      vertexShader: POINTS_VERT,
      fragmentShader: POINTS_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTheme: { value: initialTheme },
        uPixelRatio: { value: dpr },
        uIsBeacon: { value: 0.0 },
      },
    });
    scene.add(new THREE.Points(moteGeo, moteMat));
    disposables.geometries.push(moteGeo);
    disposables.materials.push(moteMat);

    // ── ResizeObserver sized strictly to container ──
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(handleResize)
      : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', handleResize);
    }

    // ── Subtle Pointer Parallax ──
    const pointer = { x: 0, y: 0 };
    const handlePointerMove = (e) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointer.x = (e.clientX / w - 0.5) * 2;
      pointer.y = (e.clientY / h - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // ── Smooth Animation Loop with Tab-Visibility Pause ──
    let lastTime = performance.now();
    let elapsed = 0;
    let themeMix = initialTheme;

    const animate = () => {
      const now = performance.now();
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      elapsed += dt;

      const targetTheme = isDarkRef.current ? 1.0 : 0.0;
      const themeBlend = 1 - Math.exp(-dt * 5.0);
      themeMix += (targetTheme - themeMix) * themeBlend;

      terrainMat.uniforms.uTime.value = elapsed;
      terrainMat.uniforms.uTheme.value = themeMix;

      for (const m of tubeUniformMaterials) {
        m.uniforms.uTime.value = elapsed;
        m.uniforms.uTheme.value = themeMix;
      }

      beaconMat.uniforms.uTime.value = elapsed;
      beaconMat.uniforms.uTheme.value = themeMix;
      moteMat.uniforms.uTime.value = elapsed;
      moteMat.uniforms.uTheme.value = themeMix;

      // Gentle executive parallax drift
      const driftX = Math.sin(elapsed * 0.18) * 0.22;
      const targetCamX = baseCamPos.x + pointer.x * 0.55 + driftX;
      const targetCamY = baseCamPos.y - pointer.y * 0.28;
      const camBlend = 1 - Math.exp(-dt * 3.0);
      camera.position.x += (targetCamX - camera.position.x) * camBlend;
      camera.position.y += (targetCamY - camera.position.y) * camBlend;
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        renderer.setAnimationLoop(null);
      } else {
        lastTime = performance.now();
        renderer.setAnimationLoop(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!document.hidden) {
      renderer.setAnimationLoop(animate);
    } else {
      renderer.render(scene, camera);
    }

    return () => {
      renderer.setAnimationLoop(null);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointermove', handlePointerMove);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', handleResize);
      }
      disposables.geometries.forEach(g => g.dispose());
      disposables.materials.forEach(m => m.dispose());
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
    />
  );
}
