/* Kör Kat — baked local lighting with shadow casting, soft contact
   shadows, specular floors, fog and a dynamic flashlight. */
function createView(canvas, quality) {
  const T = THREE,
    { W, H, S, N, DY, CH, L, ds, vx, vz, cell, X, Z, stair, clamp, rng, elevation } = World;
  const opt = { antialias: quality > 0, alpha: false, powerPreference: 'high-performance' };
  const context = canvas.getContext('webgl2', opt) || canvas.getContext('webgl', opt);
  const renderer = context ? new T.WebGLRenderer({ canvas, context, ...opt }) : softwareRenderer(canvas);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(73, 1, 0.042, 48);
  cam.rotation.order = 'YXZ';
  scene.background = new T.Color(0x140f09);
  const atlas = buildAtlas(),
    clock = { value: 0 },
    torch = { value: 1 },
    size = { value: new T.Vector2() },
    look = { value: new T.Vector3() },
    bright = { value: 1 },
    flicker = { value: 1 };
  function resize(q = quality) {
    quality = q;
    const w = innerWidth,
      h = innerHeight,
      scale = Math.min(
        devicePixelRatio,
        [0.75, 1, 1.65][q],
        Math.sqrt([820000, 1750000, 3400000][q] / (w * h)),
      );
    renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false, q);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    size.value.set(canvas.width, canvas.height);
  }
  resize();
  const colors = [
    [1, 0.816, 0.43],
    [0.65, 0.92, 0.85],
    [1, 0.66, 0.39],
    [0.87, 0.62, 0.5],
    [0.68, 0.79, 0.98],
    [0.96, 0.84, 0.61],
    [1, 0.68, 0.36],
  ];
  function lightField(F) {
    const res = quality === 2 ? 8 : quality === 0 ? 4 : 6,
      width = (W + 2) * S * res,
      height = H * S * res,
      length = width * height,
      mask = new Uint8Array(length),
      field = new Float32Array(length * 4),
      lit = new Uint8Array(length * 4);
    for (let w of F.walls) {
      let x = (w.x + 6) * res,
        z = (w.z + 2) * res,
        dx = (w.w * res) / 2,
        dz = (w.d * res) / 2;
      for (let a = Math.max(0, Math.floor(x - dx)); a < Math.ceil(x + dx); a++)
        for (let b = Math.max(0, Math.floor(z - dz)); b < Math.min(height, Math.ceil(z + dz)); b++)
          mask[b * width + a] = w.kind === 'prop' ? 2 : 1;
    }
    const lights = F.lamps.map((l) => ({
      ...l,
      color: l.type === 1 ? [0.18, 0.9, 1.45] : l.type === 2 ? [0.33, 1.15, 0.62] : colors[F.f],
    }));
    for (let d of F.doors)
      lights.push({
        x: d.x + vx[d.k] * 0.8,
        z: d.z + vz[d.k] * 0.8,
        color: [0.025, 0.51, 0.96],
        power: 1.2,
        small: true,
      });
    if (F.f < N - 1) {
      let s = stair(F.f);
      lights.push({ x: s.x, z: s.z, color: [0.51, 1, 0.69], power: 1.2 });
    }
    if (F.f) {
      let s = stair(F.f - 1);
      lights.push({ x: s.x, z: s.z - 12 * s.sign, color: colors[F.f], power: 1.2 });
    }
    for (let a of lights) {
      let x = (a.x + 6) * res,
        z = (a.z + 2) * res,
        r = (a.small ? 3.5 : 8) * res;
      for (let k = Math.max(0, Math.floor(x - r)); k < Math.min(width, x + r); k++)
        for (let j = Math.max(0, Math.floor(z - r)); j < Math.min(height, z + r); j++) {
          let dx = k + 0.5 - x,
            dz = j + 0.5 - z,
            d2 = (dx * dx + dz * dz) / (res * res);
          if (d2 > (r * r) / (res * res)) continue;
          let n = Math.max(Math.abs(dx), Math.abs(dz)),
            oc = 1,
            stepX = (0.94 * dx) / n,
            stepZ = (0.94 * dz) / n;
          for (
            let v = 1, px = x + stepX, pz = z + stepZ;
            v < n - 1.1;
            v += 0.94, px += stepX, pz += stepZ
          ) {
            let t = mask[(pz | 0) * width + (px | 0)];
            if (t) {
              oc = t === 2 ? 0.32 : 0.045;
              break;
            }
          }
          let power =
            a.power *
            oc *
            (a.small ? 1.5 / (1 + d2 * 1.1) : 1.65 / (1 + 0.215 * d2)) *
            Math.max(0, 1 - d2 / (a.small ? 12.25 : 64));
          let id = (j * width + k) * 4;
          for (let h = 0; h < 3; h++) field[id + h] += power * a.color[h];
        }
    }
    for (let j = 0; j < height; j++)
      for (let k = 0; k < width; k++) {
        const i = j * width + k;
        let oc = 0;
        for (let dir of [1, -1, width, -width])
          for (let d = 0; d <= 10; d++)
            if (mask[i + dir * d]) {
              oc += Math.exp(-0.29 * d);
              break;
            }
        for (let h = 0; h < 3; h++) lit[4 * i + h] = Math.min(255, field[4 * i + h] * 89);
        lit[4 * i + 3] = 255 * Math.exp(-0.68 * oc);
      }
    let t = new T.DataTexture(lit, width, height);
    t.magFilter = t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  const vert = `
attribute vec3 tint;
attribute float mode;
varying vec3 pos, norm, mul;
varying vec2 tex;
varying float kind;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 pos=p.xyz;norm=mat3(modelMatrix)*normal;mul=tint;kind=mode;tex=uv;
 gl_Position=projectionMatrix*viewMatrix*p;
}`;
  const frag = `
uniform sampler2D atlas,illum,panels;
uniform float heightBase,time,flash,expLight,flick,stairs;
uniform vec2 screen;
uniform vec3 dir,lightTint;
varying vec3 pos,norm,mul;
varying vec2 tex;
varying float kind;
vec4 field(vec2 p){return texture2D(illum,(p+vec2(6.,2.))/vec2(${(W + 2) * 4}.0,${H * 4}.0));}
void main(){
 vec3 n=normalize(norm);vec3 v=pos-cameraPosition;
 float d=length(v), y=pos.y-heightBase;
 vec3 ray=v/max(.001,d);float cosA=dot(dir,ray);
 vec2 uv=gl_FragCoord.xy/screen*2.-1.;
 vec4 base=texture2D(atlas,tex);
 vec3 surf=base.rgb*mul;
 vec4 m=field(pos.xz+n.xz*.28);
 float ao=m.a;vec3 irradiance=m.rgb*2.86;
 vec2 g=mod(pos.xz+2.,4.)-2.;float r2=dot(g,g);
 if(stairs>.5){irradiance=vec3(.58,.65,.56)+vec3(.28)*cos(pos.z*.95);ao=.92;}
 float wall=1.-abs(n.y);
 float border=min(y,3.14-y);
 float edge=mix(.56+clamp(border*2.1,0.,.44),1.,1.-wall);
 float lampD=texture2D(panels,(floor(pos.xz/4.+.5)+.5)/vec2(${W}.0,${H}.0)).r;
 float flutter=mix(1.,flick,smoothstep(.78,.84,lampD));
 float ceiling=step(n.y,-.5);
 float local=mix(1.,.53+.65*exp(-r2*1.65),ceiling);
 float curve=mix(.92+.31*clamp(y/3.,0.,1.),1.,abs(n.y));
 vec3 indirect=vec3(.072,.066,.057)+lightTint*.045;
 vec3 diffuse=(indirect+irradiance*.72*curve*local*flutter)*mix(.36,1.,ao)*edge;
 if(wall>.5){diffuse*=.78+.20*clamp(.2+dot(n.xz,-g)*.48,0.,1.);}
 float beam=smoothstep(.824,.982,cosA)*.45+smoothstep(.942,.97,cosA)*.33+smoothstep(.923,1.,cosA)*.31;
 beam*=flash*(1.65/(1.+.047*d*d))*(.14+.86*max(dot(n,-ray),0.));
 vec3 col=surf*(diffuse+beam*vec3(1.02,.98,.87)*mix(.43,1.,ao));
 if(kind>0.5&&kind<1.5){
   float grit=base.r-.52;
   vec2 ref=pos.xz+ray.xz*3.1/max(-ray.y,.03);
   vec2 st=mod(ref+2.,4.)-2.+vec2(grit*.8,grit*4.);
   vec2 coord=(floor(ref/4.+.5)+.5)/vec2(${W}.0,${H}.0);
   vec3 fixture=texture2D(panels,coord).rgb;
   float q=exp(-dot(st*vec2(2.8,1.29),st*vec2(2.8,1.29)));
   float glint=smoothstep(.46,.87,1.-max(abs(st.x)*.88,abs(st.y)*.62));
   float wet=.55+.42*sin(pos.x*.9+sin(pos.z*2.1)+sin(pos.x*2.3));
   float fre=pow(1.-max(.0,-ray.y),2.);
   col+=mix(lightTint,vec3(.17,.72,1.),fixture.b)*fixture.g*(q*.84+glint*.67+.12*exp(-dot(st,st)*.63))*ao*wet*(.13+1.9*fre)*smoothstep(.0,.5,irradiance.g);
   col+=vec3(.07,.064,.05)*beam*wet;
 }
 if(kind>1.5){col=surf*(kind>2.5?1.0:1.43*flutter);}
 col=mix(col,vec3(.068,.062,.041)+lightTint*.038,1.-exp(-d*d*.00197));
 col*=expLight;
 col=col/(.91+.32*col);
 col*=1.-.20*dot(uv,uv);
 col+=fract(52.982*fract(dot(gl_FragCoord.xy+floor(time*23.),vec2(.06711056,.00583715))))*.029-.014;
 gl_FragColor=vec4(col,1.);
}`;
  function material(F, steps = false) {
    const p = new Uint8Array(L * 4);
    for (let l of F.lamps) {
      p[4 * l.j] = l.broken ? 255 : 10;
      p[4 * l.j + 1] = Math.min(255, l.power * 232);
      p[4 * l.j + 2] = l.type === 1 ? 255 : 0;
      p[4 * l.j + 3] = 255;
    }
    let panels = new T.DataTexture(p, W, H);
    panels.needsUpdate = true;
    return new T.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      side: T.DoubleSide,
      uniforms: {
        atlas: { value: atlas },
        illum: { value: steps ? panels : lightField(F) },
        panels: { value: panels },
        heightBase: { value: F.f * DY },
        time: clock,
        screen: size,
        dir: look,
        flash: torch,
        expLight: bright,
        flick: flicker,
        stairs: { value: +steps },
        lightTint: { value: new T.Vector3(...colors[F.f]) },
      },
    });
  }
  function batch(group, mat) {
    const pos = [],
      ns = [],
      uv = [],
      ms = [],
      tints = [],
      indices = [];
    let ox = 0,
      oz = 0,
      sn = 0,
      cs = 1;
    function origin(x = 0, z = 0, ang = 0) {
      ox = x;
      oz = z;
      sn = Math.sin(ang);
      cs = Math.cos(ang);
    }
    function quad(a, b, c, d, t = 4, col = [1, 1, 1], m = 0, n = null) {
      let u = (t % 4) * 0.25 + 0.0019,
        v = Math.floor(t / 4) * 0.25 + 0.0019,
        r = 0.2462,
        idx = pos.length / 3;
      if (!n) {
        let s = new T.Vector3(...b).sub(new T.Vector3(...a)),
          h = new T.Vector3(...d).sub(new T.Vector3(...a));
        n = s.cross(h).normalize().toArray();
      }
      for (let [x, y, z] of [a, b, c, d]) {
        pos.push(ox + x * cs + z * sn, y, oz + z * cs - x * sn);
        ns.push(n[0] * cs + n[2] * sn, n[1], n[2] * cs - n[0] * sn);
        ms.push(m);
        tints.push(...col);
      }
      uv.push(u, v + r, u + r, v + r, u + r, v, u, v);
      indices.push(idx, idx + 1, idx + 2, idx + 2, idx + 3, idx);
    }
    function face(x, y, z, w, h, t = 4, c, m = 0) {
      quad(
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
        [x + w / 2, y + h / 2, z],
        [x - w / 2, y + h / 2, z],
        t,
        c,
        m,
      );
    }
    function flat(x, y, z, w, d, t = 4, c, m = 0, down = false) {
      let l = x - w / 2,
        r = x + w / 2,
        a = z + d / 2,
        b = z - d / 2;
      quad([l, y, a], [r, y, a], [r, y, b], [l, y, b], t, c, m, [0, down ? -1 : 1, 0]);
    }
    function box(x, y, z, w, h, d, t = 4, c = [1, 1, 1], m = 0) {
      let l = x - w / 2,
        r = x + w / 2,
        a = z + d / 2,
        b = z - d / 2,
        u = y - h / 2,
        v = y + h / 2;
      face(x, y, a, w, h, t, c, m);
      quad([r, u, b], [l, u, b], [l, v, b], [r, v, b], t, c, m);
      quad([l, u, b], [l, u, a], [l, v, a], [l, v, b], t, c, m);
      quad([r, u, a], [r, u, b], [r, v, b], [r, v, a], t, c, m);
      flat(x, v, z, w, d, t, c, m);
      flat(x, u, z, w, d, t, c, m, true);
    }
    function wire(a, b, r, c, segments = 5) {
      let A = new T.Vector3(...a),
        B = new T.Vector3(...b),
        dir = B.clone().sub(A).normalize();
      let u = dir
          .clone()
          .cross(new T.Vector3(0, Math.abs(dir.y) > 0.96 ? 0 : 1, Math.abs(dir.y) > 0.96 ? 1 : 0))
          .normalize(),
        v = dir.clone().cross(u);
      let p = (x, i) =>
        x
          .clone()
          .addScaledVector(u, r * Math.cos((i * 6.283) / segments))
          .addScaledVector(v, r * Math.sin((i * 6.283) / segments))
          .toArray();
      for (let i = 0; i < segments; i++) quad(p(A, i), p(A, i + 1), p(B, i + 1), p(B, i), 4, c);
    }
    function finish() {
      const g = new T.BufferGeometry();
      for (let [key, arr, count] of [
        ['position', pos, 3],
        ['normal', ns, 3],
        ['uv', uv, 2],
        ['tint', tints, 3],
        ['mode', ms, 1],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(arr, count));
      g.setIndex(indices);
      let mesh = new T.Mesh(g, mat);
      group.add(mesh);
      return mesh;
    }
    return { box, face, flat, origin, finish, quad, wire };
  }
  const metal = [0.24, 0.235, 0.19],
    black = [0.078, 0.072, 0.055],
    wood = [0.29, 0.201, 0.123],
    red = [0.76, 0.039, 0.017],
    white = [0.86, 0.84, 0.76],
    mint = [0.38, 1, 0.73],
    blue = [0.14, 0.91, 1.43];
  let glowTex = (() => {
    let c = document.createElement('canvas');
    c.width = c.height = 128;
    let k = c.getContext('2d'),
      g = k.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,.78)');
    g.addColorStop(0.15, 'rgba(255,255,255,.46)');
    g.addColorStop(0.5, 'rgba(255,255,255,.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    k.fillStyle = g;
    k.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  })();
  function halo(group, x, y, z, color, w, h, opacity, broken = false) {
    let m = new T.SpriteMaterial({
      map: glowTex,
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    let a = new T.Sprite(m);
    a.scale.set(w, h, 1);
    a.position.set(x, y, z);
    a.userData = { broken, opacity };
    group.add(a);
  }
  function buildFloor(F) {
    let group = new T.Group(),
      mat = material(F),
      { box, face, flat, origin, finish, quad, wire } = batch(group, mat),
      R = rng(F.seed + 43254);
    const tint = [
      [1.05, 1.03, 0.9],
      [0.84, 1, 0.99],
      [1, 0.86, 0.71],
      [0.89, 0.84, 0.79],
      [0.9, 0.91, 1.04],
      [1.03, 0.97, 0.85],
      [1.07, 0.93, 0.78],
    ][F.f];
    group.position.y = F.f * DY;
    group.userData.mat = mat;
    group.userData.level = F.f;
    for (let i of F.cells) {
      let x = X(i),
        z = Z(i);
      flat(x, 0, z, 4, 4, 1, tint, 1);
      flat(x, CH, z, 4, 4, 2, tint, 0, true);
      if ((R() < 0.16 || i === F.start) && !F.safe[i]) {
        let px = x - 1.55 + R() * 0.5,
          pz = z - 1.6 + R() * 3.2;
        for (let a = 0; a < 6; a++) {
          origin(px + R() * 0.84, pz + R() * 0.81, R() * 6);
          flat(0, 0.006 + a * 0.001, 0, 0.22, 0.29, 15, [0.83, 0.8, 0.74]);
        }
        origin();
      }
      if (R() < 0.084 || i === F.start + (F.f % 2 ? 3 : -3) * W) {
        origin(x - 0.94, z + 0.75);
        flat(0, CH - 0.02, 0, 1, 0.52, 4, black, 0, true);
        for (let a = 0; a < 3; a++) {
          let last = [-0.39, 3.13, 0.13],
            len = 0.54 + R() * 0.65;
          for (let v = 1; v <= 8; v++) {
            let t = v / 8,
              next = [
                -0.39 + 0.78 * t,
                3.13 - Math.sin(t * 3.14159) * len,
                0.13 - 0.26 * t + 0.1 * Math.sin(t * 3.14) * a,
              ];
            wire(last, next, 0.011, black, 4);
            last = next;
          }
        }
        origin();
      }
      if ((F.f === 3 || F.f === 2) && (i % W) % 3 === 1) {
        wire([x + 1.63, 2.86, z - 2], [x + 1.63, 2.86, z + 2], 0.086, [0.47, 0.16, 0.086], 8);
        wire([x + 1.64, 2.86, z - 0.15], [x + 1.64, 2.86, z + 0.04], 0.105, metal, 8);
      }
    }
    for (let w of F.walls) {
      if (w.kind === 'prop') continue;
      let wide = w.w > w.d,
        l = wide ? w.w : w.d,
        d = wide ? w.d : w.w;
      origin(w.x, w.z, wide ? 0 : Math.PI * 0.5);
      box(0, CH / 2, 0, l, CH, d, [0, 3, 0, 3, 3, 0, 0][F.f], tint);
      box(0, 0.082, 0, l, 0.164, d + 0.07, 4, wood);
      box(0, 0.175, 0, l, 0.032, d + 0.09, 4, metal);
      box(0, CH - 0.063, 0, l, 0.124, d + 0.056, 4, [0.42, 0.356, 0.251]);
      if (F.f === 1 || F.f === 3 || F.f === 4) box(0, 1.39, 0, l, 0.055, d + 0.05, 4, metal);
      if (w.kind === 'exit') {
        origin(w.x, w.z, -F.sign * Math.PI * 0.5);
        box(0, 1.24, 0.1, 2.63, 2.48, 0.12, 4, black);
        box(0, 1.2, 0.17, 2.37, 2.4, 0.06, 4, [0.08, 0.29, 0.19]);
        box(0, 1.2, 0.215, 0.06, 2.4, 0.04, 4, metal);
        box(0, 1.02, 0.24, 2.2, 0.087, 0.1, 4, white);
        face(0, 2.71, 0.16, 1.54, 0.39, 9, white, 2);
        for (let a of [-1, 1]) box(0.55 * a, 1.75, 0.23, 0.62, 0.7, 0.03, 4, mint, 2);
        halo(group, w.x - F.sign * 0.5, 2.67, w.z, 0x55ffb0, 3, 2, 0.54);
      }
      origin();
    }
    for (let p of F.props) {
      origin(p.x, p.z, (-p.k * Math.PI) / 2);
      switch (p.type) {
        case 'door':
          box(0, 1.17, 0.02, 1.38, 2.34, 0.09, 4, wood);
          face(0, 1.14, 0.076, 1.27, 2.28, 5);
          break;
        case 'ext':
          box(0, 1.04, 0.074, 0.4, 0.9, 0.14, 4, metal);
          wire([0, 0.7, 0.22], [0, 1.28, 0.22], 0.128, red, 10);
          box(0, 1.31, 0.22, 0.18, 0.1, 0.14, 4, black);
          box(0.045, 1.41, 0.22, 0.23, 0.048, 0.07, 4, red);
          face(0, 1.02, 0.35, 0.16, 0.23, 15);
          box(0, 1.81, 0.04, 0.36, 0.36, 0.04, 4, red);
          face(0, 1.81, 0.07, 0.13, 0.23, 4, white);
          wire([-0.04, 1.31, 0.24], [-0.235, 0.88, 0.19], 0.026, black);
          break;
        case 'vent':
          box(0, 2.43, 0.03, 1.12, 0.57, 0.08, 4, metal);
          face(0, 2.43, 0.08, 1.05, 0.51, 12);
          break;
        case 'crate':
          box(0, 0.395, 0, 0.83, 0.79, 0.74, 14);
          box(0.1, 0.99, 0, 0.49, 0.4, 0.43, 14);
          break;
        case 'board':
          box(0, 1.62, 0.03, 2, 0.99, 0.08, 4, wood);
          for (let i = 0; i < 8; i++) {
            face(
              ((i % 4) - 1.5) * 0.39,
              1.38 + (i % 2) * 0.08 + (i >> 2) * 0.39,
              0.084 + i * 0.001,
              0.24,
              0.32,
              15,
            );
          }
          break;
        case 'poster':
          face(0, 1.56, 0.014, 0.61, 0.83, 7);
          break;
        case 'bench':
          box(0, 0.47, 0, 2.41, 0.11, 0.51, 4, [0.14, 0.42, 0.47]);
          box(0, 0.84, -0.21, 2.41, 0.55, 0.1, 4, metal);
          for (let a of [-1, 1]) box(a, 0.23, 0, 0.08, 0.46, 0.42, 4, black);
          box(0, 1.89, 0.012, 0.64, 0.64, 0.08, 4, white);
          face(0, 1.89, 0.066, 0.39, 0.13, 4, red);
          face(0, 1.89, 0.067, 0.13, 0.39, 4, red);
          break;
        default:
          for (let a of [-0.35, 0.35]) {
            let s = p.type === 'shelf',
              d = s ? 0.48 : 0.54,
              h = s ? 2.3 : 1.58;
            box(a, h / 2, 0, 0.69, h, d, 4, s ? wood : metal);
            face(a, h / 2, d / 2 + 0.004, 0.66, h - 0.056, s ? 13 : 6);
            if (!s) box(a, 1.76, 0, 0.57, 0.36, 0.45, 14);
          }
      }
      origin();
    }
    for (let d of F.doors) {
      for (let side of [-1, 1]) {
        origin(d.x, d.z, -d.k * Math.PI * 0.5 + (side === 1 ? Math.PI : 0));
        if (side === 1) {
          for (let a of [-1, 1]) {
            box(a * 0.98, 1.19, 0, 0.15, 2.38, 0.32, 4, [0.048, 0.26, 0.32]);
            box(a * 0.918, 1.19, 0, 0.027, 2.38, 0.35, 4, blue, 2);
          }
          box(0, 2.76, 0, 2.12, 0.79, 0.25, 4, metal);
          box(0, 2.35, 0, 1.94, 0.05, 0.36, 4, blue, 2);
          flat(0, 0.012, 0, 1.95, 0.36, 11);
        }
        face(0, 2.69, 0.14, 1.73, 0.43, 8, white, 2);
        halo(
          group,
          d.x + vx[d.k] * side * 0.36,
          2.46,
          d.z + vz[d.k] * side * 0.36,
          0x24cfff,
          2.6,
          1.2,
          0.43,
        );
      }
      origin();
    }
    for (let l of F.lamps) {
      let c = l.type === 1 ? [0.62, 1.3, 1.5] : l.type === 2 ? [0.72, 1.4, 0.9] : [1.46, 1.37, 1.01],
        dim = l.power < 0.5;
      box(l.x, CH - 0.064, l.z, 0.76, 0.114, 1.53, 4, metal);
      flat(
        l.x,
        CH - 0.129,
        l.z,
        0.68,
        1.43,
        4,
        c.map((v) => v * l.power),
        dim ? 3 : 2,
        true,
      );
      box(l.x, CH - 0.138, l.z, 0.023, 0.018, 1.42, 4, metal);
      for (let a of [-0.45, 0, 0.45]) box(l.x, CH - 0.136, l.z + a, 0.69, 0.016, 0.013, 4, white);
      if (!dim)
        halo(
          group,
          l.x,
          CH - 0.205,
          l.z,
          [0xffdf82, 0x42ecff, 0x63ff91][l.type],
          3.75,
          1.9,
          0.25,
          l.broken,
        );
    }
    let route = World.guide(F, { x: X(F.start), z: Z(F.start) });
    for (let h = 2; h < route.length - 1; h += 6) {
      let i = route[h],
        k = ds.indexOf(route[h + 1] - i);
      origin(X(i) + vx[k] * 0.66, Z(i) + vz[k] * 0.66, (-k * Math.PI) / 2);
      flat(0, 0.015, 0, 0.51, 0.67, 10, [0.91, 0.86, 0.68]);
      origin();
    }
    if (F.f < N - 1) {
      let x = X(F.goal),
        z = Z(F.goal);
      origin(x + 2 * F.sign, z, (-F.sign * Math.PI) / 2);
      box(0, 2.81, 0, 3.98, 0.64, 0.2, 4, metal);
      face(0, 2.82, 0.112, 1.76, 0.44, 9, white, 2);
      flat(0, 0.008, 0, 3.96, 0.4, 11);
      origin();
    }
    finish();
    return group;
  }
  function buildStair(F) {
    let g = new T.Group(),
      mat = material(F, true),
      { box, flat, face, origin, wire, finish } = batch(g, mat),
      s = stair(F.f);
    g.userData.mat = mat;
    g.position.y = DY * F.f;
    origin(s.x, s.z, s.sign === 1 ? 0 : Math.PI);
    flat(0, 0, 0, 4, 4, 1);
    flat(0, DY, -12, 4, 4, 1);
    flat(0, DY + CH, -6, 4, 16, 2, white, 0, true);
    for (let j = 0; j < 4; j++)
      for (let h = 0; h < 2; h++) {
        box(2, CH * 0.5 + h * DY, -4 * j, 0.17, h === 0 ? CH : CH + 1.43, 4.02, 3);
        if (j === 1 || j === 2) box(-2, CH * 0.5 + h * DY, -4 * j, 0.17, h === 0 ? CH : CH + 1.43, 4.02, 3);
      }
    box(0, (CH + DY) * 0.5, 2, 4, CH + DY, 0.17, 3);
    box(0, (CH + DY) * 0.5, -14, 4, CH + DY, 0.17, 3);
    box(-2, (CH + CH + DY) * 0.5, 0, 0.18, DY, 4, 3);
    box(-2, DY * 0.5, -12, 0.18, DY, 4, 3);
    for (let j = 0; j < 22; j++) {
      let h = (DY * (j + 1)) / 22,
        z = -2 - (8 * j) / 22;
      box(0, h - 0.105, z - 4 / 22, 3.91, 0.21, 8 / 22 + 0.005, 4, [0.54, 0.51, 0.43]);
      box(0, h - 0.006, z, 3.91, 0.026, 0.062, 4, j % 2 ? metal : [0.92, 0.68, 0.26]);
    }
    for (let a of [-1, 1]) {
      wire([1.62 * a, 0.92, -1.9], [1.62 * a, DY + 0.92, -10.1], 0.051, [0.68, 0.46, 0.15], 7);
      for (let j = 0; j <= 6; j++)
        wire(
          [1.62 * a, (j * DY) / 6, -2 - (8 * j) / 6],
          [1.62 * a, (j * DY) / 6 + 0.92, -2 - (8 * j) / 6],
          0.035,
          metal,
        );
    }
    for (let j = 0; j < 3; j++) {
      box(1.89, 2.65 + 1.8 * j, -1 - 5 * j, 0.06, 0.31, 1.29, 4, mint, 2);
      halo(g, s.x + s.sign * 1.76, 2.65 + 1.8 * j, s.z - s.sign * (1 + 5 * j), 0x87ffcc, 3, 2, 0.45);
    }
    // Fluorescent arrows point from the landings into the open passages.
    face(0, DY + 1.85, -13.9, 1.6, 0.42, 9, white, 2);
    flat(0, 0.013, -0.55, 0.87, 1.05, 10, [0.95, 1, 0.83], 2);
    origin(s.x, s.z - s.sign * 12, (s.sign * Math.PI) / 2);
    flat(0, DY + 0.014, 0, 0.94, 1.18, 10, [0.95, 1, 0.83], 2);
    origin(s.x, s.z, s.sign === 1 ? 0 : Math.PI);
    wire([0.3, DY + 1.26, -13.86], [-0.28, DY + 1.26, -13.86], 0.04, mint);
    for (const dir of [-1, 1])
      wire([-0.3, DY + 1.26, -13.86], [-0.06, DY + 1.26 + dir * 0.18, -13.86], 0.044, mint);
    finish();
    return g;
  }
  function discard(group) {
    if (!group) return;
    scene.remove(group);
    let m = group.userData.mat;
    if (m) {
      m.uniforms.illum.value.dispose();
      m.uniforms.panels.value.dispose();
      m.dispose();
    }
    group.traverse((o) => {
      if (o.isSprite) {
        if (o.material.map !== glowTex) o.material.map?.dispose();
        o.material.dispose();
      } else if (o.isMesh) {
        o.geometry.dispose();
        if (o.material !== m) o.material.dispose();
      }
    });
  }
  let floors,
    groups = {},
    stairGroups = {},
    avatars = Object.create(null),
    enemies = [],
    guides = [],
    lastFloor = -2,
    curQ = quality;
  const pics = Array.from({ length: N }, (_, i) => {
    let t = new T.TextureLoader().load(asset(World.characters[i].photo));
    t.colorSpace = T.SRGBColorSpace;
    return t;
  });
  function updateFloor(f) {
    if (lastFloor === f) return;
    lastFloor = f;
    for (let k in groups)
      if (Math.abs(+k - f) > 1) {
        discard(groups[k]);
        delete groups[k];
      }
    for (let k in stairGroups)
      if (+k !== f && +k !== f - 1) {
        discard(stairGroups[k]);
        delete stairGroups[k];
      }
    for (let j of [f - 1, f])
      if (j >= 0 && j < N - 1 && !stairGroups[j]) {
        scene.add((stairGroups[j] = buildStair(floors[j])));
      }
    if (!groups[f]) scene.add((groups[f] = buildFloor(floors[f])));
  }
  const shadowMat = new T.MeshBasicMaterial({
    map: glowTex,
    color: 0x000000,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  function shadow(g, y = 0.025) {
    let m = new T.Mesh(new T.PlaneGeometry(2.8, 2.8), shadowMat.clone());
    m.rotation.x = -Math.PI * 0.5;
    m.position.y = y;
    g.add(m);
  }
  function newGame(fs) {
    for (let g of [
      ...Object.values(groups),
      ...Object.values(stairGroups),
      ...Object.values(avatars),
      ...enemies,
      ...guides,
    ])
      discard(g);
    floors = fs;
    groups = {};
    stairGroups = {};
    avatars = Object.create(null);
    lastFloor = -2;
    guides = [];
    enemies = World.newBots().map(({ f: i }) => {
      const g = new T.Group();
      let photo = new T.Mesh(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ map: pics[i], transparent: true, side: T.DoubleSide }),
      );
      photo.position.y = 1.34;
      g.add(photo);
      g.userData.photo = photo;
      shadow(g);
      g.visible = false;
      scene.add(g);
      return g;
    });
    for (let i = 0; i < 18; i++) {
      let g = new T.Group(),
        m = new T.MeshBasicMaterial({
          color: 0xffcf4a,
          transparent: true,
          opacity: 0.86,
          side: T.DoubleSide,
          depthWrite: false,
        });
      for (let s of [-1, 1]) {
        let a = new T.Mesh(new T.BoxGeometry(0.4, 0.02, 0.086), m);
        a.position.x = s * 0.144;
        a.rotation.y = -s * 0.72;
        g.add(a);
      }
      g.visible = false;
      guides.push(g);
      scene.add(g);
    }
    updateFloor(0);
  }
  function avatar(p) {
    let g = new T.Group(),
      suit = [0xeaaa44, 0x47c0af, 0xe26b49, 0xbca3f1, 0x708eef][p.slot] || 0xffa528;
    const part = (x, y, z, w, h, d, c, ball = false) => {
      let geo = ball ? new T.SphereGeometry(1, 12, 10) : new T.BoxGeometry(1, 1, 1),
        m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c }));
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    let legs = [];
    for (let a of [-1, 1]) {
      legs.push(part(a * 0.125, 0.435, 0, 0.19, 0.83, 0.21, 0x312f2c));
      part(a * 0.337, 1.235, 0.05, 0.155, 0.6, 0.235, suit);
      part(a * 0.337, 0.92, 0.05, 0.14, 0.16, 0.19, 0x332c28);
    }
    part(0, 1.106, 0, 0.5, 0.682, 0.347, suit);
    part(0, 1.569, 0, 0.247, 0.273, 0.24, suit, true);
    part(0, 1.594, -0.18, 0.35, 0.155, 0.097, 0x172322);
    part(0, 1.115, 0.202, 0.38, 0.51, 0.2, 0x484039);
    part(0, 1.211, 0.314, 0.36, 0.07, 0.017, 0xece8ac);
    part(0, 1.152, -0.179, 0.5, 0.058, 0.02, 0xf4de98);
    let c = document.createElement('canvas');
    c.width = 512;
    c.height = 86;
    let ctx = c.getContext('2d');
    ctx.font = 'bold 43px Arial';
    ctx.fillStyle = '#0a0a09bc';
    ctx.fillRect(0, 0, 512, 86);
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, 256, 60, 488);
    let label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthWrite: false }));
    label.position.y = 2.11;
    label.scale.set(1.9, 0.32, 1);
    g.add(label);
    g.userData.legs = legs;
    shadow(g);
    scene.add(g);
    return g;
  }
  let bob = 0,
    speed = 0;
  function render(player, players, bots, t, dt, opts) {
    const f = player.f;
    updateFloor(f);
    let isStair = World.onStair(player),
      low = isStair ? World.stairID(player) : -1;
    if (isStair && !groups[low + (f === low ? 1 : 0)]) {
      let k = low + (f === low ? 1 : 0);
      scene.add((groups[k] = buildFloor(floors[k])));
    }
    for (let k in stairGroups) stairGroups[k].visible = isStair ? +k === low : true;
    for (let k in groups) {
      let g = groups[k];
      g.visible = +k === f || (isStair && (+k === low || +k === low + 1));
      if (g.visible)
        for (let a of g.children)
          if (a.isSprite) {
            let u = a.userData;
            a.visible =
              quality > 0 &&
              Math.abs(a.position.z - player.z) < 18 &&
              Math.abs(a.position.x - player.x) < 18;
            if (u.broken) a.material.opacity = u.opacity * flicker.value;
          }
    }
    speed += (opts.walk - speed) * Math.min(1, dt * 11);
    bob += dt * (opts.run ? 13 : 9) * speed;
    clock.value = t;
    let motion = opts.motion ? speed : 0;
    cam.position.set(player.x, 1.627 + elevation(player) + Math.sin(bob) * 0.036 * motion, player.z);
    cam.rotation.set(
      player.pitch || 0,
      player.yaw,
      Math.sin(bob / 2) * motion * 0.012 + (opts.shake || 0),
      'YXZ',
    );
    let fov = (innerWidth / innerHeight < 1 ? 84 : 73) + (opts.run ? 5 : 0);
    if (Math.abs(fov - cam.fov) > 0.04) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 7);
      cam.updateProjectionMatrix();
    }
    cam.getWorldDirection(look.value);
    torch.value = player.flash ? 0.86 : 0;
    bright.value = opts.brightness;
    flicker.value = opts.motion && Math.sin(t * 2.97) > 0.56 && Math.sin(t * 31.9) > 0.38 ? 0.24 : 1;
    for (let i = 0; i < bots.length; i++) {
      let g = enemies[i],
        b = bots[i];
      g.visible = !!b.active && f === b.f && !!pics[b.f].image;
      if (!g.visible) continue;
      let a = g.userData.serial === b.serial ? Math.min(1, dt * 22) : 1;
      g.position.x += (b.x - g.position.x) * a;
      g.position.z += (b.z - g.position.z) * a;
      g.position.y = b.f * DY;
      g.rotation.y = Math.atan2(player.x - g.position.x, player.z - g.position.z);
      let photo = g.userData.photo;
      const img = pics[b.f].image,
        ratio = img.width / img.height,
        h = Math.min(2.52, 2.29 / ratio);
      photo.scale.set(h * ratio, h, 1);
      photo.position.y = h * 0.5 + 0.12;
      photo.material.opacity = b.fade;
      g.userData.serial = b.serial;
    }
    for (let a of Object.values(avatars)) a.visible = false;
    for (let p of players) {
      if (p.id === player.id || !p.hp || p.escaped || Math.abs(p.f - f) > 1) continue;
      let g = avatars[p.id] || (avatars[p.id] = avatar(p));
      g.visible = true;
      let d = Math.hypot(g.position.x - p.x, g.position.z - p.z);
      g.position.lerp(new T.Vector3(p.x, elevation(p), p.z), d > 2 ? 1 : Math.min(1, dt * 14));
      g.rotation.y = p.yaw;
      g.userData.legs.forEach(
        (a, i) => (a.rotation.x = d > 0.07 ? Math.sin(t * 12) * 0.53 * (i ? 1 : -1) : 0),
      );
    }
    for (let a of guides) a.visible = false;
    if (opts.guide && !isStair) {
      let path = World.guide(floors[f], player),
        v = 0;
      for (let i = 0; i < Math.min(6, path.length); i++) {
        let k = i < path.length - 1 ? ds.indexOf(path[i + 1] - path[i]) : f % 2 ? 3 : 1;
        for (let j = 0; j < 3; j++) {
          let a = guides[v++],
            u = (j + 0.5) * 1.32;
          if (i === path.length - 1 && j > 0) break;
          a.position.set(X(path[i]) + vx[k] * u, f * DY + 0.045, Z(path[i]) + vz[k] * u);
          a.rotation.y = (-k * Math.PI) / 2;
          a.visible = true;
        }
      }
    }
    renderer.render(scene, cam);
  }
  return { newGame, resize, render };
}
