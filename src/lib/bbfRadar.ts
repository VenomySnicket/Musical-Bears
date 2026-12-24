import type { BbfRole, BbfTeamId } from '../types';

export interface RadarDot {
  x: number;
  z: number;
  teamId: BbfTeamId;
  role: BbfRole;
}

/**
 * Mutable, zero-re-render radar feed written by BattleBearFlagScene's useFrame
 * and read at ~15 FPS by the BBF Mini-Map canvas in App.tsx.
 */
export const bbfRadarState: {
  fieldHalf: number;
  playerX: number;
  playerZ: number;
  bots: RadarDot[];
} = {
  fieldHalf: 110,
  playerX: -82,
  playerZ: 82,
  bots: [],
};
