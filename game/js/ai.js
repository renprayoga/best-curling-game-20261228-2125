// Rival skips. Each skip prices real candidate throws through the same
// physics the player sees (glaze included) and picks by position value —
// so a skip genuinely plays through the lane your brush polished, and
// gets punished for ignoring it. Skill tiers differ in search width and
// execution error, not in cheating.
import { SHEET, simulateThrow, scoreEnd } from './physics.js';

export const SKIPS = [
  { name: 'Maren Voss', title: 'Club skip', error: 0.030, candidates: 90, aggression: 0.35, color: '#2ec4b6' },
  { name: 'Tomas Ilic', title: 'Provincial skip', error: 0.016, candidates: 220, aggression: 0.6, color: '#2ec4b6' },
  { name: 'Ingrid Halvorsen', title: 'World skip', error: 0.007, candidates: 520, aggression: 0.85, color: '#2ec4b6' },
];

// Position value from `team`'s perspective: points on the board dominate,
// then shot-rock proximity, guards in front of counting stones, and a
// penalty for leaving the opponent a clean takeout lane.
export function positionValue(stones, team, stonesLeftMine, stonesLeftOpp, hasHammer) {
  const { team: scoring, points } = scoreEnd(stones);
  let v = 0;
  if (scoring === team) v += points * 100;
  else if (scoring === 1 - team) v -= points * 100;
  const dist = s => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
  for (const s of stones) {
    if (s.dead) continue;
    const d = dist(s);
    const sign = s.team === team ? 1 : -1;
    if (d <= SHEET.rings[0] + SHEET.stoneR) v += sign * Math.max(0, 42 - d * 0.32);
    // A guard: in front of the house, near the centre line.
    if (s.x > SHEET.hogX && s.x < SHEET.houseX - SHEET.rings[0] &&
        Math.abs(s.y - SHEET.houseY) < 86) v += sign * 9;
  }
  // Hammer is worth roughly a point in hand; blanking to keep it has value.
  if (hasHammer && stonesLeftMine === 1 && scoring !== team) v -= 18;
  if (!hasHammer && stonesLeftOpp === 1 && scoring === team && points === 1) v -= 10;
  return v;
}

// Choose a throw: coarse grid over line/weight/handle, refined around the
// best few, then execution error scaled by skip tier. Returns the call the
// skip is making so the HUD can announce "Halvorsen calls the takeout".
export function chooseThrow(stones, glaze, team, skip, ctx, rng) {
  const baseAngle = Math.atan2(SHEET.houseY - SHEET.hackY, SHEET.houseX - SHEET.hackX);
  let best = null;
  const evaluate = (angle, power, spin) => {
    const sim = simulateThrow(stones, glaze, team, angle, power, spin, false);
    let v = positionValue(sim.stones, team, ctx.mine, ctx.opp, ctx.hammer);
    if (sim.stone.dead) v -= 26;                       // thrown away
    if (sim.hitOpponent) v += 6 * skip.aggression;     // contact is intent
    if (!best || v > best.v) best = { angle, power, spin, v, sim };
  };
  const spins = [-1, -0.55, 0.55, 1];
  const lines = Math.max(6, Math.round(Math.sqrt(skip.candidates / 4)));
  for (const spin of spins)
    for (let i = 0; i < lines; i++) {
      const angle = baseAngle + (i / (lines - 1) - 0.5) * 0.24;
      for (let p = 0; p < 7; p++) evaluate(angle, 0.42 + p * 0.095, spin);
    }
  // Refine around the winner at half-steps.
  const seed = { ...best };
  for (const da of [-0.012, 0, 0.012]) for (const dp of [-0.03, 0, 0.03])
    evaluate(seed.angle + da, Math.min(1, Math.max(0.2, seed.power + dp)), seed.spin);

  const err = () => (rng() * 2 - 1) * skip.error;
  const angle = best.angle + err() * 0.35;
  const power = Math.min(1, Math.max(0.15, best.power + err()));
  const landed = best.sim.stone;
  const call = best.sim.hitOpponent ? 'takeout'
    : landed.x < SHEET.houseX - SHEET.rings[0] && !landed.dead ? 'guard'
    : Math.hypot(landed.x - SHEET.houseX, landed.y - SHEET.houseY) < 46 ? 'draw to the button'
    : 'draw';
  return { angle, power, spin: best.spin, call, value: best.v };
}
