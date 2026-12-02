// Ember Coast Rush — the renderer. A pseudo-3D road: each frame the
// track's segments are projected from world space to the screen, the road
// nearest-first, the roadside sprites far-to-near, over a sunset coast
// painted in code.
import {
  SEGMENT_LENGTH, ROAD_WIDTH, DRAW_DISTANCE, CAMERA_HEIGHT, CAMERA_DEPTH, PLAYER_Z, LANES,
} from './track.js';
import { clamp, lerp } from './rng.js';

const COLORS = {
  light: { road: '#6b6f78', grass: '#c98a4b', rumble: '#e8e4da', lane: '#f5f2e8' },
  dark: { road: '#646873', grass: '#c07f42', rumble: '#c23b3b', lane: '#f5f2e8' },
};

function quad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

// Project one road point into screen space. `cameraZ` is the camera's
// position along the track; points behind the camera get a tiny z so the
// scale never divides by zero.
function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  const scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.scale = scale;
  p.screen.x = Math.round(width / 2 + scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - scale * p.camera.y * height / 2);
  p.screen.w = Math.round(scale * ROAD_WIDTH * width / 2);
}

function fogFactor(distance, density) {
  return 1 / Math.exp(distance * distance * density);
}

export class Renderer {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = sprites;
    this.width = canvas.width;
    this.height = canvas.height;
    this.sky = this.paintSky();
    this.mountains = this.paintMountains();
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.width = w;
    this.height = h;
    this.sky = this.paintSky();
    this.mountains = this.paintMountains();
  }

  paintSky() {
    const w = this.width;
    const h = this.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.ceil(h * 0.62);
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, '#2b1d52');
    grad.addColorStop(0.45, '#7a2d63');
    grad.addColorStop(0.75, '#e2603f');
    grad.addColorStop(1, '#ffb347');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, c.height);
    // Sun, low over the sea, with a warm glow around it.
    const sx = w * 0.68;
    const sy = c.height * 0.66;
    const glow = g.createRadialGradient(sx, sy, 4, sx, sy, 120);
    glow.addColorStop(0, 'rgba(255,236,170,0.95)');
    glow.addColorStop(0.35, 'rgba(255,190,90,0.55)');
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = glow;
    g.fillRect(sx - 130, sy - 130, 260, 260);
    g.fillStyle = '#ffdf8a';
    g.beginPath();
    g.arc(sx, sy, 34, 0, Math.PI * 2);
    g.fill();
    // A few soft, low clouds.
    g.fillStyle = 'rgba(255,220,200,0.22)';
    for (const [cx, cy, cw] of [[0.12, 0.2, 110], [0.3, 0.12, 80], [0.52, 0.26, 95], [0.85, 0.16, 90]]) {
      g.beginPath();
      g.ellipse(w * cx, c.height * cy, cw, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  paintMountains() {
    const w = this.width;
    const h = Math.ceil(this.height * 0.24);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#4a2a5e';
    g.beginPath();
    g.moveTo(0, h);
    const peaks = [0.55, 0.9, 0.4, 0.75, 0.5, 0.85, 0.35];
    const step = w / (peaks.length - 1);
    peaks.forEach((p, i) => g.lineTo(i * step, h * (1 - p)));
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    // Snow caps on the two tallest peaks.
    g.fillStyle = 'rgba(255,240,230,0.85)';
    g.beginPath();
    g.moveTo(step * 1 - 26, h * (1 - 0.9) + 16);
    g.lineTo(step * 1, h * (1 - 0.9));
    g.lineTo(step * 1 + 26, h * (1 - 0.9) + 16);
    g.closePath();
    g.fill();
    return c;
  }

  drawBackground(skyOffset, hillOffset) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const horizon = Math.round(h * 0.42);
    ctx.drawImage(this.sky, 0, 0, w, horizon + 4);
    // Sea band under the sky, just above the road's horizon.
    const sea = ctx.createLinearGradient(0, horizon, 0, horizon + 26);
    sea.addColorStop(0, '#e2603f');
    sea.addColorStop(1, '#7a3a5e');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, w, 26);
    // Ground base below the horizon: the road's segments paint over
    // this, so no bare-canvas gap ever shows between sea and far road.
    const ground = ctx.createLinearGradient(0, horizon + 26, 0, h);
    ground.addColorStop(0, '#c98a4b');
    ground.addColorStop(1, '#a86f38');
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon + 26, w, h - horizon - 26);
    // Mountains, two parallax layers scrolling with the road's curve.
    const mH = this.mountains.height;
    const off1 = Math.round((skyOffset % 1) * w);
    ctx.drawImage(this.mountains, -off1, horizon - mH + 8);
    ctx.drawImage(this.mountains, w - off1, horizon - mH + 8);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(this.mountains, -Math.round((hillOffset % 1) * w), horizon - mH + 14);
    ctx.drawImage(this.mountains, w - Math.round((hillOffset % 1) * w), horizon - mH + 14);
    ctx.globalAlpha = 1;
    return horizon;
  }

  // The road itself. `state` carries position, playerX, speed and track.
  drawRoad(state, horizon) {
    const ctx = this.ctx;
    const { track, position, playerX } = state;
    const w = this.width;
    const h = this.height;
    const segments = track.segments;
    const n = segments.length;
    // The camera's position wraps to one lap: segment world z runs
    // 0..length, so a segment past the line is "looped".
    const pos = position % track.length;
    const baseSegment = segments[Math.floor(pos / SEGMENT_LENGTH) % n];
    const basePercent = (pos % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerSegment = segments[Math.floor((pos + PLAYER_Z) / SEGMENT_LENGTH) % n];
    const playerPercent = ((pos + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

    let maxy = h;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    for (let s = 0; s < DRAW_DISTANCE; s++) {
      const segment = segments[(baseSegment.index + s) % n];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = fogFactor(s / DRAW_DISTANCE, 5);
      segment.clip = maxy;
      project(segment.p1, playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, pos - (segment.looped ? track.length : 0), w, h);
      project(segment.p2, playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, pos - (segment.looped ? track.length : 0), w, h);
      x += dx;
      dx += segment.curve;
      if (
        segment.p1.camera.z <= CAMERA_DEPTH ||
        segment.p2.screen.y >= segment.p1.screen.y ||
        segment.p2.screen.y >= maxy
      ) {
        continue;
      }
      this.drawSegment(segment, segment.p1.screen, segment.p2.screen);
      maxy = segment.p1.screen.y;
    }
    return { baseSegment, playerSegment, playerY, maxy };
  }

  drawSegment(segment, p1, p2) {
    const ctx = this.ctx;
    const w = this.width;
    const colors = COLORS[segment.color];
    const fog = segment.fog;
    // Haze a colour toward dusk purple as it fades into the distance.
    const shade = (hex) => {
      if (fog >= 0.98) return hex;
      const n = parseInt(hex.slice(1), 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      const f = 0.55 + 0.45 * fog;
      const mix = (v, m) => Math.round(v * f + m * (1 - f));
      return `rgb(${mix(r, 122)},${mix(g, 58)},${mix(b, 94)})`;
    };
    const stripH = p1.y - p2.y;
    // A far segment is a sliver a pixel or two tall: its rumble and lane
    // marks would float over the mountains as stray lines, so skip the
    // whole strip — the ground fill underneath already paints the sand.
    if (stripH < 3) return;
    // Sand from the horizon line down to the road.
    ctx.fillStyle = shade(colors.grass);
    ctx.fillRect(0, p2.y, w, stripH);
    quad(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, shade(colors.rumble));
    quad(ctx, p1.x - p1.w * 0.94, p1.y, p1.x + p1.w * 0.94, p1.y, p2.x + p2.w * 0.94, p2.y, p2.x - p2.w * 0.94, p2.y, shade(colors.road));
    // Lane markers, clamped to the screen: a near segment's road is far
    // wider than the screen, and an unclamped marker quad would streak
    // across the sand and sky as a stray dash.
    if (segment.color === 'light') {
      const lanew1 = (p1.w * 2) / LANES;
      const lanew2 = (p2.w * 2) / LANES;
      const clampX = (v) => Math.max(-60, Math.min(w + 60, v));
      for (let lane = 1; lane < LANES; lane++) {
        const ax1 = p1.x - p1.w + lanew1 * lane;
        const ax2 = p2.x - p2.w + lanew2 * lane;
        const hw1 = p1.w * 0.012;
        const hw2 = p2.w * 0.012;
        if (Math.max(ax1 - hw1, ax2 - hw2) < -60 || Math.min(ax1 + hw1, ax2 + hw2) > w + 60) continue;
        quad(ctx, clampX(ax1 - hw1), p1.y, clampX(ax1 + hw1), p1.y, clampX(ax2 + hw2), p2.y, clampX(ax2 - hw2), p2.y, shade(colors.lane));
      }
    }
  }

  drawGantry(segment) {
    // The checkered start/finish gantry across segment 0.
    const ctx = this.ctx;
    const p = segment.p1.screen;
    const w = p.w * 2;
    const x = p.x - p.w;
    const y = p.y - w * 0.16;
    const check = w / 16;
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#111318' : '#f5f2e8';
      ctx.fillRect(x + i * check, y, check + 1, check * 0.9);
    }
    ctx.fillStyle = '#111318';
    ctx.fillRect(x, y - 4, 6, check * 0.9 + 14);
    ctx.fillRect(x + w - 6, y - 4, 6, check * 0.9 + 14);
    ctx.fillStyle = '#ffd23e';
    ctx.font = `bold ${Math.max(9, Math.round(check * 0.55))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', p.x, y + check * 0.45);
  }

  drawSprite(sprite, segment, offset, worldW, clipY) {
    const ctx = this.ctx;
    const scale = segment.p1.screen.scale;
    const destW = worldW * scale * (this.width / 2);
    const destH = destW * (sprite.height / sprite.width);
    const destX = segment.p1.screen.x + scale * offset * ROAD_WIDTH * (this.width / 2) - destW / 2;
    const destY = segment.p1.screen.y - destH;
    if (destW < 2 || destH < 2) return;
    if (clipY !== undefined && destY + destH > clipY) {
      // Clip against the hill crest: draw only the part above clipY.
      const visible = clipY - destY;
      if (visible <= 0) return;
      const srcH = (visible / destH) * sprite.height;
      ctx.drawImage(sprite, 0, 0, sprite.width, srcH, destX, destY, destW, visible);
      return;
    }
    ctx.drawImage(sprite, destX, destY, destW, destH);
  }

  drawCarSprite(sprite, segment, offset, clipY) {
    this.drawSprite(sprite, segment, offset, 550, clipY);
  }

  drawPlayerCar(playerX, speedRatio, steer, bounce) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const carW = Math.round(w * 0.26);
    const carH = carW * (150 / 220);
    const cx = w / 2 + steer * w * 0.02 + playerX * 0;
    const cy = h - carH * 0.62 + bounce;
    // Soft shadow under the car.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + carH * 0.52, carW * 0.42, carH * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(this.sprites.player, cx - carW / 2, cy - carH / 2, carW, carH);
    // Speed lines at the edges when flat out.
    if (speedRatio > 0.75) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = h * 0.15 + i * h * 0.09;
        const len = 30 + speedRatio * 70;
        ctx.beginPath();
        ctx.moveTo(w * 0.04, y);
        ctx.lineTo(w * 0.04 + len, y);
        ctx.moveTo(w * 0.96, y);
        ctx.lineTo(w * 0.96 - len, y);
        ctx.stroke();
      }
    }
  }

  // Sprites and rival cars, far to near, so nearer ones overlap the
  // farther ones.
  drawObjects(state, view) {
    const { track } = state;
    const segments = track.segments;
    const n = segments.length;
    const baseIndex = view.baseSegment.index;
    const spriteFor = (kind) => {
      if (kind === 'palm') return this.sprites.palm;
      if (kind === 'rock') return this.sprites.rock;
      if (kind === 'bush') return this.sprites.bush;
      if (kind === 'lamp') return this.sprites.lamp;
      return this.sprites.bush;
    };
    for (let s = DRAW_DISTANCE - 1; s > 0; s--) {
      const segment = segments[(baseIndex + s) % n];
      if (segment.p1.camera.z <= CAMERA_DEPTH) continue;
      if (segment.index === 0) this.drawGantry(segment);
      for (const sprite of segment.sprites) {
        const img = sprite.kind === 'sign'
          ? (segment.index % 2 === 0 ? this.sprites.signA : this.sprites.signB)
          : spriteFor(sprite.kind);
        this.drawSprite(img, segment, sprite.offset, sprite.worldW, segment.clip);
      }
      for (const car of segment.cars) {
        const img = this.sprites.rivals[car.spriteIndex];
        this.drawCarSprite(img, segment, car.offset, segment.clip);
      }
    }
  }
}

export { clamp };
