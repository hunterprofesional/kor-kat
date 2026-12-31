/* CPU fallback for browsers that disable accelerated graphics.
   Uses the same perspective camera, geometry, depth buffer and light maps. */
function softwareRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false }),
    textures = new WeakMap(),
    T = THREE;
  let W,
    H,
    buffer,
    pixels,
    depth,
    focal,
    projection,
    eye,
    camera,
    intensity,
    frame = -1;
  function setSize(w, h, css, q = 1) {
    const scale = Math.min(1, Math.sqrt([90000, 182000, 310000][q] / (w * h)));
    W = canvas.width = Math.floor(w * scale);
    H = canvas.height = Math.floor(h * scale);
    buffer = ctx.createImageData(W, H);
    pixels = new Uint32Array(buffer.data.buffer);
    depth = new Float32Array(W * H);
  }
  function bitmap(tex) {
    if (!tex?.image?.width) return null;
    if (textures.has(tex)) return textures.get(tex);
    const src = tex.image,
      w = src.width,
      h = src.height;
    let c = src.getContext ? src : document.createElement('canvas');
    if (c !== src) {
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(src, 0, 0);
    }
    let obj;
    try {
      obj = { w, h, data: c.getContext('2d').getImageData(0, 0, w, h).data };
    } catch (_) {
      return null;
    }
    textures.set(tex, obj);
    return obj;
  }
  function transform(e, x, y, z, u, v) {
    let d = -e[2] * x - e[6] * y - e[10] * z - e[14];
    return {
      x: e[0] * x + e[4] * y + e[8] * z + e[12],
      y: e[1] * x + e[5] * y + e[9] * z + e[13],
      d,
      u,
      v,
    };
  }
  function makeVertex(p) {
    let t = 1 / p.d;
    p.i = t;
    p.a = p.x * focal * t + W * 0.5;
    p.b = H * 0.5 - p.y * focal * t;
    p.ui = p.u * t;
    p.vi = p.v * t;
    return p;
  }
  function cut(a, b) {
    let v = (0.055 - a.d) / (b.d - a.d);
    return makeVertex({
      x: a.x + (b.x - a.x) * v,
      y: a.y + (b.y - a.y) * v,
      d: 0.055,
      u: a.u + (b.u - a.u) * v,
      v: a.v + (b.v - a.v) * v,
    });
  }
  const min = Math.min,
    max = Math.max,
    abs = Math.abs;
  function clip(a, b, c, m) {
    let l = [a, b, c],
      o = [];
    for (let i = 0; i < 3; i++) {
      let p = l[i],
        q = l[(i + 1) % 3];
      if (p.d >= 0.055) o.push(p);
      if (p.d >= 0.055 !== q.d >= 0.055) o.push(cut(p, q));
    }
    if (o.length >= 3) tri(o[0], o[1], o[2], m);
    if (o.length === 4) tri(o[0], o[2], o[3], m);
  }
  function tri(A, B, C, m) {
    const x1 = A.a,
      y1 = A.b,
      x2 = B.a,
      y2 = B.b,
      x3 = C.a,
      y3 = C.b;
    const l = max(0, Math.ceil(min(x1, x2, x3))),
      r = min(W - 1, Math.floor(max(x1, x2, x3))),
      t = max(0, Math.ceil(min(y1, y2, y3))),
      b = min(H - 1, Math.floor(max(y1, y2, y3)));
    if (r < l || b < t) return;
    let den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
    if (abs(den) < 0.001) return;
    let ax = (y2 - y3) / den,
      ay = (x3 - x2) / den,
      bx = (y3 - y1) / den,
      by = (x1 - x3) / den;
    let tex = m.tex,
      data = tex?.data,
      tw = tex?.w,
      th = tex?.h;
    let basis = camera.matrixWorld.elements,
      X = eye.x,
      Z = eye.z;
    let u = m.u,
      light = u?.illum.value.image.data,
      width = u?.illum.value.image.width,
      panels = u?.panels.value.image.data;
    let red = m.red,
      green = m.green,
      blue = m.blue;
    for (let y = t; y <= b; y++) {
      let a = (l - x3) * ax + (y - y3) * ay,
        bb = (l - x3) * bx + (y - y3) * by,
        py = (H * 0.5 - y) / focal;
      for (let x = l; x <= r; x++, a += ax, bb += bx) {
        let c = 1 - a - bb;
        if (a < -0.00003 || bb < -0.00003 || c < -0.00003) continue;
        let z = a * A.i + bb * B.i + c * C.i,
          idx = x + y * W;
        if (z <= depth[idx]) continue;
        let D = 1 / z,
          k = 0,
          rr = red,
          gg = green,
          bl = blue,
          al = m.alpha;
        if (tex) {
          let tx = (a * A.ui + bb * B.ui + c * C.ui) * D,
            ty = (a * A.vi + bb * B.vi + c * C.vi) * D;
          k =
            4 *
            (min(tw - 1, max(0, (tx * tw) | 0)) +
              min(th - 1, max(0, ((m.flip ? 1 - ty : ty) * th) | 0)) * tw);
          rr *= data[k];
          gg *= data[k + 1];
          bl *= data[k + 2];
          al *= data[k + 3] / 255;
          if (al < 0.02) continue;
        } else {
          rr *= 255;
          gg *= 255;
          bl *= 255;
        }
        if (u && m.mode < 1.5) {
          let px = (x - W * 0.5) / focal;
          let wx = X + D * (px * basis[0] + py * basis[4] - basis[8]),
            wz = Z + D * (px * basis[2] + py * basis[6] - basis[10]);
          let stair = u.stairs.value,
            rad2 = px * px + py * py,
            lum = 0,
            ao = 0.91;
          if (!stair) {
            let scaleLM = width / ((World.W + 2) * World.S),
              ix = min(width - 1, max(0, ((wx + 6 + m.nx * 0.3) * scaleLM) | 0)),
              iz = min(u.illum.value.image.height - 1, max(0, ((wz + 2 + m.nz * 0.3) * scaleLM) | 0));
            lum = (ix + iz * width) * 4;
            ao = 0.35 + (0.65 * light[lum + 3]) / 255;
          }
          let beam = (intensity * max(0, 1 - rad2 * 4.6)) / (1 + D * D * 0.054),
            diff = (ao * (m.ny < -0.9 ? 0.66 : 0.72)) / 89;
          let scale = u.expLight.value / (1 + 0.0024 * D * D),
            gloss = 0;
          if (m.mode === 1) {
            let refx = wx + (wx - X) * 1.92,
              refz = wz + (wz - Z) * 1.92;
            let ix = Math.round(refx * 0.25),
              iz = Math.round(refz * 0.25);
            if (
              ix >= 0 &&
              ix < World.W &&
              iz >= 0 &&
              iz < World.H &&
              panels[(ix + iz * World.W) * 4 + 1] > 0
            ) {
              let dx = refx - 4 * ix,
                dz = refz - 4 * iz;
              gloss = ao * max(0, 1 - dx * dx * 3.5 - dz * dz) * 42;
            }
          }
          let amb = ao * (0.122 + beam * 0.87);
          rr = scale * (rr * (amb + (stair ? 0.58 : diff * light[lum])) + gloss);
          gg = scale * (gg * (amb + (stair ? 0.61 : diff * light[lum + 1])) + gloss * 0.86);
          bl = scale * (bl * (amb * 0.86 + (stair ? 0.57 : diff * light[lum + 2])) + gloss * 0.43);
          rr = rr / (0.88 + rr * 0.0012);
          gg = gg / (0.88 + gg * 0.0012);
          bl = bl / (0.88 + bl * 0.0012);
        }
        if (al < 0.999 || m.add) {
          let p = pixels[idx],
            f = m.add ? 1 : 1 - al;
          rr = rr * al + (p & 255) * f;
          gg = gg * al + ((p >> 8) & 255) * f;
          bl = bl * al + ((p >> 16) & 255) * f;
        }
        if (!m.add) depth[idx] = z;
        pixels[idx] = (255 << 24) | (min(255, bl) << 16) | (min(255, gg) << 8) | min(255, rr);
      }
    }
  }
  function draw(o) {
    let geom = o.geometry,
      material = o.material,
      uni = material.uniforms;
    let m = {
      u: uni,
      mode: 0,
      red: 1,
      green: 1,
      blue: 1,
      nx: 0,
      ny: 0,
      nz: 0,
      tex: bitmap(uni ? uni.atlas.value : material.map),
      alpha: material.opacity,
      add: material.blending === T.AdditiveBlending,
      flip: !uni,
    };
    if (!uni && material.color) {
      let c = material.color.clone().convertLinearToSRGB();
      m.red = c.r;
      m.green = c.g;
      m.blue = c.b;
    }
    if (o.isSprite) {
      let p = new T.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (p.z > -0.15) return;
      let vert = (x, y) =>
        makeVertex({
          x: p.x + (x - 0.5) * o.scale.x,
          y: p.y + (y - 0.5) * o.scale.y,
          d: -p.z,
          u: x,
          v: y,
        });
      let a = vert(0, 0),
        b = vert(1, 0),
        c = vert(1, 1),
        d = vert(0, 1);
      tri(a, b, c, m);
      tri(c, d, a, m);
      return;
    }
    if (!geom?.index) return;
    let arr = geom.attributes,
      idx = geom.index.array,
      pos = arr.position.array,
      norm = arr.normal.array,
      uv = arr.uv.array,
      col = arr.tint?.array,
      mode = arr.mode?.array;
    let MV = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld).elements;
    let vertices = [],
      far = qualityFar;
    function at(i) {
      if (vertices[i]) return vertices[i];
      let p = transform(MV, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]);
      if (p.d >= 0.055) makeVertex(p);
      vertices[i] = p;
      return p;
    }
    for (let j = 0; j < idx.length; j += 3) {
      let i = idx[j],
        v = i * 3;
      if (uni) {
        let dx = pos[v] - eye.x,
          dz = pos[v + 2] - eye.z;
        if (abs(dx) > far || abs(dz) > far) continue;
        let dist = -MV[2] * dx - MV[10] * dz;
        if (dist < -5 || abs(MV[0] * dx + MV[8] * dz) > ((dist + 6) * W * 0.5) / focal + 4) continue;
      }
      let a = at(i),
        b = at(idx[j + 1]),
        c = at(idx[j + 2]);
      if (a.d < 0.055 && b.d < 0.055 && c.d < 0.055) continue;
      if (
        a.d >= 0.055 &&
        b.d >= 0.055 &&
        c.d >= 0.055 &&
        ((a.a < 0 && b.a < 0 && c.a < 0) ||
          (a.a > W && b.a > W && c.a > W) ||
          (a.b < 0 && b.b < 0 && c.b < 0) ||
          (a.b > H && b.b > H && c.b > H))
      )
        continue;
      if (uni) {
        m.red = col[v];
        m.green = col[v + 1];
        m.blue = col[v + 2];
        m.mode = mode[i];
        m.nx = norm[v];
        m.ny = norm[v + 1];
        m.nz = norm[v + 2];
        intensity = uni.flash.value;
      }
      if (a.d < 0.055 || b.d < 0.055 || c.d < 0.055) clip(a, b, c, m);
      else tri(a, b, c, m);
    }
  }
  let qualityFar = 23;
  function render(scene, cam) {
    camera = cam;
    eye = cam.position;
    cam.updateMatrixWorld();
    scene.updateMatrixWorld();
    focal = H * 0.5 * cam.projectionMatrix.elements[5];
    pixels.fill(0xff0a1117);
    depth.fill(0);
    let glows = [],
      obj = [];
    scene.traverseVisible((o) => {
      if (o.isSprite) glows.push(o);
      else if (o.isMesh) {
        if (o.material.uniforms) draw(o);
        else obj.push(o);
      }
    });
    for (let o of obj) draw(o);
    for (let o of glows) draw(o);
    ctx.putImageData(buffer, 0, 0);
  }
  return { setSize, render };
}
