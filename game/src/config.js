// Frost & Ember Curling — sheet geometry, teams and tuning constants.
// World units are metres. x runs across the sheet (0 = centre line),
// y runs along it: the house centre (tee) is y = 0, the hack is at
// positive y, and a delivered stone travels towards negative y.

export const SHEET = {
  halfWidth: 2.6, // side lines at x = -2.6 and x = 2.6
  backLineY: -2.0, // stones fully past this line are removed
  hogLineY: 3.9, // a stone that stops short of the hog line is removed
  hackY: 5.6,
  releaseY: 5.05, // where the stone leaves the hand
  topY: -2.35, // drawn sheet ends (a little past the lines)
  bottomY: 6.05,
  houseRadius: 1.83, // the 12-foot ring
  rings: [1.83, 1.22, 0.61, 0.15], // 12ft, 8ft, 4ft, button
};

export const STONE_RADIUS = 0.17;
export const STONES_PER_TEAM = 8;
export const DEFAULT_ENDS = 8;

// Ice tuning: friction is a constant deceleration, curl is a sideways
// acceleration that grows as the stone slows (the classic curling bend).
export const ICE = {
  friction: 0.5, // m/s^2
  curl: 0.085, // sideways m/s^2 at full spin, scaled by 1/speed late
  restitution: 0.9, // stone-on-stone bounce
  stopSpeed: 0.015,
  sweepFrictionCut: 0.3, // sweeping removes this share of friction
  sweepCurlCut: 0.55, // ... and this share of the curl
};

// Delivery weight: speed at release. Draw weight stops near the tee.
export const WEIGHT = {
  min: 1.55, // short guard
  draw: 2.28, // stops around the tee on clean ice
  max: 4.35, // firm take-out
};

export const TEAMS = [
  {
    id: 'aurora',
    name: 'AURORA',
    short: 'AUR',
    color: '#19c2c2',
    deep: '#0b6e7e',
    glow: 'rgba(64, 224, 208, 0.55)',
    human: true,
  },
  {
    id: 'ember',
    name: 'EMBER',
    short: 'EMB',
    color: '#ff7a3c',
    deep: '#a83a12',
    glow: 'rgba(255, 140, 66, 0.55)',
    human: false,
  },
];

// Canvas layout (logical pixels; the canvas scales to the window).
export const VIEW = {
  width: 1280,
  height: 800,
  topBar: 78,
  sheetCentreX: 640,
  sheetTop: 100,
  scale: 80, // pixels per metre on the sheet
};

export function worldToPx(x, y) {
  return {
    px: VIEW.sheetCentreX + x * VIEW.scale,
    py: VIEW.sheetTop + (y - SHEET.topY) * VIEW.scale,
  };
}

export function pxToWorld(px, py) {
  return {
    x: (px - VIEW.sheetCentreX) / VIEW.scale,
    y: SHEET.topY + (py - VIEW.sheetTop) / VIEW.scale,
  };
}
