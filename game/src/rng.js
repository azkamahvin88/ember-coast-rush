// Ember Coast Rush — small pure helpers: seeded random, math, time formatting.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

export function range(rand, min, max) {
  return min + rand() * (max - min);
}

export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Quadratic ease-in: slow start, fast finish.
export function easeInQuad(t) {
  return t * t;
}

// Cosine ease-in-out: smooth start and smooth stop.
export function easeInOutCos(t) {
  return (1 - Math.cos(t * Math.PI)) / 2;
}

export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

// Seconds -> "M:SS.cc". Invalid input becomes "-".
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '-';
  const totalHundredths = Math.round(seconds * 100);
  const minutes = Math.floor(totalHundredths / 6000);
  const rest = totalHundredths - minutes * 6000;
  const whole = Math.floor(rest / 100);
  const hundredths = rest - whole * 100;
  const sec = String(whole).padStart(2, '0');
  const hun = String(hundredths).padStart(2, '0');
  return `${minutes}:${sec}.${hun}`;
}

// English ordinal suffix: 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st...
export function ordinal(n) {
  const v = Math.abs(Math.trunc(n));
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  const mod10 = v % 10;
  if (mod10 === 1) return 'st';
  if (mod10 === 2) return 'nd';
  if (mod10 === 3) return 'rd';
  return 'th';
}
