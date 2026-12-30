// Mouse and keyboard input, translated into game callbacks.
// Mouse: move to aim, wheel for handle, hold to charge and to sweep.
// Keyboard: arrows aim, Q/E handle, SPACE charges and sweeps, plus
// match shortcuts (N new match, M mute, 1-3 difficulty, Enter confirm).

import { VIEW } from './config.js';
import { visibleButtons } from './render.js';

export function attachInput(canvas, game) {
  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  };

  const buttonAt = (point) =>
    visibleButtons(game.state).find(
      (b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h,
    ) || null;

  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(event);
    game.state.mouse = point;
    game.onAim(point);
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toLogical(event);
    game.state.mouse = point;
    const button = buttonAt(point);
    game.onPress(button ? button.id : null, point);
  });

  window.addEventListener('mouseup', () => game.onRelease());

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      game.onWheel(Math.sign(event.deltaY));
    },
    { passive: false },
  );

  const held = new Set();
  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    game.onKey(event.code, true);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    game.onKey(event.code, false);
  });

  return { held };
}
