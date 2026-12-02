// Ember Coast Rush — every HUD element is drawn on the canvas:
// lap + times, live position, speedometer, track progress strip,
// countdown, title screen, results table and centre toasts.
import { formatTime, ordinal } from './rng.js';

const PANEL = 'rgba(12,6,28,0.62)';
const EDGE = 'rgba(255,255,255,0.28)';
const ACCENT = '#ffd23e';
const TEXT = '#f5f0e6';
const MUTED = '#cfc4d8';

function panel(g, x, y, w, h, r = 12) {
  g.fillStyle = PANEL;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  g.strokeStyle = EDGE;
  g.lineWidth = 1;
  g.stroke();
}

function label(g, text, x, y, size, color = MUTED, align = 'left', weight = 600) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(text, x, y);
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(view, track) {
    const g = this.ctx;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    g.save();
    if (view.phase === 'title') this._title(g, w, h, view);
    if (view.phase === 'countdown' || view.phase === 'racing') {
      this._lapPanel(g, w, h, view);
      this._positionPanel(g, w, h, view);
      this._speedo(g, w, h, view);
      this._progressStrip(g, w, h, view, track);
    }
    if (view.phase === 'countdown') this._countdown(g, w, h, view);
    if (view.phase === 'results') this._results(g, w, h, view);
    if (view.message) this._toast(g, w, h, view);
    g.restore();
  }

  _lapPanel(g, w, h, v) {
    const pad = 16;
    const pw = 208;
    const ph = 92;
    panel(g, pad, pad, pw, ph);
    label(g, `LAP ${v.lap} / 3`, pad + 16, pad + 30, 22, ACCENT, 'left', 800);
    label(g, `TIME  ${formatTime(v.raceTime)}`, pad + 16, pad + 56, 15, TEXT);
    label(g, `BEST  ${formatTime(v.bestLap)}`, pad + 16, pad + 80, 15, TEXT);
  }

  _positionPanel(g, w, h, v) {
    const pad = 16;
    const pw = 190;
    const ph = 92;
    const x = w - pad - pw;
    panel(g, x, pad, pw, ph);
    const pos = `${v.rank}${ordinal(v.rank)}`;
    label(g, pos, x + pw - 16, pad + 40, 34, ACCENT, 'right', 800);
    label(g, `of ${v.totalRacers}`, x + 16, pad + 40, 15, TEXT);
    const note = v.lap >= 3 ? 'FINAL LAP' : 'EMBER COAST RUSH';
    label(g, note, x + 16, pad + 80, 14, v.lap >= 3 ? '#ff7a5c' : MUTED, 'left', 700);
  }

  _speedo(g, w, h, v) {
    const pad = 18;
    const pw = 210;
    const ph = 86;
    const x = w - pad - pw;
    const y = h - pad - ph;
    panel(g, x, y, pw, ph);
    const kmh = Math.round(v.speedKmh);
    label(g, String(kmh), x + 16, y + 52, 46, ACCENT, 'left', 800);
    label(g, 'km/h', x + 118, y + 52, 16, MUTED);
    // speed bar, green -> amber -> red near the top
    const bw = pw - 32;
    const bx = x + 16;
    const by = y + ph - 18;
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.roundRect(bx, by, bw, 8, 4);
    g.fill();
    const ratio = Math.max(0, Math.min(1, v.speedRatio));
    const hue = Math.round(120 - ratio * 120);
    g.fillStyle = `hsl(${hue} 90% 55%)`;
    if (ratio > 0.01) {
      g.beginPath();
      g.roundRect(bx, by, Math.max(8, bw * ratio), 8, 4);
      g.fill();
    }
  }

  _progressStrip(g, w, h, v, track) {
    const pad = 18;
    const pw = 250;
    const ph = 86;
    const x = pad;
    const y = h - pad - ph;
    panel(g, x, y, pw, ph);
    label(g, 'TRACK', x + 14, y + 20, 12, MUTED, 'left', 700);
    const ox = x + 14;
    const oy = y + 28;
    const ow = pw - 28;
    const oh = ph - 40;
    const pts = track.outline;
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    pts.forEach((p, i) => {
      const px = ox + p.x * ow;
      const py = oy + (1 - p.y) * oh;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.closePath();
    g.stroke();
    // finish line marker at outline point 0
    const fx = ox + pts[0].x * ow;
    const fy = oy + (1 - pts[0].y) * oh;
    g.strokeStyle = ACCENT;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(fx - 5, fy - 5);
    g.lineTo(fx + 5, fy + 5);
    g.moveTo(fx + 5, fy - 5);
    g.lineTo(fx - 5, fy + 5);
    g.stroke();
    for (const car of v.cars) {
      const idx = Math.floor(car.progress * (pts.length - 1));
      const p = pts[Math.max(0, Math.min(pts.length - 1, idx))];
      const px = ox + p.x * ow;
      const py = oy + (1 - p.y) * oh;
      g.fillStyle = car.isPlayer ? ACCENT : car.color;
      g.beginPath();
      g.arc(px, py, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      g.fill();
      if (car.isPlayer) {
        g.strokeStyle = '#111';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
  }

  _countdown(g, w, h, v) {
    const n = v.countdown;
    if (n == null) return;
    const text = n <= 0 ? 'GO!' : String(Math.ceil(n));
    g.fillStyle = n <= 0 ? '#7dff8a' : ACCENT;
    g.font = `800 ${Math.round(h * 0.22)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 18;
    g.fillText(text, w / 2, h * 0.38);
    g.shadowBlur = 0;
  }

  _title(g, w, h, v) {
    g.fillStyle = 'rgba(10,4,24,0.45)';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ACCENT;
    g.font = `800 ${Math.round(Math.min(84, w * 0.075))}px system-ui, sans-serif`;
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = 16;
    g.fillText('EMBER COAST RUSH', cx, h * 0.3);
    g.shadowBlur = 0;
    g.fillStyle = TEXT;
    g.font = `600 ${Math.round(Math.min(24, w * 0.022))}px system-ui, sans-serif`;
    g.fillText('Sunset sprint — 3 laps against 7 rivals', cx, h * 0.3 + 56);
    g.fillStyle = MUTED;
    g.font = `500 ${Math.round(Math.min(19, w * 0.017))}px system-ui, sans-serif`;
    g.fillText('↑ gas    ↓ brake    ← → steer    P pause    M mute    R restart', cx, h * 0.52);
    g.fillText('Touch or click also works — drag sideways to steer', cx, h * 0.52 + 30);
    const pulse = 0.65 + 0.35 * Math.sin(v.time * 4);
    g.fillStyle = `rgba(255,210,62,${pulse.toFixed(2)})`;
    g.font = `800 ${Math.round(Math.min(26, w * 0.024))}px system-ui, sans-serif`;
    g.fillText('PRESS ENTER TO RACE', cx, h * 0.66);
  }

  _results(g, w, h, v) {
    g.fillStyle = 'rgba(10,4,24,0.62)';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    const tableW = Math.min(560, w * 0.7);
    const x0 = cx - tableW / 2;
    const rowH = 34;
    const headY = h * 0.2;
    g.textAlign = 'center';
    g.fillStyle = ACCENT;
    g.font = '800 44px system-ui, sans-serif';
    g.fillText(v.playerRank === 1 ? 'YOU WIN!' : 'RESULTS', cx, headY);
    g.fillStyle = TEXT;
    g.font = '600 18px system-ui, sans-serif';
    g.fillText(`You finished ${v.playerRank}${ordinal(v.playerRank)} — total ${formatTime(v.playerTime)}`, cx, headY + 34);
    const tableY = headY + 62;
    panel(g, x0, tableY, tableW, rowH * 8 + 16, 12);
    v.results.forEach((row, i) => {
      const y = tableY + 16 + i * rowH + 24;
      const isPlayer = row.isPlayer;
      if (isPlayer) {
        g.fillStyle = 'rgba(255,210,62,0.14)';
        g.fillRect(x0 + 8, y - 22, tableW - 16, rowH - 4);
      }
      g.textAlign = 'left';
      g.fillStyle = isPlayer ? ACCENT : TEXT;
      g.font = `${isPlayer ? 800 : 600} 17px system-ui, sans-serif`;
      g.fillText(`${row.rank}${ordinal(row.rank)}`, x0 + 20, y);
      g.fillText(row.name, x0 + 84, y);
      g.textAlign = 'right';
      g.fillStyle = isPlayer ? ACCENT : MUTED;
      g.fillText(formatTime(row.time), x0 + tableW - 20, y);
    });
    g.textAlign = 'center';
    g.fillStyle = MUTED;
    g.font = '500 16px system-ui, sans-serif';
    g.fillText('Press R or Enter to race again', cx, tableY + rowH * 8 + 52);
  }

  _toast(g, w, h, v) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = TEXT;
    g.font = '800 34px system-ui, sans-serif';
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = 12;
    g.fillText(v.message, w / 2, h * 0.24);
    g.shadowBlur = 0;
  }
}
