/* Host-run party over WebRTC. Password only used locally to derive a
   shared rendezvous ID. The PeerJS server sees neither password nor code. */
function createRoom(events, PeerClass = window.Peer) {
  const roster = new Map(),
    channels = new Map(),
    alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let self = null,
    host = false,
    code = '',
    peer,
    main,
    locked = false,
    ready = false,
    dead = false,
    timer,
    sync = 0,
    pulse,
    offline;
  function makeCode() {
    return Array.from(
      crypto.getRandomValues(new Uint8Array(6)),
      (i) => alphabet[i % alphabet.length],
    ).join('');
  }
  async function key(pass) {
    const enc = new TextEncoder();
    const raw = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const id = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode('korkat-v1-' + code), iterations: 140000, hash: 'SHA-256' },
      raw,
      160,
    );
    return 'kk7-' + Array.from(new Uint8Array(id), (c) => c.toString(16).padStart(2, '0')).join('');
  }
  function clean(s) {
    return (
      String(s || '')
        .replace(/[^\p{L}\p{N}_ .-]/gu, '')
        .trim()
        .slice(0, 16) || 'Misafir'
    );
  }
  function send(c, p) {
    if (c?.open && ((p.t !== 'snap' && p.t !== 'move') || (c.bufferSize || 0) < 12))
      try {
        c.send(p);
      } catch (_) {}
  }
  function all(p) {
    for (let c of channels.values()) send(c, p);
  }
  function drop() {
    dead = true;
    clearTimeout(timer);
    clearInterval(pulse);
    clearTimeout(offline);
    peer?.destroy();
    channels.clear();
  }
  function error(message) {
    if (dead) return;
    drop();
    events.error(message);
  }
  function reject(c, why) {
    send(c, { t: 'reject', why });
    setTimeout(() => c.close(), 500);
  }
  function lobby() {
    if (locked || dead) return;
    let players = [...roster.values()];
    all({ t: 'lobby', players });
    events.lobby(players);
  }
  function incoming(c) {
    let ok = false,
      who,
      last = performance.now(),
      exp = setTimeout(() => {
        if (!ok) c.close();
      }, 12000);
    c.on('data', (msg) => {
      if (!msg || dead) return;
      last = performance.now();
      if (!ok) {
        if (msg.t !== 'enter') return;
        if (locked) return reject(c, 'Oyun başladı. Bir sonraki turu bekle.');
        if (roster.size >= 5) return reject(c, 'Oda dolu. En fazla 5 kişi girebilir.');
        if (channels.has(c.peer)) return reject(c, 'Zaten bağlısın.');
        const slot = [1, 2, 3, 4].find((i) => ![...roster.values()].some((p) => p.slot === i));
        who = { id: c.peer, slot, name: clean(msg.name) };
        ok = true;
        clearTimeout(exp);
        roster.set(who.id, who);
        channels.set(who.id, c);
        lobby();
        return;
      }
      if (msg.t === 'move' && locked) events.move(who.id, msg);
    });
    const checker = setInterval(() => {
      if (performance.now() - last > 24000) {
        c.close();
        lost();
      }
    }, 3800);
    function lost() {
      clearInterval(checker);
      clearTimeout(exp);
      if (!ok || dead) return;
      ok = false;
      channels.delete(who.id);
      roster.delete(who.id);
      if (locked) events.leave(who.id);
      else lobby();
    }
    c.on('close', lost);
    c.on('error', lost);
  }
  function connect(name, id) {
    main = peer.connect(id, { reliable: true, serialization: 'json' });
    main.on('open', () => send(main, { t: 'enter', name }));
    sync = performance.now();
    main.on('data', (m) => {
      if (dead || !m) return;
      sync = performance.now();
      if (m.t === 'reject') return error(m.why);
      if (m.t === 'lobby' && Array.isArray(m.players)) {
        ready = true;
        locked = false;
        clearTimeout(timer);
        events.lobby(m.players);
      } else if (m.t === 'start' && ready && !locked) {
        locked = true;
        events.start(m.seed, m.players);
      } else if (m.t === 'snap' && locked) events.snap(m);
      else if (m.t === 'finish' && locked) events.finish(m);
    });
    main.on('close', () => error('Kurucuyla bağlantı kesildi.'));
    main.on('error', () => error('WebRTC bağlantısı kurulamadı. Başka bir ağ dene.'));
  }
  async function open(create, name, input, pass) {
    host = create;
    code = host ? makeCode() : input.toUpperCase().trim();
    timer = setTimeout(
      () => error('Bağlantı zaman aşımına uğradı. Ağı, oda kodunu ve şifreyi kontrol et.'),
      20000,
    );
    try {
      if (!crypto?.subtle || !PeerClass) throw Error();
      const id = await key(pass);
      if (dead) return;
      peer = new PeerClass(host ? id : undefined, { debug: 0, ...(window.KORKAT_PEER || {}) });
      peer.on('connection', (c) => (host ? incoming(c) : c.close()));
      peer.on('open', (myId) => {
        if (dead || self) return;
        self = myId;
        if (host) {
          ready = true;
          clearTimeout(timer);
          roster.set(self, { id: self, name: clean(name), slot: 0 });
          lobby();
        } else connect(clean(name), id);
        pulse = setInterval(() => {
          if (dead) return;
          if (host) all({ t: 'ping' });
          else if (performance.now() - sync > 23000) error('Kurucu yanıt vermiyor.');
          else send(main, { t: 'ping' });
        }, 3500);
      });
      peer.on('disconnected', () => {
        if (dead) return;
        offline = setTimeout(() => {
          if (!dead && !peer.destroyed && peer.disconnected)
            try {
              peer.reconnect();
            } catch (_) {}
        }, 1800);
      });
      peer.on('error', (e) => {
        if (dead) return;
        if (!host && e.type === 'peer-unavailable')
          return error('Oda bulunamadı. Kodu ve şifreyi kontrol et.');
        if (e.type === 'unavailable-id') return error('Oda kodu kullanılıyor. Tekrar oluştur.');
        if (!ready || peer.destroyed) error('Oda servisine bağlanılamadı. İnternetini kontrol et.');
        else if (!locked && host && peer.disconnected)
          events.notice('Oda servisine yeniden bağlanılıyor…');
      });
    } catch (_) {
      error('Çevrim içi oyun için güncel bir tarayıcı ve HTTPS gerekiyor.');
    }
  }
  function start(seed) {
    if (!host || !ready || locked) return;
    locked = true;
    let players = [...roster.values()];
    all({ t: 'start', seed, players });
    events.start(seed, players);
  }
  function reset() {
    if (host) {
      locked = false;
      lobby();
    }
  }
  return {
    open,
    drop,
    all,
    start,
    reset,
    move: (m) => send(main, m),
    get id() {
      return self;
    },
    get host() {
      return host;
    },
    get code() {
      return code;
    },
  };
}
