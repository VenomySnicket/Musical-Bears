import type { BbfRole, BbfTeamId } from '../types';

export interface RadarDot {
  x: number;
  z: number;
  teamId: BbfTeamId;
  role: BbfRole;
  burned?: boolean;
  scaleTier?: number;
}

/**
 * Mutable, zero-re-render radar feed written by BattleBearFlagScene's useFrame
 * and read at ~15 FPS by the BBF Mini-Map canvas in App.tsx.
 */
export const bbfRadarState: {
  fieldHalf: number;
  playerX: number;
  playerZ: number;
  playerTeamId: BbfTeamId;
  playerRole: BbfRole;
  playerYaw: number;
  bots: RadarDot[];
} = {
  fieldHalf: 132,
  playerX: -100,
  playerZ: 100,
  playerTeamId: 0,
  playerRole: 'flag',
  playerYaw: 0,
  bots: [],
};
