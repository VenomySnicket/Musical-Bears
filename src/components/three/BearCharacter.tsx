import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BearPalette, BodyArchetype, BodyMaterial } from '../../types';
import { createNebulaTexture, createWatercolorTexture, createWoodTexture } from './ProceduralTextures';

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
  const flagRef = useRef<THREE.Mesh>(null);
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
        tex.anisotropy = 4;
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
  const watercolorTex = useMemo(
    () => createWatercolorTexture(palette.primary, palette.accent),
    [palette.primary, palette.accent]
  );

  // Determine effective body material props
  const bodyMatProps = useMemo(() => {
    const mode = materialMode === 'auto' ? (archetype === 'gummy' ? 'water' : 'fur') : materialMode;
    switch (mode) {
      case 'gold':
        return { color: '#f5b82e', metalness: 0.92, roughness: 0.16, emissive: '#78350f', emissiveIntensity: 0.18 };
      case 'silver':
        return { color: '#e2e8f0', metalness: 0.94, roughness: 0.14, emissive: '#334155', emissiveIntensity: 0.12 };
      case 'gemstone':
        return {
          color: palette.accent,
          metalness: 0.25,
          roughness: 0.08,
          transparent: true,
          opacity: 0.88,
          emissive: palette.glow,
          emissiveIntensity: 0.42,
        };
      case 'nebula':
        return {
          map: nebulaTex,
          color: '#ffffff',
          metalness: 0.3,
          roughness: 0.25,
          emissive: '#6d28d9',
          emissiveIntensity: 0.45,
        };
      case 'watercolor':
        return {
          map: watercolorTex,
          color: '#ffffff',
          metalness: 0.02,
          roughness: 0.88,
        };
      case 'metal':
        return { color: palette.primary, metalness: 0.78, roughness: 0.28 };
      case 'wood':
        return { map: woodTex, color: '#d9a46c', metalness: 0.04, roughness: 0.86 };
      case 'water':
        return {
          color: palette.accent,
          metalness: 0.05,
          roughness: 0.08,
          transparent: true,
          opacity: archetype === 'gummy' ? 0.78 : 0.85,
          emissive: palette.primary,
          emissiveIntensity: 0.16,
        };
      case 'elemental':
        return {
          color: palette.accent,
          metalness: 0.2,
          roughness: 0.35,
          emissive: palette.glow,
          emissiveIntensity: 0.55,
        };
      default:
        return {
          color: archetype === 'koala' ? '#94a3b8' : palette.primary,
          metalness: archetype === 'gummy' ? 0.05 : 0.06,
          roughness: archetype === 'gummy' ? 0.14 : archetype === 'teddy' ? 0.96 : 0.72,
          transparent: archetype === 'gummy',
          opacity: archetype === 'gummy' ? 0.82 : 1,
        };
    }
  }, [materialMode, archetype, palette, nebulaTex, woodTex, watercolorTex]);

  // Square block head with the ENTIRE bear portrait on ALL 4 vertical sides
  const headMaterials = useMemo(() => {
    const sideMat = faceTexture
      ? new THREE.MeshStandardMaterial({
          map: faceTexture,
          roughness: 0.42,
          metalness: 0.04,
          emissive: isAnimated ? new THREE.Color(palette.glow) : new THREE.Color('#000000'),
          emissiveIntensity: isAnimated ? 0.18 : 0,
        })
      : new THREE.MeshStandardMaterial({ color: palette.primary, roughness: 0.55 });
    const capMat = new THREE.MeshStandardMaterial({
      color: palette.primary,
      roughness: 0.65,
      metalness: materialMode === 'gold' || materialMode === 'silver' ? 0.8 : 0.08,
    });
    // BoxGeometry order: +X, -X, +Y (top), -Y (bottom), +Z (front), -Z (back)
    return [sideMat, sideMat, capMat, capMat, sideMat, sideMat];
  }, [faceTexture, palette.primary, palette.glow, isAnimated, materialMode]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const spd = speedRef ? speedRef.current : 0.25;
    const moving = spd > 0.15;
    const swing = moving ? Math.sin(t * 10) * Math.min(0.65, spd * 0.1) : Math.sin(t * 2.2) * 0.06;

    if (leftArmRef.current) leftArmRef.current.rotation.x = swing;
    if (rightArmRef.current) rightArmRef.current.rotation.x = -swing;
    if (leftLegRef.current) leftLegRef.current.rotation.x = useWheelchair ? -1.15 : -swing * 0.9;
    if (rightLegRef.current) rightLegRef.current.rotation.x = useWheelchair ? -1.15 : swing * 0.9;

    if (bodyRef.current) {
      bodyRef.current.position.y =
        (useWheelchair ? 0.72 : 0.0) + (moving ? Math.abs(Math.sin(t * 10)) * 0.09 : Math.sin(t * 2.4) * 0.03);
    }
    if (headRef.current) {
      headRef.current.rotation.z = moving ? Math.sin(t * 5) * 0.045 : Math.sin(t * 1.5) * 0.025;
    }
    if (flagRef.current) {
      flagRef.current.rotation.y = Math.sin(t * 8) * 0.28;
    }
    if (useWheelchair && leftWheelRef.current && rightWheelRef.current) {
      const spin = delta * spd * 1.7;
      leftWheelRef.current.rotation.x += spin;
      rightWheelRef.current.rotation.x += spin;
    }
    if (glowRef.current) {
      const s = 1 + Math.sin(t * 4.5) * 0.08;
      glowRef.current.scale.set(s, s, s);
    }
  });

  const isKoala = archetype === 'koala';
  const isVillain = archetype === 'villain';
  const earScale = isKoala ? 1.65 : 1;
  const torsoW = 0.88 * width;
  const torsoH = 0.95 * height;
  const torsoD = 0.68 * Math.min(1.3, width);
  const headSize = 0.92 * ((width * 0.45 + height * 0.55) * 0.92);

  // Skip 3D hat/glasses/goatee pop-outs on Animated bears per spec
  const showPopouts = !isAnimated;

  return (
    <group>
      {/* Optional Wheelchair Chassis (Battle Bear Flag tactical mode) */}
      {useWheelchair && (
        <group position={[0, 0, 0]}>
          {/* Seat frame */}
          <mesh position={[0, 0.72, -0.05]} castShadow>
            <boxGeometry args={[1.15 * width, 0.14, 0.96]} />
            <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.35} />
          </mesh>
          {/* Backrest */}
          <mesh position={[0, 1.15, -0.48]} castShadow>
            <boxGeometry args={[1.05 * width, 0.78, 0.12]} />
            <meshStandardMaterial color={palette.accent} metalness={0.3} roughness={0.45} />
          </mesh>
          {/* Big Rear Wheels */}
          <group ref={leftWheelRef} position={[-0.68 * width, 0.56, -0.14]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <torusGeometry args={[0.52, 0.065, 10, 24]} />
              <meshStandardMaterial color="#0f172a" roughness={0.85} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.45, 0.45, 0.04, 16]} />
              <meshStandardMaterial color={palette.accent} transparent opacity={0.5} metalness={0.4} roughness={0.3} />
            </mesh>
          </group>
          <group ref={rightWheelRef} position={[0.68 * width, 0.56, -0.14]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <torusGeometry args={[0.52, 0.065, 10, 24]} />
              <meshStandardMaterial color="#0f172a" roughness={0.85} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.45, 0.45, 0.04, 16]} />
              <meshStandardMaterial color={palette.accent} transparent opacity={0.5} metalness={0.4} roughness={0.3} />
            </mesh>
          </group>
          {/* Front Casters */}
          <mesh position={[-0.45 * width, 0.18, 0.45]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.16, 0.16, 0.08, 12]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <mesh position={[0.45 * width, 0.18, 0.45]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.16, 0.16, 0.08, 12]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      )}

      <group ref={bodyRef}>
        {/* Animated Bear Glow Aura */}
        {isAnimated && (
          <mesh ref={glowRef} position={[0, torsoH * 0.9 + headSize * 0.4, 0]}>
            <sphereGeometry args={[Math.max(torsoW, headSize) * 1.12, 18, 18]} />
            <meshBasicMaterial color={palette.glow} transparent opacity={0.18} depthWrite={false} />
          </mesh>
        )}

        {/* Torso */}
        <mesh position={[0, 0.55 + torsoH * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[torsoW, torsoH, torsoD]} />
          <meshStandardMaterial {...bodyMatProps} />
        </mesh>

        {/* Belly Patch */}
        <mesh position={[0, 0.55 + torsoH * 0.45, torsoD * 0.5 + 0.02]}>
          <boxGeometry args={[torsoW * 0.56, torsoH * 0.54, 0.04]} />
          <meshStandardMaterial color={palette.secondary} roughness={0.85} />
        </mesh>

        {/* Stubby Bear Tail */}
        <mesh position={[0, 0.68, -torsoD * 0.5 - 0.12]} castShadow>
          <sphereGeometry args={[0.18, 10, 10]} />
          <meshStandardMaterial color={palette.secondary} roughness={0.8} />
        </mesh>

        {/* Villain Shoulder Spikes */}
        {isVillain && (
          <>
            <mesh position={[-torsoW * 0.6, 0.55 + torsoH * 0.92, 0]} rotation={[0, 0, 0.55]} castShadow>
              <coneGeometry args={[0.18, 0.52, 6]} />
              <meshStandardMaterial color="#0f172a" emissive={palette.accent} emissiveIntensity={0.45} />
            </mesh>
            <mesh position={[torsoW * 0.6, 0.55 + torsoH * 0.92, 0]} rotation={[0, 0, -0.55]} castShadow>
              <coneGeometry args={[0.18, 0.52, 6]} />
              <meshStandardMaterial color="#0f172a" emissive={palette.accent} emissiveIntensity={0.45} />
            </mesh>
          </>
        )}

        {/* Battle Bear Flag Belt & Detachable Flag */}
        {showFlagBelt && (
          <group position={[0, 0.68 + torsoH * 0.16, 0]}>
            <mesh castShadow>
              <boxGeometry args={[torsoW + 0.1, 0.18, torsoD + 0.1]} />
              <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, torsoD * 0.5 + 0.07]}>
              <boxGeometry args={[0.26, 0.18, 0.06]} />
              <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
            </mesh>
            {hasFlag && (
              <mesh ref={flagRef} position={[torsoW * 0.5 + 0.24, -0.05, 0]} rotation={[0, 0, -0.25]} castShadow>
                <boxGeometry args={[0.42, 0.66, 0.04]} />
                <meshStandardMaterial color={flagColor} emissive={flagColor} emissiveIntensity={0.3} side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        )}

        {/* Arms */}
        <group ref={leftArmRef} position={[-torsoW * 0.5 - 0.16, 0.55 + torsoH * 0.82, 0]}>
          <mesh position={[0, -0.28 * height, 0]} castShadow>
            <boxGeometry args={[0.28, 0.62 * height, 0.28]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[torsoW * 0.5 + 0.16, 0.55 + torsoH * 0.82, 0]}>
          <mesh position={[0, -0.28 * height, 0]} castShadow>
            <boxGeometry args={[0.28, 0.62 * height, 0.28]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
        </group>

        {/* Legs */}
        <group ref={leftLegRef} position={[-torsoW * 0.26, 0.58, 0]}>
          <mesh position={[0, -0.28, 0]} castShadow>
            <boxGeometry args={[0.32, 0.56, 0.36]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[torsoW * 0.26, 0.58, 0]}>
          <mesh position={[0, -0.28, 0]} castShadow>
            <boxGeometry args={[0.32, 0.56, 0.36]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
        </group>

        {/* Square Block Head with FULL Bear Portrait on ALL 4 sides */}
        <group ref={headRef} position={[0, 0.55 + torsoH + headSize * 0.5 + 0.04, 0]}>
          <mesh material={headMaterials} castShadow receiveShadow>
            <boxGeometry args={[headSize, headSize, headSize]} />
          </mesh>

          {/* Bear Ears (oversized fluffy ears for Koala joke archetype!) */}
          <mesh
            position={[-headSize * 0.38, headSize * (isKoala ? 0.44 : 0.56), 0]}
            scale={[earScale, earScale, 0.7]}
            castShadow
          >
            <sphereGeometry args={[0.22, 12, 12]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
          <mesh
            position={[headSize * 0.38, headSize * (isKoala ? 0.44 : 0.56), 0]}
            scale={[earScale, earScale, 0.7]}
            castShadow
          >
            <sphereGeometry args={[0.22, 12, 12]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>

          {/* Subtle 3D Pop-Out Traits (skipped on Animated bears) */}
          {showPopouts && hasHat && (
            <group position={[0, headSize * 0.52, 0]}>
              <mesh castShadow>
                <boxGeometry args={[headSize * 0.94, 0.18, headSize * 0.94]} />
                <meshStandardMaterial color={palette.accent} roughness={0.6} />
              </mesh>
              <mesh position={[0, -0.05, headSize * 0.52]} castShadow>
                <boxGeometry args={[headSize * 0.72, 0.06, 0.34]} />
                <meshStandardMaterial color={palette.accent} roughness={0.55} />
              </mesh>
            </group>
          )}

          {showPopouts && hasGlasses && (
            <group position={[0, headSize * 0.08, headSize * 0.52]}>
              <mesh position={[-headSize * 0.2, 0, 0]}>
                <boxGeometry args={[headSize * 0.32, headSize * 0.18, 0.07]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.1} />
              </mesh>
              <mesh position={[headSize * 0.2, 0, 0]}>
                <boxGeometry args={[headSize * 0.32, headSize * 0.18, 0.07]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.1} />
              </mesh>
              <mesh>
                <boxGeometry args={[headSize * 0.14, 0.04, 0.06]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          )}

          {showPopouts && hasGoatee && (
            <mesh position={[0, -headSize * 0.36, headSize * 0.52]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.14, 0.24, 6]} />
              <meshStandardMaterial color={palette.primary} roughness={0.9} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}
