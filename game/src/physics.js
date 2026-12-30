// Stone physics: sliding with friction and curl, stone-on-stone
// collisions, sweeping, out-of-play rules and end scoring.
// Pure functions over plain stone objects, so the same code drives the
// live game, the aim preview and the AI's shot search.

import { ICE, SHEET, STONE_RADIUS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0, // -2..2, sign is the curl direction, size the handle
    angle: 0, // drawn rotation of the handle
    moving: false,
    inPlay: true,
    delivered: false,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step for every stone. `sweeping` names the stone currently
// being swept (or null): sweeping warms the ice in front of it, cutting
// both friction and curl, so the stone runs farther and straighter.
export function stepPhysics(stones, dt, sweeping) {
  for (const stone of stones) {
    if (!stone.inPlay || !stone.moving) continue;
    const speed = stoneSpeed(stone);
    if (speed <= ICE.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
      continue;
    }
    const swept = sweeping === stone;
    const friction = ICE.friction * (swept ? 1 - ICE.sweepFrictionCut : 1);
    // Curl: sideways acceleration across the direction of travel. It is
    // gentle at release speed and bites as the stone slows, which is
    // what bends the last metres of a draw into the house.
    const curlAccel =
      ICE.curl *
      stone.spin *
      (swept ? 1 - ICE.sweepCurlCut : 1) *
      Math.min(2.4, 0.9 / Math.max(speed, 0.35));
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    // Perpendicular to travel; spin sign picks the side. A stone thrown
    // towards -y with positive spin curls towards +x (right, seen from
    // the hack), like a clockwise handle in the real game.
    stone.vx += (-uy * curlAccel - ux * friction) * dt;
    stone.vy += (ux * curlAccel - uy * friction) * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * speed * dt * 1.6;
    if (stoneSpeed(stone) <= ICE.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    }
  }
  return collideStones(stones);
}

// Equal-mass elastic collisions with a little energy loss. Returns the
// list of impacts ({a, b, strength}) so the caller can play the clack
// and spray ice chips.
export function collideStones(stones) {
  const impacts = [];
  const diameter = STONE_RADIUS * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= diameter) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap so stones never rest inside each other.
      const push = (diameter - dist) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const impulse = (closing * (1 + ICE.restitution)) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > ICE.stopSpeed;
      b.moving = stoneSpeed(b) > ICE.stopSpeed;
      // A struck stone picks up a whisper of the striker's handle.
      b.spin += a.spin * 0.12;
      impacts.push({ a, b, strength: closing, x: a.x + nx * STONE_RADIUS, y: a.y + ny * STONE_RADIUS });
    }
  }
  return impacts;
}

export function anyMoving(stones) {
  return stones.some((s) => s.inPlay && s.moving);
}

// Rules applied once every stone has stopped: stones touching a side
// line, fully past the back line, or short of the hog line leave play.
export function applyOutOfPlay(stones) {
  const removed = [];
  for (const stone of stones) {
    if (!stone.inPlay || !stone.delivered) continue;
    const outSide = Math.abs(stone.x) + STONE_RADIUS > SHEET.halfWidth;
    const outBack = stone.y + STONE_RADIUS < SHEET.backLineY;
    const shortOfHog = stone.y - STONE_RADIUS > SHEET.hogLineY;
    if (outSide || outBack || shortOfHog) {
      stone.inPlay = false;
      stone.moving = false;
      removed.push(stone);
    }
  }
  return removed;
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x, stone.y);
}

export function inHouse(stone) {
  return stone.inPlay && distanceToTee(stone) <= SHEET.houseRadius + STONE_RADIUS;
}

// End scoring: the team with the stone closest to the tee scores one
// point for each of its stones closer than the opponent's best.
export function scoreEnd(stones) {
  const counting = stones
    .filter(inHouse)
    .map((stone) => ({ stone, dist: distanceToTee(stone) }))
    .sort((p, q) => p.dist - q.dist);
  if (counting.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = counting[0].stone.team;
  const winners = [];
  for (const entry of counting) {
    if (entry.stone.team !== winner) break;
    winners.push(entry.stone);
  }
  return { team: winner, points: winners.length, counting: winners };
}

// Simulate a delivery on a copy of the sheet: used for the dotted aim
// preview and by the AI to test candidate shots. Returns the path of
// the thrown stone and where every stone ends up.
export function simulateShot(stones, team, aimAngle, weight, spin, sweepPlan) {
  const copies = stones.map((s) => ({ ...s }));
  const thrown = makeStone(team, 0, SHEET.releaseY);
  thrown.delivered = true;
  thrown.moving = true;
  thrown.spin = spin;
  thrown.vx = Math.sin(aimAngle) * weight;
  thrown.vy = -Math.cos(aimAngle) * weight;
  copies.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  const dt = 1 / 120;
  let t = 0;
  let touched = false;
  while (anyMoving(copies) && t < 14) {
    const sweeping = sweepPlan && sweepPlan(t, thrown) ? thrown : null;
    const impacts = stepPhysics(copies, dt, sweeping);
    if (impacts.length > 0) touched = true;
    t += dt;
    if (path.length === 0 || Math.hypot(thrown.x - path[path.length - 1].x, thrown.y - path[path.length - 1].y) > 0.12) {
      path.push({ x: thrown.x, y: thrown.y });
    }
  }
  applyOutOfPlay(copies);
  return { path, stones: copies, thrown, touched, seconds: t };
}
