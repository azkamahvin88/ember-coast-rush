// Ember Coast Rush — deterministic closed coastal loop, 950 segments.
// One lap is about 190000 world units, roughly 18-24 seconds at race speed.
import { mulberry32, range, smoothstep } from './rng.js';

export const SEG_LEN = 200;
export const SEGMENTS = 950;
export const TRACK_LENGTH = SEG_LEN * SEGMENTS;
export const LANES = 3;
export const ROAD_WIDTH = 2200;
export const DRAW_DISTANCE = 200;
export const CAM_HEIGHT = 1080;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_HEIGHT * CAM_DEPTH;
export const MAX_SPEED = SEG_LEN * 60;
export const TOP_SPEED_KMH = 320;
export const TRACK_SEED = 20261202;

// [length, curve, heightDelta, kind] — lengths add up to 950 segments.
const SECTIONS = [
  [25, 0, 0, 'straight'],   // start / finish straight, segment 0 is the line
  [85, 2, 0, 'curve'],      // gentle right
  [100, -3, 12, 'curve'],   // left climb
  [100, 4, -12, 'curve'],   // right descent
  [60, -2, 0, 'curve'],     // S left
  [60, 2, 0, 'curve'],      // S right
  [55, 0, 6, 'straight'],   // palm straight, gentle rise
  [90, 6, 0, 'curve'],      // sharp right
  [90, -4, -8, 'curve'],    // left descent
  [60, 0, 0, 'straight'],   // sunset straight
  [90, 3, 10, 'curve'],     // right climb
  [90, -3, -10, 'curve'],   // left descent
  [45, 0, 0, 'straight'],   // home straight back to the line
];

const SPRITE_WIDTH = { palm: 900, sign: 700, rock: 1050, bush: 750, lamp: 380 };

function sectionCurveAt(local, len, curve) {
  const enter = Math.max(1, Math.floor(len * 0.25));
  const exit = Math.max(1, Math.floor(len * 0.25));
  const hold = Math.max(1, len - enter - exit);
  if (local < enter) return curve * smoothstep(local / enter);
  if (local < enter + hold) return curve;
  return curve * (1 - smoothstep((local - enter - hold) / exit));
}

function scatterSprites(rand, seg, kind, index) {
  const out = [];
  const side = () => (rand() < 0.5 ? -1 : 1);
  const off = (min, max) => side() * range(rand, min, max);
  if (kind === 'straight') {
    if (rand() < 0.1) out.push({ type: 'palm', offset: off(1.3, 2.3), width: SPRITE_WIDTH.palm });
    if (rand() < 0.04) out.push({ type: 'sign', offset: off(1.25, 1.9), width: SPRITE_WIDTH.sign });
    if (rand() < 0.08) out.push({ type: 'bush', offset: off(1.3, 2.4), width: SPRITE_WIDTH.bush });
  } else {
    if (rand() < 0.07) out.push({ type: 'palm', offset: off(1.35, 2.4), width: SPRITE_WIDTH.palm });
    if (rand() < 0.05) out.push({ type: 'rock', offset: off(1.3, 2.2), width: SPRITE_WIDTH.rock });
  }
  // Lamp posts line the start straight and the home straight, every 6
  // segments, alternating sides.
  const onStart = index < 25;
  const onHome = index >= SEGMENTS - 45;
  if ((onStart || onHome) && index % 6 === 0) {
    const alt = Math.floor(index / 6) % 2 === 0 ? -1 : 1;
    out.push({ type: 'lamp', offset: alt * 1.35, width: SPRITE_WIDTH.lamp });
  }
  return out;
}

export function buildTrack(seed = TRACK_SEED) {
  const rand = mulberry32(seed);
  const segments = [];
  let y = 0;
  let z = 0;
  let index = 0;
  for (const [len, curve, dy, kind] of SECTIONS) {
    const yStart = y;
    for (let i = 0; i < len; i++) {
      const c = sectionCurveAt(i, len, curve);
      const y0 = yStart + dy * smoothstep(i / len);
      const y1 = yStart + dy * smoothstep((i + 1) / len);
      const seg = {
        index,
        curve: c,
        p1: { world: { y: y0, z } },
        p2: { world: { y: y1, z: z + SEG_LEN } },
        sprites: [],
        cars: [],
        color: Math.floor(index / 3) % 2 === 0 ? 'light' : 'dark',
        fog: 0,
        clip: 0,
      };
      seg.sprites = scatterSprites(rand, seg, kind, index);
      segments.push(seg);
      y = y1;
      z += SEG_LEN;
      index++;
    }
  }
  // Gantry over the finish line (segment 0).
  segments[0].sprites.push({ type: 'gantry', offset: 0, width: ROAD_WIDTH * 1.15 });

  // Track outline for the HUD progress strip: lateral drift accumulated
  // from curvature, plus height, both normalised to 0..1.
  let ox = 0;
  const raw = segments.map((s) => {
    ox += s.curve * 0.9;
    return { x: ox, y: s.p1.world.y };
  });
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const outline = raw.map((p) => ({
    x: (p.x - minX) / spanX,
    y: (p.y - minY) / spanY,
  }));

  return {
    segments,
    length: TRACK_LENGTH,
    outline,
    findSegment(zPos) {
      const wrapped = ((zPos % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
      return segments[Math.floor(wrapped / SEG_LEN)];
    },
  };
}
