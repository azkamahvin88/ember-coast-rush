// Ember Coast Rush — every picture in the game is painted in code on
// offscreen canvases when the page loads: the cars, the palms, the signs.
// No image files, no network, nothing borrowed.
function blankCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A race car from behind, built from flat shapes. `body` is the paint,
// `trim` the accent stripe, `num` the number on the rear wing.
export function drawCarSprite(body, trim, num) {
  const W = 220;
  const H = 150;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');

  // Rear wing, with its endplates and the number plate.
  g.fillStyle = '#101418';
  g.fillRect(18, 8, 184, 16);
  g.fillStyle = trim;
  g.fillRect(18, 8, 184, 4);
  g.fillStyle = '#101418';
  g.fillRect(14, 2, 10, 30);
  g.fillRect(196, 2, 10, 30);
  g.fillStyle = '#f5f2e8';
  g.fillRect(92, 10, 36, 12);
  g.fillStyle = '#101418';
  g.font = 'bold 11px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 110, 16);

  // Body: a tapered rear deck.
  g.beginPath();
  g.moveTo(52, 30);
  g.lineTo(168, 30);
  g.lineTo(188, 96);
  g.lineTo(32, 96);
  g.closePath();
  g.fillStyle = body;
  g.fill();
  // Centre stripe.
  g.fillStyle = trim;
  g.fillRect(104, 30, 12, 66);
  // Engine-cover shading.
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.moveTo(72, 34);
  g.lineTo(148, 34);
  g.lineTo(160, 62);
  g.lineTo(60, 62);
  g.closePath();
  g.fill();
  // Tail lights, amber indicators, diffuser and exhausts.
  g.fillStyle = '#ff2e2e';
  g.fillRect(40, 66, 34, 9);
  g.fillRect(146, 66, 34, 9);
  g.fillStyle = '#ffd23e';
  g.fillRect(78, 66, 18, 9);
  g.fillRect(124, 66, 18, 9);
  g.fillStyle = '#101418';
  g.fillRect(58, 84, 104, 12);
  g.fillStyle = trim;
  g.fillRect(58, 84, 104, 3);
  g.fillStyle = '#c8ccd2';
  g.beginPath();
  g.arc(100, 100, 5, 0, Math.PI * 2);
  g.arc(120, 100, 5, 0, Math.PI * 2);
  g.fill();
  // Wheels.
  g.fillStyle = '#0b0d0f';
  g.fillRect(24, 78, 26, 34);
  g.fillRect(170, 78, 26, 34);
  g.fillStyle = '#3a4048';
  g.fillRect(28, 84, 18, 22);
  g.fillRect(174, 84, 18, 22);
  return c;
}

export function drawPalmSprite() {
  const W = 180;
  const H = 260;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');
  // Leaning trunk with ring marks.
  g.strokeStyle = '#7a5230';
  g.lineWidth = 14;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(90, 258);
  g.quadraticCurveTo(84, 170, 96, 92);
  g.stroke();
  g.strokeStyle = '#8a6238';
  g.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(86 + i, 240 - i * 22);
    g.lineTo(98 + i, 236 - i * 22);
    g.stroke();
  }
  // Fronds fanning out from the crown.
  g.strokeStyle = '#2e8b4a';
  g.lineWidth = 9;
  g.lineCap = 'round';
  const fronds = [
    [96, 92, 20, 52],
    [96, 92, 52, 38],
    [96, 92, 96, 30],
    [96, 92, 142, 40],
    [96, 92, 172, 58],
    [96, 92, 30, 88],
    [96, 92, 162, 90],
  ];
  for (const [x0, y0, x1, y1] of fronds) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2, y0 - 26, x1, y1);
    g.stroke();
  }
  // Two coconuts under the crown.
  g.fillStyle = '#6b4a2a';
  g.beginPath();
  g.arc(88, 98, 7, 0, Math.PI * 2);
  g.arc(104, 100, 7, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function drawSignSprite(text) {
  const W = 200;
  const H = 150;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#3a4048';
  g.fillRect(92, 70, 16, 80);
  g.fillStyle = '#f5f2e8';
  g.strokeStyle = '#e23b3b';
  g.lineWidth = 6;
  rounded(g, 8, 8, 184, 64, 10);
  g.fill();
  g.stroke();
  g.fillStyle = '#1c2430';
  g.font = 'bold 24px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 100, 42);
  return c;
}

export function drawRockSprite() {
  const W = 160;
  const H = 110;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#8d8578';
  g.beginPath();
  g.moveTo(10, 105);
  g.lineTo(34, 40);
  g.lineTo(80, 12);
  g.lineTo(128, 34);
  g.lineTo(152, 105);
  g.closePath();
  g.fill();
  // Sunlit face.
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(34, 40);
  g.lineTo(80, 12);
  g.lineTo(96, 60);
  g.lineTo(52, 78);
  g.closePath();
  g.fill();
  return c;
}

export function drawBushSprite() {
  const W = 140;
  const H = 90;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#2f7d3d';
  g.beginPath();
  g.arc(40, 62, 26, 0, Math.PI * 2);
  g.arc(72, 48, 30, 0, Math.PI * 2);
  g.arc(104, 64, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a9e4b';
  g.beginPath();
  g.arc(58, 52, 16, 0, Math.PI * 2);
  g.arc(88, 56, 14, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function drawLampSprite() {
  const W = 120;
  const H = 260;
  const c = blankCanvas(W, H);
  const g = c.getContext('2d');
  g.strokeStyle = '#2c313a';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(60, 258);
  g.lineTo(60, 30);
  g.quadraticCurveTo(60, 10, 84, 12);
  g.stroke();
  g.fillStyle = '#ffe9a8';
  g.beginPath();
  g.arc(88, 16, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,233,168,0.25)';
  g.beginPath();
  g.arc(88, 16, 20, 0, Math.PI * 2);
  g.fill();
  return c;
}

// The seven rivals, each in its own paint job.
export const RIVAL_PAINTS = [
  { body: '#e23b3b', trim: '#ffd23e', num: 7 },
  { body: '#2e6fd8', trim: '#ffffff', num: 12 },
  { body: '#f2f2f2', trim: '#e23b3b', num: 23 },
  { body: '#8b2fd8', trim: '#ffd23e', num: 31 },
  { body: '#1fa37c', trim: '#ffffff', num: 44 },
  { body: '#e8862e', trim: '#1c2430', num: 55 },
  { body: '#22262e', trim: '#2e6fd8', num: 68 },
];

export function buildSprites() {
  return {
    player: drawCarSprite('#ffd23e', '#1c2430', 1),
    rivals: RIVAL_PAINTS.map((p) => drawCarSprite(p.body, p.trim, p.num)),
    palm: drawPalmSprite(),
    signA: drawSignSprite('COAST'),
    signB: drawSignSprite('LAP 3'),
    rock: drawRockSprite(),
    bush: drawBushSprite(),
    lamp: drawLampSprite(),
  };
}
