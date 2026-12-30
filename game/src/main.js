// Frost & Ember Curling — match state machine and game loop.
// A complete curling match: ends, hammer, alternating delivery, draw /
// guard / take-out weights, sweeping that bends the line, an AI skip,
// end scoring with counting stones, and a match result. Screenshot
// presets (?shot=aim|sweep|house|score) freeze real game states so the
// entry's screenshots are honest renders of this code.

import { SHEET, STONES_PER_TEAM, TEAMS, VIEW, WEIGHT, pxToWorld } from './config.js';
import {
  anyMoving,
  applyOutOfPlay,
  makeStone,
  scoreEnd,
  simulateShot,
  stepPhysics,
  stoneSpeed,
} from './physics.js';
import { chooseAiShot } from './ai.js';
import { attachInput } from './input.js';
import { drawScene } from './render.js';
import {
  isMuted,
  playBlank,
  playClack,
  playClick,
  playRelease,
  playScore,
  playSweepSwish,
  setMuted,
  setRumble,
  unlockAudio,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const state = {
  phase: 'title',
  time: 0,
  frozen: false,
  stones: [],
  end: 1,
  totalEnds: 8,
  hammerTeam: 0,
  turnTeam: 1,
  stonesLeft: [STONES_PER_TEAM, STONES_PER_TEAM],
  endScores: [[], []],
  totals: [0, 0],
  aimAngle: 0,
  spin: 1,
  weight: WEIGHT.draw,
  previewPath: null,
  countingIds: new Set(),
  brushTrails: [],
  particles: [],
  message: 'Welcome to Frost & Ember',
  subMessage: 'Eight stones each. Closest to the tee scores.',
  mouse: { x: -100, y: -100 },
  sweeping: false,
  sweepStone: null,
  muted: false,
  difficulty: 2,
};

let activeStone = null;
let activeShot = null;
let chargeDirection = 1;
let aiTimer = 0;
let settleTimer = 0;
let sweepHeld = false;
let swishTimer = 0;
let trailTimer = 0;
let currentTrail = null;
const heldKeys = new Set();

function setMessage(message, subMessage) {
  state.message = message;
  if (subMessage !== undefined) state.subMessage = subMessage;
  statusLine.textContent = `${message}. ${state.subMessage}`;
}

function refreshCounting() {
  const result = scoreEnd(state.stones);
  state.countingIds = new Set(result.counting.map((s) => s.id));
  return result;
}

function refreshPreview() {
  if (state.phase !== 'aim' && state.phase !== 'charge' && state.phase !== 'aiDeliver') {
    state.previewPath = null;
    return;
  }
  const sim = simulateShot(state.stones, state.turnTeam, state.aimAngle, state.weight, state.spin, null);
  state.previewPath = sim.path;
}

function startMatch() {
  state.end = 1;
  state.totals = [0, 0];
  state.endScores = [[], []];
  state.hammerTeam = 0; // Aurora starts with last stone
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [STONES_PER_TEAM, STONES_PER_TEAM];
  state.brushTrails = [];
  state.particles = [];
  state.countingIds = new Set();
  activeStone = null;
  state.sweepStone = null;
  state.sweeping = false;
  state.turnTeam = 1 - state.hammerTeam;
  setMessage(
    `End ${state.end} — ${TEAMS[state.hammerTeam].name} has the hammer`,
    `${TEAMS[state.turnTeam].name} throws first. Last stone wins ends.`,
  );
  beginTurn();
}

function shotCallName(weight) {
  if (weight < 1.78) return 'Guard weight';
  if (weight < 2.62) return 'Draw weight';
  if (weight < 3.4) return 'Hit weight';
  return 'Take-out weight';
}

function beginTurn() {
  refreshCounting();
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd();
    return;
  }
  const team = TEAMS[state.turnTeam];
  if (team.human) {
    state.phase = 'aim';
    state.weight = WEIGHT.draw;
    state.aimAngle = 0;
    if (state.spin === 0) state.spin = 1;
    const lying = scoreEnd(state.stones);
    setMessage(
      `${team.name} to throw — stone ${STONES_PER_TEAM - state.stonesLeft[0] + 1} of ${STONES_PER_TEAM}`,
      lying.team === -1
        ? 'The house is open. Draw one in and make Ember chase.'
        : lying.team === 0
          ? `Aurora lies ${lying.points}. Guard it or add another.`
          : `Ember lies ${lying.points}. Take it out or draw around it.`,
    );
    refreshPreview();
  } else {
    state.phase = 'aiThink';
    aiTimer = 1.0;
    setMessage('Ember skip is reading the house…', 'Watch the broom: it gives the call away.');
    state.previewPath = null;
  }
}

function deliver(shot) {
  const stone = makeStone(state.turnTeam, 0, SHEET.releaseY);
  stone.delivered = true;
  stone.moving = true;
  stone.spin = shot.spin;
  stone.vx = Math.sin(shot.aimAngle) * shot.weight;
  stone.vy = -Math.cos(shot.aimAngle) * shot.weight;
  state.stones.push(stone);
  state.stonesLeft[state.turnTeam]--;
  activeStone = stone;
  activeShot = shot;
  state.phase = 'slide';
  state.previewPath = null;
  currentTrail = null;
  playRelease();
  setMessage(
    `${TEAMS[state.turnTeam].name} plays the ${shot.call.toLowerCase()}`,
    state.turnTeam === 0 ? 'Hold SPACE or the mouse to sweep it home.' : 'Ember sweeps its draws hard.',
  );
}

function settleStone() {
  const removed = applyOutOfPlay(state.stones);
  const thrownRemoved = activeStone && removed.includes(activeStone);
  activeStone = null;
  activeShot = null;
  state.sweepStone = null;
  state.sweeping = false;
  setRumble(0);
  const result = refreshCounting();
  if (thrownRemoved) {
    setMessage('That one is out of play', 'Side line, back line or short of the hog — it comes off.');
  } else if (result.team !== -1) {
    setMessage(
      `${TEAMS[result.team].name} lies ${result.points}`,
      result.team === 0 ? 'Aurora is counting. Protect the shot stone.' : 'Ember is counting. Something must change.',
    );
  }
  state.turnTeam = 1 - state.turnTeam;
  beginTurn();
}

function finishEnd() {
  const result = refreshCounting();
  state.endScores[0][state.end - 1] = result.team === 0 ? result.points : 0;
  state.endScores[1][state.end - 1] = result.team === 1 ? result.points : 0;
  state.totals[0] += state.endScores[0][state.end - 1];
  state.totals[1] += state.endScores[1][state.end - 1];
  if (result.team !== -1) {
    state.hammerTeam = 1 - result.team; // scoring team gives up the hammer
    playScore(result.points);
    setMessage(
      `${TEAMS[result.team].name} scores ${result.points}`,
      result.points >= 3 ? 'A crooked number — the end rewarded the plan.' : 'Counting stones are ringed on the ice.',
    );
  } else {
    playBlank(); // blank end: hammer stays where it is
    setMessage('A blank end', 'Nobody counts, so the hammer stays put.');
  }
  state.phase = 'settled';
  settleTimer = 2.0;
}

function afterSettled() {
  if (state.end >= state.totalEnds) {
    if (state.totals[0] === state.totals[1]) {
      state.totalEnds++; // tied match: one extra end decides it
      setMessage('Tied — extra end', 'One more end, hammer as it lies. Winner takes the match.');
      state.end++;
      startEnd();
      return;
    }
    state.phase = 'matchOver';
    const winner = state.totals[0] > state.totals[1] ? 0 : 1;
    setMessage(
      `${TEAMS[winner].name} wins the match`,
      winner === 0 ? 'The Aurora club keeps the Ember Cup.' : 'Ember takes the cup this time. Run it back.',
    );
  } else {
    state.phase = 'endSummary';
  }
}

function spawnIceChips(x, y, strength) {
  const count = Math.min(26, 6 + Math.floor(strength * 14));
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.3 + Math.random() * 1.1 * strength;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.4,
      age: 0,
      life: 0.45 + Math.random() * 0.4,
      size: 1.4 + Math.random() * 2.4,
      color: '#ffffff',
    });
  }
}

function updateSlide(dt) {
  const humanStone = activeStone && TEAMS[activeStone.team].human;
  const aiSweeps =
    activeStone && !humanStone && activeShot && activeShot.sweep &&
    activeStone.y > 0.4 && stoneSpeed(activeStone) > 0.7;
  const sweepingNow = Boolean(activeStone && activeStone.moving && (aiSweeps || (humanStone && sweepHeld)));
  state.sweeping = sweepingNow;
  state.sweepStone = sweepingNow ? activeStone : null;

  if (sweepingNow) {
    trailTimer -= dt;
    if (!currentTrail) {
      currentTrail = { points: [], age: 0 };
      state.brushTrails.push(currentTrail);
    }
    if (trailTimer <= 0) {
      currentTrail.points.push({ x: activeStone.x, y: activeStone.y + 0.22 });
      if (currentTrail.points.length > 90) currentTrail.points.shift();
      trailTimer = 0.045;
    }
    swishTimer -= dt;
    if (swishTimer <= 0) {
      playSweepSwish();
      swishTimer = 0.28;
    }
  } else {
    currentTrail = null;
  }

  const substeps = 4;
  for (let i = 0; i < substeps; i++) {
    const impacts = stepPhysics(state.stones, dt / substeps, sweepingNow ? activeStone : null);
    for (const impact of impacts) {
      playClack(impact.strength);
      spawnIceChips(impact.x, impact.y, impact.strength);
    }
  }
  // Stones fully past the back or side lines leave play at once, as in
  // the real game, instead of sliding off the sheet.
  for (const stone of state.stones) {
    if (!stone.inPlay || !stone.delivered) continue;
    if (stone.y + 0.17 < SHEET.backLineY || Math.abs(stone.x) + 0.17 > SHEET.halfWidth) {
      stone.inPlay = false;
      stone.moving = false;
      spawnIceChips(stone.x, Math.max(stone.y, SHEET.backLineY), 0.5);
    }
  }
  const fastest = Math.max(0, ...state.stones.filter((s) => s.inPlay).map(stoneSpeed));
  setRumble(fastest);
  if (!anyMoving(state.stones)) settleStone();
}

function update(dt) {
  if (state.frozen) return;
  state.time += dt;
  for (const trail of state.brushTrails) trail.age += dt;
  state.brushTrails = state.brushTrails.filter((t) => t.age < 15);
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);

  if (state.phase === 'aim') {
    if (heldKeys.has('ArrowLeft')) state.aimAngle -= 0.11 * dt;
    if (heldKeys.has('ArrowRight')) state.aimAngle += 0.11 * dt;
    state.aimAngle = Math.max(-0.16, Math.min(0.16, state.aimAngle));
    if (heldKeys.size > 0) refreshPreview();
  } else if (state.phase === 'charge') {
    state.weight += chargeDirection * 1.35 * dt;
    if (state.weight >= WEIGHT.max) {
      state.weight = WEIGHT.max;
      chargeDirection = -1;
    } else if (state.weight <= WEIGHT.min) {
      state.weight = WEIGHT.min;
      chargeDirection = 1;
    }
    setMessage(`Charging — ${shotCallName(state.weight).toLowerCase()}`, 'Release to deliver. Draw weight stops near the tee.');
    refreshPreview();
  } else if (state.phase === 'aiThink') {
    aiTimer -= dt;
    if (aiTimer <= 0) {
      const shot = chooseAiShot(state, state.difficulty, Math.random);
      state.aimAngle = shot.aimAngle;
      state.weight = shot.weight;
      state.spin = shot.spin;
      activeShot = shot;
      state.phase = 'aiDeliver';
      aiTimer = 0.85;
      setMessage(`Ember calls the ${shot.call.toLowerCase()}`, `${shotCallName(shot.weight)} — here it comes.`);
      refreshPreview();
    }
  } else if (state.phase === 'aiDeliver') {
    aiTimer -= dt;
    if (aiTimer <= 0) deliver(activeShot);
  } else if (state.phase === 'slide') {
    updateSlide(dt);
  } else if (state.phase === 'settled') {
    settleTimer -= dt;
    if (settleTimer <= 0) afterSettled();
  }
}

// ---- Input callbacks -------------------------------------------------

const game = {
  state,
  onAim(point) {
    if (state.phase !== 'aim' && state.phase !== 'charge') return;
    const world = pxToWorld(point.x, point.y);
    if (world.y < SHEET.releaseY - 0.4) {
      state.aimAngle = Math.max(
        -0.16,
        Math.min(0.16, Math.atan2(world.x, SHEET.releaseY - world.y)),
      );
      refreshPreview();
    }
  },
  onWheel(direction) {
    if (state.phase !== 'aim') return;
    state.spin = Math.max(-2, Math.min(2, state.spin - direction * 0.5));
    refreshPreview();
  },
  onPress(buttonId) {
    unlockAudio();
    if (state.frozen) return;
    if (buttonId) {
      playClick();
      handleButton(buttonId, true);
      return;
    }
    if (state.phase === 'aim') startCharge();
    else if (state.phase === 'slide') sweepHeld = true;
  },
  onRelease() {
    if (state.frozen) return;
    sweepHeld = false;
    if (state.phase === 'charge') releaseThrow();
  },
  onKey(code, down) {
    unlockAudio();
    if (down) heldKeys.add(code);
    else heldKeys.delete(code);
    if (state.frozen) return;
    if (code === 'Space') {
      if (down && state.phase === 'aim') startCharge();
      else if (down && state.phase === 'slide') sweepHeld = true;
      else if (!down) {
        sweepHeld = false;
        if (state.phase === 'charge') releaseThrow();
      }
      return;
    }
    if (!down) return;
    if (code === 'KeyQ' && state.phase === 'aim') {
      state.spin = Math.max(-2, state.spin - 0.5);
      refreshPreview();
    } else if (code === 'KeyE' && state.phase === 'aim') {
      state.spin = Math.min(2, state.spin + 0.5);
      refreshPreview();
    } else if (code === 'KeyW' && state.phase === 'aim') {
      state.weight = Math.min(WEIGHT.max, state.weight + 0.07);
      refreshPreview();
    } else if (code === 'KeyS' && state.phase === 'aim') {
      state.weight = Math.max(WEIGHT.min, state.weight - 0.07);
      refreshPreview();
    } else if (code === 'Enter') {
      if (state.phase === 'aim') {
        deliver({ call: shotCallName(state.weight).replace(' weight', ''), aimAngle: state.aimAngle, weight: state.weight, spin: state.spin, sweep: false });
      } else if (state.phase === 'title') startMatch();
      else if (state.phase === 'endSummary') nextEnd();
      else if (state.phase === 'matchOver') startMatch();
    } else if (code === 'KeyM') {
      state.muted = setMuted(!isMuted());
    } else if (code === 'KeyN') {
      state.phase = 'title';
      setMessage('Welcome to Frost & Ember', 'Pick your ends and play.');
    } else if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
      state.difficulty = Number(code.slice(-1));
      if (state.phase === 'title') setMessage('Welcome to Frost & Ember', `Difficulty ${state.difficulty} of 3.`);
    }
  },
};

function startCharge() {
  state.phase = 'charge';
  state.weight = WEIGHT.min;
  chargeDirection = 1;
  refreshPreview();
}

function releaseThrow() {
  deliver({
    call: shotCallName(state.weight).replace(' weight', ''),
    aimAngle: state.aimAngle,
    weight: state.weight,
    spin: state.spin,
    sweep: false,
  });
}

function nextEnd() {
  state.end++;
  startEnd();
}

function handleButton(buttonId, down) {
  if (!down) return;
  if (buttonId === 'play') startMatch();
  else if (buttonId === 'ends4') state.totalEnds = 4;
  else if (buttonId === 'ends8') state.totalEnds = 8;
  else if (buttonId === 'nextEnd') nextEnd();
  else if (buttonId === 'again') startMatch();
  else if (buttonId === 'newGame') {
    state.phase = 'title';
    setMessage('Welcome to Frost & Ember', 'Pick your ends and play.');
  } else if (buttonId === 'sound') {
    state.muted = setMuted(!isMuted());
  } else if (buttonId === 'throw') {
    if (state.phase === 'aim') startCharge();
  } else if (buttonId === 'sweep') {
    if (state.phase === 'slide') sweepHeld = true;
  }
}

attachInput(canvas, game);

// ---- Canvas sizing ----------------------------------------------------

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  canvas.width = Math.floor(VIEW.width * dpr);
  canvas.height = Math.floor(VIEW.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---- Screenshot presets: honest frozen states of the real game -------

function presetStone(team, x, y, angle) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function presetTrail(points) {
  state.brushTrails.push({ points, age: 0.6 });
}

function applyShotPreset(name) {
  state.frozen = true;
  state.time = 12.4;
  state.end = 3;
  state.totalEnds = 8;
  state.totals = [3, 2];
  state.endScores = [[2, 1], [0, 2]];
  state.hammerTeam = 1;
  state.turnTeam = 0;
  state.stonesLeft = [3, 2];
  state.stones = [];
  presetStone(0, 0.18, -0.28, 0.7);
  presetStone(0, -0.58, 0.42, 2.1);
  presetStone(0, -0.34, 2.35, 1.2);
  presetStone(1, -0.3, -0.72, 2.8);
  presetStone(1, 0.85, -0.35, 0.4);
  presetStone(1, -0.95, 1.18, 1.9);
  presetStone(1, 0.38, 2.62, 2.4);
  presetTrail([
    { x: -0.05, y: 3.6 }, { x: -0.12, y: 3.0 }, { x: -0.2, y: 2.4 },
    { x: -0.28, y: 1.8 }, { x: -0.4, y: 1.2 }, { x: -0.5, y: 0.75 },
  ]);
  refreshCounting();

  if (name === 'aim') {
    state.phase = 'aim';
    state.aimAngle = -0.018;
    state.spin = 1;
    state.weight = WEIGHT.draw;
    setMessage('Aurora to throw — stone 6 of 8', 'Aurora lies 2. Bury a third behind the guard.');
    refreshPreview();
  } else if (name === 'sweep') {
    state.phase = 'slide';
    const live = presetStone(0, 0.1, 2.05, 1.1);
    live.moving = true;
    live.vy = -1.55;
    live.spin = 1;
    state.stonesLeft = [2, 2];
    state.sweeping = true;
    state.sweepStone = live;
    presetTrail([
      { x: 0.02, y: 4.5 }, { x: 0.04, y: 3.9 }, { x: 0.06, y: 3.3 },
      { x: 0.08, y: 2.8 }, { x: 0.1, y: 2.35 },
    ]);
    state.brushTrails[state.brushTrails.length - 1].age = 0;
    setMessage('Sweep! Sweep!', 'Brushing warms the ice — the stone runs straighter and farther.');
  } else if (name === 'house') {
    state.phase = 'settled';
    state.stonesLeft = [0, 0];
    state.endScores = [[2, 1, 2], [0, 2, 0]];
    state.totals = [5, 2];
    setMessage('Aurora scores 2', 'Counting stones are ringed. Hammer passes to Aurora.');
  } else if (name === 'score') {
    state.phase = 'endSummary';
    state.stonesLeft = [0, 0];
    state.endScores = [[2, 1, 2], [0, 2, 0]];
    state.totals = [5, 2];
    state.hammerTeam = 0;
    setMessage('Aurora scores 2', 'A draw buried behind the guard did the damage.');
  }
}

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) applyShotPreset(shotParam);

// ---- Main loop ---------------------------------------------------------

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  update(dt);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
