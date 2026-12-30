// MELTLINE physics — deterministic stone simulation shared by play, the
// predicted-curl arc, and the rival skip's candidate search. One integrator,
// three consumers, so what the arc promises is what the ice delivers.

export const SHEET = {
  x0: 292, x1: 1252, y0: 46, y1: 434, // playable ice, canvas coords
  hackX: 352, hackY: 240,
  houseX: 1104, houseY: 240,
  rings: [112, 76, 40, 15], // 12ft, 8ft, 4ft, button (scaled)
  stoneR: 15,
  hogX: 560, // a stone that stops short of the hog line is removed
  backX: 1236,
};

export const GLAZE_COLS = 48, GLAZE_ROWS = 20;

// A glaze grid is the game's memory: sweeping polishes cells, and every
// later stone — either team's — slides faster and curls less through them.
export function makeGlaze() { return new Float32Array(GLAZE_COLS * GLAZE_ROWS); }

export function glazeAt(glaze, x, y) {
  const c = Math.floor((x - SHEET.x0) / (SHEET.x1 - SHEET.x0) * GLAZE_COLS);
  const r = Math.floor((y - SHEET.y0) / (SHEET.y1 - SHEET.y0) * GLAZE_ROWS);
  if (c < 0 || r < 0 || c >= GLAZE_COLS || r >= GLAZE_ROWS) return 0;
  return glaze[r * GLAZE_COLS + c];
}

export function polishGlaze(glaze, x, y, amount) {
  const c = Math.floor((x - SHEET.x0) / (SHEET.x1 - SHEET.x0) * GLAZE_COLS);
  const r = Math.floor((y - SHEET.y0) / (SHEET.y1 - SHEET.y0) * GLAZE_ROWS);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= GLAZE_COLS || rr >= GLAZE_ROWS) continue;
    const i = rr * GLAZE_COLS + cc;
    glaze[i] = Math.min(1, glaze[i] + amount * (dc === 0 && dr === 0 ? 1 : 0.45));
  }
}

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, dead: false, swept: 0 };
}

const BASE_FRICTION = 58;      // px/s^2 on fresh pebble (draw weight rests in the house)
const CURL_ACCEL = 17;         // lateral px/s^2 at full spin, fresh ice
const STOP_SPEED = 4;

// Advance every live stone one fixed step. `sweep` is null or {x,y,power}
// for the brush position; sweeping cuts friction near the brush and lays
// glaze the rest of the end must play through. Returns collision events.
export function stepStones(stones, glaze, dt, sweep) {
  const events = [];
  for (const s of stones) {
    if (s.dead || !s.moving) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed < STOP_SPEED) { s.moving = false; s.vx = s.vy = 0; continue; }
    const g = glazeAt(glaze, s.x, s.y);
    let friction = BASE_FRICTION * (1 - 0.15 * g);
    let curl = CURL_ACCEL * s.spin * (1 - 0.68 * g);
    if (sweep && Math.hypot(sweep.x - s.x, sweep.y - s.y) < 74) {
      friction *= 1 - 0.55 * sweep.power;
      curl *= 1 - 0.35 * sweep.power;
      s.swept += dt * sweep.power;
      polishGlaze(glaze, s.x + s.vx / speed * 22, s.y + s.vy / speed * 22, dt * 1.5 * sweep.power);
    }
    // Curl grows as the stone slows — the late break is the whole sport.
    const lateBreak = 0.45 + 0.9 * Math.max(0, 1 - speed / 260);
    const px = -s.vy / speed, py = s.vx / speed; // left normal
    s.vx += px * curl * lateBreak * dt;
    s.vy += py * curl * lateBreak * dt;
    const ns = Math.max(0, speed - friction * dt);
    const scale = ns / speed;
    s.vx *= scale; s.vy *= scale;
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.y < SHEET.y0 + 4 || s.y > SHEET.y1 - 4 || s.x > SHEET.backX + 26) {
      s.dead = true; s.moving = false; events.push({ type: 'out', stone: s });
    }
  }
  // Equal-mass elastic collisions with a whisper of tangential loss, so
  // takeouts roll and freezes actually freeze.
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    const a = stones[i], b = stones[j];
    if (a.dead || b.dead) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy, min = SHEET.stoneR * 2;
    if (d2 >= min * min || d2 === 0) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    const overlap = (min - d) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    const along = rvx * nx + rvy * ny;
    if (along >= 0) continue;
    const restitution = 0.94;
    const impulse = -(1 + restitution) / 2 * along;
    a.vx -= impulse * nx; a.vy -= impulse * ny;
    b.vx += impulse * nx; b.vy += impulse * ny;
    a.moving = Math.hypot(a.vx, a.vy) >= STOP_SPEED;
    b.moving = Math.hypot(b.vx, b.vy) >= STOP_SPEED;
    events.push({ type: 'hit', a, b, force: -along });
  }
  return events;
}

export function anyMoving(stones) { return stones.some(s => s.moving && !s.dead); }

// Simulate a throw on clones (glaze included) without touching live state.
// Used for the aim arc and by the AI skip to price candidate shots.
export function simulateThrow(stones, glaze, team, angle, power, spin, wantPath) {
  const sim = stones.filter(s => !s.dead).map(s => ({ ...s, moving: false, vx: 0, vy: 0 }));
  const g = Float32Array.from(glaze);
  const stone = makeStone(team, SHEET.hackX, SHEET.hackY);
  const speed = 110 + power * 320;
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin; stone.moving = true;
  sim.push(stone);
  const path = wantPath ? [] : null;
  let hitOpponent = false, hitAny = false;
  for (let t = 0; t < 60 * 14 && anyMoving(sim); t++) {
    const ev = stepStones(sim, g, 1 / 60, null);
    for (const e of ev) if (e.type === 'hit') {
      hitAny = true;
      if (e.a.team !== e.b.team) hitOpponent = true;
    }
    if (path && t % 6 === 0) path.push({ x: stone.x, y: stone.y });
  }
  return { stones: sim, stone, path, hitAny, hitOpponent };
}

// Curling scoring: only the team with the closest stone scores, one point
// per stone closer than the opponent's best. Stones must touch the house.
export function scoreEnd(stones) {
  const inHouse = stones.filter(s => !s.dead &&
    Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY) <= SHEET.rings[0] + SHEET.stoneR);
  if (!inHouse.length) return { team: -1, points: 0, shot: null };
  const dist = s => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
  inHouse.sort((a, b) => dist(a) - dist(b));
  const winner = inHouse[0].team;
  const oppBest = Math.min(...inHouse.filter(s => s.team !== winner).map(dist), Infinity);
  const points = inHouse.filter(s => s.team === winner && dist(s) < oppBest).length;
  return { team: winner, points, shot: inHouse[0] };
}

export function shotStone(stones) {
  let best = null, bd = Infinity;
  for (const s of stones) {
    if (s.dead) continue;
    const d = Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
