// Ember Coast Rush — the HUD: lap counter, position, speed, minimap, messages,
// title screen and results table. Everything is drawn on the canvas so a
// screenshot always shows the whole game state.
import { formatTime, ordinal } from './rng.js';

export class Hud {
  constructor(ctx) {
    this.ctx = ctx;
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(12,14,22,0.62)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  draw(state) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    if (state.phase === 'title') return this.drawTitle(state);
    if (state.phase === 'results') {
      this.drawRaceHud(state);
      return this.drawResults(state);
    }
    this.drawRaceHud(state);
    if (state.phase === 'countdown') this.drawCountdown(state);
    if (state.message) this.drawMessage(state.message, state.messageSub);
  }

  drawRaceHud(state) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    // Top-left: lap counter + times.
    this.panel(16, 14, 218, 96);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${Math.min(state.lap, state.totalLaps)}/${state.totalLaps}`, 30, 52);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '16px sans-serif';
    ctx.fillText(`TIME  ${formatTime(state.raceTime)}`, 30, 78);
    ctx.fillStyle = '#b9c0cc';
    ctx.fillText(`BEST  ${state.bestLap > 0 ? formatTime(state.bestLap) : '--:--.--'}`, 30, 100);

    // Top-right: position.
    this.panel(w - 174, 14, 158, 96);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ordinal(state.position), w - 95, 56);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '16px sans-serif';
    ctx.fillText(`OF ${state.rivals + 1}`, w - 95, 80);
    ctx.fillStyle = '#b9c0cc';
    ctx.font = '13px sans-serif';
    ctx.fillText(state.lap === state.totalLaps ? 'FINAL LAP' : `RACE ${state.raceName}`, w - 95, 100);

    // Bottom-right: speed.
    this.panel(w - 214, h - 106, 198, 92);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(state.speedKmh)), w - 62, h - 44);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#b9c0cc';
    ctx.fillText('km/h', w - 28, h - 44);
    // Speed bar.
    const barW = 168;
    const ratio = Math.max(0, Math.min(1, state.speedKmh / 320));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(w - 198, h - 30, barW, 8);
    ctx.fillStyle = ratio > 0.85 ? '#ff5a3c' : '#ffd23e';
    ctx.fillRect(w - 198, h - 30, barW * ratio, 8);

    // Bottom-left: lap progress — where everyone is on this lap, with the
    // checkered flag at the end. (A pseudo-3D road has no true map: its
    // world is a winding line, not a loop, so a map would lie.)
    this.drawProgress(state, 16, h - 132, 210, 118);

    // Bottom-centre: controls hint, small.
    ctx.fillStyle = 'rgba(245,242,232,0.75)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · P pause · M sound', w / 2, h - 14);
  }

  drawProgress(state, x, y, w, h) {
    const ctx = this.ctx;
    this.panel(x, y, w, h);
    const trackLen = state.track.length;
    const frac = (d) => ((d % trackLen) + trackLen) % trackLen / trackLen;
    const px = (f) => x + 16 + f * (w - 32);
    const midY = y + h / 2 + 6;
    // The lap as a line, start at the left, checkered flag at the right.
    ctx.strokeStyle = 'rgba(245,242,232,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(0), midY);
    ctx.lineTo(px(1), midY);
    ctx.stroke();
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(px(1) - 2, midY - 14, 4, 14);
    ctx.fillStyle = '#111318';
    for (let i = 0; i < 2; i++) {
      ctx.fillRect(px(1) + 2, midY - 14 + i * 7, 7, 3.5);
      ctx.fillRect(px(1) + 9, midY - 14 + i * 7 + 3.5, 7, 3.5);
    }
    // Rivals as dots.
    for (const car of state.cars) {
      ctx.fillStyle = '#ff8a7a';
      ctx.beginPath();
      ctx.arc(px(frac(car.dist)), midY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Player as a bigger yellow dot with a dark ring.
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#111318';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px(frac(state.playerDist)), midY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b9c0cc';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP PROGRESS', x + 10, y + 18);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`LAP ${Math.min(state.lap, state.totalLaps)}/${state.totalLaps}`, x + 10, y + 40);
  }

  drawCountdown(state) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const label = state.countdown > 0.5 ? String(Math.ceil(state.countdown)) : 'GO!';
    ctx.fillStyle = 'rgba(12,14,22,0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 120px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = label === 'GO!' ? '#7dff6a' : '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 8;
    ctx.strokeText(label, w / 2, h * 0.42);
    ctx.fillText(label, w / 2, h * 0.42);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#f5f2e8';
    ctx.fillText('Get ready — first to 3 laps wins', w / 2, h * 0.42 + 90);
  }

  drawMessage(main, sub) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 7;
    ctx.strokeText(main, w / 2, h * 0.3);
    ctx.fillText(main, w / 2, h * 0.3);
    if (sub) {
      ctx.font = '20px sans-serif';
      ctx.fillStyle = '#f5f2e8';
      ctx.fillText(sub, w / 2, h * 0.3 + 44);
    }
  }

  drawTitle(state) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = 'rgba(12,14,22,0.35)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 84px sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 10;
    ctx.strokeText('EMBER COAST', w / 2, h * 0.3);
    ctx.fillText('EMBER COAST', w / 2, h * 0.3);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 84px sans-serif';
    ctx.strokeText('RUSH', w / 2, h * 0.3 + 88);
    ctx.fillText('RUSH', w / 2, h * 0.3 + 88);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('A sunset sprint around the coast — 3 laps, 7 rivals, one winner', w / 2, h * 0.3 + 158);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '18px sans-serif';
    ctx.fillText('↑ / W accelerate      ↓ / S brake      ← → / A D steer      mouse: hold to go, move to steer', w / 2, h * 0.62);
    ctx.fillText('P pause      M sound      R restart', w / 2, h * 0.62 + 30);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#7dff6a';
    ctx.fillText(state.blink ? '▶  PRESS ENTER OR CLICK TO RACE' : 'PRESS ENTER OR CLICK TO RACE', w / 2, h * 0.78);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = 'rgba(245,242,232,0.7)';
    ctx.fillText('Best lap ' + formatTime(state.bestLapEver) + '  ·  An original game — art, sounds and track drawn in code', w / 2, h - 22);
  }

  drawResults(state) {
    const ctx = this.ctx;
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.fillStyle = 'rgba(12,14,22,0.55)';
    ctx.fillRect(0, 0, w, h);
    const bw = 560;
    const bx = (w - bw) / 2;
    const by = h * 0.16;
    const bh = 430;
    this.panel(bx, by, bw, bh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(state.position === 1 ? '🏆 YOU WIN!' : `FINISH — ${ordinal(state.position)}`, w / 2, by + 58);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '18px sans-serif';
    ctx.fillText(`Total time ${formatTime(state.raceTime)}   ·   Best lap ${formatTime(state.bestLap)}`, w / 2, by + 92);
    ctx.textAlign = 'left';
    ctx.font = '19px sans-serif';
    const rows = state.results.slice(0, 8);
    rows.forEach((r, i) => {
      const y = by + 132 + i * 32;
      ctx.fillStyle = r.isPlayer ? '#ffd23e' : '#f5f2e8';
      ctx.font = (r.isPlayer ? 'bold ' : '') + '19px sans-serif';
      ctx.fillText(`${ordinal(r.pos)}`, bx + 28, y);
      ctx.fillText(r.name, bx + 92, y);
      ctx.textAlign = 'right';
      ctx.fillText(r.isPlayer ? formatTime(r.time) : r.gap, bx + bw - 28, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7dff6a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press R to race again', w / 2, by + bh - 22);
  }
}
