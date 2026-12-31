/* Kör Kat — kat üretimi, hareket, görüş ve takip */
const World = (() => {
  const characters = [
    ['Putin', '1.jpg'],
    ['Netanyahu', '2.jpg'],
    ['Beşar Esad', '3.png'],
    ['Anne ve kız', '4.jpg'],
    ['Jonny', '5.jpg'],
    ['MFC', '6.jpg'],
    ['Korkunç karakter', '7.jpg'],
  ].map(([name, file], i) => ({ name, photo: 'foto/' + file, count: i + 1 }));
  const N = characters.length,
    count = (N * (N + 1)) / 2,
    W = 12 + N,
    H = 13 + N,
    S = 4,
    DY = 3.85,
    CH = 3.14,
    L = W * H,
    ds = [-W, 1, W, -1],
    vx = [0, 1, 0, -1],
    vz = [-1, 0, 1, 0];
  const themes = ['Sarı ofisler', 'Poliklinik', 'Arşiv', 'Kazan dairesi', 'Lojman', 'İdare', 'Son koridor'];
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
  // Add one outer row and one column at each ascent. The old staircase
  // stays on the shared edge. Every storey uses the same world coordinates.
  function bounds(f) {
    const left = Math.floor((N - 1) / 2) - Math.ceil(f / 2),
      top = Math.floor((N - 1) / 2) - Math.floor(f / 2);
    return { left, top, right: left + 12 + f, bottom: top + 13 + f, width: 13 + f, height: 14 + f };
  }
  const limits = Array.from({ length: N }, (_, f) => bounds(f));
  function edges(F, a) {
    const x = a % W,
      z = Math.floor(a / W);
    return [z > F.top, x < F.right, z < F.bottom, x > F.left];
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
      area = limits[f],
      { left, top, right: east, bottom, width, height } = area,
      eX = flip ? left : east,
      eZ = flip ? bottom - 4 : top + 4,
      start = flip ? (top + 1) * W + east : (bottom - 1) * W + left + (f === 0 ? 1 : 0),
      goal = eZ * W + eX;
    const cells = Array.from(
      { length: width * height },
      (_, a) => (top + Math.floor(a / width)) * W + left + (a % width),
    );
    const open = new Uint8Array(L),
      safe = new Uint8Array(L),
      F = {
        ...area,
        cells,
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
        shelterDoor: new Int16Array(L).fill(-1),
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
      let allowed = edges(F, i),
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
    for (let j of cells) {
      const v = edges(F, j);
      for (let k of [1, 2]) if (v[k] && R() < 0.135) link(j, k);
    }
    // Open bays along the corridors
    for (let j = 0; j < 7 + f * 2; j++) {
      let a = (top + ((R() * (height - 1)) | 0)) * W + left + ((R() * (width - 1)) | 0);
      link(a, 1);
      link(a, 2);
      link(a + 1, 2);
      link(a + W, 1);
    }
    // A central open hall grows from 2×2 to 5×5 cells.
    const hallW = 2 + Math.ceil(f / 2),
      hallH = 2 + Math.floor(f / 2),
      hall = new Set();
    const hx = left + Math.floor((width - hallW) / 2),
      hz = top + Math.floor((height - hallH) / 2);
    for (let dz = 0; dz < hallH; dz++)
      for (let dx = 0; dx < hallW; dx++) {
        const j = (hz + dz) * W + hx + dx;
        hall.add(j);
        if (dx) link(j, 3);
        if (dz) link(j, 0);
      }
    F.hall = hall;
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
      if (paths(F, start).q.length !== cells.length) {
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
    let slots = cells.slice(),
      rooms = safe[room] ? [room] : [];
    while (slots.length && rooms.length < 12 + f * 2) {
      let j = slots.splice((R() * slots.length) | 0, 1)[0];
      if (
        j === start ||
        j === goal ||
        hall.has(j) ||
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
    // Extend some shelters through interior cells, while preserving exactly
    // one entrance and a connected corridor network outside every shelter.
    for (const doorCell of rooms) F.shelterDoor[doorCell] = doorCell;
    let enlarged = 0;
    for (const base of rooms) {
      if (enlarged >= f * 2) break;
      for (let k = 0; k < 4; k++) {
        let j = base + ds[k];
        if (
          !edges(F, base)[k] ||
          open[base] & (1 << k) ||
          safe[j] ||
          hall.has(j) ||
          j === start ||
          j === goal ||
          (Math.abs(X(j) - X(start)) < 1 && Math.abs(Z(j) - Z(start)) <= 16)
        )
          continue;
        if (ds.some((d, h) => open[j] & (1 << h) && safe[j + d])) continue;
        tryRoom(j, (k + 2) % 4);
        if (safe[j]) {
          F.shelterDoor[j] = base;
          enlarged++;
          break;
        }
      }
    }
    F.route = paths(F, goal);
    const target = 25 + f * 2;
    if (attempt < 16 && (F.route.d[start] < target || F.route.d[start] > 53 + f * 4 || rooms.length < 8))
      return make(seed, f, attempt + 1);
    const wall = (x, z, w, d, kind = 'wall') => F.walls.push({ x, z, w, d, kind });
    for (let j of cells) {
      let x = X(j),
        z = Z(j);
      for (let k = 0; k < 4; k++) {
        let a = x + 2 * vx[k],
          b = z + 2 * vz[k],
          side = k % 2,
          sg = vx[k] || vz[k];
        if (open[j] & (1 << k)) {
          if (safe[j] && !safe[j + ds[k]]) {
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
        if ((k === 0 || k === 3) && edges(F, j)[k]) continue;
        if (
          (j === start && f > 0 && k === (flip ? 1 : 3)) ||
          (j === goal && f < N - 1 && k === (flip ? 3 : 1))
        )
          continue;
        let end = j === goal && f === N - 1 && k === (flip ? 3 : 1);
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
    const a = limits[f],
      sign = f % 2 ? -1 : 1;
    return {
      x: (sign === 1 ? a.right + 1 : a.left - 1) * S,
      z: (sign === 1 ? a.top + 4 : a.bottom - 4) * S,
      sign,
    };
  }
  const shafts = Array.from({ length: N - 1 }, (_, f) => stair(f));
  function onStair(p) {
    const a = limits[p.f];
    return p.x < a.left * S - 2 || p.x > a.right * S + 2;
  }
  function stairID(p) {
    const east = p.x > limits[p.f].right * S + 2;
    return p.f % 2 === (east ? 0 : 1) ? p.f : p.f - 1;
  }
  function elevation(p) {
    if (!onStair(p)) return p.f * DY;
    const b = stairID(p),
      s = shafts[b];
    if (!s) return p.f * DY;
    return (b + clamp(((s.z - p.z) * s.sign - 2) / 8, 0, 1)) * DY;
  }
  function atExit(F, p) {
    return (
      p.f === N - 1 &&
      !onStair(p) &&
      Math.abs(p.z - Z(F.goal)) <= 1.58 &&
      (p.x - X(F.goal)) * F.sign >= 0.66
    );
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
  // The stairwell is one continuous local space. t is distance out
  // from the portal, u is distance along the flight. Only the component
  // normal to a wall is restricted, so holding a strafe never stops a climb.
  function walkShaft(p, b, x, z) {
    const s = shafts[b],
      edge = s.x - s.sign * 2;
    let t = (x - edge) * s.sign,
      u = clamp((s.z - z) * s.sign, -1.46, 13.46);
    const across = Math.min(u - 1.48, 10.52 - u);
    if (across > 0) t = Math.max(t, 0.47 + 0.22 * Math.min(1, across * 2));
    t = Math.min(t, 3.53);
    if (u > 1.48 && u < 10.52) t = Math.min(t, 3.31);
    p.f = b + (u >= 6 ? 1 : 0);
    p.x = edge + t * s.sign;
    p.z = s.z - u * s.sign;
  }
  function move(p, dx, dz, floors) {
    const r = 0.32,
      steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.145) || 1;
    dx /= steps;
    dz /= steps;
    for (let n = 0; n < steps; n++) {
      const F = floors[p.f];
      let x = p.x + dx,
        z = p.z + dz;
      if (onStair(p)) {
        walkShaft(p, stairID(p), x, z);
        continue;
      }
      const sign = x > F.right * S + 2 - r ? 1 : x < F.left * S - 2 + r ? -1 : 0;
      if (sign) {
        const edge = (sign === 1 ? F.right : F.left) * S + sign * 2;
        const b = F.sign === sign ? p.f : p.f - 1,
          shaft = shafts[b];
        const landing = shaft ? shaft.z - (p.f - b) * 12 * sign : Infinity;
        if (shaft && Math.abs(z - landing) < 1.84) {
          // Bevel both doorposts. A player already sliding along a wall
          // can cross the opening without letting go of forward movement.
          if (dx * sign > 0 && (x - edge) * sign > -0.46) {
            const limit = 1.44 + clamp((edge - x) * sign, 0, 0.46) * 0.78;
            z = landing + clamp(z - landing, -limit, limit);
          }
          if (Math.abs(z - landing) > 1.52 && (x - edge) * sign > 0) {
            x = edge - sign * 0.04;
          }
          if ((x - edge) * sign > 0) {
            walkShaft(p, b, x, z);
            continue;
          }
        } else x = edge - sign * (r + 0.08);
      }
      // Resolve axes independently. Test each step against its original
      // side of the obstacle, never project the player across a thin wall.
      for (const w of F.walls) {
        const sx = w.w * 0.5 + r,
          sz = w.d * 0.5 + r;
        if (Math.abs(p.z - w.z) >= sz - 1e-7 || Math.abs(x - w.x) >= sx) continue;
        if (dx > 0 && p.x <= w.x - sx + 1e-7) x = w.x - sx;
        if (dx < 0 && p.x >= w.x + sx - 1e-7) x = w.x + sx;
      }
      for (const w of F.walls) {
        const sx = w.w * 0.5 + r,
          sz = w.d * 0.5 + r;
        if (Math.abs(x - w.x) >= sx - 1e-7 || Math.abs(z - w.z) >= sz) continue;
        if (dz > 0 && p.z <= w.z - sz + 1e-7) z = w.z - sz;
        if (dz < 0 && p.z >= w.z + sz - 1e-7) z = w.z + sz;
      }
      p.x = x;
      p.z = z;
    }
  }
  function step(p, input, dt, floors) {
    let dx = input.x,
      dz = input.z,
      h = Math.hypot(dx, dz),
      run = input.run && p.stamina > 0 && p.breath <= 0 && h > 0.05;
    p.breath = Math.max(0, p.breath - dt);
    p.stamina = clamp(p.stamina + dt * (run ? -0.113 : p.breath > 0 ? 0.158 : 0.185), 0, 1);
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
    return characters.flatMap(({ count }, f) =>
      Array.from({ length: count }, (_, slot) => ({
        f,
        slot,
        active: false,
        wait: (f === 0 ? 8 : 5.5) + slot * 0.42,
        age: 0,
        x: 0,
        z: 0,
        fade: 0,
        serial: 0,
      })),
    );
  }
  function nearest(bots, p) {
    let first = (p.f * (p.f + 1)) / 2,
      selected = bots[first],
      best = Infinity;
    for (let i = first; i <= first + p.f; i++) {
      let b = bots[i];
      if (!b.active) continue;
      const d = (b.x - p.x) ** 2 + (b.z - p.z) ** 2;
      if (d < best) {
        selected = b;
        best = d;
      }
    }
    return selected;
  }
  function vanish(b, time) {
    b.active = false;
    b.fade = 0;
    b.wait = time;
    b.age = 0;
  }
  function hunt(b, F, list, dt, pack, random = Math.random) {
    let targets = list.filter(
      (p) => p.f === b.f && p.hp > 0 && !p.escaped && !onStair(p) && !roomAt(p, F) && !p.grace,
    );
    if (!targets.length) {
      if (b.active) {
        b.fade -= dt * 0.68;
        if (b.fade <= 0) vanish(b, 5.8 + b.slot * 0.35);
      }
      return;
    }
    if (!b.active) {
      b.wait -= dt;
      if (b.wait > 0) return;
      let p = targets[(random() * targets.length) | 0],
        route = paths(F, cell(p.x, p.z), true);
      const neighbours = pack.filter((c) => c !== b && c.active && c.f === b.f);
      // Prefer distinct approaches. Extra copies start further back to keep openings playable.
      const base = cell(p.x, p.z),
        maxRange = b.slot === 0 ? 6 : 8 + b.slot;
      function valid(j) {
        return (
          route.d[j] >= 3 + Math.floor(b.slot * 0.65) &&
          j !== F.goal &&
          j !== F.start &&
          targets.every((q) => Math.hypot(q.x - X(j), q.z - Z(j)) >= 10) &&
          neighbours.every((c) => Math.hypot(c.x - X(j), c.z - Z(j)) >= 7.4)
        );
      }
      let options = route.q.filter((j) => route.d[j] <= maxRange && valid(j));
      if (!options.length) options = route.q.filter(valid).slice(0, 12);
      if (!options.length) {
        b.wait = 0.3;
        return;
      }
      const facing = (j) => -(X(j) - p.x) * Math.sin(p.yaw) - (Z(j) - p.z) * Math.cos(p.yaw);
      const fromHere = F.route.d[base];
      const rear = options.filter((j) => F.route.d[j] >= fromHere + route.d[j] * 0.42);
      const clearRoute = options.filter((j) => F.route.d[j] + route.d[j] >= fromHere + 5);
      const ahead =
        b.slot === 0 ? options.filter((j) => facing(j) > 7 && clear(F, p, { x: X(j), z: Z(j) })) : [];
      const pool =
        !b.serial && ahead.length && !b.slot && b.f === 0
          ? ahead
          : rear.length && random() < 0.85
            ? rear
            : clearRoute.length
              ? clearRoute
              : options;
      const j = pool[Math.floor(random() * pool.length)];
      Object.assign(b, { x: X(j), z: Z(j), active: true, age: 0, fade: 0, serial: b.serial + 1 });
    }
    b.age += dt;
    b.fade = Math.min(1, b.fade + dt * 1.55);
    if (b.age > 23 + b.slot * 0.7) {
      vanish(b, 8 + random() * 6);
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
      v = Math.min(1, (dt * (4.11 + b.f * 0.062 - b.slot * 0.064) * Math.min(1, b.age * 0.83)) / (d || 1));
    let bx = b.x + x * v,
      bz = b.z + z * v;
    // Leave enough space to distinguish two portraits in a narrow corridor.
    for (const c of pack) {
      if (!c.active || c === b || c.f !== b.f) continue;
      const dist = Math.hypot(bx - c.x, bz - c.z);
      if (dist >= 2.12 || dist < 0.0001) continue;
      const oldDist = Math.hypot(b.x - c.x, b.z - c.z);
      const closer = Math.hypot(t.x - c.x, t.z - c.z) < Math.hypot(t.x - b.x, t.z - b.z);
      if (closer && dist < oldDist && clear(F, b, c, 0.08)) {
        const q = clamp((dist - 1.67) / 0.45, 0, 1);
        bx = b.x + (bx - b.x) * q;
        bz = b.z + (bz - b.z) * q;
      }
    }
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
    nearest,
    guide,
    themes,
    characters,
    count,
    bounds,
    atExit,
  };
})();
if (typeof module !== 'undefined') module.exports = World;
