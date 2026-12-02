// Ember Coast Rush — every picture is painted in code on offscreen canvases.
// No image files anywhere: race cars (rear view), palms, signs, rocks,
// bushes, lamps and the finish gantry.
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// Rear view of a race car. Plate carries the driver's number.
function drawCar(color, number) {
  const c = makeCanvas(260, 170);
  const g = c.getContext('2d');
  // soft shadow
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(130, 152, 108, 12, 0, 0, Math.PI * 2);
  g.fill();
  // wheels
  g.fillStyle = '#14100e';
  for (const x of [38, 222]) {
    g.fillRect(x - 18, 96, 36, 56);
    g.fillStyle = '#3a3a3a';
    g.fillRect(x - 12, 104, 24, 40);
    g.fillStyle = '#14100e';
  }
  // body: tapered rear deck
  g.fillStyle = shade(color, -18);
  g.beginPath();
  g.moveTo(52, 96);
  g.lineTo(70, 52);
  g.lineTo(190, 52);
  g.lineTo(208, 96);
  g.closePath();
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(58, 96);
  g.lineTo(74, 58);
  g.lineTo(186, 58);
  g.lineTo(202, 96);
  g.closePath();
  g.fill();
  // centre stripe
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(124, 56, 12, 42);
  // rear wing with end plates
  g.fillStyle = shade(color, -45);
  g.fillRect(28, 34, 14, 26);
  g.fillRect(218, 34, 14, 26);
  g.fillStyle = shade(color, -30);
  g.fillRect(28, 30, 204, 12);
  g.fillStyle = color;
  g.fillRect(28, 30, 204, 5);
  // wing struts
  g.fillStyle = shade(color, -45);
  g.fillRect(96, 42, 10, 12);
  g.fillRect(154, 42, 10, 12);
  // rear window
  g.fillStyle = '#101826';
  g.beginPath();
  g.moveTo(92, 56);
  g.lineTo(168, 56);
  g.lineTo(160, 78);
  g.lineTo(100, 78);
  g.closePath();
  g.fill();
  // number plate
  g.fillStyle = '#f5f0e6';
  g.beginPath();
  g.roundRect(112, 82, 36, 22, 4);
  g.fill();
  g.fillStyle = '#181818';
  g.font = 'bold 15px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(number), 130, 94);
  // bumper + taillights
  g.fillStyle = shade(color, -55);
  g.fillRect(52, 118, 156, 12);
  g.fillStyle = '#ff2e2e';
  g.fillRect(60, 100, 34, 10);
  g.fillRect(166, 100, 34, 10);
  g.fillStyle = 'rgba(255,80,80,0.5)';
  g.fillRect(60, 110, 34, 4);
  g.fillRect(166, 110, 34, 4);
  // exhausts
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(118, 128, 5, 0, Math.PI * 2);
  g.arc(142, 128, 5, 0, Math.PI * 2);
  g.fill();
  return c;
}

function drawPalm() {
  const c = makeCanvas(180, 260);
  const g = c.getContext('2d');
  // curved trunk
  g.strokeStyle = '#6b4a2f';
  g.lineWidth = 16;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(90, 256);
  g.quadraticCurveTo(70, 170, 96, 84);
  g.stroke();
  g.strokeStyle = '#8a6242';
  g.lineWidth = 5;
  for (const y of [210, 180, 150, 120]) {
    g.beginPath();
    g.moveTo(80, y);
    g.lineTo(100, y - 6);
    g.stroke();
  }
  // drooping fronds
  g.strokeStyle = '#2f9e4f';
  g.lineWidth = 9;
  g.lineCap = 'round';
  const tips = [[20, 60], [46, 30], [86, 14], [126, 26], [160, 56], [150, 92], [30, 96]];
  for (const [tx, ty] of tips) {
    g.beginPath();
    g.moveTo(96, 82);
    g.quadraticCurveTo((96 + tx) / 2, ty - 14, tx, ty);
    g.stroke();
  }
  // coconuts
  g.fillStyle = '#5d3d22';
  g.beginPath();
  g.arc(88, 92, 7, 0, Math.PI * 2);
  g.arc(104, 94, 7, 0, Math.PI * 2);
  g.fill();
  return c;
}

function drawSign() {
  const c = makeCanvas(140, 170);
  const g = c.getContext('2d');
  g.fillStyle = '#5b5b5b';
  g.fillRect(64, 78, 12, 88);
  g.fillStyle = '#1c4f9c';
  g.beginPath();
  g.roundRect(6, 8, 128, 76, 8);
  g.fill();
  g.strokeStyle = '#f5f0e6';
  g.lineWidth = 4;
  g.strokeRect(12, 14, 116, 64);
  g.fillStyle = '#ffd23e';
  g.font = 'bold 26px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('COAST', 70, 38);
  g.fillStyle = '#f5f0e6';
  g.font = 'bold 18px sans-serif';
  g.fillText('RUSH', 70, 64);
  return c;
}

function drawRock() {
  const c = makeCanvas(160, 110);
  const g = c.getContext('2d');
  g.fillStyle = '#8d8578';
  g.beginPath();
  g.moveTo(10, 100);
  g.lineTo(34, 44);
  g.lineTo(84, 18);
  g.lineTo(128, 40);
  g.lineTo(152, 96);
  g.closePath();
  g.fill();
  g.fillStyle = '#a89e8d';
  g.beginPath();
  g.moveTo(34, 44);
  g.lineTo(84, 18);
  g.lineTo(104, 52);
  g.lineTo(52, 74);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.ellipse(80, 102, 66, 7, 0, 0, Math.PI * 2);
  g.fill();
  return c;
}

function drawBush() {
  const c = makeCanvas(150, 100);
  const g = c.getContext('2d');
  g.fillStyle = '#2c7a3e';
  const blobs = [[40, 66, 30], [75, 52, 36], [110, 68, 28], [58, 78, 26], [94, 80, 24]];
  for (const [x, y, r] of blobs) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#3fae5a';
  for (const [x, y, r] of [[66, 44, 16], [96, 56, 13], [44, 58, 12]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function drawLamp() {
  const c = makeCanvas(90, 260);
  const g = c.getContext('2d');
  g.strokeStyle = '#3d3d46';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(46, 256);
  g.lineTo(46, 40);
  g.quadraticCurveTo(46, 18, 72, 18);
  g.stroke();
  // glowing head
  const glow = g.createRadialGradient(76, 22, 2, 76, 22, 26);
  glow.addColorStop(0, 'rgba(255,220,130,0.9)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(76, 22, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffe9a8';
  g.beginPath();
  g.arc(74, 20, 7, 0, Math.PI * 2);
  g.fill();
  return c;
}

function drawGantry() {
  const c = makeCanvas(560, 120);
  const g = c.getContext('2d');
  // posts
  g.fillStyle = '#2c2c34';
  g.fillRect(6, 18, 16, 100);
  g.fillRect(538, 18, 16, 100);
  // checkered banner
  const sq = 14;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 38; col++) {
      g.fillStyle = (row + col) % 2 === 0 ? '#111' : '#f5f0e6';
      g.fillRect(22 + col * sq, 18 + row * sq, sq, sq);
    }
  }
  g.fillStyle = '#ffd23e';
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('FINISH', 280, 92);
  return c;
}

export function makeSprites() {
  const carCache = new Map();
  return {
    car(color, number = 1) {
      const key = `${color}:${number}`;
      if (!carCache.has(key)) carCache.set(key, drawCar(color, number));
      return carCache.get(key);
    },
    palm: drawPalm(),
    sign: drawSign(),
    rock: drawRock(),
    bush: drawBush(),
    lamp: drawLamp(),
    gantry: drawGantry(),
  };
}
