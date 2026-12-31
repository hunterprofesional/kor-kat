'use strict';
const asset = (path) => window.KORKAT_FILES?.[path] || path + '?v=7';
const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn),
  vis = (id, v) => ($(id).hidden = !v),
  icon = (s) => '<svg><use href="#' + s + '"/></svg>',
  btn = (id, text, s, primary = false) =>
    '<button class="action ' +
    (primary ? 'gold' : '') +
    '" id="' +
    id +
    '">' +
    icon(s) +
    text +
    icon('go') +
    '</button>',
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (a) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[a],
    ),
  pad = (i) => String(i).padStart(2, '0'),
  duration = (t) => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60)),
  seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const { W, H, S, N, DY, L, X, Z, cell, guide, clamp, themes, onStair, roomAt } = World;
let pref = {
  vol: 0.75,
  mute: false,
  sensitivity: 1,
  quality: matchMedia('(pointer:coarse)').matches ? 0 : 1,
  brightness: 1.1,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  name: '',
};
try {
  Object.assign(pref, JSON.parse(localStorage.getItem('korkat1') || '{}'));
} catch (_) {}
const sound = createSound(pref),
  canvas = $('game'),
  panel = $('panel');
let view,
  room,
  me,
  players = [],
  bots = [],
  floors = [],
  explored = [],
  playing = false,
  paused = false,
  over = false,
  loading = false,
  stepTimer = 0,
  pulse = 0,
  elapsed = 0,
  guideUntil = 0,
  guideReady = 0,
  graceFlash = 0,
  toastUntil = 0,
  timer,
  screenType = '',
  sendAt = 0,
  lastTick = 0,
  lastFloor = -1,
  wasSafe = false,
  wasSeen = false,
  result,
  watch = 0,
  prevHP = 3;
let keys = {},
  joy = { x: 0, z: 0 },
  running = false,
  drag = null,
  mouse = false,
  pointerHint = false;
function save() {
  try {
    localStorage.setItem('korkat1', JSON.stringify(pref));
  } catch (_) {}
  sound.volume();
  $('sound').innerHTML = icon(pref.mute ? 'mute' : 'audio');
}
function notice(t) {
  clearTimeout(timer);
  $('flashnote').textContent = t;
  timer = setTimeout(() => ($('flashnote').textContent = ''), 4400);
}
function toast(t, s = 3) {
  $('toast').textContent = t;
  toastUntil = elapsed + s;
}
const since = Date.now();
setInterval(() => {
  let t = (Date.now() - since) * 0.001;
  $('tape').textContent = pad((t / 3600) | 0) + ':' + duration(t);
}, 500);
function clearInput() {
  keys = {};
  joy = { x: 0, z: 0 };
  drag = null;
  mouse = false;
  running = false;
  $('sprint').classList.remove('on');
  $('joy').firstChild.style.transform = '';
}
function showPanel(type, title, html, back, wide = false) {
  screenType = type;
  vis('menu', false);
  vis('shell', true);
  vis('panel', true);
  document.body.classList.add('sub');
  panel.className = wide ? 'wide' : '';
  panel.innerHTML =
    (back ? '<button class="back" id="backBtn">' + icon('back') + 'GERİ</button>' : '') +
    '<h2>' +
    title +
    '</h2>' +
    html;
  if (back) on('backBtn', back);
  panel.scrollTop = 0;
}
function menu() {
  room?.drop();
  room = null;
  playing = over = paused = loading = false;
  screenType = 'menu';
  clearInput();
  sound.stop();
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.className = '';
  vis('cover', true);
  vis('game', false);
  vis('gameui', false);
  vis('panel', false);
  vis('shell', true);
  vis('menu', true);
  $('damage').style.opacity = 0;
  panel.innerHTML = '';
  save();
}
function help() {
  showPanel(
    'help',
    'NASIL OYNANIR?',
    `<p>B7’den başla. Her katta alan büyür ve takipçi sayısı bir artar. İlk katta bir Putin, ikincide iki Netanyahu, son katta aynı fotoğraftan yedi takipçi var. <span class="green">Yeşil çıkış tabelaları</span> merdiveni gösterir. B1’de son kapıya yürü.</p>
 <p>Ses ve yön oku en yakın takipçiyi gösterir. <span class="cyan">Mavi ışıklı sığınaklara</span> gir. Takipçi içeri giremez. Son girdiğin oda o kattaki dönüş noktan olur. Üç canın var. Yeni bir kata ilk girişinde eksikse bir can geri kazanırsın.</p>
 <div class="rule"></div>` +
      [
        ['W A S D', 'Hareket'],
        ['Fare', 'Etrafa bak'],
        ['Shift', 'Koş'],
        ['F', 'Fener'],
        ['Q', 'Yön okları'],
        ['M', 'Kat planı'],
        ['Esc', 'Oyun menüsü'],
      ]
        .map(([k, t]) => '<div class="row"><kbd>' + k + '</kbd><span>' + t + '</span></div>')
        .join('') +
      `
 <p>Telefonda sol çubukla yürü, sağ tarafta parmağını sürükleyerek bak. Koşmak için koşucu simgesine dokun.</p>
 <p>Arkadaşlarınla girmek için oda aç. Kodu ve şifreyi onlarla paylaş. Herkes girince oyunu başlat. Kurucu ayrılırsa oda kapanır. Elenirsen ya da çıkışa ulaşırsan boşluk tuşuyla izlediğin oyuncuyu değiştirebilirsin.</p>`,
    playing ? pause : menu,
    true,
  );
}
function settings() {
  const sliders = [
    ['vol', 'Ses', 0, 1, 0.05],
    ['sensitivity', 'Hassasiyet', 0.25, 2.5, 0.05],
    ['brightness', 'Parlaklık', 0.65, 1.8, 0.05],
  ];
  showPanel(
    'settings',
    'AYARLAR',
    sliders
      .map(
        ([k, t, m, M, s]) =>
          '<div class="row"><label for="' +
          k +
          '">' +
          t +
          ' <output id="out' +
          k +
          '">' +
          Math.round(pref[k] * 100) +
          '</output></label><input type="range" id="' +
          k +
          '" min="' +
          m +
          '" max="' +
          M +
          '" step="' +
          s +
          '" value="' +
          pref[k] +
          '"></div>',
      )
      .join('') +
      `
 <div class="row"><label for="qual">Görüntü</label><select id="qual"><option>Performans</option><option>Dengeli</option><option>Yüksek</option></select></div>
 <div class="row"><label for="motion">Kamera salınımı ve ışık titremesi</label><input type="checkbox" id="motion" ${pref.motion ? 'checked' : ''}></div>
 <div class="rule"></div><details id="custom"><summary>TAKİPÇİLER VE SESLERİ</summary>
 <p>Hoparlöre basarak sesi dinle veya durdur. Her katın kendi kaydı var. Ses, en yakın takipçiye göre değişir. Buradan seçtiğin yeni dosyaları yalnızca sen duyarsın.</p>
 ${Array.from({ length: N }, (_, i) => `<div class="pick"><img alt="" src="${asset(World.characters[i].photo)}"><b>B${N - i} <span class="yellow">×${i + 1}</span><small>${World.characters[i].name}</small></b><button id="test${i}" aria-label="${World.characters[i].name} sesini dinle">${icon('audio')}</button><button id="choose${i}">${sound.selected[i] ? 'Değiştir' : 'Dosya seç'}</button><button id="reset${i}" aria-label="Sıfırla ${i + 1}">×</button><input type="file" accept="audio/*" id="file${i}" hidden></div>`).join('')}</details>`,
    () => {
      sound.stopPreview();
      playing ? pause() : menu();
    },
    true,
  );
  for (let [k] of sliders)
    $(k).oninput = () => {
      pref[k] = +$(k).value;
      $('out' + k).textContent = Math.round(pref[k] * 100);
      if (k === 'vol') pref.mute = false;
      save();
    };
  $('qual').selectedIndex = pref.quality;
  $('qual').onchange = () => {
    pref.quality = $('qual').selectedIndex;
    view?.resize(pref.quality);
    save();
  };
  $('motion').onchange = () => {
    pref.motion = $('motion').checked;
    save();
  };
  for (let i = 0; i < N; i++) {
    on('test' + i, () => sound.preview(i));
    on('choose' + i, () => $('file' + i).click());
    $('file' + i).onchange = (e) => {
      let f = e.target.files[0];
      if (!f) return;
      sound.select(i, f);
      $('choose' + i).textContent = 'Değiştir';
      notice(f.name + ' seçildi.');
    };
    on('reset' + i, () => {
      sound.select(i);
      $('choose' + i).textContent = 'Dosya seç';
      $('file' + i).value = '';
      notice('İlk sese dönüldü.');
    });
  }
}
function roomForm(host) {
  showPanel(
    'form',
    host ? 'ODA OLUŞTUR' : 'ODAYA KATIL',
    `<p>${host ? 'En fazla 5 kişi. Herkes gelince oyunu sen başlatacaksın.' : 'Kurucunun paylaştığı altı haneli kodu ve şifreyi gir.'}</p>
 <form autocomplete="off"><label for="nick">Oyuncu adı</label><input id="nick" required maxlength="16" placeholder="Adın" value="${esc(pref.name)}">
 ${host ? '' : '<label for="code">Oda kodu</label><input id="code" required minlength="6" maxlength="6" style="text-transform:uppercase" placeholder="ABC123">'}
 <label for="pass">Oda şifresi</label><input type="password" id="pass" required minlength="4" maxlength="48" placeholder="En az 4 karakter" autocomplete="new-password">
 <p>Bu oda için farklı bir şifre kullan.</p>${btn('connect', host ? 'ODA OLUŞTUR' : 'KATIL', host ? 'group' : 'enter', true)}</form>`,
    menu,
  );
  panel.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    let name = $('nick').value.trim(),
      key = $('pass').value,
      code = host ? '' : $('code').value.trim();
    if (!name || key.trim().length < 4) return notice('Ad ve en az 4 karakterlik bir şifre gir.');
    if (!host && !/^[a-z0-9]{6}$/i.test(code)) return notice('Altı karakterli oda kodunu gir.');
    pref.name = name;
    save();
    sound.begin();
    sound.stop();
    room = createRoom({
      error: (t) => {
        menu();
        notice(t);
      },
      notice,
      lobby,
      start,
      move: receiveMove,
      snap: receiveSnapshot,
      finish: finishGame,
      leave: (id) => {
        players = players.filter((p) => p.id !== id);
        toast('Bir oyuncu ayrıldı.');
      },
    });
    showPanel('connecting', 'BAĞLANIYOR…', '<p>Oda bağlantısı kuruluyor.</p>', menu);
    room.open(host, name, code, key);
  };
}
function lobby(roster) {
  playing = paused = over = false;
  document.body.classList.remove('play');
  vis('cover', true);
  vis('game', false);
  vis('gameui', false);
  $('damage').style.opacity = 0;
  showPanel(
    'lobby',
    'BEKLEME ODASI',
    `<span class="caption">Oda kodu</span><div class="row"><span class="code">${esc(room.code)}</span><button id="copycode" class="square" aria-label="Kodu kopyala">${icon('copy')}</button></div>
 <div class="rule"></div><div class="row"><span>Oyuncular</span><span>${roster.length} / 5</span></div>
 ${Array.from({ length: 5 }, (_, i) => {
   let p = roster.find((q) => q.slot === i);
   return (
     '<div class="slot ' +
     (p ? 'on' : '') +
     '">' +
     (p ? esc(p.name) + (p.id === room.id ? ' • Sen' : '') : 'Boş') +
     '<small>' +
     (i === 0 ? 'Kurucu' : '') +
     '</small></div>'
   );
 }).join('')}
 ${room.host ? '<p>Oyun başlayınca oda kilitlenir.</p>' + btn('start', 'OYUNU BAŞLAT', 'play', true) : '<p>Kurucunun oyunu başlatması bekleniyor.</p>'}
 <button class="back" id="leave" style="margin:20px 0 0">ODADAN AYRIL</button>`,
    null,
  );
  on('leave', menu);
  if (room.host) on('start', () => room.start(seed()));
  on('copycode', async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      notice('Kod kopyalandı.');
    } catch (_) {
      notice('Oda kodu ' + room.code);
    }
  });
}
function lock() {
  if (!matchMedia('(pointer:fine)').matches || document.pointerLockElement || !canvas.requestPointerLock)
    return;
  try {
    canvas.requestPointerLock()?.catch(() => {
      pointerHint = true;
    });
  } catch (_) {
    pointerHint = true;
  }
}
function start(s, roster) {
  loading = true;
  screenType = 'game';
  over = paused = false;
  playing = true;
  document.body.className = 'play';
  clearInput();
  for (let el of ['shell', 'cover', 'panel', 'menu', 'mapPanel']) vis(el, false);
  vis('game', true);
  vis('gameui', true);
  try {
    sound.begin();
    if (!room || room.host) lock();
    floors = World.create(s);
    bots = World.newBots();
    explored = floors.map(() => new Set());
    players = roster.map((p) => ({
      ...p,
      ...World.spawn(floors[0], p.slot),
      grace: 0,
      pitch: 0,
      checkpoint: -1,
      checkpointFloor: -1,
      highest: 0,
    }));
    me = players.find((p) => p.id === (room ? room.id : 'solo'));
    elapsed = stepTimer = pulse = guideUntil = guideReady = graceFlash = sendAt = watch = 0;
    prevHP = 3;
    $('light').classList.add('on');
    wasSafe = wasSeen = false;
    lastFloor = -1;
    $('status').textContent = $('toast').textContent = $('flashnote').textContent = '';
    if (!view) view = createView(canvas, pref.quality);
    view.newGame(floors);
    toast(
      room && !room.host ? 'Bakmak için ekrana tıkla.' : 'Yeşil çıkışı bul. Mavi odalarda güvendesin.',
      4,
    );
    lastTick = performance.now();
    loading = false;
  } catch (e) {
    console.error(e);
    menu();
    notice('Oyun başlatılamadı. Güncel Chrome veya Edge ile tekrar dene.');
  }
}
function solo() {
  start(seed(), [{ id: 'solo', slot: 0, name: pref.name || 'Sen' }]);
}
function pause() {
  if (!playing || over) return;
  sound.stopPreview();
  if (!room) sound.stop(true);
  paused = true;
  clearInput();
  vis('mapPanel', false);
  if (document.pointerLockElement) document.exitPointerLock();
  showPanel(
    'pause',
    room ? 'OYUN MENÜSÜ' : 'DURAKLATILDI',
    (room
      ? '<p>Çevrim içi oyun devam ediyor. ' + (room.host ? 'Ayrılırsan oda kapanır.' : '') + '</p>'
      : '') +
      btn('resume', 'DEVAM ET', 'play', true) +
      btn('psettings', 'AYARLAR', 'gear') +
      btn('phelp', 'NASIL OYNANIR?', 'help') +
      btn('quit', 'ANA MENÜ', 'enter'),
    null,
  );
  on('resume', resume);
  on('psettings', settings);
  on('phelp', help);
  on('quit', menu);
}
function resume() {
  if (!playing || over) return;
  clearInput();
  if (!room) sound.begin();
  else sound.init();
  paused = false;
  screenType = 'game';
  vis('shell', false);
  lock();
  lastTick = performance.now();
}
function finishGame(m) {
  if (over) return;
  over = true;
  playing = false;
  paused = false;
  clearInput();
  sound.stop();
  if (document.pointerLockElement) document.exitPointerLock();
  $('damage').style.opacity = 0;
  vis('gameui', false);
  const won = m.players.filter((p) => p.escaped);
  showPanel(
    'finish',
    won.length ? (room ? 'TUR BİTTİ' : 'KAÇTIN!') : 'YAKALANDIN',
    `<p>${won.length ? esc(won.map((p) => p.name).join(', ')) + ' binadan çıktı.' : 'Üç can da bitti. Mavi odalar takipçiyi durdurur.'}</p><div class="row"><span>Süre</span><b>${duration(m.time)}</b></div>
 ${m.players.map((p) => '<div class="slot on">' + esc(p.name) + '<small>' + (p.escaped ? 'Kurtuldu' : 'B' + (N - p.f)) + '</small></div>').join('')}
 ${!room ? btn('retry', 'YENİ BİNA', 'play', true) : room.host ? btn('restart', 'LOBİYE DÖN', 'group', true) : '<p>Kurucunun lobiye dönmesi bekleniyor.</p>'}
 ${btn('quit', 'ANA MENÜ', 'enter')}`,
    null,
  );
  if (!room) on('retry', solo);
  else if (room.host) on('restart', () => room.reset());
  on('quit', menu);
}
function receiveMove(id, m) {
  const p = players.find((q) => q.id === id);
  if (
    !playing ||
    !p ||
    p.revision !== m.rev ||
    !p.hp ||
    p.escaped ||
    ![m.x, m.z, m.yaw, m.pitch].every(Number.isFinite)
  )
    return;
  let dx = m.x - p.x,
    dz = m.z - p.z;
  if (Math.hypot(dx, dz) > 8) return;
  World.move(p, dx, dz, floors);
  p.yaw = m.yaw;
  p.pitch = clamp(m.pitch, -1.38, 1.38);
  p.flash = !!m.flash;
}
function receiveSnapshot(m) {
  if (!playing || !Array.isArray(m.players) || !Array.isArray(m.bots) || m.bots.length !== World.count)
    return;
  if (m.bots.some((b, i) => !b || b.f !== bots[i].f)) return;
  elapsed = m.time;
  bots = m.bots;
  players = m.players.map((p) => {
    if (p.id !== me.id) return p;
    if (me.revision !== p.revision || Math.hypot(me.x - p.x, me.z - p.z) > 4.2 || Math.abs(p.f - me.f) > 1)
      Object.assign(me, p, { stamina: 1, breath: 0 });
    if (me.highest < p.highest) {
      me.highest = p.highest;
      me.stamina = 1;
      me.breath = 0;
    }
    me.hp = p.hp;
    me.escaped = p.escaped;
    me.grace = p.grace;
    return me;
  });
}
function hostStep(dt) {
  let active = 0;
  for (let p of players) {
    if (!p.hp || p.escaped) continue;
    p.grace = Math.max(0, p.grace - dt);
    let F = floors[p.f];
    if (!onStair(p) && p.f > p.highest) {
      p.highest = p.f;
      p.hp = Math.min(3, p.hp + 1);
      p.stamina = 1;
      p.breath = 0;
    }
    if (roomAt(p, F)) {
      p.checkpoint = F.shelterDoor[cell(p.x, p.z)];
      p.checkpointFloor = p.f;
    }
    if (World.atExit(F, p)) {
      p.escaped = true;
      continue;
    }
    active++;
  }
  if (!active) {
    if (me.hp < prevHP) sound.fx('hit');
    let msg = { t: 'finish', players, time: elapsed };
    room?.all(msg);
    finishGame(msg);
    return;
  }
  for (let b of bots) {
    let F = floors[b.f],
      p = World.hunt(b, F, players, dt, bots);
    if (!p) continue;
    let checkpoint = p.checkpointFloor === p.f ? p.checkpoint : F.start;
    Object.assign(p, World.spawn(F, p.slot, checkpoint), {
      hp: p.hp - 1,
      revision: p.revision + 1,
      grace: 4,
      pitch: 0,
    });
    if (F.safe[checkpoint])
      p.yaw = -Math.PI * 0.5 * F.doors.find((d) => d.j === F.shelterDoor[checkpoint]).k;
  }
}
function drawMap(p) {
  const c = $('map'),
    F = floors[p.f],
    known = explored[p.f],
    cw = (F.width + 2) * 40,
    ch = F.height * 40;
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  const g = c.getContext('2d');
  g.fillStyle = '#141713';
  g.fillRect(0, 0, cw, ch);
  $('mapTitle').textContent = 'B' + (N - p.f) + '  ·  ' + F.width * S + ' × ' + F.height * S + ' m';
  g.translate((1 - F.left) * 40, -F.top * 40);
  for (let i of F.cells) {
    const x = X(i) * 10,
      z = Z(i) * 10;
    if (!known.has(i) && i !== F.goal) continue;
    g.fillStyle = i === F.goal ? '#39d47f' : F.safe[i] ? '#258f9d' : '#69685d';
    g.fillRect(x + 2, z + 2, 36, 36);
    for (let k = 0; k < 4; k++)
      if (F.open[i] & (1 << k)) g.fillRect(x + 10 + World.vx[k] * 10, z + 10 + World.vz[k] * 10, 20, 20);
  }
  for (const id of [p.f - 1, p.f]) {
    if (id < 0 || id >= N - 1) continue;
    const st = World.stair(id),
      x = st.x * 10 + 20,
      z = st.z * 10 + 20;
    g.save();
    g.translate(x, z);
    g.scale(st.sign, st.sign);
    g.fillStyle = id === p.f ? '#26684a' : '#42453b';
    g.fillRect(-18, -138, 36, 156);
    g.fillStyle = id === p.f ? '#91ffac' : '#a49d8c';
    for (let j = 0; j <= 8; j++) g.fillRect(-14, -96 + j * 9, 28, 3);
    g.restore();
  }
  for (let q of players)
    if (q.f === p.f && q.hp && !q.escaped) {
      let x = 20 + q.x * 10,
        z = 20 + q.z * 10;
      g.save();
      g.translate(x, z);
      g.rotate(-q.yaw);
      g.fillStyle = q.id === p.id ? '#ffca43' : '#fff';
      g.strokeStyle = '#332a19';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -14);
      g.lineTo(-10, 11);
      g.lineTo(0, 6);
      g.lineTo(10, 11);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function hud(p, dt, safe, watching) {
  const f = p.f,
    F = floors[f],
    b = World.nearest(bots, p),
    j = onStair(p) ? (World.stairID(p) === f ? F.goal : F.start) : cell(p.x, p.z),
    d = b.active ? Math.hypot(p.x - b.x, p.z - b.z) : 100;
  explored[f].add(j);
  for (let k = 0; k < 4; k++) if (F.open[j] & (1 << k)) explored[f].add(j + World.ds[k]);
  if (!menuMapHidden()) drawMap(p);
  if (lastFloor !== f) {
    if (lastFloor !== -1) toast('B' + (N - f) + '  /  ' + themes[f], 2.5);
    lastFloor = f;
    $('floor').textContent = 'B' + (N - f);
    $('location').textContent = themes[f].toLocaleUpperCase('tr');
    $('pursuers').textContent = World.characters[f].name + ' × ' + (f + 1);
    wasSeen = false;
  }
  if (guideUntil > elapsed && !onStair(p) && F.goal === j)
    toast(f === N - 1 ? 'Yeşil kapıya doğru yürü.' : 'Yeşil tabelanın altından geç.', 0.65);
  if (onStair(p)) {
    const st = World.stair(World.stairID(p)),
      u = (st.z - p.z) * st.sign;
    $('objective').textContent = u >= 10.5 ? 'Soldaki geçitten gir' : 'Merdiveni çık';
  } else $('objective').textContent = f === N - 1 ? 'Çıkış kapısına ulaş' : 'Merdiveni bul';
  if (safe && !wasSafe) {
    toast('Dönüş noktan kaydedildi.', 2.2);
    sound.fx('flash');
  }
  if (!safe && wasSafe) toast('Sığınaktan çıktın.', 1.3);
  if (b.active && !wasSeen && !safe && d < 25 && !onStair(p)) toast('Bir ses duyuyorsun…', 1.8);
  wasSeen = b.active && d < 25;
  wasSafe = safe;
  if (elapsed > toastUntil) $('toast').textContent = '';
  if (me.hp > prevHP) {
    prevHP = me.hp;
    toast('Yeni kat  /  +1 can', 2.5);
  }
  if (me.hp < prevHP) {
    sound.fx('hit');
    graceFlash = 1;
    toast(me.hp ? 'Yakalandın!  ' + me.hp + ' canın kaldı.' : 'Elendin.', 2.8);
    prevHP = me.hp;
  }
  let threat = !p.grace && !safe && !onStair(p) && d < 9 && !watching;
  if (threat) {
    pulse -= dt;
    if (pulse < 0) {
      pulse = 0.4 + (0.47 * d) / 9;
      sound.fx('pulse');
    }
  }
  let angle = Math.atan2(b.x - p.x, p.z - b.z) + p.yaw;
  let direction = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
    ((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8
  ];
  let text = watching
    ? (me.escaped ? 'KURTULDUN' : 'ELENDİN') + '  /  ' + p.name
    : safe
      ? 'SIĞINAK'
      : onStair(p)
        ? 'MERDİVEN'
        : p.grace > 0
          ? 'KORUMA  ' + Math.ceil(p.grace)
          : threat
            ? 'TAKİPÇİ   ' + direction
            : '';
  $('status').textContent = text;
  $('status').style.borderColor = safe ? '#60f4ff' : threat ? '#fa3822' : '#ffca43';
  $('damage').style.opacity = Math.max(graceFlash, threat ? (0.94 - 0.084 * d) * b.fade : 0);
  graceFlash = Math.max(0, graceFlash - dt * 0.86);
  $('time').textContent = duration(elapsed);
  $('lives').textContent = '♥'.repeat(p.hp) + '♡'.repeat(3 - p.hp);
  $('energy').style.width = 100 * p.stamina + '%';
  $('energy').style.background = p.stamina < 0.2 ? '#f16439' : '#f8ebc3';
  let list = players
    .filter((q) => q.id !== me.id)
    .map(
      (q) => esc(q.name) + '　' + (q.escaped ? '✓' : !q.hp ? '×' : 'B' + (N - q.f) + ' · ' + q.hp + ' ♥'),
    )
    .join('<br>');
  if ($('team').innerHTML !== list) $('team').innerHTML = list;
  sound.update(p, b, dt, safe, paused);
}
function menuMapHidden() {
  return $('mapPanel').hidden;
}
function tick(dt) {
  if (loading || !playing || (paused && !room)) return;
  elapsed += dt;
  let run = false,
    walk = 0;
  if (me.hp && !me.escaped && !paused) {
    me.yaw += (+!!keys.ArrowLeft - +!!keys.ArrowRight) * dt * 2.26;
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x,
      z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.z;
    walk = Math.min(1, Math.hypot(x, z));
    run = World.step(me, { x, z, run: keys.ShiftLeft || keys.ShiftRight || running }, dt, floors);
    if (walk > 0.1) {
      stepTimer -= dt * walk;
      if (stepTimer <= 0) {
        sound.fx('step');
        stepTimer = run ? 0.235 : 0.35;
      }
    }
  }
  if (!room || room.host) {
    let parts = Math.max(1, Math.ceil(dt / 0.048));
    for (let n = 0; n < parts && playing; n++) hostStep(dt / parts);
  }
  if (!playing) return;
  sendAt -= dt;
  if (room && sendAt <= 0) {
    sendAt = 0.055;
    if (room.host)
      room.all({
        t: 'snap',
        players,
        time: elapsed,
        bots: bots.map(({ x, z, active, fade, f, serial }) => ({ x, z, active, fade, f, serial })),
      });
    else
      room.move({
        t: 'move',
        x: me.x,
        z: me.z,
        yaw: me.yaw,
        pitch: me.pitch,
        flash: me.flash,
        rev: me.revision,
      });
  }
  const survivors = players.filter((p) => p.hp && !p.escaped),
    watching = me.escaped || !me.hp,
    p = watching ? survivors[watch % survivors.length] || me : me;
  hud(p, dt, roomAt(p, floors[p.f]), watching);
  view.render(p, players, bots, elapsed, dt, {
    walk,
    run,
    brightness: pref.brightness,
    motion: pref.motion,
    guide: elapsed < guideUntil && !watching,
    shake: pref.motion ? Math.sin(elapsed * 65) * graceFlash * 0.047 : 0,
  });
}
function loop(ms) {
  let dt = clamp((ms - lastTick) / 1000, 0, 0.22);
  lastTick = ms;
  try {
    tick(dt);
  } catch (e) {
    console.error(e);
    menu();
    notice('Oyun kesintiye uğradı. Lütfen yeniden başlat.');
  }
  requestAnimationFrame(loop);
}
function showGuide() {
  if (!playing || paused) return;
  if (guideReady > elapsed) {
    toast('Yön okları ' + Math.ceil(guideReady - elapsed) + ' sn sonra hazır.', 1.25);
    return;
  }
  guideUntil = elapsed + 7;
  guideReady = elapsed + 12;
  sound.fx('click');
  toast('Sarı okları takip et.', 1.55);
}
function toggleLight() {
  if (playing && !paused) {
    me.flash = !me.flash;
    sound.fx('flash');
    $('light').classList.toggle('on', me.flash);
  }
}
function toggleMap() {
  if (playing && !paused) vis('mapPanel', menuMapHidden());
}
function lookAround(x, y, s = 1) {
  if (!playing || paused || !me) return;
  me.yaw -= x * 0.00236 * pref.sensitivity * s;
  me.pitch = clamp((me.pitch || 0) - y * 0.00236 * pref.sensitivity * s, -1.32, 1.32);
}
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    if (playing && !menuMapHidden()) return vis('mapPanel', false);
    if (playing && !paused) return pause();
    if (screenType === 'pause') return resume();
    $('backBtn')?.click();
    return;
  }
  if (!playing || paused) return;
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyF') toggleLight();
  if (e.code === 'KeyQ') showGuide();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'Space') watch++;
});
document.addEventListener('keyup', (e) => delete keys[e.code]);
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    pointerHint = false;
    mouse = false;
  } else if (playing && !paused && !loading) pause();
});
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) lookAround(e.movementX, e.movementY);
});
canvas.addEventListener('pointerdown', (e) => {
  if (paused || !playing) return;
  sound.init();
  if (e.pointerType === 'mouse') {
    lock();
    mouse = true;
  } else if (me.escaped || !me.hp) watch++;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
});
canvas.addEventListener('pointermove', (e) => {
  if (document.pointerLockElement || !drag || drag.id !== e.pointerId) return;
  lookAround(e.clientX - drag.x, e.clientY - drag.y, e.pointerType === 'mouse' ? 1.4 : 2.45);
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.onlostpointercapture = () => (drag = null);
let stickID;
function stick(e) {
  if (e.pointerId !== stickID) return;
  let r = $('joy').getBoundingClientRect(),
    x = e.clientX - r.left - r.width / 2,
    z = e.clientY - r.top - r.height / 2,
    d = Math.max(r.width * 0.31, Math.hypot(x, z));
  joy.x = x / d;
  joy.z = z / d;
  $('joy').firstChild.style.transform = 'translate(' + joy.x * 32 + 'px,' + joy.z * 32 + 'px)';
}
$('joy').onpointerdown = (e) => {
  stickID = e.pointerId;
  $('joy').setPointerCapture(stickID);
  stick(e);
};
$('joy').onpointermove = stick;
$('joy').onlostpointercapture = () => {
  stickID = null;
  joy.x = joy.z = 0;
  $('joy').firstChild.style.transform = '';
};
window.addEventListener('blur', () => {
  clearInput();
  if (playing && !paused && !room) pause();
});
document.addEventListener('pointerlockerror', () => {
  if (playing && !paused) {
    toast('Bakmak için fareyle sürükle.', 3);
  }
});
window.addEventListener('resize', () => view?.resize(pref.quality));
window.addEventListener('pagehide', () => room?.drop());
on('solo', solo);
on('host', () => roomForm(true));
on('join', () => roomForm(false));
on('options', settings);
on('how', help);
on('pausebtn', pause);
on('closemap', toggleMap);
on('mapBtn', toggleMap);
on('gps', showGuide);
on('light', toggleLight);
on('sprint', () => {
  running = !running;
  $('sprint').classList.toggle('on', running);
});
on('sound', () => {
  pref.mute = !pref.mute;
  save();
  if (pref.mute) sound.stopPreview();
  notice(pref.mute ? 'Ses kapalı' : 'Ses açık');
});
on('fullscreen', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (_) {
    notice('Bu tarayıcıda tam ekran kullanılamıyor.');
  }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('button') && !e.target.closest('#gameui')) {
    sound.init();
    sound.fx('click');
  }
});
menu();
requestAnimationFrame(loop);
