/* Nearer sources get louder and pan with the listener's head. */
function createSound(settings) {
  let ctx,
    master,
    filter,
    tracks = [],
    open = false,
    built = false,
    noise = null,
    test,
    active = -1;
  const total = World.N;
  const paths = Array.from({ length: total + 1 }, (_, i) =>
    asset('ses/' + (i === total ? 'bina' : i + 1) + '.mp3'),
  );
  let selected = {};
  function init() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      let limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10;
      limit.knee.value = 14;
      limit.ratio.value = 7;
      master.connect(limit);
      limit.connect(ctx.destination);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 18000;
      filter.connect(master);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      let d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      volume();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (open) for (let a of tracks) if (a.sound.paused) a.sound.play().catch(() => {});
  }
  function volume() {
    if (master) master.gain.setTargetAtTime(settings.mute ? 0 : settings.vol, ctx.currentTime, 0.025);
    if (test) test.volume = settings.mute ? 0 : settings.vol;
  }
  function track(i) {
    const sound = new Audio(selected[i]?.url || paths[i]);
    sound.preload = 'auto';
    sound.loop = true;
    sound.playsInline = true;
    let src = ctx.createMediaElementSource(sound),
      g = ctx.createGain(),
      pan = ctx.createStereoPanner();
    g.gain.value = 0;
    src.connect(g);
    g.connect(pan);
    pan.connect(i === total ? master : filter);
    if (tracks[i]) {
      tracks[i].sound.pause();
      tracks[i].pan.disconnect();
    }
    tracks[i] = { sound, g, pan };
    return tracks[i];
  }
  function begin() {
    init();
    if (!built) {
      for (let i = 0; i <= total; i++) track(i);
      built = true;
    }
    for (let item of tracks) {
      item.sound.play().catch(() => {});
    }
    open = true;
  }
  function stop(keepPosition = false) {
    if (!ctx) return;
    for (let t of tracks) {
      t.sound.pause();
      t.g.gain.cancelScheduledValues(ctx.currentTime);
      t.g.gain.value = 0;
    }
    if (!keepPosition) active = -1;
    open = false;
    test?.pause();
  }
  function fx(type) {
    if (!ctx || settings.mute) return;
    const t = ctx.currentTime;
    function play(noisy, p, q, vol, len, delay = 0) {
      let a = noisy ? ctx.createBufferSource() : ctx.createOscillator(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
      let at = t + delay;
      if (noisy) a.buffer = noise;
      else a.type = 'sine';
      let hz = noisy ? f.frequency : a.frequency;
      hz.setValueAtTime(p, at);
      hz.exponentialRampToValueAtTime(q, at + len);
      if (!noisy) f.frequency.value = 2000;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      a.connect(f);
      f.connect(g);
      g.connect(master);
      a.start(at);
      a.stop(at + len + 0.01);
    }
    if (type === 'step') {
      play(1, 710 + Math.random() * 250, 85, 0.27, 0.19);
      play(0, 116, 51, 0.093, 0.14);
      play(1, 1660, 499, 0.03, 0.13, 0.074);
    }
    if (type === 'flash') {
      play(1, 4300, 760, 0.2, 0.077);
      play(1, 3000, 2200, 0.094, 0.055, 0.063);
    }
    if (type === 'hit') {
      play(1, 7940, 60, 0.8, 0.96);
      play(0, 138, 32, 0.55, 0.88);
      play(1, 1000, 80, 0.5, 0.44, 0.12);
    }
    if (type === 'pulse') {
      play(0, 90, 42, 0.158, 0.16);
      play(0, 78, 32, 0.148, 0.17, 0.16);
    }
    if (type === 'click') {
      play(1, 1740, 122, 0.17, 0.095);
      play(0, 202, 60, 0.057, 0.091);
    }
  }
  function update(player, b, dt, safe, paused) {
    if (!ctx || !open) return;
    let i = player.f;
    let d = Math.hypot(b.x - player.x, b.z - player.z),
      pan = ((b.x - player.x) * Math.cos(player.yaw) - (b.z - player.z) * Math.sin(player.yaw)) / (d || 1);
    let amount =
      b.active && !World.onStair(player) ? b.fade * Math.min(1, Math.max(0, (31 - d) / 28) ** 1.65) : 0;
    // Start at the beginning when the photo comes into earshot. A pause or
    // a temporary change in distance must not restart the same chase.
    // A floor shares one audio stream. Passing another copy must not
    // retrigger the clip, even if that copy appeared at a different time.
    if (!b.active) active = -1;
    if (amount > 0 && active !== i) {
      active = i;

      tracks[i].sound.currentTime = 0;
    }
    for (let j = 0; j < total; j++) {
      let t = tracks[j];
      t.g.gain.setTargetAtTime(
        j === i ? amount * (safe ? 0.28 : 0.89) * (paused ? 0.15 : 1) : 0,
        ctx.currentTime,
        0.065,
      );
    }
    filter.frequency.setTargetAtTime(safe ? 650 : 17500, ctx.currentTime, 0.07);
    tracks[i].pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan * 0.91)), ctx.currentTime, 0.062);
    tracks[total].g.gain.setTargetAtTime(paused ? 0.047 : 0.16, ctx.currentTime, 0.11);
  }
  function select(i, file) {
    test?.pause();
    test = null;
    if (selected[i]) URL.revokeObjectURL(selected[i].url);
    if (file) selected[i] = { url: URL.createObjectURL(file), name: file.name };
    else delete selected[i];
    if (built) {
      let a = track(i);
      if (open) a.sound.play().catch(() => {});
    }
  }
  function preview(i) {
    if (test) {
      test.pause();
      if (i === test.i) {
        test = null;
        return;
      }
    }
    let a = new Audio(selected[i]?.url || paths[i]);
    a.volume = settings.mute ? 0 : settings.vol;
    a.i = i;
    test = a;
    a.play().catch(() => {});
    a.onended = () => {
      if (test === a) test = null;
    };
  }
  return {
    init,
    begin,
    stop,
    update,
    fx,
    volume,
    preview,
    select,
    selected,
    stopPreview() {
      test?.pause();
      test = null;
    },
  };
}
