// The Ember skip: candidate shots (draws, guards, freezes, take-outs)
// are each played out with the real physics on a copy of the sheet, the
// resulting position is valued, and the best call is thrown with a
// human-sized error that shrinks as the difficulty rises.

import { SHEET, WEIGHT } from './config.js';
import { distanceToTee, inHouse, scoreEnd, simulateShot } from './physics.js';

// How good a resting position is for `team`. Counting stones dominate,
// then shot-stone proximity, guards in front of the house, and stones
// sitting in the rings.
export function evaluatePosition(stones, team, hasHammer) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += result.points * 10 + (hasHammer && result.points >= 2 ? 4 : 0);
  else if (result.team !== -1) value -= result.points * 10 + (!hasHammer && result.points >= 1 ? 3 : 0);
  else if (!hasHammer) value += 2.5; // a blank keeps the hammer away from them

  let ownBest = Infinity;
  let oppBest = Infinity;
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const dist = distanceToTee(stone);
    if (stone.team === team) {
      ownBest = Math.min(ownBest, dist);
      if (inHouse(stone)) value += 0.9;
      if (stone.y > SHEET.houseRadius && stone.y < SHEET.hogLineY && Math.abs(stone.x) < 1.3) {
        value += 1.1; // a guard earns its keep
      }
    } else {
      oppBest = Math.min(oppBest, dist);
      if (inHouse(stone)) value -= 0.9;
    }
  }
  if (ownBest < Infinity) value += Math.max(0, 2.2 - ownBest) * 1.6;
  if (oppBest < Infinity) value -= Math.max(0, 2.2 - oppBest) * 1.6;
  return value;
}

function* drawCandidates() {
  for (const spin of [-1.5, -0.8, 0.8, 1.5]) {
    for (let aim = -0.07; aim <= 0.0701; aim += 0.014) {
      for (let weight = WEIGHT.draw - 0.34; weight <= WEIGHT.draw + 0.3; weight += 0.085) {
        yield { call: 'Draw', aimAngle: aim, weight, spin };
      }
    }
  }
}

function* guardCandidates() {
  for (const spin of [-0.9, 0.9]) {
    for (let aim = -0.05; aim <= 0.0501; aim += 0.025) {
      for (let weight = 1.58; weight <= 1.86; weight += 0.07) {
        yield { call: 'Guard', aimAngle: aim, weight, spin };
      }
    }
  }
}

function* takeoutCandidates(stones, team) {
  const targets = stones.filter(
    (s) => s.inPlay && s.team !== team && s.y < SHEET.hogLineY && Math.abs(s.x) < 2.2,
  );
  for (const target of targets) {
    const baseAim = Math.atan2(target.x, SHEET.releaseY - target.y);
    for (const spin of [-0.8, 0.8]) {
      for (const aimOffset of [-0.02, -0.008, 0.004, 0.016]) {
        for (const weight of [3.15, 3.6, 4.05]) {
          yield {
            call: inHouse(target) ? 'Take-out' : 'Peel',
            aimAngle: baseAim + aimOffset,
            weight,
            spin,
          };
        }
      }
    }
  }
}

// Pick the AI's shot. `difficulty` 1..3 sets the execution error;
// `random` is injectable so screenshot presets stay deterministic.
export function chooseAiShot(state, difficulty, random) {
  const team = state.turnTeam;
  const hasHammer = state.hammerTeam === team;
  const stonesLeft = state.stonesLeft[team];
  const candidates = [...drawCandidates(), ...guardCandidates(), ...takeoutCandidates(state.stones, team)];
  let best = null;
  for (const candidate of candidates) {
    // Late in the end with the hammer, only a scoring shot matters;
    // without it, a guard that concedes two is a poor call. The
    // position value already knows this, so just search everything.
    const sim = simulateShot(state.stones, team, candidate.aimAngle, candidate.weight, candidate.spin, null);
    let value = evaluatePosition(sim.stones, team, hasHammer);
    if (!sim.thrown.inPlay) value -= 2.2; // throwing it away is rarely right
    if (stonesLeft === 1 && hasHammer && candidate.call === 'Guard') value -= 6;
    value += (random() - 0.5) * 0.35; // break ties like a person, not a table
    if (!best || value > best.value) best = { ...candidate, value };
  }
  const errorScale = [0, 1.5, 1.0, 0.55][difficulty] ?? 1;
  const gauss = () => (random() + random() + random() - 1.5) / 1.5;
  return {
    call: best.call,
    aimAngle: best.aimAngle + gauss() * 0.006 * errorScale,
    weight: best.weight + gauss() * 0.045 * errorScale,
    spin: best.spin,
    // Ember sweeps its draws hard and leaves take-outs alone.
    sweep: best.call === 'Draw' || best.call === 'Guard',
  };
}
