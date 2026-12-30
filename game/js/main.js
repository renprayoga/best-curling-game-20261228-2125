// MELTLINE — championship curling where the ice remembers every brush.
// Sweeping polishes a persistent glaze lane: later stones from EITHER team
// slide faster and curl less through it, so an early sweep changes the
// correct weight and line for the hammer stone. 6 ends, 8 stones a team,
// hammer, blank ends, called shots, three rival skips who search real
// candidate throws through the same physics, plus local 2-player.
import { SHEET, makeGlaze, makeStone, stepStones, anyMoving, simulateThrow, scoreEnd, polishGlaze } from './physics.js';
import { SKIPS, chooseThrow } from './ai.js';
import { draw, TEAM, CALLS } from './render.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 7);
const rng = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

const st = {
  stones: [], glaze: makeGlaze(), end: 1, ends: 6, perTeam: 8,
  scores: [0, 0], thrown: [0, 0], hammer: 1, turn: 0,
  phase: 'aim', // aim | charge | sliding | ai-think | end-banner | over
  call: 0, spin: 1, aimAngle: 0, aimPath: [], displayPower: 0.58,
  charge: 0, chargeDir: 1, message: '', log: [], banner: null,
  brush: { x: 700, y: 240, visible: false, active: false, trail: [] },
  particles: [], mode: 'ai', skip: SKIPS[1], skipIndex: 1,
  calledMade: 0, calledTotal: 0, lastThrow: null, aiTimer: 0, bannerTimer: 0,
  mouse: { x: SHEET.houseX, y: SHEET.houseY, down: false, speed: 0, lastX: 0, lastY: 0 },
  keys: {}, sweepSoundAt: 0,
};

function isHumanTurn() { return st.mode === '2p' || st.turn === 0; }

function resetEnd(first) {
  st.stones = []; st.glaze = makeGlaze(); st.thrown = [0, 0];
  st.turn = 1 - st.hammer; // hammer throws last
  st.phase = 'aim'; st.banner = null;
  st.message = first
    ? 'You throw first. Mouse aims, hold SPACE for weight, A/D sets the handle. Sweep hard — the glaze you lay stays all end.'
    : `End ${st.end}. ${TEAM[st.hammer].name} holds the hammer and throws last.`;
  updateAim();
  maybeAi();
}

function resetMatch() {
  st.scores = [0, 0]; st.end = 1; st.hammer = 1;
  st.calledMade = 0; st.calledTotal = 0; st.log = [];
  resetEnd(true);
}

function currentPower() {
  return st.phase === 'charge' ? st.charge : st.displayPower;
}

function updateAim() {
  if (st.phase !== 'aim' && st.phase !== 'charge') return;
  const dx = st.mouse.x - SHEET.hackX, dy = st.mouse.y - SHEET.hackY;
  st.aimAngle = Math.atan2(dy, Math.max(60, dx));
  const sim = simulateThrow(st.stones, st.glaze, st.turn, st.aimAngle, currentPower(), st.spin, true);
  st.aimPath = sim.path;
}

function throwStone(angle, power, spin, callName) {
  const s = makeStone(st.turn, SHEET.hackX, SHEET.hackY);
  const speed = 110 + power * 320; // draw weight (~0.58) rests on the button
  s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
  s.spin = spin; s.moving = true;
  st.stones.push(s);
  st.thrown[st.turn]++;
  st.lastThrow = { team: st.turn, call: callName, stone: s, hitOpponent: false, swept: 0 };
  st.phase = 'sliding';
  st.brush.visible = true;
  st.message = `${TEAM[st.turn].name} throws the ${callName.toLowerCase()} — sweep with the mouse or hold S!`;
  sfx.release();
}

function humanRelease() {
  if (st.phase !== 'charge') return;
  st.calledTotal++;
  throwStone(st.aimAngle, st.charge, st.spin, CALLS[st.call]);
}

function maybeAi() {
  if (st.phase === 'aim' && !isHumanTurn()) {
    st.phase = 'ai-think'; st.aiTimer = 0.9;
    st.message = `${st.skip.name} is reading the glaze…`;
  }
}

function aiThrow() {
  const choice = chooseThrow(st.stones, st.glaze, st.turn, st.skip, {
    mine: st.perTeam - st.thrown[st.turn],
    opp: st.perTeam - st.thrown[1 - st.turn],
    hammer: st.hammer === st.turn,
  }, rng);
  st.call = Math.max(0, CALLS.findIndex(c => choice.call.startsWith(c.toLowerCase())));
  throwStone(choice.angle, choice.power, choice.spin, choice.call.toUpperCase());
  st.message = `${st.skip.name} calls the ${choice.call}. Sweep against it if you dare.`;
}

function judgeCalledShot() {
  const t = st.lastThrow;
  if (!t || t.team !== 0 || st.mode !== 'ai') return;
  const s = t.stone;
  const d = Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
  const made =
    (t.call === 'DRAW' && !s.dead && d <= SHEET.rings[0]) ||
    (t.call === 'GUARD' && !s.dead && s.x < SHEET.houseX - SHEET.rings[0] && s.x > SHEET.hogX) ||
    (t.call === 'TAKEOUT' && t.hitOpponent) ||
    (t.call === 'FREEZE' && !s.dead && d <= SHEET.rings[0] && t.hitOpponent);
  if (made) { st.calledMade++; st.message += ` Called shot made (${st.calledMade}/${st.calledTotal})!`; }
}

function finishThrow() {
  // Hog-line rule: a stone that never crossed and touched nothing is pulled.
  const t = st.lastThrow;
  if (t && !t.stone.dead && !t.hitOpponent && t.stone.x < SHEET.hogX) {
    t.stone.dead = true;
    st.message = 'Short of the hog line — stone pulled. More weight!';
  }
  judgeCalledShot();
  st.brush.active = false;
  const total = st.thrown[0] + st.thrown[1];
  if (total >= st.perTeam * 2) return finishEnd();
  st.turn = 1 - st.turn;
  st.phase = 'aim'; st.charge = 0; st.displayPower = 0.55;
  if (isHumanTurn()) st.message = st.message.includes('Called')
    ? st.message : `Your stone ${st.thrown[0] + 1} of ${st.perTeam}. Read the amber glaze — it will not curl there.`;
  updateAim();
  maybeAi();
}

function finishEnd() {
  const { team, points } = scoreEnd(st.stones);
  if (points > 0) {
    st.scores[team] += points;
    st.hammer = 1 - team;
    st.banner = { title: `${TEAM[team].name} SCORES ${points}`, sub: `End ${st.end} · hammer passes to ${TEAM[st.hammer].name}` };
    sfx.score();
  } else {
    st.banner = { title: 'BLANK END', sub: `${TEAM[st.hammer].name} keeps the hammer` };
    sfx.blank();
  }
  st.log.push(`End ${st.end}: ${points ? `${TEAM[team].name} +${points}` : 'blank'} (${st.scores[0]}–${st.scores[1]})`);
  st.phase = 'end-banner'; st.bannerTimer = 2.6;
}

function nextEnd() {
  if (st.end >= st.ends && st.scores[0] !== st.scores[1]) return finishMatch();
  st.end++;
  if (st.end > st.ends) st.message = 'Tied — extra end decides it.';
  resetEnd(false);
}

function finishMatch() {
  st.phase = 'over';
  const winner = st.scores[0] > st.scores[1] ? 0 : 1;
  st.banner = {
    title: `${TEAM[winner].name} WINS ${st.scores[0]}–${st.scores[1]}`,
    sub: `Called shots ${st.calledMade}/${st.calledTotal} · press R for a rematch`,
  };
  st.message = 'Match over. R rematch · T next skip · P two-player.';
  if (winner === 0) sfx.win();
}

// ---- input ---------------------------------------------------------------
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * 1280 / r.width;
  const y = (e.clientY - r.top) * 480 / r.height;
  st.mouse.speed = Math.hypot(x - st.mouse.lastX, y - st.mouse.lastY);
  st.mouse.lastX = st.mouse.x; st.mouse.lastY = st.mouse.y;
  st.mouse.x = x; st.mouse.y = y;
  st.brush.x = x; st.brush.y = y;
  updateAim();
});
canvas.addEventListener('mousedown', () => {
  ensureAudio();
  if (st.phase === 'aim' && isHumanTurn()) { st.phase = 'charge'; st.charge = 0.15; st.chargeDir = 1; }
});
window.addEventListener('mouseup', () => { if (st.phase === 'charge') humanRelease(); });
window.addEventListener('keydown', e => {
  ensureAudio();
  const k = e.key.toLowerCase();
  st.keys[k] = true;
  if ([' ', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (k >= '1' && k <= '4') { st.call = Number(k) - 1; sfx.call(); }
  if (k === 'a' || k === 'arrowleft') { st.spin = -1; updateAim(); }
  if (k === 'd' || k === 'arrowright') { st.spin = 1; updateAim(); }
  if (k === ' ' && st.phase === 'aim' && isHumanTurn() && !e.repeat) {
    st.phase = 'charge'; st.charge = 0.15; st.chargeDir = 1;
  }
  if (k === 'm') st.message = toggleMute() ? 'Sound off.' : 'Sound on.';
  if (k === 'r') resetMatch();
  if (k === 'p') { st.mode = st.mode === '2p' ? 'ai' : '2p'; resetMatch(); st.message = st.mode === '2p' ? 'Two-player local: Coral and Teal share the mouse.' : `Back vs ${st.skip.name}.`; }
  if (k === 't' && st.mode === 'ai') {
    st.skipIndex = (st.skipIndex + 1) % SKIPS.length;
    st.skip = SKIPS[st.skipIndex];
    st.message = `Next rival: ${st.skip.name}, ${st.skip.title}. Press R to start against them.`;
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  st.keys[k] = false;
  if (k === ' ' && st.phase === 'charge') humanRelease();
});

// ---- main loop -------------------------------------------------------------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (st.phase === 'charge') {
    st.charge += st.chargeDir * dt * 0.85;
    if (st.charge > 1) { st.charge = 1; st.chargeDir = -1; }
    if (st.charge < 0.12) { st.charge = 0.12; st.chargeDir = 1; }
    st.displayPower = st.charge;
    updateAim();
  }
  if (st.phase === 'ai-think') {
    st.aiTimer -= dt;
    if (st.aiTimer <= 0) aiThrow();
  }
  if (st.phase === 'end-banner') {
    st.bannerTimer -= dt;
    if (st.bannerTimer <= 0) nextEnd();
  }
  if (st.phase === 'sliding') {
    acc += dt;
    const sweeping = st.keys['s'] || st.mouse.speed > 14;
    st.brush.active = sweeping;
    st.brush.visible = true;
    const moving = st.stones.find(s => s.moving && !s.dead);
    if (sweeping && moving) {
      st.brush.trail.push({ x: moving.x + 26, y: moving.y });
      if (st.brush.trail.length > 26) st.brush.trail.shift();
      for (let i = 0; i < 2; i++) st.particles.push({
        x: moving.x + 20 + rng() * 30, y: moving.y - 14 + rng() * 28,
        r: 1.5 + rng() * 2.5, life: 0.9,
      });
      if (now - st.sweepSoundAt > 180) { sfx.sweep(0.8); st.sweepSoundAt = now; }
    }
    st.mouse.speed *= 0.6;
    while (acc >= 1 / 60) {
      const sweep = sweeping && moving
        ? { x: moving.x + 26, y: moving.y, power: 0.9 } : null;
      const events = stepStones(st.stones, st.glaze, 1 / 60, sweep);
      for (const e of events) {
        if (e.type === 'hit') {
          sfx.clack(e.force);
          if (st.lastThrow && e.a.team !== e.b.team) st.lastThrow.hitOpponent = true;
        }
      }
      acc -= 1 / 60;
    }
    if (!anyMoving(st.stones)) finishThrow();
  }
  st.particles = st.particles.filter(p => (p.life -= dt * 1.4) > 0);
  draw(ctx, st);
  requestAnimationFrame(frame);
}

// ---- staged screenshots (?shot=1..4): real game state, frozen mid-story ---
function stageShot(n) {
  resetMatch();
  const put = (team, x, y) => { const s = makeStone(team, x, y); st.stones.push(s); return s; };
  const glazeLane = (x0, y0, x1, y1) => {
    for (let t = 0; t <= 1; t += 0.02) polishGlaze(st.glaze, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.20);
  };
  if (n === 1) { // opening draw, brush trail fresh, glaze lane laid
    st.end = 1; st.scores = [0, 0]; st.hammer = 1; st.thrown = [3, 3]; st.turn = 0;
    put(0, SHEET.houseX - 18, SHEET.houseY + 22); put(1, SHEET.houseX + 44, SHEET.houseY - 38);
    put(0, 880, 168); put(1, 806, 292); put(0, SHEET.houseX + 70, SHEET.houseY + 52); put(1, 690, 205);
    glazeLane(430, 300, 1060, 258);
    st.brush = { x: 972, y: 252, visible: true, active: true, trail: [] };
    for (let i = 0; i < 18; i++) st.brush.trail.push({ x: 760 + i * 14, y: 286 - i * 1.9 });
    st.message = 'Sweep lays glaze: faster, less curl — for both teams, all end.';
    st.displayPower = 0.58; st.call = 0;
  } else if (n === 2) { // crowded house, takeout called
    st.end = 3; st.scores = [2, 3]; st.hammer = 0; st.thrown = [6, 6]; st.turn = 0;
    put(1, SHEET.houseX - 6, SHEET.houseY + 8); put(0, SHEET.houseX + 30, SHEET.houseY - 26);
    put(1, SHEET.houseX - 52, SHEET.houseY - 44); put(0, SHEET.houseX + 64, SHEET.houseY + 40);
    put(0, 842, 176); put(1, 748, 336); put(0, 918, 318); put(1, SHEET.houseX - 88, SHEET.houseY + 66);
    glazeLane(430, 180, 1040, 226); glazeLane(500, 330, 980, 292);
    st.brush = { x: 940, y: 232, visible: true, active: true, trail: [] };
    for (let i = 0; i < 18; i++) st.brush.trail.push({ x: 690 + i * 14, y: 262 - i * 1.7 });
    st.message = 'Teal sits shot rock. TAKEOUT (3) through the glaze — it holds its line.';
    st.displayPower = 0.80; st.call = 2; st.spin = 1;
  } else if (n === 3) { // guard war, freeze called
    st.end = 5; st.scores = [4, 4]; st.hammer = 1; st.thrown = [5, 4]; st.turn = 0;
    put(0, SHEET.houseX + 12, SHEET.houseY - 14); put(1, SHEET.houseX - 34, SHEET.houseY + 30);
    put(0, 900, 214); put(1, 846, 252); put(0, 958, 286); put(1, 716, 188);
    put(0, SHEET.houseX + 78, SHEET.houseY - 58);
    glazeLane(430, 262, 1080, 238);
    st.brush = { x: 880, y: 240, visible: true, active: true, trail: [] };
    for (let i = 0; i < 18; i++) st.brush.trail.push({ x: 630 + i * 14, y: 268 - i * 1.6 });
    st.message = 'Guards up. FREEZE (4) onto shot rock through the polished lane.';
    st.displayPower = 0.64; st.call = 3;
  } else { // hammer stone, last end
    st.end = 6; st.scores = [5, 5]; st.hammer = 0; st.thrown = [7, 8]; st.turn = 0;
    put(1, SHEET.houseX - 22, SHEET.houseY + 16); put(0, SHEET.houseX + 40, SHEET.houseY - 34);
    put(1, 872, 206); put(0, 812, 300); put(1, SHEET.houseX + 72, SHEET.houseY + 48);
    put(0, 936, 168); put(1, 700, 252);
    glazeLane(430, 318, 1072, 252); glazeLane(460, 176, 1010, 214);
    st.brush = { x: 1024, y: 246, visible: true, active: true, trail: [] };
    for (let i = 0; i < 20; i++) st.brush.trail.push({ x: 742 + i * 14, y: 292 - i * 2.3 });
    st.banner = { title: 'HAMMER STONE — END 6', sub: 'Tied 5–5 · draw inside Teal to take the match' };
    st.message = 'Last stone. The glaze you laid decides the weight.';
    st.displayPower = 0.55; st.call = 0;
  }
  st.phase = 'aim';
  st.mouse.x = SHEET.houseX - 30; st.mouse.y = SHEET.houseY + 18;
  updateAim();
  draw(ctx, st);
}

const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
else { resetMatch(); requestAnimationFrame(frame); }
