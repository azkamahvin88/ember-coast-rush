// Ember Coast Rush — classic pseudo-3D renderer on a 2D canvas.
// Road segments are projected from world space to screen space with a
// perspective scale; sprites and cars are drawn far-to-near, clipped by
// hills and faded by exponential fog.
import { CAM_DEPTH, CAM_HEIGHT, DRAW_DISTANCE, MAX_SPEED, PLAYER_Z, ROAD_WIDTH, SEG_LEN, TRACK_LENGTH } from './track.js';
import { clamp as clampNum, lerp } from './rng.js';

const COLORS = {
  grassLight: '#4d7a44',
  grassDark: '#426b3c',
  roadLight: '#5d5d6b',
  roadDark: '#565664',
  rumbleLight: '#efe9dc',
  rumbleDark: '#d43d3d',
  lane: '#e9e4d6',
  haze: '#47205e',
};

function fogFactor(t) {
  return 1 - Math.exp(-3.4 * t * t);
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp(pa >> 16, pb >> 16, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

export class Renderer {
  constructor(canvas, track, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.sprites = sprites;
    this.width = 0;
    this.height = 0;
    this.sky = null;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
    this._buildSky();
  }

  _buildSky() {
    const w = this.width;
    const h = this.height;
    const horizon = Math.round(h * 0.52);
    const c = document.createElement('canvas');
    c.width = Math.max(2, w);
    c.height = Math.max(2, h);
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, horizon);
    grad.addColorStop(0, '#150833');
    grad.addColorStop(0.32, '#4a1760');
    grad.addColorStop(0.55, '#a92e63');
    grad.addColorStop(0.72, '#e8603c');
    grad.addColorStop(0.88, '#f7a83c');
    grad.addColorStop(1, '#ffd97a');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, horizon + 1);
    // low sun with glow, sitting just above the sea
    const sunX = w * 0.68;
    const sunY = horizon - h * 0.055;
    const sunR = Math.max(26, h * 0.055);
    const glow = g.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.2);
    glow.addColorStop(0, 'rgba(255,214,120,0.85)');
    glow.addColorStop(0.45, 'rgba(255,150,70,0.28)');
    glow.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = glow;
    g.fillRect(sunX - sunR * 3.4, sunY - sunR * 3.4, sunR * 6.8, sunR * 6.8);
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    g.fill();
    // sun reflection on the sea
    g.fillStyle = 'rgba(255,190,90,0.35)';
    for (let i = 0; i < 7; i++) {
      const rw = sunR * (1.6 - i * 0.16);
      g.fillRect(sunX - rw / 2, horizon + 4 + i * 5, rw, 2);
    }
    // sea band
    g.fillStyle = '#2c2a6e';
    g.fillRect(0, horizon, w, Math.max(2, h * 0.045));
    g.fillStyle = 'rgba(255,170,90,0.18)';
    g.fillRect(0, horizon, w, 2);
    // mountain silhouettes along the horizon
    g.fillStyle = '#241243';
    g.beginPath();
    g.moveTo(0, horizon);
    const peaks = [[0.06, 26], [0.16, 52], [0.28, 30], [0.4, 62], [0.52, 34], [0.86, 48], [0.95, 28]];
    for (const [fx, fh] of peaks) g.lineTo(w * fx, horizon - (fh / 100) * h * 0.12);
    g.lineTo(w, horizon);
    g.closePath();
    g.fill();
    // fill below horizon with dark ground base so no gap shows
    g.fillStyle = '#1c1030';
    g.fillRect(0, horizon + Math.max(2, h * 0.045), w, h - horizon);
    this.sky = c;
    this.horizon = horizon;
  }

  _project(p, cameraX, cameraY, cameraZ) {
    const cx = p.world.x !== undefined ? p.world.x : 0;
    p.camera = p.camera || {};
    p.camera.x = cx - cameraX;
    p.camera.y = p.world.y - cameraY;
    p.camera.z = p.world.z - cameraZ;
    const z = Math.max(p.camera.z, 0.001);
    p.screen = p.screen || {};
    p.screen.scale = CAM_DEPTH / z;
    p.screen.x = Math.round(this.width / 2 + p.screen.scale * p.camera.x * (this.width / 2));
    p.screen.y = Math.round(this.height / 2 - p.screen.scale * p.camera.y * (this.height / 2));
    p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * (this.width / 2));
  }

  _polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    const g = this.ctx;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineTo(x3, y3);
    g.lineTo(x4, y4);
    g.closePath();
    g.fill();
  }

  _drawSegment(seg) {
    const g = this.ctx;
    const p1 = seg.p1.screen;
    const p2 = seg.p2.screen;
    const light = seg.color === 'light';
    const fog = seg.fog;
    const grass = mixHex(light ? COLORS.grassLight : COLORS.grassDark, COLORS.haze, fog * 0.7);
    g.fillStyle = grass;
    g.fillRect(0, p2.y, this.width, p1.y - p2.y);
    const r1 = p1.w / 5;
    const r2 = p2.w / 5;
    const l1 = p1.w / 32;
    const l2 = p2.w / 32;
    const rumble = mixHex(light ? COLORS.rumbleLight : COLORS.rumbleDark, COLORS.haze, fog * 0.7);
    const road = mixHex(light ? COLORS.roadLight : COLORS.roadDark, COLORS.haze, fog * 0.7);
    const lane = mixHex(COLORS.lane, COLORS.haze, fog * 0.7);
    this._polygon(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
    this._polygon(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
    this._polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
    if (light) {
      const lw1 = (p1.w * 2) / 3;
      const lw2 = (p2.w * 2) / 3;
      this._polygon(p1.x - lw1 - l1, p1.y, p1.x - lw1 + l1, p1.y, p2.x - lw2 + l2, p2.y, p2.x - lw2 - l2, p2.y, lane);
      this._polygon(p1.x + lw1 - l1, p1.y, p1.x + lw1 + l1, p1.y, p2.x + lw2 + l2, p2.y, p2.x + lw2 - l2, p2.y, lane);
    }
  }

  _drawSprite(sprite, seg, offsetWorld, imgW, imgH) {
    const g = this.ctx;
    const p = seg.p1.screen;
    const destW = imgW * p.scale * (this.width / 2);
    const destH = imgH * p.scale * (this.width / 2);
    if (destW < 2 || destH < 2) return;
    const destX = p.x + p.scale * offsetWorld * (this.width / 2) - destW / 2;
    const destY = p.y - destH;
    const clipY = seg.clip;
    g.save();
    if (destY + destH > clipY) {
      g.beginPath();
      g.rect(0, 0, this.width, clipY);
      g.clip();
    }
    g.globalAlpha = Math.max(0, 1 - seg.fog * 0.85);
    g.drawImage(sprite, destX, destY, destW, destH);
    g.restore();
  }

  render(state) {
    const g = this.ctx;
    const { segments } = this.track;
    const n = segments.length;
    const position = state.position;
    const baseSegment = this.track.findSegment(position);
    const basePercent = ((position % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
    const playerSegment = this.track.findSegment(position + PLAYER_Z);
    const playerPercent = (((position + PLAYER_Z) % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
    const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);
    const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;

    g.save();
    g.translate(shakeX, shakeY);
    if (this.sky) g.drawImage(this.sky, 0, 0, this.width, this.height);

    let maxY = this.height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const playerXWorld = state.playerX * ROAD_WIDTH;
    for (let i = 0; i < DRAW_DISTANCE; i++) {
      const seg = segments[(baseSegment.index + i) % n];
      seg.looped = seg.index < baseSegment.index;
      seg.fog = fogFactor(i / DRAW_DISTANCE);
      seg.clip = maxY;
      const camZ = position - (seg.looped ? TRACK_LENGTH : 0);
      this._project(seg.p1, playerXWorld - x, playerY + CAM_HEIGHT, camZ);
      this._project(seg.p2, playerXWorld - x - dx, playerY + CAM_HEIGHT, camZ);
      x += dx;
      dx += seg.curve;
      seg.clip = maxY;
      if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
        continue;
      }
      this._drawSegment(seg);
      maxY = seg.p1.screen.y;
    }

    // Sprites and cars, far to near.
    for (let i = DRAW_DISTANCE - 1; i >= 0; i--) {
      const seg = segments[(baseSegment.index + i) % n];
      if (!seg.p1.screen || seg.p1.camera.z <= CAM_DEPTH) continue;
      for (const spr of seg.sprites) {
        const img = this.sprites[spr.type];
        if (!img) continue;
        this._drawSprite(img, seg, spr.offset * ROAD_WIDTH, spr.width, (spr.width * img.height) / img.width);
      }
      for (const car of seg.cars) {
        const img = car.sprite;
        const w = 900;
        const h = (w * img.height) / img.width;
        this._drawSprite(img, seg, car.offset * ROAD_WIDTH, w, h);
      }
    }

    // Player car, bottom centre, with a little speed bounce.
    const speedRatio = clampNum(state.speed / MAX_SPEED, 0, 1);
    const bounce = Math.sin(state.time * 28) * speedRatio * 2.5;
    const carW = this.width * 0.24;
    const carH = (carW * state.playerSprite.height) / state.playerSprite.width;
    const steerShift = (state.steer || 0) * this.width * 0.02;
    g.save();
    g.globalAlpha = 1;
    g.drawImage(state.playerSprite, this.width / 2 - carW / 2 + steerShift, this.height - carH - 6 + bounce, carW, carH);
    g.restore();
    g.restore();
  }
}
