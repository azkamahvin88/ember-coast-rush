// Ember Coast Rush — the circuit. A closed coastal loop made of fixed
// sections, so the road is identical on every load and every screenshot
// shows the same coast. The road is a flat list of segments; each one
// knows its curve, its height, and which roadside props stand on it.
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

// How wide each roadside prop is, in road units. A car spans ~550 units
// (the road is 2200 wide over 3 lanes), so a palm at 700 is a little
// wider than a car.
export const PROP_KINDS = {
  palm: { w: 700 },
  sign: { w: 650 },
  rock: { w: 750 },
  bush: { w: 550 },
  lamp: { w: 450 },
};

const TRACK_SEED = 20261202;

function endHeight(track) {
  const segs = track.segments;
  return segs.length === 0 ? 0 : segs[segs.length - 1].p2.world.y;
}

function pushSegment(track, curve, y) {
  const n = track.segments.length;
  track.segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: endHeight(track), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    color: Math.floor(n / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
    fog: 0,
    clip: 0,
  });
}

// A stretch of road: `enter` segments easing into the curve, `hold` at
// full curve, `leave` easing back out, while the height eases from the
// current level to `y` segment-lengths above it.
function pushRoad(track, enter, hold, leave, curve, y) {
  const startY = endHeight(track);
  const targetY = startY + (y || 0) * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    pushSegment(track, easeIn(0, curve, n / enter), easeInOut(startY, targetY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    pushSegment(track, curve, easeInOut(startY, targetY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    pushSegment(track, easeInOut(curve, 0, n / leave), easeInOut(startY, targetY, (enter + hold + n) / total));
  }
}

function pushStraight(track, len, y) {
  pushRoad(track, len, len, len, 0, y || 0);
}

function plant(track, index, kind, offset) {
  const seg = track.segments[index];
  if (seg) seg.sprites.push({ kind, offset, worldW: PROP_KINDS[kind].w });
}

export function buildTrack() {
  const track = { segments: [] };
  const rng = mulberry32(TRACK_SEED);

  // The loop, in order: start/finish straight, coastal sweeper, hill
  // climb, S-curves, palm avenue, hairpin, sunset straight, and the run
  // home. 950 segments in all; one lap is roughly 18-24 seconds at
  // race pace.
  pushStraight(track, 25); // start/finish straight (segment 0 = finish line)
  pushRoad(track, 30, 30, 30, 2, 0); // gentle right sweeper
  pushRoad(track, 20, 20, 20, -3, 12); // left climb
  pushRoad(track, 25, 25, 25, 4, -12); // right drop
  pushRoad(track, 15, 15, 15, -2, 0); // S left
  pushRoad(track, 15, 15, 15, 2, 0); // S right
  pushStraight(track, 40, 6); // palm avenue, slight rise
  pushRoad(track, 20, 10, 20, 6, 0); // hairpin right
  pushRoad(track, 25, 25, 25, -4, -8); // left downhill
  pushStraight(track, 35, 0); // sunset straight
  pushRoad(track, 20, 20, 20, 3, 10); // right climb
  pushRoad(track, 20, 20, 20, -3, -10); // left drop
  pushStraight(track, 30); // home straight back to the line

  // Roadside props: a seeded scatter, denser on the straights. The
  // finish gantry sits on segment 0; the grid forms just behind it.
  const n = track.segments.length;
  for (let i = 4; i < n - 4; i++) {
    const seg = track.segments[i];
    const roll = rng();
    if (seg.curve === 0) {
      if (roll < 0.22) plant(track, i, 'palm', range(rng, 1.6, 2.6) * (rng() < 0.5 ? -1 : 1));
      else if (roll < 0.30) plant(track, i, 'sign', range(rng, 1.5, 2.2) * (rng() < 0.5 ? -1 : 1));
      else if (roll < 0.36) plant(track, i, 'bush', range(rng, 1.4, 2.4) * (rng() < 0.5 ? -1 : 1));
    } else {
      if (roll < 0.12) plant(track, i, 'palm', range(rng, 1.7, 2.6) * (rng() < 0.5 ? -1 : 1));
      else if (roll < 0.17) plant(track, i, 'rock', range(rng, 1.6, 2.4) * (rng() < 0.5 ? -1 : 1));
    }
    // Lamps line the home straight and the start straight.
    if ((i < 25 || i > n - 32) && i % 6 === 0) {
      plant(track, i, 'lamp', i % 12 === 0 ? -1.55 : 1.55);
    }
  }

  // Lap-progress outline: the road's lateral drift, accumulated from
  // its curves, so the HUD can place every car on the lap strip.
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
