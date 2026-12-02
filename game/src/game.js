// Ember Coast Rush — the game itself: the state machine (title ->
// countdown -> racing -> results), arcade driving physics, seven
// rubber-banding rivals, lap timing, collisions, input, and the fixed
// screenshot states behind `?shot=`.
import {
  buildTrack, findSegment, SEGMENT_LENGTH, ROAD_WIDTH, MAX_SPEED, TOP_SPEED_KMH,
  PLAYER_Z, CAMERA_HEIGHT, LANES,
} from './track.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { buildSprites } from './sprites.js';
import { SoundEngine } from './audio.js';
import { clamp, lerp, mulberry32, formatTime, ordinal } from './rng.js';

const TOTAL_LAPS = 3;
const CENTRIFUGAL = 0.31;
const OFFROAD_DECEL = 0.55;
const ACCEL = MAX_SPEED / 3.2;
const BRAKE = MAX_SPEED * 0.9;
const DECEL = MAX_SPEED / 6;
const RIVAL_NAMES = ['Vex', 'Mira', 'Koda', 'Sable', 'Juno', 'Rook', 'Pip'];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = buildTrack();
    this.sprites = buildSprites();
    this.renderer = new Renderer(canvas, this.sprites);
    this.hud = new Hud(this.ctx);
    this.sound = new SoundEngine();
    this.keys = {};
    this.mouse = { down: false, x: 0 };
    this.phase = 'title'; // title | countdown | racing | results
    this.paused = false;
    this.time = 0;
    this.blink = true;
    this.resetRace();
    this.bindInput();
  }

  resetRace() {
    const rng = mulberry32(99);
    this.position = 0;
    this.playerX = 0;
    this.speed = 0;
    this.steer = 0;
    this.lap = 1;
    this.raceTime = 0;
    this.lapStart = 0;
    this.bestLap = 0;
    this.lastLap = 0;
    this.position_rank = 8;
    this.message = null;
    this.messageSub = null;
    this.messageUntil = 0;
    this.countdown = 3;
    this.skyOffset = 0;
    this.hillOffset = 0;
    this.shake = 0;
    this.finished = false;
    this.results = [];
    // Seven rivals on the grid ahead of the player, in two columns.
    this.cars = RIVAL_NAMES.map((name, i) => {
      const col = i % 2 === 0 ? -0.45 : 0.45;
      const row = Math.floor(i / 2);
      const z = 500 + row * 420 + (i % 2) * 60;
      return {
        name,
        spriteIndex: i,
        z,
        dist: z,
        offset: col,
        speed: 0,
        baseRatio: 0.8 + rng() * 0.13,
        mapX: 0,
        wobble: rng() * Math.PI * 2,
      };
    });
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys[e.key.toLowerCase()] = true;
      this.sound.ensure();
      if (e.key === 'Enter' || e.key === ' ') this.startRace();
      if (e.key.toLowerCase() === 'p') this.paused = !this.paused;
      if (e.key.toLowerCase() === 'm') this.sound.toggleMute();
      if (e.key.toLowerCase() === 'r') this.restart();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      this.sound.ensure();
      this.mouse.down = true;
      this.mouse.x = e.clientX;
      if (this.phase === 'title') this.startRace();
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
    });
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sound.ensure();
      this.mouse.down = true;
      this.mouse.x = e.touches[0].clientX;
      if (this.phase === 'title') this.startRace();
    }, { passive: false });
    window.addEventListener('touchend', () => {
      this.mouse.down = false;
    });
    window.addEventListener('resize', () => this.fitCanvas());
    this.fitCanvas();
  }

  fitCanvas() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.resize(w, h);
      // Resizing clears the canvas, so a frozen screenshot state repaints.
      if (this.shotMode) this.render(0);
    }
  }

  startRace() {
    if (this.phase === 'title' || this.phase === 'results') {
      this.resetRace();
      this.phase = 'countdown';
      this.countdown = 3;
      this.sound.countdown();
    }
  }

  restart() {
    if (this.phase === 'racing' || this.phase === 'results' || this.phase === 'countdown') {
      this.resetRace();
      this.phase = 'countdown';
      this.countdown = 3;
      this.sound.countdown();
    }
  }

  showMessage(main, sub, seconds) {
    this.message = main;
    this.messageSub = sub || null;
    this.messageUntil = this.time + seconds;
  }

  update(dt) {
    this.time += dt;
    this.blink = Math.floor(this.time * 2) % 2 === 0;
    if (this.phase === 'title') {
      // Idle camera drift on the title screen: a slow cruise along the coast.
      this.position = (this.position + MAX_SPEED * 0.12 * dt) % this.track.length;
      this.playerX = Math.sin(this.time * 0.2) * 0.2;
      this.updateCars(dt, true);
      this.render(0);
      return;
    }
    if (this.paused) {
      this.render(0);
      this.drawPaused();
      return;
    }
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.lapStart = 0;
        this.raceTime = 0;
        this.showMessage('GO!', null, 0.8);
      }
      this.updateCars(dt, true);
      this.render(0);
      this.sound.setEngine(0, false, false);
      return;
    }
    if (this.phase === 'results') {
      this.render(0);
      return;
    }

    // Racing.
    const speedRatio = this.speed / MAX_SPEED;
    const playerSegment = findSegment(this.track, this.position + PLAYER_Z);
    const up = this.keys['arrowup'] || this.keys['w'] || this.mouse.down;
    const down = this.keys['arrowdown'] || this.keys['s'];
    const left = this.keys['arrowleft'] || this.keys['a'];
    const right = this.keys['arrowright'] || this.keys['d'];
    let steerInput = 0;
    if (left) steerInput -= 1;
    if (right) steerInput += 1;
    if (this.mouse.down) {
      const center = this.canvas.width / 2;
      steerInput = clamp((this.mouse.x - center) / (this.canvas.width * 0.3), -1, 1);
    }
    this.steer = lerp(this.steer, steerInput, Math.min(1, dt * 8));

    const dtSpeed = dt * 2.4 * speedRatio;
    if (up) this.speed += ACCEL * dt;
    else this.speed -= DECEL * dt * 0.6;
    if (down) this.speed -= BRAKE * dt;
    // Steering, plus the centrifugal push that drags the car outward
    // on curves.
    this.playerX += dtSpeed * this.steer;
    this.playerX -= dtSpeed * speedRatio * playerSegment.curve * CENTRIFUGAL;
    // Off the road: rumble, heavy drag, and a hard speed cap.
    const offroad = Math.abs(this.playerX) > 1;
    if (offroad) {
      this.speed -= OFFROAD_DECEL * MAX_SPEED * dt * 0.4;
      if (this.speed > MAX_SPEED * 0.45) this.speed = MAX_SPEED * 0.45;
    }
    this.playerX = clamp(this.playerX, -2.2, 2.2);
    this.speed = clamp(this.speed, 0, MAX_SPEED);
    this.position += this.speed * dt;
    this.skyOffset += playerSegment.curve * dtSpeed * 0.02;
    this.hillOffset += playerSegment.curve * dtSpeed * 0.008;
    this.shake = Math.max(0, this.shake - dt * 3);

    // Lap timing: crossing the line starts the next lap, and the third
    // crossing ends the race.
    this.raceTime += dt;
    const lapNow = Math.floor(this.position / this.track.length) + 1;
    if (lapNow !== this.lap) {
      const lapTime = this.raceTime - this.lapStart;
      this.lastLap = lapTime;
      if (this.bestLap === 0 || lapTime < this.bestLap) this.bestLap = lapTime;
      this.lapStart = this.raceTime;
      this.lap = lapNow;
      if (this.lap > TOTAL_LAPS) {
        this.finishRace();
        return;
      }
      this.showMessage(
        this.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${this.lap}`,
        `Lap ${this.lap - 1} — ${formatTime(lapTime)}`,
        2.2,
      );
    }

    this.updateCars(dt, false);
    this.checkCollisions();
    this.updateRank();
    this.sound.setEngine(speedRatio, offroad, Math.abs(this.steer) > 0.8 && speedRatio > 0.5);
    const bounce = offroad ? Math.sin(this.time * 40) * 3 : Math.sin(this.time * 24) * speedRatio * 1.5;
    this.render(bounce);
  }

  updateCars(dt, holding) {
    const track = this.track;
    for (const seg of track.segments) seg.cars.length = 0;
    for (const car of this.cars) {
      const seg = findSegment(track, car.z);
      if (!holding) {
        // Rubber-banding: a rival chases harder when it is behind the
        // player, and eases off when it is ahead, so the pack stays close.
        const gap = this.position - car.dist;
        let ratio = car.baseRatio;
        if (gap > 6000) ratio += 0.06;
        else if (gap < -6000) ratio -= 0.05;
        const curveSlow = 1 - Math.min(0.3, Math.abs(seg.curve) * 0.05);
        const target = MAX_SPEED * ratio * curveSlow;
        car.speed += (target - car.speed) * Math.min(1, dt * 0.9);
        car.dist += car.speed * dt;
        car.z = car.dist % track.length;
        // Gentle lane wander.
        car.wobble += dt * 0.7;
        car.offset = clamp(car.offset + Math.sin(car.wobble) * dt * 0.12, -0.85, 0.85);
      }
      car.mapX = track.outline[Math.floor(car.z / SEGMENT_LENGTH) % track.outline.length].x;
      const carSeg = findSegment(track, car.z);
      carSeg.cars.push(car);
    }
  }

  checkCollisions() {
    for (const car of this.cars) {
      const dz = Math.abs(car.z - ((this.position + PLAYER_Z) % this.track.length));
      const wrapped = Math.min(dz, this.track.length - dz);
      if (wrapped < SEGMENT_LENGTH * 0.9 && Math.abs(car.offset - this.playerX) < 0.55) {
        this.speed *= 0.55;
        this.playerX += (this.playerX < car.offset ? -1 : 1) * 0.25;
        this.playerX = clamp(this.playerX, -2.2, 2.2);
        this.shake = 1;
        car.speed *= 0.85;
      }
    }
  }

  updateRank() {
    let rank = 1;
    for (const car of this.cars) {
      if (car.dist > this.position) rank++;
    }
    this.position_rank = rank;
  }

  finishRace() {
    this.phase = 'results';
    this.finished = true;
    this.sound.jingle();
    this.sound.setEngine(0, false, false);
    const entries = this.cars.map((c) => ({
      name: c.name,
      time: this.raceTime + (c.dist < this.position ? 1.5 + Math.random() * 6 : -(1 + Math.random() * 2)),
      isPlayer: false,
    }));
    entries.push({ name: 'YOU', time: this.raceTime, isPlayer: true });
    entries.sort((a, b) => a.time - b.time);
    const best = entries[0].time;
    this.results = entries.map((e, i) => ({
      pos: i + 1,
      name: e.name,
      time: e.time,
      gap: i === 0 ? '—' : `+${(e.time - best).toFixed(2)}s`,
      isPlayer: e.isPlayer,
    }));
    this.position_rank = this.results.find((r) => r.isPlayer).pos;
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(12,14,22,0.55)';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', ctx.canvas.width / 2, ctx.canvas.height / 2 - 20);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = '20px sans-serif';
    ctx.fillText('P to resume · R to restart', ctx.canvas.width / 2, ctx.canvas.height / 2 + 40);
  }

  render(bounce) {
    const horizon = this.renderer.drawBackground(this.skyOffset, this.hillOffset);
    const view = this.renderer.drawRoad(this, horizon);
    this.renderer.drawObjects(this, view);
    const speedRatio = this.speed / MAX_SPEED;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 8 : 0;
    this.ctx.save();
    this.ctx.translate(shakeX, 0);
    this.renderer.drawPlayerCar(this.playerX, speedRatio, this.steer, bounce || 0);
    this.ctx.restore();
    const state = this.hudState(view);
    if (this.message && this.time > this.messageUntil) this.message = null;
    this.hud.draw(state);
  }

  hudState(view) {
    const playerSegIndex = Math.floor((this.position + PLAYER_Z) / SEGMENT_LENGTH) % this.track.outline.length;
    return {
      phase: this.paused ? 'racing' : this.phase,
      lap: this.lap,
      totalLaps: TOTAL_LAPS,
      raceTime: this.raceTime,
      bestLap: this.bestLap,
      bestLapEver: this.bestLap || 0,
      position: this.position_rank,
      rivals: this.cars.length,
      speedKmh: (this.speed / MAX_SPEED) * TOP_SPEED_KMH,
      track: this.track,
      cars: this.cars,
      playerDist: this.position,
      playerMapX: this.track.outline[playerSegIndex].x,
      countdown: this.countdown,
      message: this.message,
      messageSub: this.messageSub,
      blink: this.blink,
      results: this.results,
      raceName: 'COAST GP',
    };
  }

  // ---- fixed screenshot states (?shot=start|race|curve|finish) ----
  // Each one parks the game in a single frozen frame, so the four
  // screenshots are byte-stable renders of the game's own code.
  applyShot(shot) {
    this.shotMode = shot;
    this.sound.muted = true;
    if (shot === 'start') {
      this.resetRace();
      this.phase = 'countdown';
      this.countdown = 2.4;
      // The grid: rivals lined up ahead, the player on the line.
      this.cars.forEach((c, i) => {
        const col = i % 2 === 0 ? -0.45 : 0.45;
        const row = Math.floor(i / 2);
        c.z = 1000 + row * 500;
        c.dist = c.z;
        c.offset = col;
        c.speed = 0;
      });
      this.position = 0;
      this.playerX = 0;
      this.updateCars(0, true);
      this.render(0);
    } else if (shot === 'race') {
      this.resetRace();
      this.phase = 'racing';
      this.lap = 2;
      this.raceTime = 47.32;
      this.lapStart = 21.1;
      this.bestLap = 24.18;
      this.position = this.track.length * 1.32;
      this.playerX = 0.25;
      this.speed = MAX_SPEED * 0.86;
      this.steer = 0.12;
      // Two rivals just ahead to overtake, one alongside, the rest
      // behind: mid-pack, with a race still to win.
      this.cars[0].dist = this.position + PLAYER_Z + 900;
      this.cars[0].z = this.cars[0].dist % this.track.length;
      this.cars[0].offset = -0.35;
      this.cars[1].dist = this.position + PLAYER_Z + 1600;
      this.cars[1].z = this.cars[1].dist % this.track.length;
      this.cars[1].offset = 0.4;
      this.cars[2].dist = this.position + PLAYER_Z - 500;
      this.cars[2].z = this.cars[2].dist % this.track.length;
      this.cars[2].offset = -0.6;
      for (let i = 3; i < this.cars.length; i++) {
        this.cars[i].dist = this.position + PLAYER_Z - 3200 - i * 1400;
        this.cars[i].z = ((this.cars[i].dist % this.track.length) + this.track.length) % this.track.length;
        this.cars[i].offset = (i % 2 === 0 ? -0.5 : 0.5);
      }
      this.updateCars(0, true);
      this.updateRank();
      this.render(0);
    } else if (shot === 'curve') {
      this.resetRace();
      this.phase = 'racing';
      this.lap = 3;
      this.raceTime = 68.9;
      this.lapStart = 46.2;
      this.bestLap = 23.94;
      // Park the camera just before the hairpin (segments ~510-560, at
      // the end of the palm avenue).
      this.position = 495 * SEGMENT_LENGTH;
      this.playerX = -0.3;
      this.speed = MAX_SPEED * 0.58;
      this.steer = 0.45;
      this.cars.forEach((c, i) => {
        const ahead = i < 2;
        c.dist = ahead
          ? this.position + PLAYER_Z + 2200 + i * 1600
          : this.position + PLAYER_Z - 2600 - i * 1300;
        c.z = ((c.dist % this.track.length) + this.track.length) % this.track.length;
        c.offset = i % 2 === 0 ? -0.55 : 0.55;
      });
      this.updateCars(0, true);
      this.updateRank();
      this.showMessage('FINAL LAP!', 'Lap 2 — 0:22.70', 999);
      this.render(0);
    } else if (shot === 'finish') {
      this.resetRace();
      this.phase = 'results';
      this.lap = TOTAL_LAPS;
      this.raceTime = 84.31;
      this.bestLap = 26.12;
      this.position_rank = 1;
      const base = 84.31;
      const names = ['YOU', 'Vex', 'Mira', 'Koda', 'Sable', 'Juno', 'Rook', 'Pip'];
      const gaps = [0, 1.84, 3.12, 4.55, 6.21, 7.9, 9.44, 12.08];
      this.results = names.map((n, i) => ({
        pos: i + 1,
        name: n,
        time: base + gaps[i],
        gap: i === 0 ? '—' : `+${gaps[i].toFixed(2)}s`,
        isPlayer: n === 'YOU',
      }));
      this.render(0);
    }
    window.__shotReady = true;
  }

  frame(dt) {
    this.fitCanvas();
    this.update(dt);
  }
}

export { formatTime, ordinal, TOTAL_LAPS };
