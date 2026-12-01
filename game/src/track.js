// Ember Coast Rush — the track. A closed coastal circuit built from fixed
// sections with a seeded RNG, so every load (and every screenshot) sees the
// same road. The road is a list of segments; each segment knows its curve,
// its height and the roadside props standing on it.
import { mulberry32, range, easeIn, easeInOut } from './rng.js';

export const SEGMENT_LENGTH = 200;
export const RUMBLE_LENGTH = 3;
export const LANES = 3;
export const ROAD_WIDTH = 2200;
export const DRAW_DISTANCE = 200;
export const CAMERA_HEIGHT = 1080;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const MAX_SPEED = SEGMENT_LENGTH * 60; // world units per second
export const TOP_SPEED_KMH = 320;

// Roadside prop kinds, with their world width in road units (a car is ~550:
// the road is 2200 wide with 3 lanes, so a car is about a quarter of it).
export const PROP_KINDS = {
  palm: { w: 700 },
  sign: { w: 650 },
  rock: { w: 750 },
  bush: { w: 550 },
  lamp: { w: 450 },
};

const TRACK_SEED = 20261202;

function lastY(track) {
  return track.segments.length === 0 ? 0 : track.segments[track.segments.length - 1].p2.world.y;
}

function addSegment(track, curve, y) {
  const n = track.segments.length;
  track.segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(track), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    color: Math.floor(n / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
    fog: 0,
    clip: 0,
  });
}

function addRoad(track, enter, hold, leave, curve, y) {
  const startY = lastY(track);
  const endY = startY + (y || 0) * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(track, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(track, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(track, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function straight(track, len, y) {
  addRoad(track, len, len, len, 0, y || 0);
}

function addSprite(track, segmentIndex, kind, offset) {
  const seg = track.segments[segmentIndex];
  if (!seg) return;
  seg.sprites.push({ kind, offset, worldW: PROP_KINDS[kind].w });
}

export function buildTrack() {
  const track = { segments: [] };
  const rng = mulberry32(TRACK_SEED);

  // The circuit: start/finish straight, coastal sweeper, hill climb, S-curves,
  // palm avenue, hairpin, sunset straight home. ~620 segments, one lap
  // around 18-24 seconds at race pace.
  straight(track, 25); // start/finish straight (segment 0 = finish line)
  addRoad(track, 30, 30, 30, 2, 0); // gentle right sweeper
  addRoad(track, 20, 20, 20, -3, 12); // left climb
  addRoad(track, 25, 25, 25, 4, -12); // right drop
  addRoad(track, 15, 15, 15, -2, 0); // S left
  addRoad(track, 15, 15, 15, 2, 0); // S right
  straight(track, 40, 6); // palm avenue, slight rise
  addRoad(track, 20, 10, 20, 6, 0); // hairpin right
  addRoad(track, 25, 25, 25, -4, -8); // left downhill
  straight(track, 35, 0); // sunset straight
  addRoad(track, 20, 20, 20, 3, 10); // right climb
  addRoad(track, 20, 20, 20, -3, -10); // left drop
  straight(track, 30); // home straight back to the line

  // Finish-line gantry lives on segment 0; the start grid sits just behind it.
  // Roadside props: deterministic scatter, denser on the straights.
  const n = track.segments.length;
  for (let i = 4; i < n - 4; i++) {
    const seg = track.segments[i];
    const r = rng();
    if (seg.curve === 0) {
      if (r < 0.22) addSprite(track, i, 'palm', range(rng, 1.6, 2.6) * (rng() < 0.5 ? -1 : 1));
      else if (r < 0.30) addSprite(track, i, 'sign', range(rng, 1.5, 2.2) * (rng() < 0.5 ? -1 : 1));
      else if (r < 0.36) addSprite(track, i, 'bush', range(rng, 1.4, 2.4) * (rng() < 0.5 ? -1 : 1));
    } else {
      if (r < 0.12) addSprite(track, i, 'palm', range(rng, 1.7, 2.6) * (rng() < 0.5 ? -1 : 1));
      else if (r < 0.17) addSprite(track, i, 'rock', range(rng, 1.6, 2.4) * (rng() < 0.5 ? -1 : 1));
    }
    // Lamps line the home straight and the start straight.
    if ((i < 25 || i > n - 32) && i % 6 === 0) {
      addSprite(track, i, 'lamp', i % 12 === 0 ? -1.55 : 1.55);
    }
  }

  // Minimap outline: accumulate the road's lateral drift from its curves.
  const outline = [];
  let x = 0;
  let dx = 0;
  for (const seg of track.segments) {
    outline.push({ x, z: seg.p1.world.z });
    dx += seg.curve;
    x += dx;
  }
  track.outline = outline;
  track.length = n * SEGMENT_LENGTH;
  return track;
}

export function findSegment(track, z) {
  const n = track.segments.length;
  return track.segments[Math.floor(z / SEGMENT_LENGTH) % n];
}
