import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Shared mutable camera control state so HUD buttons (e.g. touch/mobile Free-Cam toggle)
 * can activate free-drag orbit alongside holding the keyboard `Y` key, with zero React re-renders per frame.
 */
export const cameraOrbitInput = {
  touchFreeCamEnabled: false,
  yKeyHeld: false,
  resetRequested: false,
};

export interface CameraOrbitState {
  /** Horizontal orbit offset in radians (0 = default behind south looking north). */
  yaw: number;
  /** Vertical elevation angle in radians (0.18 = low dramatic angle, 1.38 = near top-down). */
  pitch: number;
  /** Distance multiplier (mouse wheel / pinch zoom, default 1.0). */
  zoom: number;
}

export interface CameraOrbitOptions {
  initialYaw?: number;
  initialPitch?: number;
  minPitch?: number;
  maxPitch?: number;
  minZoom?: number;
  maxZoom?: number;
  keyRotateSpeed?: number;
}

/**
 * Universal 3D camera controller:
 * - `Q` rotates camera yaw left (CCW) around the player.
 * - `R` rotates camera yaw right (CW) around the player.
 * - Hold `Y` + mouse drag or finger drag (or touch Free-Cam toggle) freely orbits yaw & pitch.
 * - Mouse wheel adjusts zoom smoothly.
 */
export function useCameraOrbit({
  initialYaw = 0,
  initialPitch = 0.48,
  minPitch = 0.16,
  maxPitch = 1.38,
  minZoom = 0.55,
  maxZoom = 1.85,
  keyRotateSpeed = 1.85,
}: CameraOrbitOptions = {}) {
  const orbitRef = useRef<CameraOrbitState>({
    yaw: initialYaw,
    pitch: initialPitch,
    zoom: 1.0,
  });

  const draggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);

  useEffect(() => {
    const isTypingTarget = () => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget()) return;
      if (e.code === 'KeyY') {
        cameraOrbitInput.yKeyHeld = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyY') {
        cameraOrbitInput.yKeyHeld = false;
        draggingRef.current = false;
        activePointerIdRef.current = null;
      }
    };

    const onBlur = () => {
      cameraOrbitInput.yKeyHeld = false;
      draggingRef.current = false;
      activePointerIdRef.current = null;
    };

    const canFreeDrag = () => cameraOrbitInput.yKeyHeld || cameraOrbitInput.touchFreeCamEnabled;

    const onPointerDown = (e: PointerEvent) => {
      // Only start free camera drag when Y is held or touch Free Cam is toggled on
      if (!canFreeDrag()) return;
      // Ignore clicks on UI buttons/modals
      const target = e.target as HTMLElement | null;
      if (target && target.tagName !== 'CANVAS') return;
      draggingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!canFreeDrag()) {
        draggingRef.current = false;
        activePointerIdRef.current = null;
        return;
      }
      // Support both Y + drag (pointer down) AND Y + mouse move when primary button held or pointer dragging
      if (!draggingRef.current) {
        if (e.pointerType === 'mouse' && (e.buttons & 1) === 1) {
          draggingRef.current = true;
          activePointerIdRef.current = e.pointerId;
          lastXRef.current = e.clientX;
          lastYRef.current = e.clientY;
        }
        return;
      }
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;

      const dx = e.clientX - lastXRef.current;
      const dy = e.clientY - lastYRef.current;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;

      const sensitivity = e.pointerType === 'touch' ? 0.0085 : 0.0065;
      orbitRef.current.yaw -= dx * sensitivity;
      orbitRef.current.pitch = THREE.MathUtils.clamp(
        orbitRef.current.pitch + dy * sensitivity,
        minPitch,
        maxPitch
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activePointerIdRef.current === e.pointerId) {
        draggingRef.current = false;
        activePointerIdRef.current = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName !== 'CANVAS') return;
      orbitRef.current.zoom = THREE.MathUtils.clamp(
        orbitRef.current.zoom + e.deltaY * 0.0007,
        minZoom,
        maxZoom
      );
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [minPitch, maxPitch, minZoom, maxZoom]);

  /** Step keyboard Q/R yaw rotation & optional camera reset inside useFrame. */
  const stepOrbit = (dt: number, keys: Record<string, boolean>) => {
    if (cameraOrbitInput.resetRequested) {
      orbitRef.current.yaw = initialYaw;
      orbitRef.current.pitch = initialPitch;
      orbitRef.current.zoom = 1.0;
      cameraOrbitInput.resetRequested = false;
    }
    if (keys['KeyQ']) {
      orbitRef.current.yaw -= keyRotateSpeed * dt;
    }
    if (keys['KeyR']) {
      orbitRef.current.yaw += keyRotateSpeed * dt;
    }
    return orbitRef.current;
  };

  /** Compute spherical camera position around a target point into `out`. */
  const computeCameraPos = (
    targetX: number,
    targetY: number,
    targetZ: number,
    baseDistance: number,
    out: THREE.Vector3,
    pitchOverride?: number
  ) => {
    const o = orbitRef.current;
    const dist = baseDistance * o.zoom;
    const pitch = pitchOverride !== undefined ? pitchOverride : o.pitch;
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;
    out.set(
      targetX + Math.sin(o.yaw) * horiz,
      targetY + vert,
      targetZ + Math.cos(o.yaw) * horiz
    );
    return out;
  };

  return { orbitRef, stepOrbit, computeCameraPos };
}
