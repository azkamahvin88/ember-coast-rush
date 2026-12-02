// Ember Coast Rush — tiny shared helpers: a seeded random stream, a few
// number tools, and the clock / ranking text the HUD prints. Everything here
// is pure, so the track, the rivals and the screenshots are the same on
// every load for a given seed.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let v = Math.imul(state ^ (state >>> 15), 1 | state);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function clamp(v, lo, hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Smooth ramps used when a curve or a hill fades in and out.
export function easeIn(a, b, t) {
  return a + (b - a) * t * t;
}
export function easeInOut(a, b, t) {
  return a + (b - a) * (0.5 - Math.cos(t * Math.PI) / 2);
}

// "87.42" seconds -> "1:27.42".
export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--.--';
  const mins = Math.floor(seconds / 60);
  const rest = seconds - mins * 60;
  return mins + ':' + rest.toFixed(2).padStart(5, '0');
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return n + 'th';
}
