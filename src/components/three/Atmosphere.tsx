import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SkyDomeProps {
  topColor: string;
  midColor: string;
  horizonColor: string;
  sunColor?: string;
  sunDir?: [number, number, number];
  radius?: number;
}

/** Painterly atmospheric sky dome with twilight horizon glow, sun/moon disc & Mie scattering halo. */
export const SkyDome = memo(function SkyDome({
  topColor,
  midColor,
  horizonColor,
  sunColor = '#fde68a',
  sunDir = [0.35, 0.24, -0.9],
  radius = 160,
}: SkyDomeProps) {
  const mat = useMemo(() => {
    const dir = new THREE.Vector3(...sunDir).normalize();
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(topColor) },
        uMid: { value: new THREE.Color(midColor) },
        uHorizon: { value: new THREE.Color(horizonColor) },
        uSunColor: { value: new THREE.Color(sunColor) },
        uSunDir: { value: dir },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 d = normalize(vWorldPos);
          float h = d.y;
          float t1 = smoothstep(-0.08, 0.26, h);
          float t2 = smoothstep(0.20, 0.86, h);
          vec3 col = mix(uHorizon, uMid, t1);
          col = mix(col, uTop, t2);

          // Luminous atmospheric horizon rim band
          float horizonGlow = exp(-abs(h - 0.02) * 14.0) * 0.22;
          col += uHorizon * horizonGlow;

          // Subtle painterly high-altitude cloud wisps
          float wisp = sin(d.x * 7.0 + d.z * 5.0) * cos(d.z * 6.0 - d.x * 4.0);
          float wispMask = smoothstep(0.08, 0.42, h) * smoothstep(0.75, 0.35, h);
          col += mix(uMid, uHorizon, 0.5) * max(0.0, wisp) * wispMask * 0.14;

          // Directional Sun / Moon disc + soft Mie scattering halo
          float sunDot = max(0.0, dot(d, uSunDir));
          float mieHalo = pow(sunDot, 10.0) * 0.38 + pow(sunDot, 48.0) * 0.45;
          float sunDisc = smoothstep(0.9968, 0.9988, sunDot);
          col += uSunColor * (mieHalo + sunDisc * 1.15);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [topColor, midColor, horizonColor, sunColor, sunDir[0], sunDir[1], sunDir[2]]);

  return (
    <mesh material={mat} scale={[radius, radius, radius]}>
      <sphereGeometry args={[1, 28, 20]} />
    </mesh>
  );
});

interface AuroraCurtainsProps {
  colorA?: string;
  colorB?: string;
  colorC?: string;
}

/** Multi-layered animated aurora borealis curtains with vertical shimmer rays & biome tinting. */
export const AuroraCurtains = memo(function AuroraCurtains({
  colorA = '#22d3ee',
  colorB = '#a855f7',
  colorC = '#34d399',
}: AuroraCurtainsProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(colorA) },
          uColorB: { value: new THREE.Color(colorB) },
          uColorC: { value: new THREE.Color(colorC) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.z += sin(p.x * 0.08 + uTime * 0.72) * 5.2 + cos(p.x * 0.14 - uTime * 0.45) * 2.4;
            p.y += sin(p.x * 0.06 + uTime * 0.5) * 1.8;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform vec3 uColorC;
          void main() {
            float wave = 0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 1.05 + sin(vUv.x * 6.5 - uTime * 0.55) * 2.1);
            float rays = 0.55 + 0.45 * sin(vUv.x * 68.0 - uTime * 2.2 + vUv.y * 3.0);
            float vertFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
            float horizFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
            vec3 col = mix(uColorC, uColorA, smoothstep(0.08, 0.62, vUv.y));
            col = mix(col, uColorB, smoothstep(0.42, 0.94, vUv.y) * 0.9);
            float alpha = (0.14 + 0.44 * wave * rays) * vertFade * horizFade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    [colorA, colorB, colorC]
  );

  useFrame((state) => {
    if (matRef.current) matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group>
      <mesh position={[0, 17, -54]} rotation={[0.12, 0, 0.04]}>
        <planeGeometry args={[136, 26, 48, 4]} />
        <primitive object={mat} ref={matRef} attach="material" />
      </mesh>
      <mesh position={[-12, 23, -62]} rotation={[0.14, 0.12, -0.05]}>
        <planeGeometry args={[118, 20, 36, 4]} />
        <primitive object={mat} attach="material" />
      </mesh>
      <mesh position={[16, 20, -48]} rotation={[0.1, -0.15, 0.06]}>
        <planeGeometry args={[92, 16, 32, 4]} />
        <primitive object={mat} attach="material" />
      </mesh>
    </group>
  );
});

/** Builds a single merged, craggy, vertex-colored alpine mountain range ring (1 draw call, zero z-fighting). */
function buildAlpineRingGeometry(
  radius: number,
  segments: number,
  minH: number,
  maxH: number,
  baseColor: string,
  midColor: string,
  snowColor: string,
  seedOffset: number
): THREE.BufferGeometry {
  const cols = segments;
  const rows = 4; // 0 = inner base, 1 = inner mid-slope, 2 = jagged ridge crest, 3 = outer skirt
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(baseColor);
  const cMid = new THREE.Color(midColor);
  const cSnow = new THREE.Color(snowColor);
  const tmp = new THREE.Color();

  const ridgeHalfW = Math.max(12, radius * 0.22);

  for (let i = 0; i <= cols; i++) {
    const u = i / cols;
    const ang = u * Math.PI * 2;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);

    // Multi-harmonic alpine crag height profile
    const n1 = Math.sin(ang * 7 + seedOffset) * 0.5 + 0.5;
    const n2 = Math.sin(ang * 13 - seedOffset * 1.7) * 0.5 + 0.5;
    const n3 = Math.cos(ang * 23 + seedOffset * 0.5) * 0.5 + 0.5;
    const peakFactor = Math.pow(n1 * 0.55 + n2 * 0.3 + n3 * 0.15, 1.35);
    const crestH = minH + peakFactor * (maxH - minH);
    const radialJitter = (n2 - 0.5) * (radius * 0.08);

    const ringSpecs = [
      { r: radius - ridgeHalfW + radialJitter * 0.5, y: -3.5, snowT: 0.0 },
      { r: radius - ridgeHalfW * 0.42 + radialJitter * 0.8, y: crestH * 0.48, snowT: 0.35 + peakFactor * 0.18 },
      { r: radius + radialJitter, y: crestH, snowT: 0.85 + peakFactor * 0.15 },
      { r: radius + ridgeHalfW * 1.15, y: -4.5, snowT: 0.05 },
    ];

    for (let rIdx = 0; rIdx < rows; rIdx++) {
      const spec = ringSpecs[rIdx];
      positions.push(cos * spec.r, spec.y, sin * spec.r - 4);
      if (spec.snowT < 0.45) {
        tmp.copy(cBase).lerp(cMid, spec.snowT / 0.45);
      } else {
        tmp.copy(cMid).lerp(cSnow, (spec.snowT - 0.45) / 0.55);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  for (let i = 0; i < cols; i++) {
    const a = i * rows;
    const b = (i + 1) * rows;
    for (let rIdx = 0; rIdx < rows - 1; rIdx++) {
      const v00 = a + rIdx;
      const v01 = a + rIdx + 1;
      const v10 = b + rIdx;
      const v11 = b + rIdx + 1;
      indices.push(v00, v10, v11, v00, v11, v01);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Dual-layer sculpted alpine mountain range framing the horizon (just 2 draw calls!). */
export const MountainRing = memo(function MountainRing({
  radius = 68,
  count = 24,
  baseColor = '#1e293b',
  snowColor = '#e0f2fe',
  minH = 14,
  maxH = 30,
}: {
  radius?: number;
  count?: number;
  baseColor?: string;
  snowColor?: string;
  minH?: number;
  maxH?: number;
}) {
  const { innerGeo, outerGeo } = useMemo(() => {
    const midCol = new THREE.Color(baseColor).lerp(new THREE.Color(snowColor), 0.34).getStyle();
    const farBase = new THREE.Color(baseColor).lerp(new THREE.Color(snowColor), 0.22).getStyle();
    const segs = Math.max(36, count * 2);
    return {
      innerGeo: buildAlpineRingGeometry(radius, segs, minH, maxH, baseColor, midCol, snowColor, 1.3),
      outerGeo: buildAlpineRingGeometry(
        radius * 1.24,
        segs,
        minH * 1.35,
        maxH * 1.48,
        farBase,
        midCol,
        snowColor,
        4.1
      ),
    };
  }, [radius, count, baseColor, snowColor, minH, maxH]);

  return (
    <group>
      <mesh geometry={innerGeo}>
        <meshStandardMaterial vertexColors roughness={0.88} flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={outerGeo}>
        <meshStandardMaterial vertexColors roughness={0.92} flatShading side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
});

/** Soft drifting translucent high-altitude cloud arcs gently orbiting the upper sky. */
export const CloudRibbons = memo(function CloudRibbons({
  radius = 95,
  altitude = 36,
  color = '#e0f2fe',
  opacity = 0.22,
}: {
  radius?: number;
  altitude?: number;
  color?: string;
  opacity?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const puffs = useMemo(
    () =>
      Array.from({ length: 10 }).map((_, i) => {
        const ang = (i / 10) * Math.PI * 2;
        const r = radius * (0.85 + (i % 3) * 0.14);
        const y = altitude + (i % 4) * (altitude * 0.12);
        const sx = radius * (0.22 + (i % 3) * 0.08);
        const sy = radius * 0.045;
        return { x: Math.cos(ang) * r, y, z: Math.sin(ang) * r, sx, sy, rotY: -ang };
      }),
    [radius, altitude]
  );

  useFrame((_, dt) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += Math.min(dt, 0.05) * 0.012;
    }
  });

  return (
    <group ref={groupRef}>
      {puffs.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]} rotation={[Math.PI / 2, 0, p.rotY]}>
          <circleGeometry args={[1, 14]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
});
