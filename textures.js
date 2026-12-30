/* Surfaces drawn once and packed into a 2048×2048 atlas. */
function buildAtlas() {
  const A = document.createElement('canvas'),
    C = A.getContext('2d');
  A.width = A.height = 2048;
  const R = World.rng(673),
    P = 512;
  function fill(c, x = 0, y = 0, w = P, h = P) {
    C.fillStyle = c;
    C.fillRect(x, y, w, h);
  }
  function line(c, x, y, u, v, t = 1) {
    C.beginPath();
    C.moveTo(x, y);
    C.lineTo(u, v);
    C.strokeStyle = c;
    C.lineWidth = t;
    C.stroke();
  }
  function tile(n) {
    C.setTransform(1, 0, 0, 1, (n % 4) * P, Math.floor(n / 4) * P);
  }
  function text(s, x, y, size, col, font = 'bold Arial') {
    C.fillStyle = col;
    C.font = font.replace(' ', ' ' + size + 'px ');
    C.textAlign = 'center';
    C.fillText(s, x, y, 475);
  }
  function stains(n, c, sz) {
    for (let i = 0; i < n; i++) {
      let x = R() * 512,
        y = R() * 512,
        r = sz * (R() + 0.2);
      let grad = C.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, c);
      grad.addColorStop(1, 'rgba(46,30,4,0)');
      fill(grad, x - r, y - r, 2 * r, 2 * r);
    }
  }
  function streaks(n) {
    for (let i = 0; i < n; i++) {
      let x = R() * 512,
        h = R() ** 2 * 310 + 6,
        w = R() ** 4 * 12 + 1,
        g = C.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(63,32,3,' + (0.1 + R() * 0.27) + ')');
      g.addColorStop(1, 'rgba(65,41,15,0)');
      fill(g, x, 0, w, h);
    }
  }
  tile(0);
  fill('#dac48d');
  for (let x = 0; x < 512; x += 128) {
    line('#978456', x, 0, x, 512);
    line('#f9dea1', x + 1, 0, x + 1, 512);
  }
  for (let j = -1; j < 9; j++)
    for (let i = -1; i < 9; i++) {
      C.save();
      C.translate(i * 64 + (j % 2) * 32, j * 64);
      C.scale(0.95, 1.34);
      for (let side of [-1, 1]) {
        C.save();
        C.scale(side, 1);
        C.fillStyle = 'rgba(127,93,38,.34)';
        C.beginPath();
        C.moveTo(0, -25);
        C.bezierCurveTo(13, -12, -4, -10, 5, -3);
        C.bezierCurveTo(5, -20, 24, -11, 15, -1);
        C.bezierCurveTo(14, -9, 6, -7, 7, 1);
        C.bezierCurveTo(10, 11, 23, -5, 21, -5);
        C.bezierCurveTo(18, 9, 3, 4, 0, 23);
        C.closePath();
        C.fill();
        C.beginPath();
        C.moveTo(0, -31);
        C.bezierCurveTo(6, -19, 36, -14, 27, 1);
        C.bezierCurveTo(19, 12, 6, 14, 0, 30);
        C.strokeStyle = '#ab8d52';
        C.lineWidth = 1.2;
        C.stroke();
        C.restore();
      }
      C.restore();
    }
  stains(33, 'rgba(60,35,0,.24)', 64);
  streaks(170);
  for (let i = 0; i < 500; i++) {
    let x = R() * 512,
      y = 512 - R() ** 2 * 65;
    fill('rgba(59,40,15,.27)', x, y, R() * 6, R() * 2);
  }
  tile(1);
  fill('#8c8066');
  for (let x = 0; x < 512; x += 64)
    for (let y = 0; y < 512; y += 64) {
      let l = 48 + R() * 12;
      fill('hsl(41,21%,' + l + '%)', x, y, 63, 63);
      fill('rgba(255,238,205,.28)', x, y, 62, 1);
      fill('#5a5141', x + 63, y, 1, 64);
      fill('#504230', x, y + 63, 64, 1);
    }
  stains(81, 'rgba(54,42,26,.35)', 68);
  for (let i = 0; i < 500; i++) {
    let x = R() * 512,
      y = R() * 512;
    line('rgba(49,37,28,.25)', x, y, x + (R() - 0.5) * 45, y + R() * 14);
  }
  tile(2);
  fill('#463f33');
  for (let x = 0; x < 512; x += 128)
    for (let y = 0; y < 512; y += 64) {
      fill('#857c66', x, y, 127, 63);
      fill('#c4bda5', x + 1, y + 1, 124, 60);
      fill('#3b372e', x + 1, y + 1, 124, 2);
      fill('#ebe9d7', x + 1, y + 61, 126, 1);
    }
  for (let i = 0; i < 11700; i++) fill('rgba(35,32,21,.47)', R() * 512, R() * 512, R() * 2, R() * 2);
  stains(12, 'rgba(57,27,6,.43)', 81);
  tile(3);
  fill('#acaa98');
  fill('#676e62', 0, 242, 512, 270);
  fill('#454338', 0, 234, 512, 6);
  fill('#777562', 0, 224, 512, 3);
  for (let i = 0; i < 1400; i++) fill('rgba(45,37,20,.28)', R() * 512, R() * 512, R() * 6, R() * 3);
  stains(55, 'rgba(32,24,13,.22)', 57);
  streaks(210);
  tile(4);
  fill('#fff');
  tile(5);
  fill('#512712');
  for (let i = 0; i < 1200; i++) fill('rgba(255,200,112,.09)', R() * 512, 0, R() * 2, 512);
  fill('#211810', 25, 18, 462, 476);
  fill('#704a34', 32, 22, 448, 470);
  fill('#181b19', 98, 54, 316, 168);
  fill('#434536', 107, 60, 298, 155);
  for (let i = 0; i < 24; i++) fill('#2a2921', 110, 62 + i * 6.3, 292, 1);
  fill('#211f19', 394, 246, 46, 62);
  fill('#b3ae98', 331, 259, 95, 10);
  fill('#26251c', 80, 415, 352, 53);
  for (let i = 0; i < 6; i++) fill('#6b6251', 84, 418 + i * 8, 344, 3);
  streaks(60);
  tile(6);
  fill('#35362c');
  for (let y = 0; y < 4; y++) {
    let t = y * 128;
    fill('#98947a', 6, t + 4, 500, 121);
    fill('#39382e', 203, t + 23, 106, 36);
    fill('#ccc4a4', 209, t + 29, 94, 22);
    for (let i = 0; i < 7; i++) fill('#766e56', 216 + R() * 69, t + 33, R() * 25, 3);
    fill('#37352e', 178, t + 71, 156, 19);
    fill('#c5bfa7', 169, t + 68, 174, 11);
  }
  stains(60, 'rgba(59,37,21,.26)', 43);
  tile(7);
  fill('#897056');
  fill('#d2bc8c', 20, 21, 472, 470);
  fill('#221c17', 45, 46, 422, 87);
  text('DİKKAT', 256, 115, 74, '#e3c26a');
  text('YALNIZ', 255, 237, 86, '#4e2517');
  text('DEĞİLSİN', 255, 328, 85, '#4e2517');
  for (let i = 0; i < 8; i++) fill('#6b5037', 69, 365 + i * 10, R() * 100 + 280, 3);
  stains(16, 'rgba(66,31,12,.38)', 60);
  tile(8);
  fill('#005968');
  fill('#d5ffff', 8, 8, 496, 496);
  fill('#006f85', 15, 19, 482, 472);
  C.save();
  C.scale(1, 2.9);
  text('SIĞINAK', 256, 128, 93, '#efffff');
  C.restore();
  tile(9);
  fill('#143f29');
  fill('#d8ffde', 7, 8, 498, 496);
  fill('#087245', 14, 18, 484, 476);
  C.save();
  C.scale(1, 2.8);
  text('ÇIKIŞ', 256, 139, 120, '#fff');
  C.restore();
  tile(10);
  fill('#d5c15f');
  C.fillStyle = '#201b0d';
  C.beginPath();
  C.moveTo(256, 45);
  C.lineTo(465, 258);
  C.lineTo(318, 258);
  C.lineTo(318, 460);
  C.lineTo(194, 460);
  C.lineTo(194, 258);
  C.lineTo(47, 258);
  C.fill();
  tile(11);
  fill('#252219');
  for (let i = -512; i < 600; i += 128) {
    C.fillStyle = '#d7a63d';
    C.beginPath();
    C.moveTo(i, 512);
    C.lineTo(i + 64, 512);
    C.lineTo(i + 280, 0);
    C.lineTo(i + 216, 0);
    C.fill();
  }
  stains(120, 'rgba(19,16,9,.48)', 48);
  tile(12);
  fill('#6d6a57');
  for (let i = 0; i < 18; i++) {
    fill('#23231c', 19, 19 + i * 27, 474, 18);
    fill('#a5a08a', 19, 19 + i * 27, 474, 4);
  }
  tile(13);
  fill('#695c47');
  for (let i = 0; i < 6; i++) {
    fill('#373228', 6, 6 + i * 84, 500, 73);
    let x = 7;
    while (x < 487) {
      let d = 10 + R() * 36;
      fill('hsl(' + R() * 66 + ',22%,' + (R() * 27 + 40) + '%)', x, 14 + i * 84, d, 65);
      fill('#ded2af', x + 3, 36 + i * 84, d - 6, 15);
      fill('#554a3a', x + 6, 39 + i * 84, d - 10, 4);
      x += d + 2;
    }
  }
  tile(14);
  fill('#b4a081');
  fill('#746448', 214, 0, 84, 512);
  fill('#d6c49d', 221, 0, 64, 512);
  fill('#e4ddc2', 56, 277, 182, 136);
  for (let i = 0; i < 19; i++) fill('#312d27', 67 + i * 8, 291, 1 + R() * 6, 63);
  stains(33, 'rgba(50,28,19,.32)', 28);
  tile(15);
  fill('#ddd1b1');
  fill('#504636', 49, 48, 361, 29);
  for (let i = 0; i < 34; i++) fill('#766950', 48, 97 + i * 10, R() * 178 + 203, R() * 6);
  const data = C.getImageData(0, 0, 2048, 2048),
    buf = data.data;
  for (let i = 0; i < buf.length; i += 4) {
    let m = Math.floor(i / 2048 / 4 / 512) * 4 + Math.floor(((i / 4) % 2048) / 512);
    let v = (R() - 0.5) * (m === 4 ? 0 : m === 1 || m === 3 ? 46 : 27);
    buf[i] += v;
    buf[i + 1] += v;
    buf[i + 2] += v;
  }
  C.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(A);
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}
