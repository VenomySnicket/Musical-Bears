import {
  BBF_TEAMS,
  type BbfObstacle,
  type BbfRole,
  type BbfTeamId,
} from '../types';

/** 17 discrete Battle Bear Flag scale tiers (0..16), starting at midpoint tier 8 (1.00x). */
export const BBF_SCALE_TABLE = [
  0.56, // Tier 0 (Min cap — nimble underdog)
  0.61, // Tier 1
  0.66, // Tier 2
  0.71, // Tier 3
  0.76, // Tier 4
  0.82, // Tier 5
  0.88, // Tier 6
  0.94, // Tier 7
  1.0,  // Tier 8 (Starting neutral scale)
  1.07, // Tier 9
  1.15, // Tier 10
  1.23, // Tier 11
  1.31, // Tier 12
  1.4,  // Tier 13
  1.5,  // Tier 14
  1.61, // Tier 15
  1.72, // Tier 16 (Max cap — towering juggernaut)
] as const;

export const BBF_SCALE_COUNT = BBF_SCALE_TABLE.length; // 17
export const BBF_MIN_SCALE_TIER = 0;
export const BBF_MAX_SCALE_TIER = BBF_SCALE_TABLE.length - 1; // 16
export const BBF_DEFAULT_SCALE_TIER = 8;

export function clampScaleTier(tier: number): number {
  return Math.max(BBF_MIN_SCALE_TIER, Math.min(BBF_MAX_SCALE_TIER, Math.round(tier)));
}

export function getScaleForTier(tier: number): number {
  return BBF_SCALE_TABLE[clampScaleTier(tier)];
}

/** Bigger bears in BBF are slightly heavier (bigger target & liability), while shrunk bears are slightly nimbler. */
export function getScaleAgilityFactor(tier: number): number {
  const t = clampScaleTier(tier) / BBF_MAX_SCALE_TIER; // 0..1
  return 1.06 - t * 0.14; // 1.06x at Tier 1 -> 0.99x at Tier 9 -> 0.92x at Tier 17
}

/** Multi-block bodies brought into Custom BBF are a pure liability: larger vulnerable hurtbox & heavier speed. */
export function getBodyBlockLiability(blockCount: number): {
  hurtboxBonus: number;
  speedMult: number;
} {
  const extra = Math.max(0, blockCount - 1);
  return {
    hurtboxBonus: extra * 0.45,
    speedMult: 1 / (1 + extra * 0.035),
  };
}

/** Only Flag Bears are permitted to jump in Battle Bear Flag. */
export function canRoleJumpInBbf(role: BbfRole): boolean {
  return role === 'flag';
}

export function getTeamAlliance(teamId: BbfTeamId): 'The Paw' | 'The Claw' {
  return teamId <= 1 ? 'The Paw' : 'The Claw';
}

export function areOpponents(teamA: BbfTeamId, teamB: BbfTeamId): boolean {
  return getTeamAlliance(teamA) !== getTeamAlliance(teamB);
}

/**
 * Standard non-Fire-vs-Fire elemental matchup matrix:
 * - Flag cannot tag anyone; any non-Flag can tag Flag.
 * - Fire beats Flora (& Flag). Fire vs Fire uses directional aggressor logic!
 * - Water beats Fire, Wind (& Flag).
 * - Wind beats Fire, Flora (& Flag).
 * - Flora beats Water (& Flag).
 */
export function canBaseRoleReset(attacker: BbfRole, target: BbfRole): boolean {
  if (attacker === 'flag') return false;
  if (target === 'flag') return true;
  if (attacker === 'fire') return target === 'flora';
  if (attacker === 'water') return target === 'fire' || target === 'wind';
  if (attacker === 'wind') return target === 'fire' || target === 'flora';
  if (attacker === 'flora') return target === 'water';
  return false;
}

export const BBF_ROLE_MATCHUP_SUMMARY: Record<
  BbfRole,
  { beats: string; weakTo: string; special: string; canJump: boolean }
> = {
  flag: {
    beats: 'None (Objective Runner)',
    weakTo: 'All Elementals (Burned by Fire)',
    special: 'ONLY role that can Jump! Unite both allied Flags at the Center Gazebo for +250 pts each.',
    canJump: true,
  },
  fire: {
    beats: 'Flora, Flag, & flanked Fire',
    weakTo: 'Water, Wind, head-on Fire',
    special: 'Fire vs Fire: Face-on = Mutual KO; Side/Back hit = Aggressor wins! Burns Flag Bears.',
    canJump: false,
  },
  water: {
    beats: 'Fire, Wind, Flag',
    weakTo: 'Flora',
    special: 'Primary Fire-stopper & Wind counter.',
    canJump: false,
  },
  wind: {
    beats: 'Fire, Flora, Flag',
    weakTo: 'Water',
    special: 'Fastest interceptor on the field.',
    canJump: false,
  },
  flora: {
    beats: 'Water, Flag',
    weakTo: 'Fire, Wind',
    special: 'Flag bodyguard & Water hunter. Flora Sacrifice awards +2 pts when tagged.',
    canJump: false,
  },
};

export interface BbfActor {
  id: string;
  isPlayer: boolean;
  label: string;
  teamId: BbfTeamId;
  role: BbfRole;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  airHeight: number;
  yaw: number;
  scaleTier: number;
  invulnTimer: number;
  burnTimer: number;
  tagCooldown: number;
  tags: number;
  resets: number;
  /** Deterministic personality seed for AI strafing & flank preference. */
  seed: number;
}

export type BbfInteractionOutcome = 'none' | 'a_wins' | 'b_wins' | 'mutual_ko';

const FIRE_FRONT_CONE_COS = 0.5; // ~60° half-angle frontal cone for face-on detection
const FIRE_ATTACK_MIN_COS = 0.32; // Aggressor must actually be facing/striking toward defender

function getFacingVector(actor: Pick<BbfActor, 'vx' | 'vz' | 'yaw'>): [number, number] {
  const speed = Math.hypot(actor.vx, actor.vz);
  if (speed > 1.2) {
    return [actor.vx / speed, actor.vz / speed];
  }
  return [Math.sin(actor.yaw), Math.cos(actor.yaw)];
}

/**
 * Resolves a contact interaction between two Battle Bear Flag bears!
 * Implements the official elemental matrix PLUS the Fire-vs-Fire directional aggressor rule:
 * - Face-on Fire vs Fire => mutual KO (both take each other out & shrink 1 scale tier)
 * - Side/Back Fire vs Fire => the bear hitting from the side/back is the aggressor and wins!
 */
export function resolveBbfInteraction(
  a: Pick<BbfActor, 'teamId' | 'role' | 'x' | 'z' | 'vx' | 'vz' | 'yaw' | 'invulnTimer' | 'burnTimer'>,
  b: Pick<BbfActor, 'teamId' | 'role' | 'x' | 'z' | 'vx' | 'vz' | 'yaw' | 'invulnTimer' | 'burnTimer'>
): BbfInteractionOutcome {
  if (!areOpponents(a.teamId, b.teamId)) return 'none';
  if (a.invulnTimer > 0 || b.invulnTimer > 0) return 'none';
  if (a.burnTimer > 0 || b.burnTimer > 0) return 'none';

  // Special Fire vs Fire directional rule
  if (a.role === 'fire' && b.role === 'fire') {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirABx = dx / dist;
    const dirABz = dz / dist;

    const [fax, faz] = getFacingVector(a);
    const [fbx, fbz] = getFacingVector(b);

    // +1 = charging straight at the opponent; 0 = perpendicular (side); -1 = facing away (back exposed)
    const aFacingB = fax * dirABx + faz * dirABz;
    const bFacingA = fbx * -dirABx + fbz * -dirABz;

    // Both facing into each other -> Face-on Mutual KO!
    if (aFacingB >= FIRE_FRONT_CONE_COS && bFacingA >= FIRE_FRONT_CONE_COS) {
      return 'mutual_ko';
    }

    // One hits the other from the side or back -> Aggressor wins!
    if (aFacingB >= FIRE_ATTACK_MIN_COS && aFacingB > bFacingA + 0.14) {
      return 'a_wins';
    }
    if (bFacingA >= FIRE_ATTACK_MIN_COS && bFacingA > aFacingB + 0.14) {
      return 'b_wins';
    }

    // Equal oblique clash where at least one was facing forward -> mutual KO
    if (aFacingB >= FIRE_ATTACK_MIN_COS || bFacingA >= FIRE_ATTACK_MIN_COS) {
      return 'mutual_ko';
    }
    return 'none';
  }

  const aBeatsB = canBaseRoleReset(a.role, b.role);
  const bBeatsA = canBaseRoleReset(b.role, a.role);
  if (aBeatsB && bBeatsA) return 'mutual_ko';
  if (aBeatsB) return 'a_wins';
  if (bBeatsA) return 'b_wins';
  return 'none';
}

export function getRoleBaseSpeed(role: BbfRole): number {
  switch (role) {
    case 'wind':
      return 23.0;
    case 'flag':
      return 21.2;
    case 'fire':
      return 20.6;
    case 'water':
      return 20.0;
    case 'flora':
      return 19.2;
  }
}

export function getTagPoints(targetRole: BbfRole): number {
  return targetRole === 'flora' ? 2 : 5;
}

export function getTeamSpawnPos(teamId: BbfTeamId, seed = 0): { x: number; z: number } {
  const team = BBF_TEAMS[teamId];
  const inwardX = -Math.sign(team.cornerX);
  const inwardZ = -Math.sign(team.cornerZ);
  const jitterAngle = seed * 2.39996; // Golden angle spread inside Genesis Zone
  const r = 3.5 + (seed % 4) * 2.4;
  return {
    x: team.cornerX + inwardX * 5.5 + Math.cos(jitterAngle) * r,
    z: team.cornerZ + inwardZ * 5.5 + Math.sin(jitterAngle) * r,
  };
}

export interface AiSteerOutput {
  moveX: number;
  moveZ: number;
  wantsDash: boolean;
  wantsJump: boolean;
}

/**
 * Baseline autonomous Battle Bear Flag CPU brain:
 * - Flag Bears: evade threats, JUMP over nearby taggers, and sprint to unite at the Center Union Zone Gazebo (0, 0).
 * - Elemental Bears: hunt enemy Flag Bears & vulnerable matchups, dodge predators, flank enemy Fire Bears from side/back,
 *   escort allied Flag Bears, and control the Gazebo hill. Never jump.
 */
export function computeAiSteer(
  me: BbfActor,
  allActors: BbfActor[],
  fieldHalf: number,
  obstacles: BbfObstacle[],
  ranked: boolean,
  time: number,
  out: AiSteerOutput
): AiSteerOutput {
  out.moveX = 0;
  out.moveZ = 0;
  out.wantsDash = false;
  out.wantsJump = false;

  if (me.burnTimer > 0) return out;

  const myAlliance = getTeamAlliance(me.teamId);
  let steerX = 0;
  let steerZ = 0;

  let nearestPredatorDist = Infinity;
  let predatorFleeX = 0;
  let predatorFleeZ = 0;

  let bestPrey: BbfActor | null = null;
  let bestPreyScore = -Infinity;
  let bestPreyDist = Infinity;

  let myTeamFlag: BbfActor | null = null;
  let allyTeamFlag: BbfActor | null = null;

  for (let i = 0; i < allActors.length; i++) {
    const other = allActors[i];
    if (other.id === me.id) continue;

    if (other.teamId === me.teamId && other.role === 'flag') {
      myTeamFlag = other;
    } else if (!areOpponents(me.teamId, other.teamId) && other.role === 'flag') {
      allyTeamFlag = other;
    }

    const dx = other.x - me.x;
    const dz = other.z - me.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < 0.0001) continue;
    const dist = Math.sqrt(distSq);

    // Gentle teammate spacing so AI bears don't clump on one pixel
    if (!areOpponents(me.teamId, other.teamId)) {
      if (dist < 5.5) {
        const push = (5.5 - dist) / 5.5;
        steerX -= (dx / dist) * push * 0.75;
        steerZ -= (dz / dist) * push * 0.75;
      }
      continue;
    }

    if (other.burnTimer > 0 || other.invulnTimer > 0) continue;

    const isPredator = canBaseRoleReset(other.role, me.role);
    const isPrey = canBaseRoleReset(me.role, other.role) || (me.role === 'fire' && other.role === 'fire');

    if (isPredator && dist < (me.role === 'flag' ? 26 : 16)) {
      const range = me.role === 'flag' ? 26 : 16;
      const weight = (range - dist) / range;
      predatorFleeX -= (dx / dist) * weight * 1.9;
      predatorFleeZ -= (dz / dist) * weight * 1.9;
      if (dist < nearestPredatorDist) nearestPredatorDist = dist;
    }

    if (me.role !== 'flag' && isPrey && dist < 120) {
      const otherDistCenter = Math.hypot(other.x, other.z);
      let score = 120 - dist;
      // Highest priority: stop enemy Flag Bears, especially ones closing in on the Union Zone!
      if (other.role === 'flag') {
        score += 80 + Math.max(0, 65 - otherDistCenter) * 0.9;
      }
      // Fire vs Fire: prefer enemy Fire Bears whose back/side is turned to us!
      if (me.role === 'fire' && other.role === 'fire') {
        const [ofx, ofz] = getFacingVector(other);
        const otherFacingMe = ofx * (-dx / dist) + ofz * (-dz / dist);
        score += otherFacingMe < 0.35 ? 28 : -14;
      }
      if (score > bestPreyScore) {
        bestPreyScore = score;
        bestPrey = other;
        bestPreyDist = dist;
      }
    }
  }

  if (me.role === 'flag') {
    // === FLAG BEAR AI: Probe the flank, dodge/jump over taggers, and rush Gazebo when an opening appears! ===
    const distCenter = Math.hypot(me.x, me.z);
    const allyInUnion = allyTeamFlag ? Math.hypot(allyTeamFlag.x, allyTeamFlag.z) <= 13 : false;

    let enemiesNearGazebo = 0;
    for (let i = 0; i < allActors.length; i++) {
      const o = allActors[i];
      if (areOpponents(me.teamId, o.teamId) && o.role !== 'flag' && o.burnTimer <= 0 && Math.hypot(o.x, o.z) < 28) {
        enemiesNearGazebo++;
      }
    }

    if (nearestPredatorDist < 13.0 && me.airHeight <= 0.08) {
      out.wantsJump = true;
      out.wantsDash = true;
    }

    // If allied Flag is already inside the Gazebo and we're close, commit for the WIN!
    if (allyInUnion && distCenter < 42 && nearestPredatorDist > 8) {
      const toCenterX = distCenter > 0.1 ? -me.x / distCenter : 0;
      const toCenterZ = distCenter > 0.1 ? -me.z / distCenter : 0;
      steerX += toCenterX * 2.1 + predatorFleeX * 0.55;
      steerZ += toCenterZ * 2.1 + predatorFleeZ * 0.55;
      out.wantsDash = true;
    } else if (nearestPredatorDist < 18) {
      // Evasive juke away from incoming taggers
      steerX += predatorFleeX * 1.75;
      steerZ += predatorFleeZ * 1.75;
      const sideSign = me.seed % 2 === 0 ? 1 : -1;
      steerX += -predatorFleeZ * 0.5 * sideSign;
      steerZ += predatorFleeX * 0.5 * sideSign;
      out.wantsDash = true;
    } else if (!allyInUnion && enemiesNearGazebo >= 2 && distCenter > 22 && distCenter < 68) {
      // Hill is heavily guarded: orbit wide along the flank probing for an opening!
      const probeAng = time * 0.55 * (me.seed % 2 === 0 ? 1 : -1) + me.seed * 1.7;
      const targetX = Math.cos(probeAng) * 44;
      const targetZ = Math.sin(probeAng) * 44;
      const dx = targetX - me.x;
      const dz = targetZ - me.z;
      const d = Math.hypot(dx, dz) || 1;
      steerX += (dx / d) * 1.1 + predatorFleeX * 0.8;
      steerZ += (dz / d) * 1.1 + predatorFleeZ * 0.8;
    } else if (distCenter > 7.8) {
      const toCenterX = -me.x / distCenter;
      const toCenterZ = -me.z / distCenter;
      const allyNear = allyTeamFlag ? Math.hypot(allyTeamFlag.x, allyTeamFlag.z) < 42 : false;
      const urgency = allyNear ? 1.45 : 1.0;
      steerX += toCenterX * urgency + predatorFleeX * 0.8;
      steerZ += toCenterZ * urgency + predatorFleeZ * 0.8;
      out.wantsDash = allyNear;
    } else {
      const orbitAng = time * 1.5 + me.seed;
      const targetX = Math.cos(orbitAng) * 4.8;
      const targetZ = Math.sin(orbitAng) * 4.8;
      steerX += (targetX - me.x) * 0.4 + predatorFleeX * 0.85;
      steerZ += (targetZ - me.z) * 0.4 + predatorFleeZ * 0.85;
    }
  } else {
    // === ELEMENTAL BEAR AI: Commit decisively to close prey, flank Fire rivals, dodge closer predators ===
    const shouldFlee = nearestPredatorDist < 10.5 && (!bestPrey || bestPreyDist > nearestPredatorDist + 2.5);
    if (shouldFlee) {
      steerX += predatorFleeX * 1.65;
      steerZ += predatorFleeZ * 1.65;
      out.wantsDash = true;
    } else if (bestPrey) {
      let aimX = bestPrey.x + bestPrey.vx * 0.25;
      let aimZ = bestPrey.z + bestPrey.vz * 0.25;

      // Fire vs Fire tactical flanking: curve behind opponent's facing vector so we hit side/back!
      if (me.role === 'fire' && bestPrey.role === 'fire') {
        const [ofx, ofz] = getFacingVector(bestPrey);
        if (bestPreyDist > 5.0 && bestPreyDist < 26) {
          const flankSide = me.seed % 2 === 0 ? 1 : -1;
          aimX = bestPrey.x - ofx * 4.8 + -ofz * 3.5 * flankSide;
          aimZ = bestPrey.z - ofz * 4.8 + ofx * 3.5 * flankSide;
        }
      }

      const dx = aimX - me.x;
      const dz = aimZ - me.z;
      const d = Math.hypot(dx, dz) || 1;
      // When very close to prey, commit cleanly with minimal predator distraction so tags land crisply!
      const fleeWeight = bestPreyDist < 14 ? 0.18 : 0.45;
      steerX += (dx / d) * 1.75 + predatorFleeX * fleeWeight;
      steerZ += (dz / d) * 1.75 + predatorFleeZ * fleeWeight;
      out.wantsDash = bestPreyDist < 34 || bestPrey.role === 'flag';
    } else if (me.role === 'flora' && myTeamFlag) {
      // Flora escorts and screens around their team's Flag Bear
      const ang = time * 0.9 + me.seed * 1.7;
      const guardX = myTeamFlag.x + Math.cos(ang) * 11;
      const guardZ = myTeamFlag.z + Math.sin(ang) * 11;
      const dx = guardX - me.x;
      const dz = guardZ - me.z;
      const d = Math.hypot(dx, dz) || 1;
      steerX += (dx / d) * 1.1;
      steerZ += (dz / d) * 1.1;
    } else {
      // Patrol midfield / Gazebo hill perimeter to intercept enemy Flag runners
      const patrolAng = time * 0.42 + me.seed * 1.3 + (myAlliance === 'The Paw' ? 0 : Math.PI);
      const patrolR = 24 + (me.seed % 4) * 11;
      const px = Math.cos(patrolAng) * patrolR;
      const pz = Math.sin(patrolAng) * patrolR;
      const dx = px - me.x;
      const dz = pz - me.z;
      const d = Math.hypot(dx, dz) || 1;
      steerX += (dx / d) * 0.95;
      steerZ += (dz / d) * 0.95;
    }
  }

  // Soft avoidance of Custom mode walls/pillars
  if (!ranked && obstacles.length > 0) {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.kind === 'bounce') continue;
      const dx = me.x - obs.x;
      const dz = me.z - obs.z;
      const d = Math.hypot(dx, dz);
      const minClear = obs.kind === 'wall' ? 7.5 : 4.8;
      if (d > 0.01 && d < minClear) {
        const push = (minClear - d) / minClear;
        steerX += (dx / d) * push * 2.2;
        steerZ += (dz / d) * push * 2.2;
      }
    }
  }

  // Smooth boundary repulsion near touchlines
  const margin = fieldHalf - 8;
  if (me.x < -margin) steerX += ((-margin - me.x) / 8) * 2.5;
  if (me.x > margin) steerX -= ((me.x - margin) / 8) * 2.5;
  if (me.z < -margin) steerZ += ((-margin - me.z) / 8) * 2.5;
  if (me.z > margin) steerZ -= ((me.z - margin) / 8) * 2.5;

  const len = Math.hypot(steerX, steerZ);
  if (len > 0.001) {
    out.moveX = steerX / len;
    out.moveZ = steerZ / len;
  }
  return out;
}
