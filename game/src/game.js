// Ember Coast Rush — game logic: four-phase state machine, arcade physics,
// seven named rivals with rubber-banding, laps, results, input and shots.
import { buildTrack, CAM_HEIGHT, MAX_SPEED, PLAYER_Z, ROAD_WIDTH, SEG_LEN, TOP_SPEED_KMH, TRACK_LENGTH } from './track.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { makeSprites } from './sprites.js';
import { AudioEngine } from './audio.js';
import { clamp, mulberry32, range } from './rng.js';

export const TOTAL_LAPS = 3;

const RIVALS = [
  { name: 'Vex', color: '#e53238', number: 7 },
  { name: 'Mira', color: '#2f7fe0', number: 12 },
  { name: 'Koda', color: '#2fae4e', number: 23 },
  { name: 'Sable', color: '#8a4fd0', number: 34 },
  { name: 'Juno', color: '#ef5da8', number: 45 },
  { name: 'Rook', color: '#e8e8e8', number: 56 },
  { name: 'Pip', color: '#1fb6a6', number: 67 },
];
const PLAYER_COLOR = '#ff7a1a';
const PLAYER_NAME = 'You';

function gridSpots() {
  // Two columns ahead of the player, rows stepping backwards.
  const spots = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      if (spots.length >= RIVALS.length) break;
      spots.push({ offset: col === 0 ? -0.55 : 0.55, z: 6000 + row * 4200 });
    }
  }
  return spots;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.track = buildTrack();
    this.sprites = makeSprites();
    this.renderer = new Renderer(canvas, this.track, this.sprites);
    this.hud = new Hud(canvas);
    this.audio = new AudioEngine();
    this.playerSprite = this.sprites.car(PLAYER_COLOR, 1);
    this.time = 0;
    this.paused = false;
    this.keys = {};
    this.pointerSteer = null;
    this.steer = 0;
    this.shake = 0;
    this.message = null;
    this.messageTtl = 0;
    this.reset();
    this._bindInput();
  }

  reset() {
    const rand = mulberry32(20261202);
    this.phase = 'title';
    this.position = 0;
    this.playerX = 0;
    this.speed = 0;
    this.lap = 1;
    this.raceTime = 0;
    this.lapStart = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.countdown = 3;
    this.countdownBeeped = 4;
    this.results = null;
    this.playerRank = 8;
    this.playerTime = null;
    this.shake = 0;
    this.message = null;
    this.messageTtl = 0;
    this.rivals = RIVALS.map((r, i) => {
      const spot = gridSpots()[i];
      return {
        ...r,
        sprite: this.sprites.car(r.color, r.number),
        position: spot.z,
        lap: 1,
        offset: spot.offset,
        baseOffset: spot.offset,
        baseRatio: range(rand, 0.8, 0.93),
        wobbleFreq: range(rand, 0.5, 1.1),
        wobblePhase: range(rand, 0, Math.PI * 2),
        speed: 0,
        finished: false,
      };
    });
  }

  get playerTotal() {
    return (this.lap - 1) * TRACK_LENGTH + this.position;
  }

  rivalTotal(r) {
    return (r.lap - 1) * TRACK_LENGTH + r.position;
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      this.audio.ensure();
      if (e.repeat) return;
      this.keys[e.key] = true;
      if (e.key === 'Enter' || e.key === ' ') this._pressStart();
      if (e.key === 'p' || e.key === 'P') this.paused = !this.paused;
      if (e.key === 'm' || e.key === 'M') this.audio.toggleMute();
      if (e.key === 'r' || e.key === 'R') this.reset();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key] = false;
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      if (this.phase === 'title' || this.phase === 'results') {
        this._pressStart();
        return;
      }
      this.pointerSteer = this._steerFromEvent(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.pointerSteer !== null) this.pointerSteer = this._steerFromEvent(e);
    });
    const release = () => {
      this.pointerSteer = null;
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    window.addEventListener('resize', () => this.renderer.resize());
  }

  _steerFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    return clamp((x - 0.5) * 2.4, -1, 1);
  }

  _pressStart() {
    if (this.phase === 'title' || this.phase === 'results') {
      this.reset();
      this.phase = 'countdown';
      this.countdown = 3;
      this.countdownBeeped = 4;
    }
  }

  _toast(text, seconds = 2) {
    this.message = text;
    this.messageTtl = seconds;
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;
    if (this.messageTtl > 0) {
      this.messageTtl -= dt;
      if (this.messageTtl <= 0) this.message = null;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    if (this.paused) return;

    if (this.phase === 'countdown') {
      const prev = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== prev && now >= 0 && now < this.countdownBeeped) {
        this.countdownBeeped = now;
        this.audio.countdownBeep(now === 0);
      }
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.countdown = 0;
        this._toast('GO!', 1);
      }
      return;
    }
    if (this.phase !== 'racing') return;

    this.raceTime += dt;
    const speedRatio = this.speed / MAX_SPEED;
    const seg = this.track.findSegment(this.position + PLAYER_Z);

    // --- steering input ---
    let steer = 0;
    if (this.keys.ArrowLeft) steer -= 1;
    if (this.keys.ArrowRight) steer += 1;
    if (this.pointerSteer !== null) steer = this.pointerSteer;
    this.steer = steer;

    // --- longitudinal physics ---
    if (this.keys.ArrowUp) this.speed += (MAX_SPEED / 3.2) * dt;
    else if (this.keys.ArrowDown) this.speed -= MAX_SPEED * 0.9 * dt;
    else this.speed -= (MAX_SPEED / 6) * dt;

    const offroad = Math.abs(this.playerX) > 1;
    if (offroad) {
      if (this.speed > MAX_SPEED * 0.55) this.speed -= MAX_SPEED * 1.1 * dt;
      if (this.speed > MAX_SPEED * 0.7) this.shake = Math.max(this.shake, 4);
    }
    this.speed = clamp(this.speed, 0, MAX_SPEED);

    // --- lateral physics: steering + centrifugal push out of corners ---
    const dx = dt * 2 * speedRatio;
    this.playerX += dx * steer;
    this.playerX -= dx * speedRatio * seg.curve * 0.31;
    this.playerX = clamp(this.playerX, -2, 2);

    // --- advance along the track, count laps ---
    this.position += this.speed * dt;
    if (this.position >= TRACK_LENGTH) {
      this.position -= TRACK_LENGTH;
      const lapTime = this.raceTime - this.lapStart;
      this.lastLap = lapTime;
      if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
      this.lapStart = this.raceTime;
      this.lap++;
      if (this.lap > TOTAL_LAPS) {
        this._finish();
        return;
      }
      this._toast(this.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${this.lap}`, 2);
    }

    // --- rivals: rubber-band to the player, gentle lateral wobble ---
    for (const r of this.rivals) {
      const ahead = this.rivalTotal(r) > this.playerTotal;
      const band = ahead ? 0.965 : 1.035;
      r.speed = MAX_SPEED * r.baseRatio * band;
      r.position += r.speed * dt;
      if (r.position >= TRACK_LENGTH) {
        r.position -= TRACK_LENGTH;
        r.lap++;
      }
      r.offset = r.baseOffset + Math.sin(this.time * r.wobbleFreq + r.wobblePhase) * 0.22;
      // light contact: nudge the player, cost a little speed
      const dz = r.position - this.position;
      const sameLap = r.lap === this.lap;
      if (sameLap && Math.abs(dz) < 700 && Math.abs(r.offset - this.playerX) < 0.45) {
        this.playerX += (this.playerX < r.offset ? -1 : 1) * 0.35 * dt * 10;
        this.playerX = clamp(this.playerX, -2, 2);
        this.speed = Math.max(0, this.speed - MAX_SPEED * 0.02);
        this.shake = Math.max(this.shake, 5);
      }
    }

    // --- live rank ---
    let rank = 1;
    for (const r of this.rivals) if (this.rivalTotal(r) > this.playerTotal) rank++;
    this.playerRank = rank;

    // --- audio ---
    this.audio.setSpeed(speedRatio);
    this.audio.setSkid(offroad && this.speed > MAX_SPEED * 0.35);
  }

  _finish() {
    this.phase = 'results';
    this.playerTime = this.raceTime;
    this.audio.setSpeed(0);
    this.audio.setSkid(false);
    this.audio.finishJingle();
    const rows = this.rivals.map((r) => {
      const gap = this.playerTotal - this.rivalTotal(r);
      const t = this.playerTime + gap / Math.max(1000, r.speed);
      return { name: r.name, color: r.color, time: t, isPlayer: false };
    });
    rows.push({ name: PLAYER_NAME, color: PLAYER_COLOR, time: this.playerTime, isPlayer: true });
    rows.sort((a, b) => a.time - b.time);
    rows.forEach((row, i) => {
      row.rank = i + 1;
    });
    this.results = rows;
    this.playerRank = rows.find((r) => r.isPlayer).rank;
    this._toast(this.playerRank === 1 ? 'YOU WIN!' : 'FINISH!', 3);
  }

  // Deterministic staged states for screenshots, driven by ?shot=...
  setShot(name) {
    this.reset();
    const rand = mulberry32(77);
    if (name === 'start') {
      this.phase = 'countdown';
      this.countdown = 2;
      return;
    }
    if (name === 'race') {
      this.phase = 'racing';
      this.lap = 2;
      this.lapStart = 28.4;
      this.raceTime = 47.3;
      this.bestLap = 19.8;
      this.position = 400 * SEG_LEN;
      this.speed = MAX_SPEED * 0.92;
      this.playerX = 0.2;
      this._scatterRivals(rand, 3000, 14000);
      return;
    }
    if (name === 'curve') {
      this.phase = 'racing';
      this.lap = 3;
      this.lapStart = 40.1;
      this.raceTime = 58.6;
      this.bestLap = 19.4;
      // sharp right starts at segment 485
      this.position = 483 * SEG_LEN;
      this.speed = MAX_SPEED * 0.75;
      this.playerX = -0.35;
      this._scatterRivals(rand, 2000, 11000);
      return;
    }
    if (name === 'finish') {
      this.phase = 'results';
      this.raceTime = 61.42;
      this.playerTime = 61.42;
      const times = [61.42, 62.05, 62.88, 63.41, 64.02, 64.77, 65.3, 66.14];
      const names = [PLAYER_NAME, 'Mira', 'Vex', 'Koda', 'Juno', 'Sable', 'Rook', 'Pip'];
      const colors = [PLAYER_COLOR, ...RIVALS.map((r) => r.color)];
      this.results = times.map((t, i) => ({
        name: names[i],
        color: colors[i],
        time: t,
        isPlayer: i === 0,
        rank: i + 1,
      }));
      this.playerRank = 1;
      return;
    }
    // unknown shot: stay on the title screen
    this.phase = 'title';
  }

  _scatterRivals(rand, minAhead, maxAhead) {
    this.rivals.forEach((r, i) => {
      const ahead = i % 3 !== 2;
      const dist = range(rand, minAhead, maxAhead);
      r.position = ahead
        ? (this.position + dist) % TRACK_LENGTH
        : (this.position - dist + TRACK_LENGTH) % TRACK_LENGTH;
      r.lap = this.lap;
      r.baseOffset = (i % 2 === 0 ? -0.55 : 0.55) + range(rand, -0.15, 0.15);
      r.offset = r.baseOffset;
      r.speed = MAX_SPEED * r.baseRatio;
    });
  }

  _assignCarsToSegments() {
    for (const seg of this.track.segments) seg.cars.length = 0;
    // A rival is drawn wherever its modulo-track position falls, even when
    // it is a lap ahead or behind — it is physically on that stretch of road.
    for (const r of this.rivals) {
      const seg = this.track.findSegment(r.position);
      seg.cars.push({ offset: r.offset, sprite: r.sprite });
    }
  }

  getHudView() {
    return {
      phase: this.phase,
      lap: Math.min(this.lap, TOTAL_LAPS),
      raceTime: this.raceTime,
      bestLap: this.bestLap,
      speedKmh: (this.speed / MAX_SPEED) * TOP_SPEED_KMH,
      speedRatio: this.speed / MAX_SPEED,
      rank: this.playerRank,
      totalRacers: 8,
      message: this.message,
      countdown: this.phase === 'countdown' ? this.countdown : null,
      time: this.time,
      results: this.results,
      playerRank: this.playerRank,
      playerTime: this.playerTime,
      cars: [
        { progress: this.playerTotal / (TOTAL_LAPS * TRACK_LENGTH), color: PLAYER_COLOR, isPlayer: true },
        ...this.rivals.map((r) => ({
          progress: this.rivalTotal(r) / (TOTAL_LAPS * TRACK_LENGTH),
          color: r.color,
          isPlayer: false,
        })),
      ],
    };
  }

  render() {
    this._assignCarsToSegments();
    const state = {
      position: this.position,
      playerX: this.playerX,
      speed: this.speed,
      playerSprite: this.playerSprite,
      shake: this.shake,
      time: this.time,
      steer: this.steer,
    };
    this.renderer.render(state);
    this.hud.draw(this.getHudView(), this.track);
  }
}
