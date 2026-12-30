// Rendering: the whole scene is drawn on one canvas — aurora night
// around the rink, the sheet from above with its house and lines, both
// teams' stones, brush trails, sweepers, and glass HUD panels carrying
// the end, hammer and score. No images are loaded; every texture is
// painted here.

import { SHEET, STONE_RADIUS, TEAMS, VIEW, WEIGHT, worldToPx } from './config.js';
import { distanceToTee } from './physics.js';

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

// Clickable regions, shared with input.js. Rects are logical pixels.
export const BUTTONS = [
  { id: 'throw', x: 900, y: 470, w: 150, h: 52, label: 'HOLD TO THROW' },
  { id: 'sweep', x: 1066, y: 470, w: 150, h: 52, label: 'HOLD TO SWEEP' },
  { id: 'newGame', x: 900, y: 536, w: 150, h: 40, label: 'NEW MATCH' },
  { id: 'sound', x: 1066, y: 536, w: 150, h: 40, label: 'SOUND ON' },
  { id: 'play', x: 490, y: 520, w: 300, h: 64, label: 'PLAY' },
  { id: 'ends4', x: 490, y: 604, w: 144, h: 44, label: '4 ENDS' },
  { id: 'ends8', x: 646, y: 604, w: 144, h: 44, label: '8 ENDS' },
  { id: 'nextEnd', x: 520, y: 560, w: 240, h: 56, label: 'NEXT END' },
  { id: 'again', x: 520, y: 560, w: 240, h: 56, label: 'PLAY AGAIN' },
];

export function visibleButtons(state) {
  if (state.phase === 'title') return BUTTONS.filter((b) => ['play', 'ends4', 'ends8'].includes(b.id));
  if (state.phase === 'endSummary') return BUTTONS.filter((b) => b.id === 'nextEnd');
  if (state.phase === 'matchOver') return BUTTONS.filter((b) => b.id === 'again');
  return BUTTONS.filter((b) => ['throw', 'sweep', 'newGame', 'sound'].includes(b.id));
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let pebblePattern = null;
function makePebblePattern(ctx) {
  if (pebblePattern) return pebblePattern;
  const tile = document.createElement('canvas');
  tile.width = 140;
  tile.height = 140;
  const g = tile.getContext('2d');
  const rand = seededRandom(20261230);
  for (let i = 0; i < 900; i++) {
    const x = rand() * 140;
    const y = rand() * 140;
    const r = 0.6 + rand() * 1.5;
    g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(120,170,210,0.16)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  pebblePattern = ctx.createPattern(tile, 'repeat');
  return pebblePattern;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#071426');
  grad.addColorStop(0.55, '#0a1f38');
  grad.addColorStop(1, '#06101f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Stars.
  const rand = seededRandom(777);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 130; i++) {
    const x = rand() * VIEW.width;
    const y = rand() * 300;
    ctx.globalAlpha = 0.25 + rand() * 0.6;
    ctx.fillRect(x, y, rand() > 0.9 ? 2 : 1.2, rand() > 0.9 ? 2 : 1.2);
  }
  ctx.globalAlpha = 1;

  // Aurora ribbons drifting over the rink.
  const t = state.time * 0.12;
  const ribbons = [
    { color: 'rgba(45, 230, 190, 0.16)', base: 46, amp: 26, width: 64 },
    { color: 'rgba(90, 200, 255, 0.12)', base: 84, amp: 34, width: 84 },
    { color: 'rgba(170, 110, 255, 0.10)', base: 24, amp: 20, width: 52 },
  ];
  for (const ribbon of ribbons) {
    ctx.beginPath();
    for (let x = -40; x <= VIEW.width + 40; x += 24) {
      const y = ribbon.base + Math.sin(x * 0.004 + t) * ribbon.amp + Math.sin(x * 0.011 - t * 1.7) * 10;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = VIEW.width + 40; x >= -40; x -= 24) {
      const y = ribbon.base + ribbon.width + Math.sin(x * 0.004 + t + 0.6) * ribbon.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = ribbon.color;
    ctx.fill();
  }

  // Pine silhouettes along the bottom edge.
  ctx.fillStyle = '#04101e';
  const treeRand = seededRandom(4242);
  for (let x = -10; x < VIEW.width + 20; x += 26) {
    const h = 34 + treeRand() * 46;
    const w = 15 + treeRand() * 10;
    ctx.beginPath();
    ctx.moveTo(x, VIEW.height);
    ctx.lineTo(x + w / 2, VIEW.height - h);
    ctx.lineTo(x + w, VIEW.height);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSheet(ctx) {
  const topLeft = worldToPx(-SHEET.halfWidth, SHEET.topY);
  const bottomRight = worldToPx(SHEET.halfWidth, SHEET.bottomY);
  const w = bottomRight.px - topLeft.px;
  const h = bottomRight.py - topLeft.py;

  // Boards and shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, topLeft.px - 16, topLeft.py - 14, w + 32, h + 28, 22);
  ctx.fillStyle = '#12314d';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, topLeft.px - 16, topLeft.py - 14, w + 32, h + 28, 22);
  ctx.strokeStyle = 'rgba(140, 210, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ice.
  const ice = ctx.createLinearGradient(topLeft.px, 0, bottomRight.px, 0);
  ice.addColorStop(0, '#cfe8f7');
  ice.addColorStop(0.5, '#eef8ff');
  ice.addColorStop(1, '#c9e4f5');
  roundRect(ctx, topLeft.px, topLeft.py, w, h, 14);
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.save();
  roundRect(ctx, topLeft.px, topLeft.py, w, h, 14);
  ctx.clip();
  ctx.fillStyle = makePebblePattern(ctx);
  ctx.fillRect(topLeft.px, topLeft.py, w, h);
  // Skate-sheen bands.
  for (let i = 0; i < 5; i++) {
    const y = topLeft.py + (h / 5) * i + 18;
    const sheen = ctx.createLinearGradient(0, y, 0, y + 46);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.13)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(topLeft.px, y, w, 46);
  }
  ctx.restore();

  const line = (x1, y1, x2, y2, color, width) => {
    const a = worldToPx(x1, y1);
    const b = worldToPx(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.px, a.py);
    ctx.lineTo(b.px, b.py);
    ctx.stroke();
  };

  drawHouse(ctx, VIEW.sheetCentreX, worldToPx(0, 0).py, VIEW.scale);

  // Centre, tee, hog and back lines.
  line(0, SHEET.topY, 0, SHEET.bottomY, 'rgba(30,90,140,0.35)', 2);
  line(-SHEET.halfWidth, 0, SHEET.halfWidth, 0, 'rgba(30,90,140,0.45)', 2);
  line(-SHEET.halfWidth, SHEET.hogLineY, SHEET.halfWidth, SHEET.hogLineY, 'rgba(214,60,60,0.75)', 5);
  line(-SHEET.halfWidth, SHEET.backLineY, SHEET.halfWidth, SHEET.backLineY, 'rgba(30,90,140,0.55)', 3);
  line(-SHEET.halfWidth, SHEET.topY, -SHEET.halfWidth, SHEET.bottomY, 'rgba(30,90,140,0.5)', 3);
  line(SHEET.halfWidth, SHEET.topY, SHEET.halfWidth, SHEET.bottomY, 'rgba(30,90,140,0.5)', 3);

  ctx.fillStyle = 'rgba(20,70,110,0.75)';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'left';
  const hog = worldToPx(-SHEET.halfWidth, SHEET.hogLineY);
  ctx.fillText('HOG LINE', hog.px + 8, hog.py - 8);
  const back = worldToPx(-SHEET.halfWidth, SHEET.backLineY);
  ctx.fillText('BACK LINE', back.px + 8, back.py + 18);

  // Hacks: the footholds the thrower pushes from.
  for (const side of [-1, 1]) {
    const hack = worldToPx(side * 0.16, SHEET.hackY);
    roundRect(ctx, hack.px - 9, hack.py - 16, 18, 32, 5);
    ctx.fillStyle = '#28455f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const hackLabel = worldToPx(0, SHEET.hackY);
  ctx.fillStyle = 'rgba(20,70,110,0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', hackLabel.px, hackLabel.py + 34);
}

function drawHouse(ctx, cx, cy, scale) {
  const ringColors = ['#1d7fb8', '#f4fbff', '#e4572e', '#f4fbff', '#123c5e'];
  const radii = [...SHEET.rings, 0.055];
  for (let i = 0; i < radii.length; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, radii[i] * scale, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,60,94,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Ring size labels, the way a real house is read.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `800 ${Math.max(11, scale * 0.16)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('12', cx, cy - SHEET.rings[0] * scale + scale * 0.24);
  ctx.fillStyle = 'rgba(18,60,94,0.8)';
  ctx.fillText('8', cx, cy - SHEET.rings[1] * scale + scale * 0.24);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('4', cx, cy - SHEET.rings[2] * scale + scale * 0.24);
}

function drawBrushTrails(ctx, state) {
  for (const trail of state.brushTrails) {
    const alpha = Math.max(0, 0.5 * (1 - trail.age / 14));
    if (alpha <= 0.01 || trail.points.length < 2) continue;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.points.length; i++) {
      const a = worldToPx(trail.points[i - 1].x, trail.points[i - 1].y);
      const b = worldToPx(trail.points[i].x, trail.points[i].y);
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
      ctx.strokeStyle = `rgba(150,205,240,${alpha * 0.8})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
    }
  }
}

export function drawStone(ctx, px, py, radiusPx, teamIndex, angle, options = {}) {
  const team = TEAMS[teamIndex];
  ctx.save();
  ctx.translate(px, py);
  // Shadow.
  ctx.beginPath();
  ctx.ellipse(3, radiusPx * 0.32, radiusPx * 0.98, radiusPx * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,40,70,0.30)';
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(-radiusPx * 0.35, -radiusPx * 0.4, radiusPx * 0.2, 0, 0, radiusPx);
  body.addColorStop(0, '#fdfefe');
  body.addColorStop(0.55, '#cfd9de');
  body.addColorStop(1, '#8fa3ad');
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,70,90,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Speckled granite.
  const rand = seededRandom(teamIndex * 1000 + Math.round(radiusPx));
  ctx.fillStyle = 'rgba(90,115,130,0.35)';
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * radiusPx * 0.86;
    ctx.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.6, 1.6);
  }
  // Team band.
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = team.color;
  ctx.lineWidth = radiusPx * 0.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = '#eef4f6';
  ctx.fill();
  // Handle, rotated by the stone's spin.
  ctx.rotate(angle);
  roundRect(ctx, -radiusPx * 0.52, -radiusPx * 0.17, radiusPx * 1.04, radiusPx * 0.34, radiusPx * 0.16);
  const handle = ctx.createLinearGradient(0, -radiusPx * 0.2, 0, radiusPx * 0.2);
  handle.addColorStop(0, team.color);
  handle.addColorStop(1, team.deep);
  ctx.fillStyle = handle;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radiusPx * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = '#f7fbfc';
  ctx.fill();
  ctx.restore();

  if (options.counting) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radiusPx + 6 + Math.sin(options.pulse || 0) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.restore();
  }
  if (options.shot) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radiusPx + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 214, 64, 0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCurler(ctx, px, py, teamIndex, pose) {
  const team = TEAMS[teamIndex];
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = 'rgba(10,40,70,0.25)';
  ctx.beginPath();
  ctx.ellipse(4, 16, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Sliding leg and trailing leg.
  ctx.strokeStyle = '#1d2b3a';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(-4, -20);
  ctx.moveTo(2, 4);
  ctx.lineTo(16, 20);
  ctx.stroke();
  // Torso leaning into the delivery.
  ctx.strokeStyle = team.deep;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(pose.lean, -18);
  ctx.stroke();
  // Head with team cap.
  ctx.beginPath();
  ctx.arc(pose.lean, -27, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pose.lean, -29, 8.5, Math.PI, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  // Arm to the stone / broom.
  ctx.strokeStyle = team.deep;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pose.lean, -14);
  ctx.lineTo(pose.handX, pose.handY);
  ctx.stroke();
  ctx.restore();
}

function drawSweeper(ctx, px, py, teamIndex, phase, flip) {
  const team = TEAMS[teamIndex];
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(flip, 1);
  ctx.fillStyle = 'rgba(10,40,70,0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 18, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const stride = Math.sin(phase) * 7;
  ctx.strokeStyle = '#1d2b3a';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(-6 + stride, 20);
  ctx.moveTo(0, 4);
  ctx.lineTo(8 - stride, 20);
  ctx.stroke();
  ctx.strokeStyle = team.deep;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(-6, -14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-8, -22, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-8, -24, 8, Math.PI, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  // Broom sweeping across the ice in front of the stone.
  const sweepX = -26 + Math.sin(phase * 2.2) * 9;
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(sweepX, 16);
  ctx.stroke();
  roundRect(ctx, sweepX - 13, 13, 26, 8, 3);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.restore();
}

function drawAimPreview(ctx, state) {
  if (!state.previewPath || state.previewPath.length < 2) return;
  const team = TEAMS[state.turnTeam];
  ctx.save();
  for (let i = 1; i < state.previewPath.length; i++) {
    const p = state.previewPath[i];
    const { px, py } = worldToPx(p.x, p.y);
    const fade = 1 - i / state.previewPath.length;
    ctx.beginPath();
    ctx.arc(px, py, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.globalAlpha = 0.25 + fade * 0.65;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const end = state.previewPath[state.previewPath.length - 1];
  const ghost = worldToPx(end.x, end.y);
  ctx.beginPath();
  ctx.arc(ghost.px, ghost.py, STONE_RADIUS * VIEW.scale, 0, Math.PI * 2);
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function panel(ctx, x, y, w, h, title) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(8, 26, 44, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 200, 245, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = 'rgba(170, 220, 250, 0.9)';
    ctx.font = `800 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 18, y + 28);
  }
}

function drawTopBar(ctx, state) {
  roundRect(ctx, 18, 14, VIEW.width - 36, 56, 16);
  ctx.fillStyle = 'rgba(6, 20, 36, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 200, 245, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 25px ${FONT}`;
  ctx.fillText('FROST & EMBER', 38, 50);
  ctx.fillStyle = 'rgba(170,220,250,0.85)';
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('C U R L I N G   C L U B', 40, 66);

  const pill = (cx, label, value, color) => {
    roundRect(ctx, cx - 92, 24, 184, 38, 19);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,215,250,0.35)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(170,220,250,0.9)';
    ctx.font = `800 11px ${FONT}`;
    ctx.fillText(label, cx, 39);
    ctx.fillStyle = color || '#ffffff';
    ctx.font = `900 18px ${FONT}`;
    ctx.fillText(value, cx, 58);
  };
  pill(520, 'END', `${Math.min(state.end, state.totalEnds)} / ${state.totalEnds}`);
  pill(716, 'HAMMER', TEAMS[state.hammerTeam].name, TEAMS[state.hammerTeam].color);
  pill(912, 'SCORE', `${TEAMS[0].short} ${state.totals[0]} — ${state.totals[1]} ${TEAMS[1].short}`);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText(state.phase === 'title' ? 'WELCOME TO THE RINK' : `${TEAMS[state.turnTeam].name} TO THROW`, 1242, 48);
}

function drawScoreboard(ctx, state) {
  panel(ctx, 28, 100, 376, 252, 'SCOREBOARD');
  const x0 = 46;
  const colW = state.totalEnds > 8 ? 24 : 27;
  ctx.font = `800 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(170,220,250,0.85)';
  ctx.fillText('END', x0 + 34, 150);
  for (let e = 0; e < state.totalEnds; e++) {
    ctx.fillStyle = e + 1 === state.end ? '#ffd640' : 'rgba(170,220,250,0.85)';
    ctx.fillText(String(e + 1), x0 + 118 + e * colW, 150);
  }
  ctx.fillText('TOT', x0 + 124 + state.totalEnds * colW, 150);

  for (let teamIndex = 0; teamIndex < 2; teamIndex++) {
    const y = 188 + teamIndex * 52;
    const team = TEAMS[teamIndex];
    ctx.beginPath();
    ctx.arc(x0 + 12, y - 6, 9, 0, Math.PI * 2);
    ctx.fillStyle = team.color;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText(team.name, x0 + 28, y);
    if (state.hammerTeam === teamIndex) {
      ctx.fillStyle = '#ffd640';
      ctx.font = `900 12px ${FONT}`;
      ctx.fillText('HAMMER', x0 + 28, y + 18);
    }
    ctx.textAlign = 'center';
    ctx.font = `800 17px ${FONT}`;
    for (let e = 0; e < state.totalEnds; e++) {
      const value = state.endScores[teamIndex][e];
      ctx.fillStyle = value === undefined ? 'rgba(255,255,255,0.28)' : '#ffffff';
      ctx.fillText(value === undefined ? '·' : String(value), x0 + 118 + e * colW, y);
    }
    ctx.fillStyle = '#ffd640';
    ctx.font = `900 21px ${FONT}`;
    ctx.fillText(String(state.totals[teamIndex]), x0 + 124 + state.totalEnds * colW, y);
  }

  // Stones remaining this end, as a rack of mini stones.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('STONES LEFT', x0, 306);
  for (let teamIndex = 0; teamIndex < 2; teamIndex++) {
    const y = 306 + teamIndex * 0; // both racks share the row, split by side
    void y;
    const startX = teamIndex === 0 ? x0 + 100 : x0 + 226;
    for (let i = 0; i < 8; i++) {
      const px = startX + i * 16;
      ctx.beginPath();
      ctx.arc(px, 300, 7, 0, Math.PI * 2);
      if (i < state.stonesLeft[teamIndex]) {
        ctx.fillStyle = TEAMS[teamIndex].color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = TEAMS[0].color;
  ctx.font = `900 12px ${FONT}`;
  ctx.fillText(TEAMS[0].short, x0 + 100, 326);
  ctx.fillStyle = TEAMS[1].color;
  ctx.fillText(TEAMS[1].short, x0 + 226, 326);
}

function drawMessageCard(ctx, state) {
  panel(ctx, 28, 368, 376, 150, 'THE CALL');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 24px ${FONT}`;
  wrapText(ctx, state.message, 46, 434, 340, 30, 2);
  ctx.fillStyle = 'rgba(205,235,255,0.88)';
  ctx.font = `600 15px ${FONT}`;
  wrapText(ctx, state.subMessage, 46, 492, 340, 21, 2);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawShotCard(ctx, state) {
  panel(ctx, 876, 100, 376, 352, 'SHOT CONTROL');
  const x = 900;
  const width = 328;

  // Weight meter with the three shot zones.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('WEIGHT', x, 152);
  const meterY = 164;
  const zones = [
    { to: 1.78, label: 'GUARD', color: '#3fa7d6' },
    { to: 2.62, label: 'DRAW', color: '#2fd6a3' },
    { to: WEIGHT.max, label: 'TAKE-OUT', color: '#ff7a3c' },
  ];
  const weightFraction = (w) => {
    const stops = [[WEIGHT.min, 0], [1.78, 0.24], [2.62, 0.58], [WEIGHT.max, 1]];
    for (let i = 1; i < stops.length; i++) {
      if (w <= stops[i][0]) {
        const [w0, f0] = stops[i - 1];
        const [w1, f1] = stops[i];
        return f0 + ((w - w0) / (w1 - w0)) * (f1 - f0);
      }
    }
    return 1;
  };
  let from = WEIGHT.min;
  for (const zone of zones) {
    const zx = x + weightFraction(from) * width;
    const zw = (weightFraction(zone.to) - weightFraction(from)) * width;
    roundRect(ctx, zx, meterY, zw - 3, 26, 7);
    ctx.fillStyle = zone.color;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#06263a';
    ctx.font = `900 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(zone.label, zx + zw / 2 - 1, meterY + 17);
    from = zone.to;
  }
  const needleX = x + weightFraction(state.weight) * width;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(needleX, meterY - 8);
  ctx.lineTo(needleX - 7, meterY - 20);
  ctx.lineTo(needleX + 7, meterY - 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(needleX - 1.5, meterY - 4, 3, 34);

  // Curl dial.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('HANDLE (CURL)', x, 232);
  const dialCx = x + width / 2;
  const dialCy = 286;
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, 44, Math.PI * 0.85, Math.PI * 2.15);
  ctx.strokeStyle = 'rgba(160,215,250,0.4)';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (let v = -2; v <= 2; v++) {
    const a = Math.PI * 1.5 + v * 0.62;
    ctx.fillStyle = 'rgba(205,235,255,0.9)';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(v === 0 ? '0' : v > 0 ? `+${v}` : String(v), dialCx + Math.cos(a) * 60, dialCy + Math.sin(a) * 60 + 5);
  }
  const needleAngle = Math.PI * 1.5 + state.spin * 0.62;
  ctx.strokeStyle = TEAMS[state.turnTeam].color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(dialCx, dialCy);
  ctx.lineTo(dialCx + Math.cos(needleAngle) * 38, dialCy + Math.sin(needleAngle) * 38);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = 'rgba(205,235,255,0.9)';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(state.spin === 0 ? 'straight handle' : state.spin > 0 ? 'curls right' : 'curls left', dialCx, dialCy + 66);

  // Aim readout.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('AIM', x, 384);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 16px ${FONT}`;
  const aimCm = Math.round(Math.tan(state.aimAngle) * (SHEET.releaseY) * 100);
  ctx.fillText(aimCm === 0 ? 'dead centre' : `${Math.abs(aimCm)} cm ${aimCm > 0 ? 'right' : 'left'} of centre`, x + 52, 384);
  ctx.fillStyle = 'rgba(205,235,255,0.85)';
  ctx.font = `600 13.5px ${FONT}`;
  ctx.fillText('Mouse aims · wheel sets handle · hold to charge', x, 412);
  ctx.fillText('←/→ aim · Q/E handle · SPACE throw & sweep', x, 434);
}

function drawHouseCam(ctx, state) {
  panel(ctx, 876, 592, 376, 176, 'HOUSE CAM');
  const cx = 1064;
  const cy = 688;
  const scale = 31;
  ctx.save();
  roundRect(ctx, 892, 624, 344, 116, 12);
  ctx.clip();
  ctx.fillStyle = '#dceef9';
  ctx.fillRect(892, 624, 344, 116);
  drawHouse(ctx, cx, cy, scale);
  for (const stone of state.stones) {
    if (!stone.inPlay) continue;
    if (Math.abs(stone.x) > 3.4 || stone.y < -2.6 || stone.y > 2.6) continue;
    drawStone(ctx, cx + stone.x * scale, cy + stone.y * scale, STONE_RADIUS * scale, stone.team, stone.angle, {
      counting: state.countingIds.has(stone.id),
      pulse: state.time * 4,
    });
  }
  ctx.restore();
  const shot = state.stones.filter((s) => s.inPlay).sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(205,235,255,0.92)';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(
    shot ? `Shot stone: ${TEAMS[shot.team].name}, ${(distanceToTee(shot) * 100).toFixed(0)} cm from the tee` : 'The house is empty',
    cx,
    758,
  );
}

function drawButtons(ctx, state) {
  for (const button of visibleButtons(state)) {
    const active =
      (button.id === 'ends4' && state.totalEnds === 4) ||
      (button.id === 'ends8' && state.totalEnds === 8) ||
      (button.id === 'throw' && state.phase === 'charge') ||
      (button.id === 'sweep' && state.sweeping);
    const hover = state.mouse.x >= button.x && state.mouse.x <= button.x + button.w &&
      state.mouse.y >= button.y && state.mouse.y <= button.y + button.h;
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    const grad = ctx.createLinearGradient(0, button.y, 0, button.y + button.h);
    if (active) {
      grad.addColorStop(0, '#ffd640');
      grad.addColorStop(1, '#f0a832');
    } else if (button.id === 'play' || button.id === 'nextEnd' || button.id === 'again') {
      grad.addColorStop(0, '#22c8b2');
      grad.addColorStop(1, '#0e7d8c');
    } else {
      grad.addColorStop(0, hover ? '#1d4a6e' : '#163a58');
      grad.addColorStop(1, '#0e2a44');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,225,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#4a2f00' : '#ffffff';
    ctx.font = `900 ${button.h > 54 ? 21 : 14.5}px ${FONT}`;
    ctx.textAlign = 'center';
    const label = button.id === 'sound' ? (state.muted ? 'SOUND OFF' : 'SOUND ON') : button.label;
    ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 6);
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const { px, py } = worldToPx(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state) {
  if (!['title', 'endSummary', 'matchOver'].includes(state.phase)) return;
  ctx.fillStyle = 'rgba(4, 14, 26, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cardX = 340;
  const cardW = 600;
  roundRect(ctx, cardX, 150, cardW, 520, 24);
  const grad = ctx.createLinearGradient(0, 150, 0, 670);
  grad.addColorStop(0, 'rgba(13,42,68,0.97)');
  grad.addColorStop(1, 'rgba(7,24,42,0.97)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,215,250,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';

  if (state.phase === 'title') {
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText('FROST & EMBER', 640, 238);
    ctx.fillStyle = TEAMS[0].color;
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText('C U R L I N G   C L U B', 640, 276);
    ctx.fillStyle = 'rgba(220,242,255,0.94)';
    ctx.font = `600 17px ${FONT}`;
    const lines = [
      'You skip AURORA against the EMBER club. Eight stones each,',
      'last stone (the hammer) wins ends — closest to the tee scores.',
      '',
      'Mouse aims, wheel sets the handle, hold to charge weight,',
      'release to deliver, then hold again to sweep your stone home.',
      'Keyboard: ←/→ aim · Q/E handle · SPACE throw & sweep · M mute',
      '',
      `Difficulty ${state.difficulty} of 3 — press 1, 2 or 3 to change.`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, 640, 322 + i * 26));
  } else if (state.phase === 'endSummary') {
    ctx.fillStyle = 'rgba(170,220,250,0.95)';
    ctx.font = `900 20px ${FONT}`;
    ctx.fillText(`END ${state.end} COMPLETE`, 640, 226);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 44px ${FONT}`;
    wrapText(ctx, state.message, 640, 292, 520, 52, 2);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillStyle = TEAMS[0].color;
    ctx.fillText(`AURORA  ${state.totals[0]}`, 520, 420);
    ctx.fillStyle = TEAMS[1].color;
    ctx.fillText(`EMBER  ${state.totals[1]}`, 760, 420);
    ctx.fillStyle = 'rgba(220,242,255,0.92)';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(state.subMessage, 640, 472);
    ctx.fillText(`Hammer next end: ${TEAMS[state.hammerTeam].name}`, 640, 502);
  } else {
    const winner = state.totals[0] === state.totals[1] ? -1 : state.totals[0] > state.totals[1] ? 0 : 1;
    ctx.fillStyle = 'rgba(170,220,250,0.95)';
    ctx.font = `900 20px ${FONT}`;
    ctx.fillText('MATCH COMPLETE', 640, 226);
    ctx.fillStyle = winner === -1 ? '#ffffff' : TEAMS[winner].color;
    ctx.font = `900 50px ${FONT}`;
    ctx.fillText(winner === -1 ? 'A DRAWN MATCH' : `${TEAMS[winner].name} WINS`, 640, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText(`${state.totals[0]} — ${state.totals[1]}`, 640, 364);
    ctx.fillStyle = 'rgba(220,242,255,0.92)';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(state.subMessage, 640, 430);
    ctx.fillText('Good curling. The ice is yours again whenever you are ready.', 640, 462);
  }
}

function drawHintBar(ctx, state) {
  panel(ctx, 28, 534, 376, 234, 'HOW TO PLAY');
  const hints = {
    aim: 'Move the mouse to aim at the broom. Wheel or Q/E sets the handle. Hold SPACE or the mouse to charge weight, release to deliver.',
    charge: 'Release to deliver — the needle is your weight. Draw weight stops near the tee.',
    slide: state.turnTeam === 0
      ? 'Hold SPACE or the mouse to SWEEP: brushing cuts friction and curl, so the stone runs straighter and farther.'
      : 'Ember is sweeping its stone home…',
    aiThink: 'The Ember skip is reading the house and weighing draw, guard and take-out.',
    settled: 'Counting stones are ringed. The scoring team gives up the hammer.',
  };
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(225,245,255,0.96)';
  ctx.font = `600 15.5px ${FONT}`;
  wrapText(ctx, hints[state.phase] || 'Closest to the tee scores. Last stone — the hammer — wins ends.', 46, 578, 340, 22, 4);
  ctx.fillStyle = 'rgba(170,220,250,0.9)';
  ctx.font = `700 13.5px ${FONT}`;
  const lines = [
    '←/→ aim · Q/E handle · W/S weight · Enter throw',
    'SPACE charge & sweep · 1–3 difficulty · M mute · N title',
    'Guard the shot stone, bury draws, peel their guards.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 46, 686 + i * 24));
}

export function drawScene(ctx, state) {
  drawBackdrop(ctx, state);
  drawSheet(ctx);
  drawBrushTrails(ctx, state);

  if (state.phase === 'aim' || state.phase === 'charge') drawAimPreview(ctx, state);

  // Stones, far ones first so overlaps read naturally.
  const sorted = [...state.stones].filter((s) => s.inPlay).sort((a, b) => a.y - b.y);
  const shotStone = sorted.length
    ? [...sorted].sort((a, b) => distanceToTee(a) - distanceToTee(b))[0]
    : null;
  for (const stone of sorted) {
    const { px, py } = worldToPx(stone.x, stone.y);
    drawStone(ctx, px, py, STONE_RADIUS * VIEW.scale, stone.team, stone.angle, {
      counting: state.countingIds.has(stone.id),
      shot: shotStone === stone && state.phase !== 'title',
      pulse: state.time * 4,
    });
  }
  drawParticles(ctx, state);

  // The thrower at the hack while aiming; sweepers beside a live stone.
  if (state.phase === 'aim' || state.phase === 'charge') {
    const hack = worldToPx(0.34, SHEET.hackY - 0.1);
    drawCurler(ctx, hack.px, hack.py, state.turnTeam, { lean: -6, handX: -24, handY: -2 });
    const ready = worldToPx(0, SHEET.releaseY);
    drawStone(ctx, ready.px, ready.py, STONE_RADIUS * VIEW.scale, state.turnTeam, state.spin * 0.5);
  }
  if (state.sweepStone && state.sweepStone.inPlay) {
    const stone = state.sweepStone;
    const { px, py } = worldToPx(stone.x, stone.y);
    drawSweeper(ctx, px - 44, py - 6, stone.team, state.time * 7, 1);
    drawSweeper(ctx, px + 44, py - 6, stone.team, state.time * 7 + 2.4, -1);
  }

  drawTopBar(ctx, state);
  drawScoreboard(ctx, state);
  drawMessageCard(ctx, state);
  drawShotCard(ctx, state);
  drawHouseCam(ctx, state);
  drawHintBar(ctx, state);
  drawOverlay(ctx, state);
  drawButtons(ctx, state);
}
