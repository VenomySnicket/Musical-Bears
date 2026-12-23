import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { BearPalette, BodyArchetype, BodyMaterial } from '../../types';
import {
  createHammeredMetalBump,
  createNebulaTexture,
  createWatercolorTexture,
  createWoodTexture,
} from './ProceduralTextures';

interface BearCharacterProps {
  imageUrl: string;
  palette: BearPalette;
  archetype: BodyArchetype;
  materialMode: BodyMaterial;
  width?: number;
  height?: number;
  isAnimated?: boolean;
  isLegacy?: boolean;
  hasHat?: boolean;
  hasGlasses?: boolean;
  hasGoatee?: boolean;
  showFlagBelt?: boolean;
  flagColor?: string;
  hasFlag?: boolean;
  useWheelchair?: boolean;
  speedRef?: React.MutableRefObject<number>;
  name?: string;
}

export function BearCharacter({
  imageUrl,
  palette,
  archetype,
  materialMode,
  width = 1,
  height = 1,
  isAnimated = false,
  hasHat = false,
  hasGlasses = false,
  hasGoatee = false,
  showFlagBelt = false,
  flagColor = '#38bdf8',
  hasFlag = true,
  useWheelchair = false,
  speedRef,
}: BearCharacterProps) {
  const [faceTexture, setFaceTexture] = useState<THREE.Texture | null>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const flagRef = useRef<THREE.Group>(null);
  const leftWheelRef = useRef<THREE.Group>(null);
  const rightWheelRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (!imageUrl) return;
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      imageUrl,
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        setFaceTexture(tex);
      },
      undefined,
      () => {
        if (active) setFaceTexture(null);
      }
    );
    return () => {
      active = false;
    };
  }, [imageUrl]);

  const nebulaTex = useMemo(() => createNebulaTexture(), []);
  const woodTex = useMemo(() => createWoodTexture(), []);
  const metalBump = useMemo(() => createHammeredMetalBump(), []);
  const watercolorTex = useMemo(
    () => createWatercolorTexture(palette.primary, palette.accent),
    [palette.primary, palette.accent]
  );

  // Rich PBR material settings driven by portrait palette & Legacy tier
  const bodyMatProps = useMemo(() => {
    const mode = materialMode === 'auto' ? (archetype === 'gummy' ? 'water' : 'fur') : materialMode;
    switch (mode) {
      case 'gold':
        return {
          color: '#fbbf24',
          metalness: 0.94,
          roughness: 0.18,
          bumpMap: metalBump,
          bumpScale: 0.025,
          emissive: '#92400e',
          emissiveIntensity: 0.16,
        };
      case 'silver':
        return {
          color: '#f1f5f9',
          metalness: 0.96,
          roughness: 0.15,
          bumpMap: metalBump,
          bumpScale: 0.02,
          emissive: '#475569',
          emissiveIntensity: 0.1,
        };
      case 'gemstone':
        return {
          color: palette.accent,
          metalness: 0.32,
          roughness: 0.06,
          transparent: true,
          opacity: 0.9,
          emissive: palette.glow,
          emissiveIntensity: 0.48,
        };
      case 'nebula':
        return {
          map: nebulaTex,
          color: '#ffffff',
          metalness: 0.28,
          roughness: 0.22,
          emissive: '#7c3aed',
          emissiveIntensity: 0.52,
        };
      case 'watercolor':
        return {
          map: watercolorTex,
          color: '#ffffff',
          metalness: 0.02,
          roughness: 0.9,
        };
      case 'metal':
        return {
          color: palette.primary,
          metalness: 0.84,
          roughness: 0.24,
          bumpMap: metalBump,
          bumpScale: 0.02,
        };
      case 'wood':
        return {
          map: woodTex,
          color: '#e0a96d',
          metalness: 0.04,
          roughness: 0.84,
        };
      case 'water':
        return {
          color: palette.accent,
          metalness: 0.08,
          roughness: 0.06,
          transparent: true,
          opacity: archetype === 'gummy' ? 0.82 : 0.88,
          emissive: palette.primary,
          emissiveIntensity: 0.2,
        };
      case 'elemental':
        return {
          color: palette.accent,
          metalness: 0.22,
          roughness: 0.3,
          emissive: palette.glow,
          emissiveIntensity: 0.65,
        };
      default:
        return {
          color: archetype === 'koala' ? '#94a3b8' : palette.primary,
          metalness: archetype === 'gummy' ? 0.08 : 0.06,
          roughness: archetype === 'gummy' ? 0.1 : archetype === 'teddy' ? 0.95 : 0.62,
          transparent: archetype === 'gummy',
          opacity: archetype === 'gummy' ? 0.84 : 1,
        };
    }
  }, [materialMode, archetype, palette, nebulaTex, woodTex, watercolorTex, metalBump]);

  // Square block head with the ENTIRE bear portrait on ALL 4 vertical sides
  const headMaterials = useMemo(() => {
    const sideMat = faceTexture
      ? new THREE.MeshStandardMaterial({
          map: faceTexture,
          roughness: 0.36,
          metalness: 0.04,
          emissive: isAnimated ? new THREE.Color(palette.glow) : new THREE.Color('#000000'),
          emissiveIntensity: isAnimated ? 0.24 : 0,
        })
      : new THREE.MeshStandardMaterial({ color: palette.primary, roughness: 0.5 });
    const capMat = new THREE.MeshStandardMaterial({
      color: materialMode === 'gold' ? '#fbbf24' : materialMode === 'silver' ? '#e2e8f0' : palette.primary,
      roughness: materialMode === 'gold' || materialMode === 'silver' ? 0.18 : 0.55,
      metalness: materialMode === 'gold' || materialMode === 'silver' ? 0.92 : 0.12,
    });
    // BoxGeometry order: +X, -X, +Y (top), -Y (bottom), +Z (front), -Z (back)
    return [sideMat, sideMat, capMat, capMat, sideMat, sideMat];
  }, [faceTexture, palette.primary, palette.glow, isAnimated, materialMode]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const spd = speedRef ? speedRef.current : 0.25;
    const moving = spd > 0.15;
    const swing = moving ? Math.sin(t * 10) * Math.min(0.62, spd * 0.095) : Math.sin(t * 2.2) * 0.05;

    if (leftArmRef.current) leftArmRef.current.rotation.x = useWheelchair ? -0.55 + swing * 0.4 : swing;
    if (rightArmRef.current) rightArmRef.current.rotation.x = useWheelchair ? -0.55 - swing * 0.4 : -swing;
    if (leftLegRef.current) leftLegRef.current.rotation.x = useWheelchair ? -1.25 : -swing * 0.85;
    if (rightLegRef.current) rightLegRef.current.rotation.x = useWheelchair ? -1.25 : swing * 0.85;

    if (bodyRef.current) {
      bodyRef.current.position.y =
        (useWheelchair ? 0.72 : 0.0) + (moving ? Math.abs(Math.sin(t * 10)) * (useWheelchair ? 0.03 : 0.085) : Math.sin(t * 2.4) * 0.025);
    }
    if (headRef.current) {
      headRef.current.rotation.z = moving ? Math.sin(t * 5) * 0.045 : Math.sin(t * 1.5) * 0.022;
      headRef.current.rotation.y = moving ? Math.sin(t * 2.5) * 0.04 : 0;
    }
    if (flagRef.current) {
      flagRef.current.rotation.y = Math.sin(t * 8.5) * 0.26;
      flagRef.current.rotation.z = -0.22 + Math.sin(t * 5.2) * 0.06;
    }
    if (useWheelchair && leftWheelRef.current && rightWheelRef.current) {
      const spin = delta * spd * 1.9;
      leftWheelRef.current.rotation.x += spin;
      rightWheelRef.current.rotation.x += spin;
    }
    if (glowRef.current) {
      const s = 1 + Math.sin(t * 4.5) * 0.09;
      glowRef.current.scale.set(s, s, s);
    }
  });

  const isKoala = archetype === 'koala';
  const isVillain = archetype === 'villain';
  const earScale = isKoala ? 1.65 : 1;
  const torsoW = 0.78 * width;
  const torsoH = 1.56 * height;
  const torsoD = 0.62 * Math.min(1.32, width);
  // Head stays bold and unmistakable so the full 4-sided bear artwork is clearly readable
  const headSize = 2.34 * ((width * 0.44 + height * 0.56) * 0.96);
  const earRadius = Math.max(0.24, headSize * 0.16);
  const trimColor = materialMode === 'gold' ? '#fde047' : materialMode === 'silver' ? '#e2e8f0' : palette.accent;

  // Skip 3D hat/glasses/goatee pop-outs on Animated bears per spec
  const showPopouts = !isAnimated;

  const renderWheel = (side: -1 | 1, ref: React.RefObject<THREE.Group>) => (
    <group position={[side * (0.72 * width), 0.56, -0.1]} rotation={[0, 0, side * -0.07]}>
      <group ref={ref}>
        {/* Outer rubber tire */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <torusGeometry args={[0.52, 0.062, 14, 32]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
        {/* Push rim */}
        <mesh position={[side * 0.065, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.42, 0.022, 10, 28]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Colored translucent wheel disc */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.44, 0.44, 0.028, 24]} />
          <meshStandardMaterial color={palette.accent} transparent opacity={0.42} metalness={0.45} roughness={0.25} />
        </mesh>
        {/* Radial spokes */}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[i * (Math.PI / 4), 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.92, 6]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
        {/* Hub cap */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.09, 0.09, 0.14, 16]} />
          <meshStandardMaterial color={trimColor} metalness={0.88} roughness={0.2} emissive={palette.accent} emissiveIntensity={0.2} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group>
      {/* Premium Stylized 3D Wheelchair (Battle Bear Flag tactical mode) */}
      {useWheelchair && (
        <group>
          {/* Contoured padded seat */}
          <RoundedBox args={[1.18 * width, 0.16, 0.96]} radius={0.05} position={[0, 0.72, -0.02]} castShadow receiveShadow>
            <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.35} />
          </RoundedBox>
          {/* Side frame rails */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.56 * width, 0.66, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.04, 0.98, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.2} />
              </mesh>
              {/* Armrest */}
              <RoundedBox args={[0.1, 0.08, 0.72]} radius={0.03} position={[side * 0.58 * width, 1.06, -0.06]} castShadow>
                <meshStandardMaterial color="#0f172a" roughness={0.5} />
              </RoundedBox>
              <mesh position={[side * 0.58 * width, 0.88, 0.2]}>
                <cylinderGeometry args={[0.028, 0.028, 0.36, 8]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
              </mesh>
              {/* Front caster wheel + fork */}
              <mesh position={[side * 0.44 * width, 0.36, 0.46]} rotation={[0.25, 0, 0]}>
                <cylinderGeometry args={[0.026, 0.026, 0.38, 8]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
              <mesh position={[side * 0.44 * width, 0.17, 0.5]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.17, 0.17, 0.09, 18]} />
                <meshStandardMaterial color="#0f172a" roughness={0.75} />
              </mesh>
            </group>
          ))}
          {/* Sculpted Footplate */}
          <RoundedBox args={[0.88 * width, 0.055, 0.34]} radius={0.02} position={[0, 0.26, 0.54]} castShadow>
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </RoundedBox>
          {/* Backrest with team accent stripe */}
          <RoundedBox args={[1.08 * width, 1.12, 0.12]} radius={0.05} position={[0, 1.32, -0.46]} castShadow>
            <meshStandardMaterial color={palette.accent} roughness={0.42} metalness={0.25} />
          </RoundedBox>
          <RoundedBox args={[0.92 * width, 0.16, 0.14]} radius={0.02} position={[0, 1.62, -0.46]}>
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </RoundedBox>
          {renderWheel(-1, leftWheelRef)}
          {renderWheel(1, rightWheelRef)}
        </group>
      )}

      <group ref={bodyRef}>
        {/* Animated Bear Glow Aura */}
        {isAnimated && (
          <mesh ref={glowRef} position={[0, torsoH * 0.9 + headSize * 0.42, 0]}>
            <sphereGeometry args={[Math.max(torsoW, headSize) * 1.16, 24, 24]} />
            <meshBasicMaterial color={palette.glow} transparent opacity={0.2} depthWrite={false} />
          </mesh>
        )}

        {/* Rounded Sculpted Bear Torso */}
        <RoundedBox args={[torsoW, torsoH, torsoD]} radius={0.2} smoothness={4} position={[0, 0.56 + torsoH * 0.5, 0]} castShadow receiveShadow>
          <meshStandardMaterial {...bodyMatProps} />
        </RoundedBox>

        {/* Rounded Belly Patch */}
        <RoundedBox
          args={[torsoW * 0.56, torsoH * 0.56, 0.08]}
          radius={0.04}
          smoothness={3}
          position={[0, 0.56 + torsoH * 0.46, torsoD * 0.5 - 0.01]}
        >
          <meshStandardMaterial color={palette.secondary} roughness={0.82} />
        </RoundedBox>

        {/* Collar Scarf / Neck Trim */}
        <mesh position={[0, 0.56 + torsoH + 0.01, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[Math.min(torsoW, torsoD) * 0.46, 0.085, 10, 24]} />
          <meshStandardMaterial color={trimColor} roughness={0.48} metalness={0.25} />
        </mesh>

        {/* Stubby Fluffy Tail */}
        <mesh position={[0, 0.7, -torsoD * 0.5 - 0.09]} castShadow>
          <sphereGeometry args={[0.21, 14, 14]} />
          <meshStandardMaterial color={palette.secondary} roughness={0.82} />
        </mesh>

        {/* Anime Villain Shoulder Armor Spikes */}
        {isVillain && (
          <>
            <mesh position={[-torsoW * 0.58, 0.56 + torsoH * 0.9, 0]} rotation={[0, 0, 0.62]} castShadow>
              <coneGeometry args={[0.22, 0.62, 6]} />
              <meshStandardMaterial color="#0f172a" emissive={palette.accent} emissiveIntensity={0.65} metalness={0.75} roughness={0.2} />
            </mesh>
            <mesh position={[torsoW * 0.58, 0.56 + torsoH * 0.9, 0]} rotation={[0, 0, -0.62]} castShadow>
              <coneGeometry args={[0.22, 0.62, 6]} />
              <meshStandardMaterial color="#0f172a" emissive={palette.accent} emissiveIntensity={0.65} metalness={0.75} roughness={0.2} />
            </mesh>
          </>
        )}

        {/* Premium Battle Bear Flag Belt & Waving Banner */}
        {showFlagBelt && (
          <group position={[0, 0.7 + torsoH * 0.16, 0]}>
            <RoundedBox args={[torsoW + 0.12, 0.2, torsoD + 0.12]} radius={0.05} castShadow>
              <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.35} />
            </RoundedBox>
            {/* Gold Championship Buckle */}
            <RoundedBox args={[0.3, 0.22, 0.08]} radius={0.03} position={[0, 0, torsoD * 0.5 + 0.07]}>
              <meshStandardMaterial color="#facc15" metalness={0.92} roughness={0.16} emissive="#a16207" emissiveIntensity={0.25} />
            </RoundedBox>
            {hasFlag && (
              <group ref={flagRef} position={[torsoW * 0.5 + 0.08, 0, 0]}>
                <mesh position={[0.26, -0.06, 0]} rotation={[0, 0, -0.22]} castShadow>
                  <boxGeometry args={[0.48, 0.74, 0.045]} />
                  <meshStandardMaterial color={flagColor} emissive={flagColor} emissiveIntensity={0.42} roughness={0.4} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[0.34, -0.44, 0]} rotation={[0, 0, -0.22]}>
                  <boxGeometry args={[0.5, 0.07, 0.05]} />
                  <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
                </mesh>
              </group>
            )}
          </group>
        )}

        {/* Rounded Sculpted Arms + Paws */}
        <group ref={leftArmRef} position={[-torsoW * 0.5 - 0.16, 0.56 + torsoH * 0.84, 0]}>
          <RoundedBox args={[0.3, 0.92 * height, 0.3]} radius={0.12} smoothness={3} position={[0, -0.42 * height, 0]} castShadow>
            <meshStandardMaterial {...bodyMatProps} />
          </RoundedBox>
          <mesh position={[0, -0.86 * height, 0.03]} castShadow>
            <sphereGeometry args={[0.145, 12, 12]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.78} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[torsoW * 0.5 + 0.16, 0.56 + torsoH * 0.84, 0]}>
          <RoundedBox args={[0.3, 0.92 * height, 0.3]} radius={0.12} smoothness={3} position={[0, -0.42 * height, 0]} castShadow>
            <meshStandardMaterial {...bodyMatProps} />
          </RoundedBox>
          <mesh position={[0, -0.86 * height, 0.03]} castShadow>
            <sphereGeometry args={[0.145, 12, 12]} />
            <meshStandardMaterial color={palette.secondary} roughness={0.78} />
          </mesh>
        </group>

        {/* Rounded Sculpted Legs + Foot Pads */}
        <group ref={leftLegRef} position={[-torsoW * 0.25, 0.58, 0]}>
          <RoundedBox args={[0.34, 0.58, 0.38]} radius={0.12} smoothness={3} position={[0, -0.28, 0]} castShadow>
            <meshStandardMaterial {...bodyMatProps} />
          </RoundedBox>
        </group>
        <group ref={rightLegRef} position={[torsoW * 0.25, 0.58, 0]}>
          <RoundedBox args={[0.34, 0.58, 0.38]} radius={0.12} smoothness={3} position={[0, -0.28, 0]} castShadow>
            <meshStandardMaterial {...bodyMatProps} />
          </RoundedBox>
        </group>

        {/* Framed Square Block Head with FULL Bear Portrait on ALL 4 sides */}
        <group ref={headRef} position={[0, 0.56 + torsoH + headSize * 0.5 + 0.08, 0]}>
          <mesh material={headMaterials} castShadow receiveShadow>
            <boxGeometry args={[headSize, headSize, headSize]} />
          </mesh>

          {/* Subtle Artistic Corner Frame Trim */}
          <RoundedBox args={[headSize + 0.08, 0.09, headSize + 0.08]} radius={0.03} position={[0, headSize * 0.5, 0]}>
            <meshStandardMaterial color={trimColor} metalness={0.55} roughness={0.3} />
          </RoundedBox>
          <RoundedBox args={[headSize + 0.08, 0.08, headSize + 0.08]} radius={0.03} position={[0, -headSize * 0.5, 0]}>
            <meshStandardMaterial color={trimColor} metalness={0.55} roughness={0.3} />
          </RoundedBox>

          {/* Sculpted Bear Ears + Inner Pads (extra fluffy on Koala joke archetype!) */}
          {[-1, 1].map((side) => (
            <group
              key={side}
              position={[side * headSize * (isKoala ? 0.54 : 0.36), headSize * (isKoala ? 0.38 : 0.56), 0]}
              scale={[isKoala ? 1.35 : 1, isKoala ? 1.35 : 1, 0.62]}
            >
              <mesh castShadow>
                <sphereGeometry args={[earRadius, 16, 16]} />
                <meshStandardMaterial {...bodyMatProps} />
              </mesh>
              <mesh position={[0, 0, earRadius * 0.52]}>
                <sphereGeometry args={[earRadius * 0.52, 12, 12]} />
                <meshStandardMaterial color={palette.secondary} roughness={0.85} />
              </mesh>
            </group>
          ))}

          {/* 3D Pop-Out Traits (skipped on Animated bears) */}
          {showPopouts && hasHat && (
            <group position={[0, headSize * 0.54, 0]}>
              <RoundedBox args={[headSize * 0.96, 0.22, headSize * 0.96]} radius={0.06} castShadow>
                <meshStandardMaterial color={palette.accent} roughness={0.45} />
              </RoundedBox>
              <RoundedBox args={[headSize * 0.76, 0.065, 0.4]} radius={0.025} position={[0, -0.06, headSize * 0.54]} castShadow>
                <meshStandardMaterial color={palette.accent} roughness={0.42} />
              </RoundedBox>
            </group>
          )}

          {showPopouts && hasGlasses && (
            <group position={[0, headSize * 0.08, headSize * 0.52]}>
              <RoundedBox args={[headSize * 0.34, headSize * 0.2, 0.08]} radius={0.03} position={[-headSize * 0.21, 0, 0]}>
                <meshStandardMaterial color="#0f172a" metalness={0.92} roughness={0.08} />
              </RoundedBox>
              <RoundedBox args={[headSize * 0.34, headSize * 0.2, 0.08]} radius={0.03} position={[headSize * 0.21, 0, 0]}>
                <meshStandardMaterial color="#0f172a" metalness={0.92} roughness={0.08} />
              </RoundedBox>
              <mesh>
                <boxGeometry args={[headSize * 0.14, 0.04, 0.06]} />
                <meshStandardMaterial color="#facc15" metalness={0.92} roughness={0.18} />
              </mesh>
            </group>
          )}

          {showPopouts && hasGoatee && (
            <mesh position={[0, -headSize * 0.36, headSize * 0.52]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.15, 0.28, 8]} />
              <meshStandardMaterial color={palette.primary} roughness={0.85} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}
