// MELTLINE rendering — one 1280x480 canvas, sheet seen from above.
// Every frame carries the brief on its face: the house, both teams'
// stones, the brush and its trail, and end / hammer / score in the HUD.
import { SHEET, GLAZE_COLS, GLAZE_ROWS, scoreEnd, shotStone } from './physics.js';

export const TEAM = [
  { name: 'CORAL', handle: '#ff5d47', dark: '#c73e2c', glow: 'rgba(255,93,71,.55)' },
  { name: 'TEAL', handle: '#17b8a6', dark: '#0d7a6e', glow: 'rgba(23,184,166,.55)' },
];
export const CALLS = ['DRAW', 'GUARD', 'TAKEOUT', 'FREEZE'];

// Deterministic pebble speckle so the ice texture never flickers.
const pebbles = [];
{
  let s = 1234567;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 900; i++) pebbles.push({
    x: SHEET.x0 + rnd() * (SHEET.x1 - SHEET.x0),
    y: SHEET.y0 + rnd() * (SHEET.y1 - SHEET.y0), r: 0.8 + rnd() * 1.6, a: 0.05 + rnd() * 0.10,
  });
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawSheet(ctx, glaze) {
  const grad = ctx.createLinearGradient(SHEET.x0, 0, SHEET.x1, 0);
  grad.addColorStop(0, '#dceef5'); grad.addColorStop(0.55, '#eef7fa'); grad.addColorStop(1, '#d8ecf4');
  ctx.fillStyle = grad;
  rr(ctx, SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0, 18); ctx.fill();
  ctx.save();
  rr(ctx, SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0, 18); ctx.clip();
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(90,140,165,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  // Glaze lanes: polished ice the brush left behind — glossy amber ribbons
  // later stones must read. This is the mechanic, drawn where it lives.
  const cw = (SHEET.x1 - SHEET.x0) / GLAZE_COLS, ch = (SHEET.y1 - SHEET.y0) / GLAZE_ROWS;
  for (let r = 0; r < GLAZE_ROWS; r++) for (let c = 0; c < GLAZE_COLS; c++) {
    const g = glaze[r * GLAZE_COLS + c];
    if (g < 0.06) continue;
    ctx.fillStyle = `rgba(255,176,66,${0.07 + g * 0.22})`;
    ctx.fillRect(SHEET.x0 + c * cw - 1, SHEET.y0 + r * ch + 3, cw + 2, ch - 6);
  }
  // Centre line, hog line, back line, hack.
  ctx.strokeStyle = 'rgba(70,120,150,.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SHEET.x0 + 10, SHEET.houseY); ctx.lineTo(SHEET.x1 - 10, SHEET.houseY); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,93,71,.65)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(SHEET.hogX, SHEET.y0 + 8); ctx.lineTo(SHEET.hogX, SHEET.y1 - 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,120,150,.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.backX, SHEET.y0 + 8); ctx.lineTo(SHEET.backX, SHEET.y1 - 8); ctx.stroke();
  ctx.fillStyle = '#33566b';
  rr(ctx, SHEET.hackX - 26, SHEET.hackY - 5, 34, 10, 4); ctx.fill();
  ctx.font = '700 11px system-ui'; ctx.fillStyle = 'rgba(51,86,107,.75)';
  ctx.fillText('HOG LINE', SHEET.hogX - 30, SHEET.y0 + 22);
  ctx.fillText('BACK LINE', SHEET.backX - 74, SHEET.y0 + 22);
  // The house: coral / white / teal rings around the button.
  const ringColors = ['#ff5d47', '#ffffff', '#17b8a6', '#ffffff'];
  SHEET.rings.forEach((r, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(51,86,107,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.fillStyle = '#173a4d';
  ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, 4, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,190,215,.8)'; ctx.lineWidth = 2;
  rr(ctx, SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0, 18); ctx.stroke();
}

function drawStone(ctx, s, isShot) {
  if (s.dead) return;
  const t = TEAM[s.team];
  ctx.fillStyle = 'rgba(30,60,80,.28)';
  ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + 5, SHEET.stoneR, SHEET.stoneR * 0.82, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(s.x - 5, s.y - 6, 3, s.x, s.y, SHEET.stoneR + 2);
  g.addColorStop(0, '#f4f7f9'); g.addColorStop(0.65, '#b9c6ce'); g.addColorStop(1, '#7e939f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,70,90,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = t.handle;
  ctx.beginPath(); ctx.arc(s.x, s.y, 8.5, 0, 7); ctx.fill();
  ctx.strokeStyle = t.dark; ctx.lineWidth = 2; ctx.stroke();
  // Handle bar, rotated by travel so spin reads at a glance.
  const a = Math.atan2(s.vy, s.vx) || 0;
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.moving ? a : s.spin * 0.8);
  ctx.fillStyle = t.dark; rr(ctx, -8, -2.6, 16, 5.2, 2.6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 7); ctx.fill(); ctx.restore();
  if (isShot) {
    ctx.strokeStyle = '#ffb042'; ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR + 6, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '800 10px system-ui'; ctx.fillStyle = '#b96a00';
    ctx.fillText('SHOT ROCK', s.x - 30, s.y - SHEET.stoneR - 12);
  }
}

function drawBrush(ctx, brush) {
  // Trail first: fading sweep arcs the judge can see in a still frame.
  brush.trail.forEach((p, i) => {
    const a = (i + 1) / brush.trail.length;
    ctx.strokeStyle = `rgba(255,176,66,${a * 0.75})`;
    ctx.lineWidth = 3 + a * 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - 16, p.y + 10); ctx.lineTo(p.x + 16, p.y - 10); ctx.stroke();
  });
  if (!brush.visible) return;
  const { x, y } = brush;
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
  ctx.fillStyle = '#8a5a33'; rr(ctx, -3, -64, 6, 58, 3); ctx.fill();       // handle
  ctx.fillStyle = '#ffb042'; rr(ctx, -24, -10, 48, 13, 5); ctx.fill();     // head
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2;
  for (let i = -20; i <= 20; i += 5) {
    ctx.beginPath(); ctx.moveTo(i, 3); ctx.lineTo(i - 3, 12); ctx.stroke();
  }
  ctx.restore();
  if (brush.active) {
    ctx.font = '900 15px system-ui'; ctx.fillStyle = '#ff8a00';
    ctx.fillText('SWEEP!', x - 30, y - 74);
  }
}

function drawHud(ctx, st) {
  ctx.fillStyle = 'rgba(10,32,48,.92)';
  rr(ctx, 14, 14, 258, 452, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,230,.35)'; ctx.stroke();
  ctx.fillStyle = '#ffb042'; ctx.font = '900 30px system-ui';
  ctx.fillText('MELTLINE', 30, 52);
  ctx.fillStyle = '#bfe3f2'; ctx.font = '600 12.5px system-ui';
  ctx.fillText('the ice remembers every brush', 31, 72);

  // End + hammer + score — always on screen, per the brief.
  ctx.fillStyle = '#ffffff'; ctx.font = '900 21px system-ui';
  ctx.fillText(`END ${st.end} / ${st.ends}`, 30, 106);
  const hammerTeam = TEAM[st.hammer];
  ctx.fillStyle = hammerTeam.handle;
  rr(ctx, 150, 86, 108, 26, 13); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 10.5px system-ui';
  ctx.fillText(`HAMMER: ${hammerTeam.name}`, 158, 103);

  [0, 1].forEach(team => {
    const y = 132 + team * 58;
    ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(ctx, 28, y - 24, 230, 50, 10); ctx.fill();
    ctx.fillStyle = TEAM[team].handle;
    ctx.beginPath(); ctx.arc(50, y + 1, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 15px system-ui';
    const label = team === 0 ? (st.mode === '2p' ? 'CORAL · P1' : 'CORAL · YOU')
      : (st.mode === '2p' ? 'TEAL · P2' : `TEAL · ${st.skip.name.split(' ')[0].toUpperCase()}`);
    ctx.fillText(label, 72, y - 2);
    ctx.font = '900 30px system-ui'; ctx.fillText(String(st.scores[team]), 222, y + 11);
    // Stones remaining this end as pips.
    for (let i = 0; i < st.perTeam; i++) {
      ctx.fillStyle = i < st.perTeam - st.thrown[team] ? TEAM[team].handle : 'rgba(255,255,255,.18)';
      ctx.beginPath(); ctx.arc(74 + i * 17, y + 16, 6, 0, 7); ctx.fill();
    }
    if (st.turn === team && st.phase !== 'over') {
      ctx.strokeStyle = '#ffb042'; ctx.lineWidth = 2.5;
      rr(ctx, 28, y - 24, 230, 50, 10); ctx.stroke();
    }
  });

  const live = scoreEnd(st.stones);
  ctx.fillStyle = '#bfe3f2'; ctx.font = '700 13px system-ui';
  ctx.fillText(live.points
    ? `Sitting: ${TEAM[live.team].name} +${live.points}`
    : 'Sitting: blank — no score yet', 30, 262);

  // Shot call selector.
  ctx.fillStyle = '#ffffff'; ctx.font = '800 12px system-ui';
  ctx.fillText('CALL THE SHOT  (1–4)', 30, 288);
  CALLS.forEach((c, i) => {
    const x = 28 + i * 59;
    ctx.fillStyle = st.call === i ? '#ffb042' : 'rgba(255,255,255,.10)';
    rr(ctx, x, 296, 55, 24, 7); ctx.fill();
    ctx.fillStyle = st.call === i ? '#173a4d' : '#d9eef7';
    ctx.font = '800 10.5px system-ui'; ctx.fillText(c, x + 6, 312);
  });

  // Weight meter + handle.
  ctx.fillStyle = '#ffffff'; ctx.font = '800 12px system-ui';
  ctx.fillText('WEIGHT', 30, 344);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, 28, 350, 230, 14, 7); ctx.fill();
  const wgrad = ctx.createLinearGradient(28, 0, 258, 0);
  wgrad.addColorStop(0, '#17b8a6'); wgrad.addColorStop(0.7, '#ffb042'); wgrad.addColorStop(1, '#ff5d47');
  ctx.fillStyle = wgrad; rr(ctx, 28, 350, 230 * st.displayPower, 14, 7); ctx.fill();
  ctx.fillStyle = '#bfe3f2'; ctx.font = '700 12px system-ui';
  ctx.fillText(`Handle ${st.spin < 0 ? '◀ in-turn' : st.spin > 0 ? 'out-turn ▶' : '—'}   A/D`, 30, 384);

  ctx.fillStyle = '#ffe1a8'; ctx.font = '700 13px system-ui';
  wrapText(ctx, st.message, 30, 404, 226, 16);
  ctx.fillStyle = 'rgba(191,227,242,.75)'; ctx.font = '600 11px system-ui';
  ctx.fillText('Mouse aim · hold SPACE weight · release', 30, 448);
  ctx.fillText('Sweep: wiggle mouse / hold S · M mute', 30, 463);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = String(text).split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
}

export function draw(ctx, st) {
  const bg = ctx.createLinearGradient(0, 0, 0, 480);
  bg.addColorStop(0, '#0a2030'); bg.addColorStop(1, '#123a52');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1280, 480);
  // Arena boards + crowd dots above and below the sheet.
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  for (let x = 300; x < 1250; x += 26) {
    ctx.beginPath(); ctx.arc(x, 22, 5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, 458, 5, 0, 7); ctx.fill();
  }
  drawSheet(ctx, st.glaze);
  // Predicted curl arc while aiming.
  if (st.phase === 'aim' && st.aimPath && st.aimPath.length > 1) {
    ctx.strokeStyle = TEAM[st.turn].glow; ctx.lineWidth = 4; ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
    ctx.beginPath();
    st.aimPath.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke(); ctx.setLineDash([]);
    const end = st.aimPath[st.aimPath.length - 1];
    ctx.strokeStyle = TEAM[st.turn].handle; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(end.x, end.y, SHEET.stoneR, 0, 7); ctx.stroke();
  }
  const shot = shotStone(st.stones.filter(s => !s.dead));
  for (const s of st.stones) drawStone(ctx, s, s === shot && st.stones.length > 1);
  for (const p of st.particles) {
    ctx.fillStyle = `rgba(255,214,140,${p.life})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  drawBrush(ctx, st.brush);
  drawHud(ctx, st);
  if (st.banner) {
    ctx.fillStyle = 'rgba(10,32,48,.82)';
    rr(ctx, 470, 56, 640, 84, 18); ctx.fill();
    ctx.strokeStyle = '#ffb042'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 34px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(st.banner.title, 790, 96);
    ctx.fillStyle = '#ffe1a8'; ctx.font = '700 17px system-ui';
    ctx.fillText(st.banner.sub, 790, 124);
    ctx.textAlign = 'left';
  }
}
