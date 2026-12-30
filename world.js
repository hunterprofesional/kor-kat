/* Kör Kat — kat üretimi, hareket, görüş ve takip */
const World = (() => {
  const W = 13,
    H = 14,
    S = 4,
    N = 6,
    DY = 3.85,
    CH = 3.14,
    L = W * H,
    ds = [-W, 1, W, -1],
    vx = [0, 1, 0, -1],
    vz = [-1, 0, 1, 0];
  const themes = ['Sarı ofisler', 'Poliklinik', 'Arşiv', 'Kazan dairesi', 'Lojman', 'İdare'];
  const clamp = (a, l, h) => Math.max(l, Math.min(a, h));
  const cell = (x, z) => clamp(Math.round(z / S), 0, H - 1) * W + clamp(Math.round(x / S), 0, W - 1);
  const X = (i) => (i % W) * S,
    Z = (i) => Math.floor(i / W) * S;
  function rng(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function edges(a) {
    let x = a % W,
      z = (a / W) | 0;
    return [z > 0, x < W - 1, z < H - 1, x > 0];
  }
  function paths(F, goal, noRooms = false) {
    const d = new Int16Array(L).fill(-1),
      next = new Int16Array(L).fill(-1),
      q = [goal];
    d[goal] = 0;
    for (let j = 0; j < q.length; j++) {
      let i = q[j];
      for (let k = 0; k < 4; k++)
        if (F.open[i] & (1 << k)) {
          let n = i + ds[k];
          if (d[n] >= 0 || (noRooms && F.safe[n])) continue;
          q.push(n);
          next[n] = i;
          d[n] = d[i] + 1;
        }
    }
    return { d, next, q };
  }
  function make(seed, f, attempt = 0) {
    const R = rng(seed + f * 71413 + attempt * 128231),
      flip = f % 2,
      eX = flip ? 0 : W - 1,
      eZ = flip ? H - 5 : 4,
      start = f === 0 ? (H - 2) * W + 1 : flip ? W + W - 1 : (H - 2) * W,
      goal = eZ * W + eX;
    const open = new Uint8Array(L),
      safe = new Uint8Array(L),
      F = {
        open,
        safe,
        start,
        goal,
        f,
        seed: seed + f * 71413 + attempt * 128231,
        eX,
        eZ,
        sign: flip ? -1 : 1,
        walls: [],
        props: [],
        lamps: [],
        doors: [],
      };
    function link(i, k) {
      open[i] |= 1 << k;
      open[i + ds[k]] |= 1 << (k + 2) % 4;
    }
    let visited = new Set(),
      stack = [],
      last = flip ? 2 : 0,
      i = start;
    for (let j = 0; j < 5; j++) {
      stack.push(i);
      visited.add(i);
      if (j < 4) {
        link(i, last);
        i += ds[last];
      }
    }
    while (stack.length) {
      i = stack[stack.length - 1];
      let allowed = edges(i),
        opts = [];
      for (let k = 0; k < 4; k++) if (allowed[k] && !visited.has(i + ds[k])) opts.push(k);
      if (!opts.length) {
        stack.pop();
        last = -1;
        continue;
      }
      let k = opts.includes(last) && R() < 0.62 ? last : opts[(R() * opts.length) | 0];
      link(i, k);
      i += ds[k];
      visited.add(i);
      stack.push(i);
      last = k;
    }
    const right = flip ? 3 : 1,
      room = start + (flip ? 2 : -2) * W + ds[right];
    for (let j = 0; j < L; j++) {
      const v = edges(j);
      for (let k of [1, 2]) if (v[k] && R() < 0.135) link(j, k);
    }
    // Open bays along the corridors
    for (let j = 0; j < 7; j++) {
      let a = ((R() * (H - 1)) | 0) * W + ((R() * (W - 1)) | 0);
      link(a, 1);
      link(a, 2);
      link(a + 1, 2);
      link(a + W, 1);
    }
    function door(j, k) {
      for (let h = 0; h < 4; h++)
        if (open[j] & (1 << h)) {
          open[j] ^= 1 << h;
          open[j + ds[h]] &= ~(1 << (h + 2) % 4);
        }
      link(j, k);
      safe[j] = 1;
    }
    function tryRoom(j, k) {
      let copy = open.slice();
      door(j, k);
      if (paths(F, start).q.length !== L) {
        open.set(copy);
        safe[j] = 0;
      }
    }
    // Keep the first shelter to the right and within sight of the entrance.
    if (f === 0) {
      for (let k of [0, 2]) {
        let a = room + ds[k];
        link(a, 3);
        link(a, 1);
      }
      link(room + 1, 0);
      link(room + 1, 2);
    }
    tryRoom(room, (right + 2) % 4);
    let slots = Array.from({ length: L }, (_, i) => i),
      rooms = safe[room] ? [room] : [];
    while (slots.length && rooms.length < 12) {
      let j = slots.splice((R() * slots.length) | 0, 1)[0];
      if (
        j === start ||
        j === goal ||
        (Math.abs(X(j) - X(start)) < 1 && Math.abs(Z(j) - Z(start)) <= 16) ||
        rooms.some((v) => Math.hypot(X(j) - X(v), Z(j) - Z(v)) < 11)
      )
        continue;
      let opts = ds.map((s, k) => k).filter((k) => open[j] & (1 << k) && !safe[j + ds[k]]);
      if (!opts.length || (opts.length > 2 && R() < 0.78)) continue;
      tryRoom(j, opts[(R() * opts.length) | 0]);
      if (safe[j]) rooms.push(j);
    }
    F.rooms = rooms;
    F.route = paths(F, goal);
    if (attempt < 30 && (F.route.d[start] < 28 || F.route.d[start] > 55 || rooms.length < 8))
      return make(seed, f, attempt + 1);
    const wall = (x, z, w, d, kind = 'wall') => F.walls.push({ x, z, w, d, kind });
    for (let j = 0; j < L; j++) {
      let x = X(j),
        z = Z(j);
      for (let k = 0; k < 4; k++) {
        let a = x + 2 * vx[k],
          b = z + 2 * vz[k],
          side = k % 2,
          sg = vx[k] || vz[k];
        if (open[j] & (1 << k)) {
          if (safe[j]) {
            for (let t of [-1, 1])
              wall(
                a + t * (1 - side) * 1.5,
                b + t * side * 1.5,
                side ? 0.2 : 1.02,
                side ? 1.02 : 0.2,
                'jamb',
              );
            F.doors.push({ x: a, z: b, k, j });
          }
          continue;
        }
        if ((k === 0 || k === 3) && edges(j)[k]) continue;
        if (
          (j === start && f > 0 && k === (flip ? 1 : 3)) ||
          (j === goal && f < N - 1 && k === (flip ? 3 : 1))
        )
          continue;
        let end = j === goal && f === N - 1 && k === 3;
        wall(a, b, side ? 0.16 : S + 0.15, side ? S + 0.15 : 0.16, end ? 'exit' : 'wall');
      }
      let isStart = Math.abs(x - X(start)) < 1 && Math.abs(z - Z(start)) < 18;
      if (R() < 0.62 || safe[j] || j === goal || isStart) {
        let power = safe[j] ? 1.05 : 0.76 + R() * 0.4;
        if (isStart && Math.abs(z - Z(start)) === 8) power = 0.28;
        F.lamps.push({
          x,
          z,
          power,
          j,
          type: safe[j] ? 1 : j === goal ? 2 : 0,
          broken: !safe[j] && R() < 0.1,
        });
      }
      let sides = [0, 1, 2, 3].filter((k) => !(open[j] & (1 << k)));
      if (sides.length && j !== start && j !== goal && (R() < 0.37 || safe[j] || isStart)) {
        let k = sides[(R() * sides.length) | 0],
          type = safe[j]
            ? 'bench'
            : isStart && Math.abs(z - Z(start)) === 4
              ? 'ext'
              : ['shelf', 'cabinet', 'crate', 'ext', 'vent', 'door', 'poster', 'board'][(R() * 8) | 0];
        if (isStart && Math.abs(z - Z(start)) === 4 && sides.includes(3)) k = 3;
        let deep = { bench: 0.57, shelf: 0.48, cabinet: 0.54, crate: 0.74 }[type] || 0;
        let off = (R() - 0.5) * 1.2;
        let p = {
          x: x + vx[k] * (1.91 - deep / 2) + vz[k] * off,
          z: z + vz[k] * (1.91 - deep / 2) - vx[k] * off,
          k,
          type,
          j,
        };
        F.props.push(p);
        if (deep) {
          let len = type === 'bench' ? 2.5 : type === 'crate' ? 0.86 : 1.42;
          wall(p.x, p.z, k % 2 ? deep : len, k % 2 ? len : deep, 'prop');
        }
      }
    }
    return F;
  }
  function create(seed) {
    return Array.from({ length: N }, (_, i) => make(seed, i));
  }
  function stair(f) {
    let sign = f % 2 ? -1 : 1;
    return { x: sign === 1 ? W * S : -S, z: (sign === 1 ? 4 : H - 5) * S, sign };
  }
  function onStair(p) {
    return p.x < -2 || p.x > (W - 1) * S + 2;
  }
  function stairID(p) {
    let right = p.x > 0;
    return p.f % 2 === (right ? 0 : 1) ? p.f : p.f - 1;
  }
  function elevation(p) {
    if (!onStair(p)) return p.f * DY;
    let b = stairID(p),
      s = stair(b);
    return (b + clamp(((s.z - p.z) * s.sign - 2) / 8, 0, 1)) * DY;
  }
  function roomAt(p, F) {
    return !onStair(p) && !!F.safe[cell(p.x, p.z)];
  }
  function spawn(F, id = 0, checkpoint = F.start) {
    return {
      f: F.f,
      x: X(checkpoint) + ((id % 3) - 1) * 0.53,
      z: Z(checkpoint) + (id > 2 ? 0.65 : 0),
      yaw: F.f % 2 ? Math.PI : 0,
      stamina: 1,
      breath: 0,
      flash: true,
      hp: 3,
      escaped: false,
      revision: 0,
    };
  }
  function move(p, dx, dz, floors) {
    const r = 0.32;
    const sub = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.19) || 1;
    for (let i = 0; i < sub; i++) {
      p.x += dx / sub;
      p.z += dz / sub;
      const F = floors[p.f];
      if (p.x < -2 + r || p.x > (W - 1) * S + 2 - r) {
        let b = stairID(p),
          s = stair(b),
          u = (s.z - p.z) * s.sign,
          legal = b >= 0 && b < N - 1,
          edge = s.x - s.sign * 2;
        if (onStair(p) && legal) {
          u = clamp(u, -2 + r + 0.09, 14 - r - 0.09);
          p.z = s.z - u * s.sign;
          p.f = b + (u > 6 ? 1 : 0);
          p.x = s.x + s.sign * Math.min(1.59, (p.x - s.x) * s.sign);
          if (u < 2 - r - 0.09 || u > 10 + r + 0.09)
            p.x = (s.sign > 0 ? Math.min : Math.max)(s.x + s.sign * 1.59, p.x);
        }
        if (!legal || (p.f === b && u > 2 - r - 0.08) || (p.f !== b && u < 10 + r + 0.08)) {
          if ((p.x - edge) * s.sign < 0) p.x = edge - s.sign * (r + 0.08);
          else p.x = edge + s.sign * (r + 0.08);
        }
      }
      for (let a of floors[p.f].walls) {
        let rx = p.x - a.x,
          rz = p.z - a.z,
          wx = a.w * 0.5,
          wz = a.d * 0.5;
        if (Math.abs(rx) >= wx + r || Math.abs(rz) >= wz + r) continue;
        let x = rx - clamp(rx, -wx, wx),
          z = rz - clamp(rz, -wz, wz),
          d = Math.hypot(x, z);
        if (d < r && d > 0.000001) {
          p.x += x * (r / d - 1);
          p.z += z * (r / d - 1);
        }
      }
    }
  }
  function step(p, input, dt, floors) {
    let dx = input.x,
      dz = input.z,
      h = Math.hypot(dx, dz),
      run = input.run && p.stamina > 0 && p.breath <= 0 && h > 0.05;
    p.breath = Math.max(0, p.breath - dt);
    p.stamina = clamp(p.stamina + dt * (run ? -0.13 : p.breath > 0 ? 0.14 : 0.177), 0, 1);
    if (run && p.stamina <= 0) p.breath = 3.1;
    let speed = ((run ? 6.85 : 3.99) * dt) / Math.max(1, h);
    let sn = Math.sin(p.yaw),
      cs = Math.cos(p.yaw);
    if (h > 0.001) move(p, (dx * cs + dz * sn) * speed, (dz * cs - dx * sn) * speed, floors);
    return run;
  }
  function clear(F, a, b, pad = 0.025) {
    let dx = b.x - a.x,
      dz = b.z - a.z;
    for (let w of F.walls) {
      let x = w.x - a.x,
        z = w.z - a.z,
        u = w.w * 0.5 + pad,
        v = w.d * 0.5 + pad;
      if (
        x - u > Math.max(0, dx) ||
        x + u < Math.min(0, dx) ||
        z - v > Math.max(0, dz) ||
        z + v < Math.min(0, dz)
      )
        continue;
      let l1 = (x - u) / (dx || 1e-7),
        l2 = (x + u) / (dx || 1e-7),
        l3 = (z - v) / (dz || 1e-7),
        l4 = (z + v) / (dz || 1e-7);
      if (
        Math.max(0, Math.min(l1, l2), Math.min(l3, l4)) <= Math.min(1, Math.max(l1, l2), Math.max(l3, l4))
      )
        return false;
    }
    return true;
  }
  function newBots() {
    return Array.from({ length: N }, (_, f) => ({
      f,
      active: false,
      wait: 9,
      age: 0,
      x: 0,
      z: 0,
      fade: 0,
      serial: 0,
    }));
  }
  function vanish(b, time) {
    b.active = false;
    b.fade = 0;
    b.wait = time;
    b.age = 0;
  }
  function hunt(b, F, list, dt, random = Math.random) {
    let targets = list.filter(
      (p) => p.f === b.f && p.hp > 0 && !p.escaped && !onStair(p) && !roomAt(p, F) && !p.grace,
    );
    if (!targets.length) {
      if (b.active) {
        b.fade -= dt * 0.68;
        if (b.fade <= 0) vanish(b, 6);
      }
      return;
    }
    if (!b.active) {
      b.wait -= dt;
      if (b.wait > 0) return;
      let p = targets[(random() * targets.length) | 0],
        route = paths(F, cell(p.x, p.z), true);
      const options = route.q.filter(
        (j) =>
          route.d[j] >= 3 &&
          route.d[j] <= 6 &&
          j !== F.goal &&
          targets.every((q) => Math.hypot(q.x - X(j), q.z - Z(j)) >= 9),
      );
      if (!options.length) return;
      const facing = (j) => -(X(j) - p.x) * Math.sin(p.yaw) - (Z(j) - p.z) * Math.cos(p.yaw);
      const seen = options.filter((j) => clear(F, p, { x: X(j), z: Z(j) }));
      const rear = options.filter((j) => facing(j) < -3 && F.route.d[j] >= F.route.d[cell(p.x, p.z)]);
      const ahead = seen.filter((j) => facing(j) > 6);
      const set =
        F.f === 0 && b.serial === 0 && ahead.length
          ? ahead
          : rear.length && random() < 0.69
            ? rear
            : seen.length && random() < 0.52
              ? seen
              : options;
      let j = set[(random() * set.length) | 0];
      Object.assign(b, { x: X(j), z: Z(j), active: true, age: 0, fade: 0, serial: b.serial + 1 });
    }
    b.age += dt;
    b.fade = Math.min(1, b.fade + dt * 1.55);
    if (b.age > 21 + b.f * 1.2) {
      vanish(b, 9 + random() * 8);
      return;
    }
    let j = cell(b.x, b.z),
      best = Infinity,
      t = null,
      g;
    if (b.root !== j) {
      b.root = j;
      b.nav = paths(F, j, true);
    }
    for (let p of targets) {
      let a = cell(p.x, p.z),
        d = b.nav.d[a];
      if (d < 0) continue;
      let cost = d * 4 + Math.hypot(p.x - b.x, p.z - b.z) * 0.28;
      if (cost < best) {
        best = cost;
        t = p;
        g = a;
      }
    }
    if (!t) return;
    let dest = t;
    if (g !== j && !clear(F, b, t, 0.38)) {
      let idx = g;
      while (b.nav.next[idx] !== j && b.nav.next[idx] !== -1) idx = b.nav.next[idx];
      dest = { x: X(idx), z: Z(idx) };
      if (!clear(F, b, dest, 0.28)) dest = { x: X(j), z: Z(j) };
    }
    const x = dest.x - b.x,
      z = dest.z - b.z,
      d = Math.hypot(x, z),
      v = Math.min(1, (dt * (4.13 + b.f * 0.152) * Math.min(1, b.age * 0.83)) / (d || 1));
    let bx = b.x + x * v,
      bz = b.z + z * v;
    if (!F.safe[cell(bx, bz)] && clear(F, b, { x: bx, z: bz }, 0.14)) {
      b.x = bx;
      b.z = bz;
    } else {
      b.x += (X(j) - b.x) * dt * 3;
      b.z += (Z(j) - b.z) * dt * 3;
    }
    for (let p of targets)
      if (Math.hypot(p.x - b.x, p.z - b.z) < 1.21 && clear(F, p, b)) {
        vanish(b, 7);
        return p;
      }
  }
  function guide(F, p) {
    let j = cell(p.x, p.z),
      path = [],
      a = j;
    while (a !== -1) {
      path.push(a);
      a = F.route.next[a];
    }
    return path;
  }
  return {
    W,
    H,
    S,
    N,
    DY,
    CH,
    L,
    ds,
    vx,
    vz,
    X,
    Z,
    cell,
    paths,
    clamp,
    make,
    rng,
    create,
    stair,
    onStair,
    stairID,
    elevation,
    roomAt,
    spawn,
    step,
    move,
    clear,
    newBots,
    hunt,
    guide,
    themes,
  };
})();
if (typeof module !== 'undefined') module.exports = World;
