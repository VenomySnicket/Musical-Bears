import {
  BBF_TEAMS,
  type BbfObstacle,
  type BbfRole,
  type BbfTeamId,
} from '../types';

/** 17 discrete Battle Bear Flag scale tiers (0..16), starting at midpoint tier 8 (1.00x). */
export const BBF_SCALE_TABLE = [
  0.56, // Tier 0 (Min cap)
  0.61, // Tier 1
  0.66, // Tier 2
  0.71, // Tier 3
  0.76, // Tier 4
  0.82, // Tier 5
  0.88, // Tier 6
  0.94, // Tier 7
  1.0,  // Tier 8 (Start)
  1.07, // Tier 9
  1.15, // Tier 10
  1.23, // Tier 11
  1.31, // Tier 12
  1.4,  // Tier 13
  1.5,  // Tier 14
  1.61, // Tier 15
  1.72, // Tier 16 (Max cap)
] as const;

export const BBF_SCALE_COUNT = BBF_SCALE_TABLE.length; // 17
export const BBF_MIN_SCALE_TIER = 0;
export const BBF_MAX_SCALE_TIER = BBF_SCALE_TABLE.length - 1; // 16
export const BBF_DEFAULT_SCALE_TIER = 8;

/**
 * Official Battle Bear Flag flow speed (~90% of earlier pacing) with exact role speed ratios:
 * - Flora Bear: 100% base (runs 9s, walks 7s to regrow)
 * - Flag Bear: 92% of base (only role that can jump & dash; 90s burn penalty in Genesis Zone!)
 * - Fire Bear: 110% of Flag Bear (= 101.2% of base; single-direction sprint + 3s cooldown to turn)
 * - Water Bear: 105% of base (ocean wave surges & rolling lateral lurches)
 * - Wind Bear: 111% of base (4s straight Gust, 15s wide zig-zag slide + Cyclone Pivots)
 */
export const BBF_BASE_SPEED = 18.0; // 100% (Flora base) at 90% overall game flow speed
export const BBF_OFFICIAL_BURN_SECONDS = 27.0;
export const BBF_FLAG_START_DELAY_SECONDS = 10.0;
export const BBF_GENESIS_SPAWN_RADIUS = 15.2; // Inside the 16.5-unit visual Genesis Zone ring
export const BBF_FIRE_COOLDOWN_SECONDS = 3.0;
export const BBF_WIND_GUST_SECONDS = 4.0;
export const BBF_WIND_SLIDE_SECONDS = 15.0;
export const BBF_FLORA_RUN_SECONDS = 9.0;
export const BBF_FLORA_REGROW_SECONDS = 7.0;
export const BBF_FLORA_ROOT_SECONDS = 10.0;
export const BBF_FLORA_SACRIFICE_RANGE = 22.0; // 10 yards around Flag Bear
export const BBF_TAGGER_THREAT_RANGE = 11.0; // 5 yards from Flag Bear

/** Clamps a position to remain strictly inside a team's corner Genesis Zone circle. */
export function clampPositionToGenesisZone(
  teamId: BbfTeamId,
  x: number,
  z: number,
  maxRadius = BBF_GENESIS_SPAWN_RADIUS
): { x: number; z: number } {
  const team = BBF_TEAMS[teamId];
  const dx = x - team.cornerX;
  const dz = z - team.cornerZ;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxRadius || dist < 0.0001) {
    return { x, z };
  }
  const scale = maxRadius / dist;
  return {
    x: team.cornerX + dx * scale,
    z: team.cornerZ + dz * scale,
  };
}

export function clampScaleTier(tier: number): number {
  return Math.max(BBF_MIN_SCALE_TIER, Math.min(BBF_MAX_SCALE_TIER, Math.round(tier)));
}

export function getScaleForTier(tier: number): number {
  return BBF_SCALE_TABLE[clampScaleTier(tier)];
}

/** Bigger bears in BBF are heavier & easier to tag; shrunk bears are nimbler. */
export function getScaleAgilityFactor(tier: number): number {
  const t = clampScaleTier(tier) / BBF_MAX_SCALE_TIER;
  return 1.06 - t * 0.14;
}

/** Multi-block bodies brought into Unranked/Custom BBF are a pure hurtbox & speed liability. */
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

/** Only Flag Bears can Jump in Battle Bear Flag. */
export function canRoleJumpInBbf(role: BbfRole): boolean {
  return role === 'flag';
}

/** Only Flag Bears can Dash in Battle Bear Flag; all other bears move strictly by their elemental rule. */
export function canRoleDashInBbf(role: BbfRole): boolean {
  return role === 'flag';
}

export function getRoleBaseSpeed(role: BbfRole): number {
  switch (role) {
    case 'flag':
      return BBF_BASE_SPEED * 0.92 * 0.75; // 25% slower than 92% -> 69% of base
    case 'fire':
      return BBF_BASE_SPEED * 0.92 * 1.1; // 101.2% of base
    case 'water':
      return BBF_BASE_SPEED * 1.05; // 105% of base
    case 'wind':
      return BBF_BASE_SPEED * 1.11; // 111% of base
    case 'flora':
      return BBF_BASE_SPEED * 1.0; // 100% base
  }
}

export function getTeamAlliance(teamId: BbfTeamId): 'The Paw' | 'The Claw' {
  return teamId <= 1 ? 'The Paw' : 'The Claw';
}

export function areOpponents(teamA: BbfTeamId, teamB: BbfTeamId): boolean {
  return getTeamAlliance(teamA) !== getTeamAlliance(teamB);
}

/**
 * Official elemental matchup matrix:
 * - Flag cannot tag anyone; any elemental can tag Flag.
 * - Fire beats Flora (& Flag); Fire vs Fire uses directional aggressor logic.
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
  { beats: string; weakTo: string; movement: string; special: string; canJump: boolean }
> = {
  flag: {
    beats: 'None (Objective Runner)',
    weakTo: 'All Elementals (27s Burn in Spawn from Fire)',
    movement: '69% speed · 10s kickoff exit delay · Free move (roams spawn when burned) · ONLY Jump & Dash',
    special: 'Unite with your allied Flag Bear INSIDE the Center Gazebo for +250 pts each.',
    canJump: true,
  },
  fire: {
    beats: 'Flora, Flag, & flanked Fire',
    weakTo: 'Water, Wind, head-on Fire',
    movement: '110% of Flag speed · Locks straight in 1 direction, 3s cooldown to change direction',
    special: 'Fire vs Fire: Head-on = Mutual KO; Side/Back = Aggressor wins! Burns Flag Bears for 27s.',
    canJump: false,
  },
  water: {
    beats: 'Fire, Wind, Flag',
    weakTo: 'Flora',
    movement: '105% speed · Heavy ocean-wave surges & rolling lateral swells',
    special: 'Neutralizes Fire & Wind bears.',
    canJump: false,
  },
  wind: {
    beats: 'Fire, Flora, Flag',
    weakTo: 'Water',
    movement: '111% speed · Wide zig-zag slides (15s) & straight Gust bursts (4s) w/ Cyclone Pivots',
    special: 'Disruptive high-speed flanker.',
    canJump: false,
  },
  flora: {
    beats: 'Water, Flag',
    weakTo: 'Fire, Wind',
    movement: '100% base speed · Runs 9s, walks 7s to regrow',
    special: 'Auto "Root, root, root!" Sacrifice within 10 yds of Flag (+2 pts, resets tagger, roots 10s).',
    canJump: false,
  },
};

export interface BbfActor {
  id: string;
  isPlayer: boolean;
  label: string;
  bearNum: number;
  bearName: string;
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
  startDelayTimer: number;
  tagCooldown: number;
  tags: number;
  resets: number;
  sacrifices: number;
  seed: number;

  // === Role-Specific Official Movement State ===
  /** Fire Bear: locked sprint unit heading + mandatory 3s cooldown before turning. */
  fireLocked: boolean;
  fireDirX: number;
  fireDirZ: number;
  fireCooldown: number;

  /** Water Bear: ocean-wave phase & swell heading. */
  wavePhase: number;

  /** Wind Bear: 4s straight Gust vs 15s mandatory zig-zag slide + Cyclone Pivot spin. */
  windMode: 'gust' | 'slide';
  windTimer: number;
  windZigPhase: number;
  windPivotSpin: number;

  /** Flora Bear: 9s run / 7s regrow walk cycle + 10s stationary Root Sacrifice timer. */
  floraCycleTimer: number; // 0..16 (<9 = run, >=9 = regrow walk)
  floraRootTimer: number;
}

export function createInitialRoleMovementState(seed: number) {
  return {
    startDelayTimer: 0,
    fireLocked: false,
    fireDirX: 0,
    fireDirZ: 0,
    fireCooldown: 0,
    wavePhase: seed * 1.37,
    windMode: 'slide' as const,
    windTimer: 4 + (seed % 8),
    windZigPhase: seed * 0.9,
    windPivotSpin: 0,
    floraCycleTimer: (seed * 1.7) % (BBF_FLORA_RUN_SECONDS + BBF_FLORA_REGROW_SECONDS),
    floraRootTimer: 0,
  };
}

/**
 * Applies each bear role's STRICT official Battle Bear Flag movement physics!
 * Returns a short status label for the player HUD (e.g. "LOCKED", "COOLDOWN 2.1s", "GUST 3.2s", "ROOTED 8.4s").
 */
export function applyRoleMovementPhysics(
  actor: BbfActor,
  inputX: number,
  inputZ: number,
  wantsDash: boolean,
  agilityMult: number,
  fieldHalf: number,
  dt: number
): string {
  // Rooted Flora Bear stationary for 10 seconds after automatic Sacrifice!
  if (actor.floraRootTimer > 0) {
    actor.floraRootTimer = Math.max(0, actor.floraRootTimer - dt);
    actor.vx = 0;
    actor.vz = 0;
    return `ROOTED ${actor.floraRootTimer.toFixed(1)}s`;
  }

  // Non-flag bears cannot move if ever burned/held; Flag Bears CAN move around freely inside their Genesis Zone!
  if (actor.role !== 'flag' && (actor.burnTimer > 0 || actor.startDelayTimer > 0)) {
    actor.vx = 0;
    actor.vz = 0;
    return actor.burnTimer > 0
      ? `BURNED ${Math.ceil(actor.burnTimer)}s`
      : `HOLD ${Math.ceil(actor.startDelayTimer)}s`;
  }

  const inputLen = Math.hypot(inputX, inputZ);
  const inDirX = inputLen > 0.05 ? inputX / inputLen : 0;
  const inDirZ = inputLen > 0.05 ? inputZ / inputLen : 0;
  const baseSpeed = getRoleBaseSpeed(actor.role) * agilityMult;

  if (actor.role === 'flag') {
    // Flag Bear: 69% speed, free omni-directional movement, ONLY role allowed to Dash!
    // When burned (27s) or during 10s kickoff hold, can still move around freely inside their Genesis Zone spawn!
    const inSpawnHold = actor.burnTimer > 0 || actor.startDelayTimer > 0;
    const dashMult = !inSpawnHold && wantsDash && canRoleDashInBbf('flag') ? 1.32 : 1.0;
    const spd = baseSpeed * dashMult;
    if (inputLen > 0.05) {
      actor.vx += (inDirX * spd - actor.vx) * Math.min(1, dt * 11);
      actor.vz += (inDirZ * spd - actor.vz) * Math.min(1, dt * 11);
      actor.yaw = Math.atan2(actor.vx, actor.vz);
    } else {
      actor.vx += (0 - actor.vx) * Math.min(1, dt * 9);
      actor.vz += (0 - actor.vz) * Math.min(1, dt * 9);
    }
    if (actor.burnTimer > 0) return `BURNED ${Math.ceil(actor.burnTimer)}s · SPAWN ROAM`;
    if (actor.startDelayTimer > 0) return `FLAG RELEASE ${Math.ceil(actor.startDelayTimer)}s · SPAWN ROAM`;
    return wantsDash && inputLen > 0.05 ? 'FLAG DASH' : 'FREE MOVE';
  }

  if (actor.role === 'fire') {
    // Fire Bear: 110% of Flag speed; once moving, LOCKED in one straight direction.
    // Must rest/pause for 3.0s cooldown before changing direction!
    if (actor.fireCooldown > 0) {
      actor.fireCooldown = Math.max(0, actor.fireCooldown - dt);
      actor.vx += (0 - actor.vx) * Math.min(1, dt * 14);
      actor.vz += (0 - actor.vz) * Math.min(1, dt * 14);
      actor.fireLocked = false;
      return `COOLDOWN ${actor.fireCooldown.toFixed(1)}s`;
    }

    if (!actor.fireLocked) {
      if (inputLen > 0.05) {
        actor.fireLocked = true;
        actor.fireDirX = inDirX;
        actor.fireDirZ = inDirZ;
      } else {
        actor.vx += (0 - actor.vx) * Math.min(1, dt * 12);
        actor.vz += (0 - actor.vz) * Math.min(1, dt * 12);
        return 'READY TO SPRINT';
      }
    }

    // Check if player/AI stopped pressing or attempted a sharp direction change (> 55 deg) OR hit sideline wall
    const hitWall =
      (actor.x <= -fieldHalf + 4 && actor.fireDirX < -0.2) ||
      (actor.x >= fieldHalf - 4 && actor.fireDirX > 0.2) ||
      (actor.z <= -fieldHalf + 4 && actor.fireDirZ < -0.2) ||
      (actor.z >= fieldHalf - 4 && actor.fireDirZ > 0.2);

    const alignDot = inputLen > 0.05 ? inDirX * actor.fireDirX + inDirZ * actor.fireDirZ : 0;
    if (hitWall || inputLen <= 0.05 || alignDot < 0.56) {
      actor.fireLocked = false;
      actor.fireCooldown = BBF_FIRE_COOLDOWN_SECONDS;
      actor.vx *= 0.2;
      actor.vz *= 0.2;
      return `COOLDOWN ${actor.fireCooldown.toFixed(1)}s`;
    }

    // Locked straight-line fire sprint!
    actor.vx += (actor.fireDirX * baseSpeed - actor.vx) * Math.min(1, dt * 12);
    actor.vz += (actor.fireDirZ * baseSpeed - actor.vz) * Math.min(1, dt * 12);
    actor.yaw = Math.atan2(actor.fireDirX, actor.fireDirZ);
    return 'FIRE SPRINT LOCKED';
  }

  if (actor.role === 'water') {
    // Water Bear: 105% speed — carried on big surging ocean waves & hard-to-aim rolling lurches!
    actor.wavePhase += dt * 3.1;
    const swell = Math.sin(actor.wavePhase); // -1..+1
    const surgeFactor = 0.56 + 0.88 * Math.pow(0.5 + 0.5 * swell, 1.35); // Big forward wave crests!
    const lateralSwell = Math.cos(actor.wavePhase * 0.72) * 0.58; // Big rolling lateral ocean drift!

    if (inputLen > 0.05) {
      const perpX = -inDirZ;
      const perpZ = inDirX;
      const targetVx = (inDirX * surgeFactor + perpX * lateralSwell) * baseSpeed;
      const targetVz = (inDirZ * surgeFactor + perpZ * lateralSwell) * baseSpeed;
      // Heavy wave momentum (low steering responsiveness = big ocean lurches!)
      actor.vx += (targetVx - actor.vx) * Math.min(1, dt * 2.9);
      actor.vz += (targetVz - actor.vz) * Math.min(1, dt * 2.9);
    } else {
      // Drifts gently on residual ocean momentum
      actor.vx += (0 - actor.vx) * Math.min(1, dt * 2.0);
      actor.vz += (0 - actor.vz) * Math.min(1, dt * 2.0);
    }
    if (Math.hypot(actor.vx, actor.vz) > 0.6) {
      actor.yaw = Math.atan2(actor.vx, actor.vz);
    }
    return swell > 0.25 ? 'WAVE SURGE' : 'WAVE TROUGH';
  }

  if (actor.role === 'wind') {
    // Wind Bear: 111% speed — 4s straight Gust burst, then 15s mandatory BIG zig-zag slide + Cyclone Pivots!
    actor.windTimer -= dt;
    if (actor.windPivotSpin > 0) actor.windPivotSpin = Math.max(0, actor.windPivotSpin - dt);

    if (actor.windTimer <= 0) {
      if (actor.windMode === 'slide') {
        actor.windMode = 'gust';
        actor.windTimer = BBF_WIND_GUST_SECONDS;
        actor.windPivotSpin = 0.55; // Theatrical Cyclone Pivot on Gust kickoff!
      } else {
        actor.windMode = 'slide';
        actor.windTimer = BBF_WIND_SLIDE_SECONDS;
        actor.windPivotSpin = 0.55;
      }
    }

    if (inputLen > 0.05) {
      if (actor.windMode === 'gust') {
        // 4-second straight-line Gust!
        actor.vx += (inDirX * baseSpeed * 1.06 - actor.vx) * Math.min(1, dt * 11);
        actor.vz += (inDirZ * baseSpeed * 1.06 - actor.vz) * Math.min(1, dt * 11);
      } else {
        // Significant side-to-side zig-zag slide!
        const prevSign = Math.sign(Math.sin(actor.windZigPhase));
        actor.windZigPhase += dt * 4.4;
        const curSign = Math.sign(Math.sin(actor.windZigPhase));
        if (prevSign !== 0 && curSign !== 0 && prevSign !== curSign) {
          actor.windPivotSpin = 0.42; // Cyclone Pivot on each zig→zag reversal!
        }
        // Wide ~52° side-to-side deflection!
        const zigAngle = (curSign >= 0 ? 1 : -1) * 0.92;
        const cosA = Math.cos(zigAngle);
        const sinA = Math.sin(zigAngle);
        const zx = inDirX * cosA - inDirZ * sinA;
        const zz = inDirX * sinA + inDirZ * cosA;
        actor.vx += (zx * baseSpeed - actor.vx) * Math.min(1, dt * 10);
        actor.vz += (zz * baseSpeed - actor.vz) * Math.min(1, dt * 10);
      }
      actor.yaw = Math.atan2(actor.vx, actor.vz);
    } else {
      actor.vx += (0 - actor.vx) * Math.min(1, dt * 10);
      actor.vz += (0 - actor.vz) * Math.min(1, dt * 10);
    }
    return actor.windMode === 'gust'
      ? `GUST ${actor.windTimer.toFixed(1)}s`
      : `ZIG-ZAG ${Math.ceil(actor.windTimer)}s`;
  }

  // Flora Bear: 100% base speed — runs 9 seconds, then walks (48% speed) for 7 seconds to regrow!
  const cycleLen = BBF_FLORA_RUN_SECONDS + BBF_FLORA_REGROW_SECONDS;
  if (inputLen > 0.05) {
    actor.floraCycleTimer = (actor.floraCycleTimer + dt) % cycleLen;
  } else if (actor.floraCycleTimer >= BBF_FLORA_RUN_SECONDS) {
    actor.floraCycleTimer = (actor.floraCycleTimer + dt) % cycleLen;
  }
  const regrowing = actor.floraCycleTimer >= BBF_FLORA_RUN_SECONDS;
  const spd = baseSpeed * (regrowing ? 0.48 : 1.0);
  if (inputLen > 0.05) {
    actor.vx += (inDirX * spd - actor.vx) * Math.min(1, dt * 10);
    actor.vz += (inDirZ * spd - actor.vz) * Math.min(1, dt * 10);
    actor.yaw = Math.atan2(actor.vx, actor.vz);
  } else {
    actor.vx += (0 - actor.vx) * Math.min(1, dt * 10);
    actor.vz += (0 - actor.vz) * Math.min(1, dt * 10);
  }
  return regrowing
    ? `REGROW ${(cycleLen - actor.floraCycleTimer).toFixed(1)}s`
    : `RUN ${(BBF_FLORA_RUN_SECONDS - actor.floraCycleTimer).toFixed(1)}s`;
}

export type BbfInteractionOutcome = 'none' | 'a_wins' | 'b_wins' | 'mutual_ko';

const FIRE_FRONT_CONE_COS = 0.5;
const FIRE_ATTACK_MIN_COS = 0.32;

function getFacingVector(actor: Pick<BbfActor, 'vx' | 'vz' | 'yaw'>): [number, number] {
  const speed = Math.hypot(actor.vx, actor.vz);
  if (speed > 1.2) {
    return [actor.vx / speed, actor.vz / speed];
  }
  return [Math.sin(actor.yaw), Math.cos(actor.yaw)];
}

/**
 * Resolves a contact interaction between two Battle Bear Flag bears!
 * - Fire vs Fire face-on => mutual KO (both shrink 1 tier & reset)
 * - Fire vs Fire side/back => aggressor wins (+5, grows +1, target shrinks -1 & resets)
 * - Standard elemental matrix otherwise.
 */
export function resolveBbfInteraction(
  a: Pick<BbfActor, 'teamId' | 'role' | 'x' | 'z' | 'vx' | 'vz' | 'yaw' | 'invulnTimer' | 'burnTimer' | 'startDelayTimer'>,
  b: Pick<BbfActor, 'teamId' | 'role' | 'x' | 'z' | 'vx' | 'vz' | 'yaw' | 'invulnTimer' | 'burnTimer' | 'startDelayTimer'>
): BbfInteractionOutcome {
  if (!areOpponents(a.teamId, b.teamId)) return 'none';
  if (a.invulnTimer > 0 || b.invulnTimer > 0) return 'none';
  if (a.burnTimer > 0 || b.burnTimer > 0) return 'none';
  if (a.startDelayTimer > 0 || b.startDelayTimer > 0) return 'none';

  if (a.role === 'fire' && b.role === 'fire') {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirABx = dx / dist;
    const dirABz = dz / dist;

    const [fax, faz] = getFacingVector(a);
    const [fbx, fbz] = getFacingVector(b);

    const aFacingB = fax * dirABx + faz * dirABz;
    const bFacingA = fbx * -dirABx + fbz * -dirABz;

    if (aFacingB >= FIRE_FRONT_CONE_COS && bFacingA >= FIRE_FRONT_CONE_COS) {
      return 'mutual_ko';
    }
    if (aFacingB >= FIRE_ATTACK_MIN_COS && aFacingB > bFacingA + 0.14) {
      return 'a_wins';
    }
    if (bFacingA >= FIRE_ATTACK_MIN_COS && bFacingA > aFacingB + 0.14) {
      return 'b_wins';
    }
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

export interface FloraSacrificeMatch {
  flora: BbfActor;
  flag: BbfActor;
  tagger: BbfActor;
}

/**
 * Automatic "Root, root, root!" Flora Sacrifice check!
 * Triggers whenever an opposing tagger is within 5 yds (11 units) of a Flag Bear AND
 * a ready (non-rooted) allied Flora Bear is positioned within 10 yds (22 units) of that Flag Bear.
 */
export function findAutomaticFloraSacrifice(actors: BbfActor[]): FloraSacrificeMatch | null {
  for (let i = 0; i < actors.length; i++) {
    const flag = actors[i];
    if (flag.role !== 'flag' || flag.burnTimer > 0 || flag.invulnTimer > 0) continue;

    // Find closest active opposing tagger within 5 yards of this Flag Bear
    let threat: BbfActor | null = null;
    let threatDist = BBF_TAGGER_THREAT_RANGE;
    for (let j = 0; j < actors.length; j++) {
      const opp = actors[j];
      if (!areOpponents(flag.teamId, opp.teamId) || opp.role === 'flag') continue;
      if (opp.burnTimer > 0 || opp.invulnTimer > 0 || opp.tagCooldown > 0) continue;
      const d = Math.hypot(opp.x - flag.x, opp.z - flag.z);
      if (d <= threatDist) {
        threatDist = d;
        threat = opp;
      }
    }
    if (!threat) continue;

    // Find a ready allied Flora Bear (same team!) within 10 yards of this Flag Bear
    for (let k = 0; k < actors.length; k++) {
      const flora = actors[k];
      if (flora.teamId !== flag.teamId || flora.role !== 'flora') continue;
      if (flora.burnTimer > 0 || flora.floraRootTimer > 0 || flora.invulnTimer > 0) continue;
      const d = Math.hypot(flora.x - flag.x, flora.z - flag.z);
      if (d <= BBF_FLORA_SACRIFICE_RANGE) {
        return { flora, flag, tagger: threat };
      }
    }
  }
  return null;
}

export function getTagPoints(targetRole: BbfRole): number {
  return targetRole === 'flora' ? 2 : 5;
}

export function getTeamSpawnPos(teamId: BbfTeamId, seed = 0): { x: number; z: number } {
  const team = BBF_TEAMS[teamId];
  const inwardX = -Math.sign(team.cornerX);
  const inwardZ = -Math.sign(team.cornerZ);
  const jitterAngle = seed * 2.39996;
  const r = 3.5 + (seed % 5) * 2.3;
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
 * Autonomous Battle Bear Flag CPU brain respecting all role rules:
 * - Flag Bears: probe flank, jump/dash away from taggers, race INTO Gazebo (r <= 6.8) to unite.
 * - Fire Bears: line up straight-line charges on Flora/Flag/flanked Fire Bears, stop to re-aim after missing.
 * - Flora Bears: position within 10 yds of their team's Flag Bear to trigger automatic "Root, root, root!" sacrifices & hunt Water Bears!
 * - Water & Wind Bears: actively hunt vulnerable roles, dodge predators, and contest the Gazebo hill.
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

  if (me.floraRootTimer > 0) return out;
  if (me.burnTimer > 0 || me.startDelayTimer > 0) {
    if (me.role === 'flag') {
      // Pace smoothly around inside own Genesis Zone ready to burst out!
      const team = BBF_TEAMS[me.teamId];
      const ang = time * 1.15 + me.seed;
      const targetX = team.cornerX + Math.cos(ang) * 7.5;
      const targetZ = team.cornerZ + Math.sin(ang) * 7.5;
      const dx = targetX - me.x;
      const dz = targetZ - me.z;
      const d = Math.hypot(dx, dz) || 1;
      out.moveX = dx / d;
      out.moveZ = dz / d;
    }
    return out;
  }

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

    if (!areOpponents(me.teamId, other.teamId)) {
      if (dist < 5.2) {
        const push = (5.2 - dist) / 5.2;
        steerX -= (dx / dist) * push * 0.7;
        steerZ -= (dz / dist) * push * 0.7;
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

    if (me.role !== 'flag' && isPrey && dist < 145) {
      const otherDistCenter = Math.hypot(other.x, other.z);
      let score = 145 - dist;
      // Fire Bears prioritize clearing Flora escorts before diving Flag Bears (per official strategy!)
      if (me.role === 'fire' && other.role === 'flora') score += 45;
      if (other.role === 'flag') score += 80 + Math.max(0, 75 - otherDistCenter) * 0.85;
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
    const distCenter = Math.hypot(me.x, me.z);
    const allyInUnion = allyTeamFlag ? Math.hypot(allyTeamFlag.x, allyTeamFlag.z) <= 6.8 : false;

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

    if (allyInUnion && distCenter < 48 && nearestPredatorDist > 8) {
      const toCenterX = distCenter > 0.1 ? -me.x / distCenter : 0;
      const toCenterZ = distCenter > 0.1 ? -me.z / distCenter : 0;
      steerX += toCenterX * 2.25 + predatorFleeX * 0.5;
      steerZ += toCenterZ * 2.25 + predatorFleeZ * 0.5;
      out.wantsDash = true;
    } else if (nearestPredatorDist < 18) {
      steerX += predatorFleeX * 1.75;
      steerZ += predatorFleeZ * 1.75;
      const sideSign = me.seed % 2 === 0 ? 1 : -1;
      steerX += -predatorFleeZ * 0.5 * sideSign;
      steerZ += predatorFleeX * 0.5 * sideSign;
      out.wantsDash = true;
    } else if (!allyInUnion && enemiesNearGazebo >= 2 && distCenter > 22 && distCenter < 80) {
      const probeAng = time * 0.55 * (me.seed % 2 === 0 ? 1 : -1) + me.seed * 1.7;
      const targetX = Math.cos(probeAng) * 52;
      const targetZ = Math.sin(probeAng) * 52;
      const dx = targetX - me.x;
      const dz = targetZ - me.z;
      const d = Math.hypot(dx, dz) || 1;
      steerX += (dx / d) * 1.1 + predatorFleeX * 0.8;
      steerZ += (dz / d) * 1.1 + predatorFleeZ * 0.8;
    } else if (distCenter > 4.2) {
      const toCenterX = -me.x / distCenter;
      const toCenterZ = -me.z / distCenter;
      const allyNear = allyTeamFlag ? Math.hypot(allyTeamFlag.x, allyTeamFlag.z) < 48 : false;
      const urgency = allyNear ? 1.5 : 1.05;
      steerX += toCenterX * urgency + predatorFleeX * 0.75;
      steerZ += toCenterZ * urgency + predatorFleeZ * 0.75;
      out.wantsDash = allyNear;
    } else {
      const orbitAng = time * 1.6 + me.seed;
      const targetX = Math.cos(orbitAng) * 2.6;
      const targetZ = Math.sin(orbitAng) * 2.6;
      steerX += (targetX - me.x) * 0.45 + predatorFleeX * 0.5;
      steerZ += (targetZ - me.z) * 0.45 + predatorFleeZ * 0.5;
    }
  } else if (me.role === 'flora' && myTeamFlag && myTeamFlag.burnTimer <= 0 && (!bestPrey || bestPreyDist > 18)) {
    // Flora prioritizes staying within 10 yards (22 units) of its team's Flag Bear to trigger automatic Root plays!
    const ang = time * 0.9 + me.seed * 1.7;
    const guardX = myTeamFlag.x + Math.cos(ang) * 9.5;
    const guardZ = myTeamFlag.z + Math.sin(ang) * 9.5;
    const dx = guardX - me.x;
    const dz = guardZ - me.z;
    const d = Math.hypot(dx, dz) || 1;
    steerX += (dx / d) * 1.4 + predatorFleeX * 0.35;
    steerZ += (dz / d) * 1.4 + predatorFleeZ * 0.35;
  } else {
    const shouldFlee = nearestPredatorDist < 10.5 && (!bestPrey || bestPreyDist > nearestPredatorDist + 2.5);
    if (shouldFlee) {
      steerX += predatorFleeX * 1.65;
      steerZ += predatorFleeZ * 1.65;
    } else if (bestPrey) {
      let aimX = bestPrey.x + bestPrey.vx * 0.22;
      let aimZ = bestPrey.z + bestPrey.vz * 0.22;

      if (me.role === 'fire' && bestPrey.role === 'fire' && bestPreyDist > 5.0 && bestPreyDist < 26) {
        const [ofx, ofz] = getFacingVector(bestPrey);
        const flankSide = me.seed % 2 === 0 ? 1 : -1;
        aimX = bestPrey.x - ofx * 4.8 + -ofz * 3.5 * flankSide;
        aimZ = bestPrey.z - ofz * 4.8 + ofx * 3.5 * flankSide;
      }

      const dx = aimX - me.x;
      const dz = aimZ - me.z;
      const d = Math.hypot(dx, dz) || 1;

      // Fire Bear AI: if already locked on a straight sprint and prey is still roughly ahead, keep sprinting straight;
      // only break lock & take the 3s cooldown when prey has clearly passed behind!
      if (me.role === 'fire' && me.fireLocked) {
        const forwardDot = (dx / d) * me.fireDirX + (dz / d) * me.fireDirZ;
        if (forwardDot > 0.25) {
          out.moveX = me.fireDirX;
          out.moveZ = me.fireDirZ;
          return out;
        }
      }

      const fleeWeight = bestPreyDist < 14 ? 0.18 : 0.45;
      steerX += (dx / d) * 1.75 + predatorFleeX * fleeWeight;
      steerZ += (dz / d) * 1.75 + predatorFleeZ * fleeWeight;
    } else {
      const patrolAng = time * 0.42 + me.seed * 1.3 + (myAlliance === 'The Paw' ? 0 : Math.PI);
      const patrolR = 28 + (me.seed % 4) * 12;
      const px = Math.cos(patrolAng) * patrolR;
      const pz = Math.sin(patrolAng) * patrolR;
      const dx = px - me.x;
      const dz = pz - me.z;
      const d = Math.hypot(dx, dz) || 1;
      steerX += (dx / d) * 0.95;
      steerZ += (dz / d) * 0.95;
    }
  }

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
