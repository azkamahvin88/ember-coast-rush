// Ember Coast Rush — entry point. Boots the game, runs the frame loop,
// and honours ?shot=<start|race|curve|finish> for deterministic screenshots.
import { Game } from './game.js';

window.addEventListener('error', (e) => {
  document.body.setAttribute('data-error', String(e.message || e.error || 'error'));
});

const canvas = document.getElementById('game');
const game = new Game(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.applyShot(shot);
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // The title screen wants a first frame even before the loop's first tick.
  game.frame(0.016);
}

const status = document.getElementById('status');
if (status) status.textContent = 'Ember Coast Rush loaded. Press Enter to race.';
window.__game = game;
