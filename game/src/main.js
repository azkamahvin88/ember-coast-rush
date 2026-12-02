// Ember Coast Rush — boot: builds the game, surfaces page errors, runs the
// frame loop with a capped time step. With ?shot=<name> it renders one
// deterministic staged frame instead of looping.
import { Game } from './game.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

window.addEventListener('error', (event) => {
  document.body.dataset.error = String(event.message || 'error');
});

const game = new Game(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.setShot(shot);
  game.render();
  if (statusEl) statusEl.textContent = `Ember Coast Rush screenshot state: ${shot}.`;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    game.update(dt);
    game.render();
    requestAnimationFrame(frame);
  };
  game.render();
  requestAnimationFrame(frame);
  if (statusEl) statusEl.textContent = 'Ember Coast Rush loaded. Press Enter to start the race.';
}

window.__game = game;
