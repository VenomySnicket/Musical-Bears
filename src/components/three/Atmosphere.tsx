import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SkyDomeProps {
  topColor: string;
  midColor: string;
  horizonColor: string;
  radius?: number;
}

/** Smooth painterly gradient sky dome so scenes never sit in a flat black void. */
export const SkyDome = memo(function SkyDome({ topColor, midColor, horizonColor, radius = 160 }: SkyDomeProps) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color(topColor) },
          uMid: { value: new THREE.Color(midColor) },
          uHorizon: { value: new THREE.Color(horizonColor) },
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
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            float t1 = smoothstep(-0.08, 0.28, h);
            float t2 = smoothstep(0.22, 0.85, h);
            vec3 col = mix(uHorizon, uMid, t1);
            col = mix(col, uTop, t2);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [topColor, midColor, horizonColor]
  );

  return (
    <mesh material={mat} scale={[radius, radius, radius]}>
      <sphereGeometry args={[1, 24, 18]} />
    </mesh>
  );
});

/** Animated flowing aurora borealis curtains for Puzzle Tundra. */
export const AuroraCurtains = memo(function AuroraCurtains() {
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
          uColorA: { value: new THREE.Color('#22d3ee') },
          uColorB: { value: new THREE.Color('#a855f7') },
          uColorC: { value: new THREE.Color('#34d399') },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.z += sin(p.x * 0.08 + uTime * 0.7) * 4.5 + cos(p.x * 0.14 - uTime * 0.45) * 2.2;
            p.y += sin(p.x * 0.06 + uTime * 0.5) * 1.6;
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
            float wave = 0.5 + 0.5 * sin(vUv.x * 18.0 + uTime * 1.1 + sin(vUv.x * 7.0 - uTime * 0.6) * 2.0);
            float vertFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float horizFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
            vec3 col = mix(uColorC, uColorA, smoothstep(0.1, 0.65, vUv.y));
            col = mix(col, uColorB, smoothstep(0.45, 0.95, vUv.y) * 0.85);
            float alpha = (0.16 + 0.42 * wave) * vertFade * horizFade;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    []
  );

  useFrame((state) => {
    if (matRef.current) matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group>
      <mesh position={[0, 17, -54]} rotation={[0.12, 0, 0.04]}>
        <planeGeometry args={[128, 24, 48, 4]} />
        <primitive object={mat} ref={matRef} attach="material" />
      </mesh>
      <mesh position={[-10, 22, -60]} rotation={[0.14, 0.1, -0.05]}>
        <planeGeometry args={[110, 18, 36, 4]} />
        <primitive object={mat} attach="material" />
      </mesh>
    </group>
  );
});

/** Ring of dramatic faceted mountain peaks framing the horizon. */
export const MountainRing = memo(function MountainRing({
  radius = 68,
  count = 20,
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
  const peaks = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => {
        const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.08;
        const h = minH + ((Math.sin(i * 3.7) * 0.5 + 0.5) * (maxH - minH));
        const r = Math.max(10, radius * 0.14) + (i % 3) * (radius * 0.05);
        return { x: Math.cos(ang) * radius, z: Math.sin(ang) * radius - 4, h, r, rot: i * 1.1 };
      }),
    [radius, count, minH, maxH]
  );

  return (
    <group>
      {peaks.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.rot, 0]}>
          <mesh position={[0, p.h * 0.5 - 1, 0]}>
            <coneGeometry args={[p.r, p.h, 6]} />
            <meshStandardMaterial color={baseColor} roughness={0.92} flatShading />
          </mesh>
          <mesh position={[0, p.h * 0.785 - 0.88, 0]}>
            <coneGeometry args={[p.r * 0.485, p.h * 0.445, 6]} />
            <meshStandardMaterial color={snowColor} roughness={0.78} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
});
