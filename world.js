/* GoblinAI learning campus: authored Three.js world.
   Uses the locally vendored global THREE (r160). No network, no bundler. */
(function () {
  'use strict';

  var PALETTE = {
    night: 0x0b1628,
    nightDeep: 0x07101d,
    water: 0x0f2a3c,
    sand: 0xd8bf95,
    sandPale: 0xeadcc2,
    sandDark: 0x8b6e51,
    rock: 0x5b4a3c,
    turq: 0x3fb7a8,
    turqDeep: 0x1f6f69,
    coral: 0xf08a6c,
    coralGlow: 0xffa585,
    leaf: 0x2e6a60,
    leafWarm: 0x6b7a4a,
    wood: 0x6a4a35,
    ink: 0x1a2a40
  };

  /* Place ledger: anchor for hotspots, camera view, island centre. */
  var PLACES = [
    { id: 'overview',     c: [0, -8],    anchor: [0, 9, -6],     view: { t: [3, 2, -6],    theta: 0.12, phi: 0.99, r: 92 } },
    { id: 'studio',       c: [0, 20],    anchor: [0, 8.5, 20],   view: { t: [0, 3.2, 20],  theta: 0.45, phi: 1.12, r: 23 } },
    { id: 'amphitheatre', c: [-28, 4],   anchor: [-28, 7, 4],    view: { t: [-27, 2, 4],   theta: 1.05, phi: 1.0,  r: 26 } },
    { id: 'bridge',       c: [-20, -22], anchor: [-20, 10, -22], view: { t: [-20, 4, -22], theta: 0.28, phi: 1.12, r: 32 } },
    { id: 'library',      c: [6, -36],   anchor: [6, 11, -36],   view: { t: [6, 4.5, -36], theta: 0.18, phi: 1.38, r: 30 } },
    { id: 'lab',          c: [28, -14],  anchor: [28, 9, -14],   view: { t: [28, 3, -14],  theta: 0.95, phi: 1.06, r: 25 } },
    { id: 'garden',       c: [26, 15],   anchor: [26, 8, 15],    view: { t: [26, 2.4, 15], theta: 0.62, phi: 1.02, r: 25 } },
    { id: 'observatory',  c: [36, -44],  anchor: [36, 17, -44],  view: { t: [36, 8, -44],  theta: 0.42, phi: 1.1,  r: 34 } }
  ];

  function placeById(id) {
    for (var i = 0; i < PLACES.length; i++) if (PLACES[i].id === id) return PLACES[i];
    return PLACES[0];
  }

  /* Deterministic random so the world is authored, not different each load. */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerpAngle(a, b, t) {
    var d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return a + d * t;
  }

  function init(container, opts) {
    opts = opts || {};
    var T = window.THREE;
    const oxford=document.documentElement.lang.startsWith('en');
    if (!T || !T.WebGLRenderer) throw new Error('three-missing');

    var coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;
    var reduced = !!opts.reducedMotion;
    var dprCap = coarse ? 1.5 : 1.75;

    var canvas = document.createElement('canvas');
    canvas.className = 'world-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    if (!renderer.getContext()) throw new Error('webgl-context');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    // Static sun, static architecture: the shadow map is rendered once, so phones get it too.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = coarse ? T.PCFShadowMap : T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    container.appendChild(canvas);

    var scene = new T.Scene();
    scene.background = new T.Color(0xcdd8dc);
    scene.fog = new T.Fog(0xcdd8dc, 130, 390);

    var camera = new T.PerspectiveCamera(38, 1, 0.5, 600);

    /* ---------- Procedural, deterministic surface textures (owned, no downloads) ---------- */
    var ownedTextures = [];
    function tileNoise(size, cells, seed) {
      // Tileable value noise sampled into a Float32Array (0..1).
      var r = rng(seed), lat = [], i, out = new Float32Array(size * size);
      for (i = 0; i < cells * cells; i++) lat.push(r());
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var fx = x / size * cells, fy = y / size * cells, ix = Math.floor(fx), iy = Math.floor(fy);
        var tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        var a = lat[(iy % cells) * cells + ix % cells], b = lat[(iy % cells) * cells + (ix + 1) % cells];
        var c = lat[((iy + 1) % cells) * cells + ix % cells], d = lat[((iy + 1) % cells) * cells + (ix + 1) % cells];
        out[y * size + x] = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
      }
      return out;
    }
    /* kind: stone (ashlar coursing), stucco, timber (boards), paving. Returns colour map + data map
       (grey: bump height and roughness), both tiling once per `tile` metres of UV. */
    function surface(kind, base, tile, seed) {
      var S = 256, n1 = tileNoise(S, 8, seed), n2 = tileNoise(S, 32, seed + 7);
      var cc = document.createElement('canvas'); cc.width = cc.height = S;
      var dc = document.createElement('canvas'); dc.width = dc.height = S;
      var cx = cc.getContext('2d'), dx = dc.getContext('2d');
      var ci = cx.createImageData(S, S), di = dx.createImageData(S, S);
      var col = { r: parseInt(base.slice(1, 3), 16) / 255, g: parseInt(base.slice(3, 5), 16) / 255, b: parseInt(base.slice(5, 7), 16) / 255 };
      var rr = rng(seed + 3), blockShade = [];
      for (var k = 0; k < 64; k++) blockShade.push((rr() - 0.5) * 0.06);
      for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
        var i = y * S + x, v = (n1[i] - 0.5) * 0.06 + (n2[i] - 0.5) * 0.05, h = 0.7 + n2[i] * 0.2, joint = false;
        if (kind === 'stone' || kind === 'paving') {
          var rows = kind === 'stone' ? 4 : 3, row = Math.floor(y / (S / rows)), cols = kind === 'stone' ? 2 : 3;
          var off = (row % 2) * (S / cols / 2), colI = Math.floor(((x + off) % S) / (S / cols));
          v += blockShade[(row * 8 + colI) % 64];
          joint = (y % (S / rows)) < 2 || (((x + off) % S) % (S / cols)) < 2;
        } else if (kind === 'timber') {
          var board = Math.floor(y / (S / 8));
          v += blockShade[board] + Math.sin((x / S) * 40 + n1[i] * 9 + board) * 0.025;
          joint = (y % (S / 8)) < 1;
          h = 0.6 + Math.sin((x / S) * 40 + n1[i] * 9) * 0.1;
        }
        if (joint) { v -= 0.12; h = 0.1; }
        var o = i * 4, f = 1 + v;
        ci.data[o] = Math.min(255, col.r * 255 * f); ci.data[o + 1] = Math.min(255, col.g * 255 * f); ci.data[o + 2] = Math.min(255, col.b * 255 * f); ci.data[o + 3] = 255;
        var g = Math.round(h * 255);
        di.data[o] = g; di.data[o + 1] = joint ? 250 : Math.round(200 + n1[i] * 50); di.data[o + 2] = g; di.data[o + 3] = 255;
      }
      cx.putImageData(ci, 0, 0); dx.putImageData(di, 0, 0);
      var map = new T.CanvasTexture(cc), data = new T.CanvasTexture(dc);
      [map, data].forEach(function (t) {
        t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile);
        t.anisotropy = coarse ? 2 : 4; ownedTextures.push(t);
      });
      map.colorSpace = T.SRGBColorSpace;
      return { map: map, data: data };
    }
    // Hex colours here are sRGB on canvas; material colour stays white so the map carries hue.
    var TX = {
      stone: surface('stone', '#d8ccb2', 2.4, 11),
      paving: surface('paving', '#d3c5a8', 3.0, 12),
      stucco: surface('stucco', '#ece4d4', 3.0, 13),
      timber: surface('timber', '#94673f', 2.0, 14),
      cliff: surface('stucco', '#a48e70', 5.0, 15)
    };
    function pbr(tx, o) {
      o = o || {};
      var m = new T.MeshStandardMaterial({ color: o.color || 0xffffff, map: tx.map, roughnessMap: tx.data, bumpMap: tx.data,
        bumpScale: o.bump || 0.012, roughness: o.roughness || 0.9, metalness: o.metalness || 0 });
      m.userData.worldUV = true;
      return m;
    }

    var envRT = null;
    var M = {
      sand: pbr(TX.paving, { roughness: 0.92 }),
      sandPale: pbr(TX.stucco, { roughness: 0.88, bump: 0.004 }),
      cliff: pbr(TX.cliff, { roughness: 1, bump: 0.03 }),
      rock: pbr(TX.stone, { color: 0x8d8478, roughness: 0.95 }),
      turq: new T.MeshStandardMaterial({ color: 0x5f9f94, roughness: 0.5, metalness: 0.35 }),      // verdigris copper
      turqDeep: new T.MeshStandardMaterial({ color: 0x115854, roughness: 0.55, metalness: 0.2 }),
      coral: new T.MeshStandardMaterial({ color: 0xc64d27, roughness: 0.82 }),                    // terracotta
      lamp: new T.MeshStandardMaterial({ color: 0xfff1dc, emissive: 0xffd9a8, emissiveIntensity: 1.1, roughness: 0.3 }),
      lampTurq: new T.MeshStandardMaterial({ color: 0x9cc9c2, emissive: 0x3d8f86, emissiveIntensity: 0.5, roughness: 0.25 }),
      wood: pbr(TX.timber, { roughness: 0.7, bump: 0.003 }),
      ink: new T.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.42, metalness: 0.8 }),       // dark bronze
      leaf: new T.MeshStandardMaterial({ color: 0x55703f, roughness: 0.85 }),
      leafWarm: new T.MeshStandardMaterial({ color: 0x7a8048, roughness: 0.85 }),
      glass: new T.MeshStandardMaterial({ color: 0xb7d3d6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.6 }),
      page: new T.MeshStandardMaterial({ color: 0xf6eedd, roughness: 0.9, side: T.DoubleSide }),
      ring: new T.MeshBasicMaterial({ color: PALETTE.turq, transparent: true, opacity: 0.0 })
    };
    M.bark = new T.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.95 });

    /* Shared tree crown: a cluster of softly displaced lobes merged into one smooth mesh
       (architectural-model foliage rather than cones). Reused by every tree and shrub. */
    function mergeGeos(list) {
      var pos = [], nor = [], uv = [];
      list.forEach(function (gm) {
        var gn = gm.index ? gm.toNonIndexed() : gm;
        pos.push.apply(pos, gn.attributes.position.array);
        nor.push.apply(nor, gn.attributes.normal.array);
        if (gn.attributes.uv) uv.push.apply(uv, gn.attributes.uv.array);
        if (gn !== gm) gn.dispose();
        gm.dispose();
      });
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      if (uv.length) out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      return out;
    }
    var CROWN = (function () {
      var lobes = [[0, 0, 0, 1], [0.55, -0.15, 0.2, 0.72], [-0.5, -0.1, -0.25, 0.75], [0.1, 0.45, -0.1, 0.7], [-0.15, -0.2, 0.55, 0.65]];
      var rc = rng(404);
      return mergeGeos(lobes.map(function (l) {
        // Polyhedra are non-indexed, so write smooth radial normals instead of computeVertexNormals().
        var s = new T.IcosahedronGeometry(l[3], 3), p = s.attributes.position, n = s.attributes.normal;
        for (var i = 0; i < p.count; i++) {
          var x = p.getX(i), y = p.getY(i), z = p.getZ(i), len = Math.sqrt(x * x + y * y + z * z) || 1;
          var k = 1 + 0.06 * Math.sin(x * 7 + z * 5) * Math.cos(y * 6);
          n.setXYZ(i, x / len, y / len, z / len);
          p.setXYZ(i, x * k + l[0], y * k * 0.9 + l[1], z * k + l[2]);
        }
        return s;
      }));
    })();

    var pickables = [];
    var placeGroups = {};
    var animated = []; // { fn(t) }

    function shadow(mesh, cast, receive) {
      mesh.castShadow = !!cast;
      mesh.receiveShadow = receive !== false;
      return mesh;
    }

    function box(w, h, d, mat, x, y, z, parent) {
      var m = shadow(new T.Mesh(new T.BoxGeometry(w, h, d), mat), true, true);
      m.position.set(x || 0, y || 0, z || 0);
      if (parent) parent.add(m);
      return m;
    }
    function cyl(rt, rb, h, seg, mat, x, y, z, parent) {
      var m = shadow(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 16), mat), true, true);
      m.position.set(x || 0, y || 0, z || 0);
      if (parent) parent.add(m);
      return m;
    }
    function lampPost(x, z, parent, h) {
      h = h || 1.6;
      cyl(0.06, 0.08, h, 6, M.ink, x, h / 2 + 1.2, z, parent);
      var bulb = new T.Mesh(new T.SphereGeometry(0.18, 12, 8), M.lamp);
      bulb.position.set(x, h + 1.3, z);
      parent.add(bulb);
      return bulb;
    }

    /* ---------- Sky and valley ---------- */
    var skyGeo = new T.SphereGeometry(400, 32, 16);
    var skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new T.Color(0x6f9cc6) },
        mid: { value: new T.Color(0xd9e0df) },
        glow: { value: new T.Color(0xffe6c2) }
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 top; uniform vec3 mid; uniform vec3 glow; varying vec3 vP;',
        'void main(){',
        '  float h = clamp(vP.y, -0.2, 1.0);',
        '  vec3 c = mix(mid, top, smoothstep(0.0, 0.6, h));',
        '  float sunD = max(dot(vP, normalize(vec3(-0.53, 0.6, 0.4))), 0.0);',
        '  c += glow * (pow(sunD, 8.0) * 0.35 + pow(sunD, 600.0) * 4.0);',
        '  gl_FragColor = vec4(c, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
    scene.add(new T.Mesh(skyGeo, skyMat));

    /* Image-based light: PMREM of the same sky, so glass, bronze and water reflect one daylight. */
    (function () {
      var envScene = new T.Scene();
      var envSky = skyMat.clone(); envSky.toneMapped = false;
      envScene.add(new T.Mesh(skyGeo, envSky));
      var ground = new T.Mesh(new T.CircleGeometry(390, 24), new T.MeshBasicMaterial({ color: 0x6f6a5a }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -2; envScene.add(ground);
      var pm = new T.PMREMGenerator(renderer);
      envRT = pm.fromScene(envScene, 0.02);
      scene.environment = envRT.texture;
      pm.dispose(); envSky.dispose(); ground.geometry.dispose(); ground.material.dispose();
    })();

    // Dry wadi floor with branching gravel beds, terrace shadows and mineral bands.
    var ISLES = [[0,-8,7.5],[0,20,8],[-28,4,11],[-31,-24,6],[-9,-20,6],[6,-36,12],[28,-14,10],[26,15,11],[36,-44,8.5]];
    (function terrain(){
      const seed=rng(471), size=1024;
      const c=document.createElement('canvas');c.width=c.height=size;
      const ctx=c.getContext('2d');
      ctx.fillStyle=oxford?'#8eaa63':'#d59d6e';ctx.fillRect(0,0,size,size);
      ctx.translate(512,512);ctx.scale(4,4);
      for(let n=0;n<17000;n++){
        ctx.fillStyle=n%2?'#ffe5b31c':'#a2482514';
        ctx.beginPath();ctx.ellipse(seed()*256-128,seed()*256-128,seed()*3,seed()*.7,-.25,0,Math.PI*2);ctx.fill();
      }
      function bend(z){return 12+6*Math.sin(z*.115)+2*Math.sin(z*.21);}
      for(let j=0;j<40;j++){
        ctx.beginPath();
        for(let z=-130;z<=130;z+=.6){
          ctx.lineTo(bend(z)+(j-20)*.23*(1+.35*Math.cos(z*.26))+seed()*.45,z);
        }
        ctx.strokeStyle=oxford?['#488390','#569399','#589ba1','#6ca6a0'][j%4]:['#ffdfb2','#e2b682','#ebc79d','#f4d6aa','#b88257'][j%5];
        ctx.lineWidth=.54;ctx.stroke();
      }
      for(const [x,z,r] of ISLES){
        const g=ctx.createRadialGradient(x,z,r*.89,x,z,r*1.45);
        g.addColorStop(0,'#83472c');g.addColorStop(.48,'#98542a99');g.addColorStop(1,'#dfaa7300');
        ctx.fillStyle=g;ctx.fillRect(x-r*2,z-r*2,4*r,4*r);
      }
      const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      const bed=new T.Mesh(new T.PlaneGeometry(256,256),new T.MeshStandardMaterial({map:tex,roughness:1}));
      bed.rotation.x=-Math.PI/2;bed.receiveShadow=true;scene.add(bed);
      if(oxford){
        const stone=new T.MeshStandardMaterial({color:0xe5ce9f}), slate=new T.MeshStandardMaterial({color:0x405369}),glass=new T.MeshStandardMaterial({color:0x344049});
        const batch=new Map();
        function part(mat,shape,x,y,z,w,h,d,a=0){
          const key=mat.uuid+shape;
          if(!batch.has(key))batch.set(key,{mat,shape,items:[]});
          const obj=new T.Object3D();obj.position.set(x,y,z);obj.rotation.y=a;obj.scale.set(w,h,d);obj.updateMatrix();
          batch.get(key).items.push(obj.matrix);
        }
        for(let i=0;i<42;i++){
          const a=i*Math.PI/21,r=76+seed()*9,h=5+seed()*5;
          function add(mat,shape,u,y,v,w,H,d){part(mat,shape,(r+v)*Math.sin(a)+u*Math.cos(a),y,(r+v)*Math.cos(a)-u*Math.sin(a)-10,w,H,d,a)}
          add(stone,0,0,h/2,0,12,h,7);
          add(slate,1,0,h+1.8,0,9,4,5);
          for(let j=-2;j<=2;j++)for(let k of [2,h-1.6])add(glass,0,j*2,k,-3.52,.95,1.95,.1);
          if(i%4===1){
            add(stone,0,0,h+2,-2,5,8,5);
            for(let j of [-1,0,1])add(glass,0,j*1.25,h+4,-4.55,.62,2.6,.12);
            add(stone,0,0,h+6,-2,5.6,.45,5.6);
            add(slate,1,0,h+11,-2,3.3,10,3.3);
            for(let u of [-2.3,2.3])for(let v of [-4.3,.3])add(stone,1,u,h+7,v,.6,3,.6);
          }
        }
        const leaves=[0x42683d,0x778838,0x305846,0x96a54d].map(color=>new T.MeshStandardMaterial({color,flatShading:true}));
        for(let i=0;i<460;i++){
          let x=seed()*144-72,z=seed()*140-80;
          if(Math.abs(x-bend(z))<5||ISLES.some(([a,b,r])=>Math.hypot(x-a,z-b)<r+4))continue;
          const h=1.3+seed()*2.3;
          part(M.wood,0,x,h/2,z,.42,h,.42);
          part(leaves[i%4],2,x,h*1.45,z,h*.78,h,h*.78);
        }
        for(const {mat,shape,items} of batch.values()){
          const geo=shape===0?new T.BoxGeometry():shape===1?new T.ConeGeometry(1,1,8):new T.IcosahedronGeometry(1,1);
          const mesh=new T.InstancedMesh(geo,mat,items.length);
          items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
        }
        return;
      }

      // Continuous eroded chalk escarpment with a steep cap above talus.
      const pos=[],col=[],angles=192;
      const layers=[[0,-.45],[8,3],[11,3.5],[17,8],[19,8.4],[20,11],[20.4,12.5],[29,13],[94,10]];
      const tones=[0xbb7852,0xe4a779,0xc38560,0xf5c593,0xb87d56,0xf8d5a7,0xffe8c0,0xe0b389];
      function point(i,j){
        const a=(i%angles)*Math.PI*2/angles;
        const f=Math.sin(a*5)+.7*Math.sin(a*9)+.26*Math.cos(a*31);
        const r=58+5*f+layers[j][0]+Math.sin(a*57)*1.3;
        const y=layers[j][1]*(1+f*.19+.11*Math.sin(3*a));
        return [r*Math.cos(a),y,r*Math.sin(a)-10];
      }
      for(let i=0;i<angles;i++)for(let j=0;j<layers.length-1;j++){
        const tint=new T.Color(tones[j]).multiplyScalar(.88+seed()*.2);
        for(const [k,l] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]){
          pos.push(...point(i+k,j+l));col.push(...tint.toArray());
        }
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals();
      const ridges=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}));
      scene.add(ridges);
      const scrub=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:1}),1200);
      const d=new T.Object3D();
      for(let i=0;i<240;i++){
        let x,z;
        do{x=seed()*120-60;z=seed()*115-65;}while(ISLES.some(([a,b,r])=>Math.hypot(x-a,z-b)<r*1.2));
        const s=.15+seed()*.85;
        for(let j=0;j<5;j++){
          d.position.set(x+seed()*s*2,.08,z+seed()*s*2);
          d.scale.set(s*.63,s*(.22+seed()*.52),s*.45);d.rotation.y=seed()*6;d.updateMatrix();
          scrub.setMatrixAt(i*5+j,d.matrix);
          scrub.setColorAt(i*5+j,new T.Color([0x758059,0x9a9a65,0xcb9266,0xeab681][(i+j%2)%4]));
        }
      }
      scrub.castShadow=true;scene.add(scrub);
    })();

    /* ---------- Lights: one warm afternoon sun, sky fill comes from the environment ---------- */
    var hemi = new T.HemisphereLight(0xd3e2ee, 0x8a7d63, 0.45);
    scene.add(hemi);
    var sun = new T.DirectionalLight(0xfff0dc, 3.0);
    sun.position.set(-48, 54, 36);
    sun.castShadow = renderer.shadowMap.enabled;
    sun.shadow.normalBias = 0.03;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 180;
    sun.shadow.bias = -0.0006;
    sun.target.position.set(4, 0, -12);
    scene.add(sun); scene.add(sun.target);
    function pointLight(color, intensity, dist, x, y, z) {
      if (coarse) return null; // phones rely on emissive lamps; fewer lights, cheaper shaders
      var l = new T.PointLight(0xffd9b0, intensity * 0.35, dist, 2); // daylight: lamps are accents only
      l.position.set(x, y, z);
      scene.add(l);
      return l;
    }

    /* ---------- Islands ---------- */
    var rand = rng(1711);
    function island(x, z, r, depth, parent) {
      var g = new T.Group();
      g.position.set(x, 0, z);
      var top = cyl(r, r * 0.97, 1.0, 40, M.sand, 0, 0.7, 0, g);
      top.castShadow = false;
      var lip = cyl(r * 0.99, r * 0.99, 0.12, 40, M.sandPale, 0, 1.26, 0, g);
      lip.castShadow = false;
      // Smooth, gently irregular bank (no facets) and a sloped beach skirt that meets the water.
      var cliffGeo = new T.CylinderGeometry(r * 0.99, r * 1.08, depth, 64, 4);
      var pos = cliffGeo.attributes.position, ph = rand() * 6.28;
      for (var i = 0; i < pos.count; i++) {
        var y = pos.getY(i);
        if (y > depth / 2 - 0.01) continue;
        var a = Math.atan2(pos.getZ(i), pos.getX(i));
        var k = 1 + 0.035 * Math.sin(a * 3 + ph) + 0.02 * Math.sin(a * 7 + ph * 2);
        pos.setX(i, pos.getX(i) * k);
        pos.setZ(i, pos.getZ(i) * k);
      }
      cliffGeo.computeVertexNormals();
      var cliff = shadow(new T.Mesh(cliffGeo, M.cliff), false, true);
      cliff.position.y = 0.2 - depth / 2;
      g.add(cliff);
      var beach = shadow(new T.Mesh(new T.CylinderGeometry(r * 1.03, r * 1.2, 0.5, 64, 1, true), M.sand), false, true);
      beach.position.y = 0.1;
      g.add(beach);
      (parent || scene).add(g);
      return g;
    }

    function makePlace(id) {
      var p = placeById(id);
      var g = new T.Group();
      g.position.set(p.c[0], 0, p.c[1]);
      g.userData.place = id;
      scene.add(g);
      placeGroups[id] = g;
      return g;
    }

    function registerPickables(group, id) {
      group.traverse(function (o) {
        if (o.isMesh) { o.userData.place = id; pickables.push(o); }
      });
    }

    /* Plaza: the gathering island with the GoblinAI monolith */
    (function () {
      var g = makePlace('overview');
      island(0, 0, 7.5, 5, g);
      for (var i = 0; i < 3; i++) cyl(5.4 - i * 1.3, 5.6 - i * 1.3, 0.28, 48, i % 2 ? M.sand : M.sandPale, 0, 1.45 + i * 0.28, 0, g);
      // A sculpted, open folio at the junction of the seven paths.
      const book=new T.Group();g.add(book);book.position.y=2.6;book.rotation.x=.38;
      for(const side of [-1,1]){
        const cover=box(3.45,.26,4.6,M.turqDeep,side*1.7,.15,0,book);
        cover.rotation.z=side*.11;
        for(let i=0;i<6;i++){
          const page=new T.PlaneGeometry(3.36,4.32,16,1);
          const pts=page.attributes.position;
          for(let k=0;k<pts.count;k++){
            const u=pts.getX(k)/3.36+.5;
            pts.setXYZ(k,side*u*3.36,.2+i*.105+.42*u+(.28+i*.09)*Math.sin(Math.PI*u),pts.getY(k));
          }
          page.computeVertexNormals();book.add(shadow(new T.Mesh(page,M.page),true,true));
        }
      }
      box(.25,.08,3.3,M.coral,0,.79,1.1,book);
      const brass=new T.MeshStandardMaterial({color:0xe59b42,metalness:.42,roughness:.32});
      for(let n=0;n<2;n++){
        const orbit=new T.Mesh(new T.TorusGeometry(1.7,.045,6,48),brass);
        orbit.position.y=5.7;orbit.rotation.set(.46,n*1.5,.35);g.add(orbit);
      }
      const globe=new T.Mesh(new T.SphereGeometry(.78,20,16),M.coral);globe.position.y=5.7;g.add(globe);

      for (var a = 0; a < 6; a++) {
        var ang = a / 6 * Math.PI * 2;
        lampPost(Math.cos(ang) * 6.4, Math.sin(ang) * 6.4, g, 1.2);
      }
      registerPickables(g, 'overview');
    })();

    /* Translator's house: three interlocking arches for three languages */
    (function () {
      var g = makePlace('studio');
      island(0, 0, 8, 5, g);
      box(9, 0.5, 9, M.sandPale, 0, 1.5, 0, g);
      var archMats = [M.turq, M.sandPale, M.coral];
      for (var i = 0; i < 3; i++) {
        var arch = shadow(new T.Mesh(new T.TorusGeometry(3.3, 0.32, 14, 48, Math.PI), archMats[i]), true, true);
        arch.position.y = 1.75;
        arch.rotation.y = i * Math.PI / 3;
        g.add(arch);
        var tick = i;
        animated.push((function (m, k) {
          return function (t) { m.rotation.y = k * Math.PI / 3 + Math.sin(t * 0.25 + k) * 0.04; };
        })(arch, tick));
      }
      // Low house behind the arches
      var house = new T.Group();
      house.position.set(-2.4, 1.75, -5.2);
      box(5.6, 2.2, 3.2, M.sand, 0, 1.1, 0, house);
      var roofShape = new T.Shape();
      roofShape.moveTo(-3.1, 0); roofShape.lineTo(0, 1.6); roofShape.lineTo(3.1, 0); roofShape.lineTo(-3.1, 0);
      var roof = shadow(new T.Mesh(new T.ExtrudeGeometry(roofShape, { depth: 3.6, bevelEnabled: false }), M.rock), true, true);
      roof.position.set(0, 2.2, -1.8);
      house.add(roof);
      var win = box(1.2, 0.9, 0.05, M.lamp, 1.3, 1.2, 1.62, house); win.castShadow = false;
      var door = box(0.9, 1.5, 0.05, M.turqDeep, -1.2, 0.75, 1.62, house); door.castShadow = false;
      g.add(house);
      // A reading bench in front
      box(3, 0.2, 0.8, M.wood, 2.6, 2.2, 4.2, g);
      lampPost(-4.8, 4.6, g);
      lampPost(4.8, -1.5, g);
      pointLight(PALETTE.coralGlow, 26, 16, 0, 5, 20);
      registerPickables(g, 'studio');
    })();

    /* Workshop amphitheatre: stepped seating, stage, desks with books */
    (function () {
      var g = makePlace('amphitheatre');
      island(0, 0, 11, 6, g);
      var start = Math.PI / 2, end = Math.PI * 1.5; // tiers wrap the -x side, opening toward +x
      for (var i = 0; i < 5; i++) {
        var rin = 4.2 + i * 1.35, rout = rin + 1.35, h = 0.42 * (i + 1);
        var s = new T.Shape();
        s.absarc(0, 0, rout, start, end, false);
        s.absarc(0, 0, rin, end, start, true);
        var tier = shadow(new T.Mesh(new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 28 }), i % 2 ? M.sand : M.sandPale), true, true);
        tier.rotation.x = -Math.PI / 2;
        tier.position.y = 1.2;
        g.add(tier);
      }
      cyl(3.6, 3.7, 0.35, 40, M.turqDeep, 0, 1.4, 0, g);
      box(0.7, 1.2, 0.5, M.wood, -1.2, 2.15, 0, g);
      // Teaching board with a tray and two supports under the shade sails.
      const board=new T.Group();board.position.set(-3.6,3.1,0);g.add(board);
      box(.19,2.32,4.42,M.wood,0,0,0,board);
      box(.08,2.10,4.2,M.turqDeep,.1,0,0,board);
      box(.31,.09,4.4,M.wood,.12,-1.1,0,board);
      for(const z of [-1.65,1.65])box(.12,1.3,.12,M.wood,0,-1.45,z,board);
      const line=new T.LineBasicMaterial({color:0xffe7a7});
      for(const z of [-1.4,0,1.4]){
        const ring=new T.Mesh(new T.TorusGeometry(.29,.024,5,22),M.page);
        ring.rotation.y=Math.PI/2;ring.position.set(.16,z===0?.43:-.23,z);board.add(ring);
      }
      board.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(.16,-.09,-1.13),new T.Vector3(.16,.32,-.28)]),line));
      board.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(.16,-.09,1.13),new T.Vector3(.16,.32,.28)]),line));
      const fabric=M.turqDeep.clone();fabric.side=T.DoubleSide;
      const amber=M.coral.clone();amber.side=T.DoubleSide;
      const posts=[[-3,6,-7],[-8,8,0],[-3,6,7],[1,7,0]];
      for(const [x,y,z] of posts)cyl(.07,.1,y-1.3,8,M.wood,x,(y+1.3)/2,z,g);
      for(const [i,j,k,mat] of [[0,1,3,fabric],[1,2,3,amber]]){
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute([...posts[i],...posts[j],...posts[k]],3));
        geo.computeVertexNormals();g.add(shadow(new T.Mesh(geo,mat),true,true));
      }
      // Desks with stacks of books on the forecourt
      var bookMats = [M.coral, M.turq, M.sandPale, M.ink];
      for (var d = 0; d < 6; d++) {
        var row = Math.floor(d / 3), col = d % 3;
        var dx = 4.8 + row * 2.4, dz = -2.6 + col * 2.6;
        box(1.6, 0.12, 0.9, M.wood, dx, 2.0, dz, g);
        box(0.1, 0.7, 0.1, M.ink, dx - 0.7, 1.6, dz - 0.35, g);
        box(0.1, 0.7, 0.1, M.ink, dx + 0.7, 1.6, dz + 0.35, g);
        for (var b = 0; b < 3; b++) {
          var bk = box(0.5, 0.12, 0.36, bookMats[(d + b) % 4], dx + 0.3, 2.13 + b * 0.12, dz, g);
          bk.rotation.y = (b - 1) * 0.25;
        }
      }
      lampPost(7, 6, g); lampPost(7, -6, g);
      pointLight(PALETTE.coralGlow, 30, 18, -28, 6, 4);
      registerPickables(g, 'amphitheatre');
    })();

    /* Implementation bridge: IT tower, classroom tower, an arched span */
    (function () {
      var g = makePlace('bridge');
      var a = new T.Vector3(-11, 0, -2), b = new T.Vector3(11, 0, 2);
      island(a.x, a.z, 6, 6, g);
      island(b.x, b.z, 6, 6, g);
      // IT tower: stacked server slabs
      var it = new T.Group(); it.position.copy(a); it.position.y = 1.2;
      for (var i = 0; i < 6; i++) {
        box(3, 0.9, 3, i % 2 ? M.turqDeep : M.ink, 0, 0.5 + i * 1.0, 0, it);
        var led = box(2.2, 0.08, 0.04, M.lampTurq, 0, 0.6 + i * 1.0, 1.52, it); led.castShadow = false;
      }
      cyl(0.08, 0.08, 2.2, 6, M.ink, 0, 7.1, 0, it);
      g.add(it);
      // Classroom tower: windows and a gable
      var cls = new T.Group(); cls.position.copy(b); cls.position.y = 1.2;
      box(3.4, 5.6, 3.4, M.sandPale, 0, 2.8, 0, cls);
      for (var r = 0; r < 3; r++) for (var c = 0; c < 2; c++) {
        var w = box(0.8, 0.9, 0.05, M.lamp, -0.75 + c * 1.5, 1.3 + r * 1.5, -1.73, cls); w.castShadow = false;
        var w2 = box(0.8, 0.9, 0.05, M.lamp, -0.75 + c * 1.5, 1.3 + r * 1.5, 1.73, cls); w2.castShadow = false;
      }
      var gs = new T.Shape(); gs.moveTo(-2, 0); gs.lineTo(0, 1.5); gs.lineTo(2, 0); gs.lineTo(-2, 0);
      var gable = shadow(new T.Mesh(new T.ExtrudeGeometry(gs, { depth: 3.8, bevelEnabled: false }), M.coral), true, true);
      gable.position.set(0, 5.6, -1.9); cls.add(gable);
      g.add(cls);
      // Arched deck between the towers
      var p0 = new T.Vector3(a.x + 3, 1.6, a.z + 0.3), p2 = new T.Vector3(b.x - 3, 1.6, b.z - 0.3);
      var p1 = new T.Vector3(0, 5.2, 0);
      var curve = new T.QuadraticBezierCurve3(p0, p1, p2);
      var steps = 22, pts = curve.getPoints(steps);
      for (var s = 0; s < steps; s++) {
        var q0 = pts[s], q1 = pts[s + 1];
        var mid = q0.clone().add(q1).multiplyScalar(0.5);
        var len = q0.distanceTo(q1);
        var plank = box(len + 0.05, 0.18, 2.2, M.coral, mid.x, mid.y, mid.z, g);
        plank.lookAt(q1.x + g.position.x, q1.y, q1.z + g.position.z);
        plank.rotateY(Math.PI / 2);
      }
      var archCurve = new T.QuadraticBezierCurve3(
        new T.Vector3(a.x + 3.5, 0, a.z + 0.4), new T.Vector3(0, 7.2, 0), new T.Vector3(b.x - 3.5, 0, b.z - 0.4));
      [-1.15, 1.15].forEach(function (off) {
        var tube = shadow(new T.Mesh(new T.TubeGeometry(archCurve, 40, 0.32, 8, false), M.coral), true, false);
        tube.position.z = off;
        tube.position.x = -off * 0.18;
        g.add(tube);
      });
      for(const side of [-1,1]){
        const path=pts.map(v=>new T.Vector3(v.x-.19*side,v.y+1.05,v.z+side));
        g.add(shadow(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),24,.11,6,false),M.coral),true,true));
        for(let i=0;i<path.length;i+=2)cyl(.09,.09,1.05,6,M.coral,path[i].x,path[i].y-.52,path[i].z,g);
      }
      // Cables from towers to deck
      var cableMat = new T.LineBasicMaterial({ color: 0xbfe9e2, transparent: true, opacity: 0.55 });
      var cablePts = [];
      for (var k = 2; k < steps - 1; k += 3) {
        var dp = pts[k];
        var top = k < steps / 2 ? new T.Vector3(a.x, 8.2, a.z) : new T.Vector3(b.x, 8.6, b.z);
        cablePts.push(top, dp);
      }
      g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(cablePts), cableMat));
      for (var l = 3; l < steps; l += 6) {
        var lp = pts[l];
        var bulb = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), M.lamp);
        bulb.position.set(lp.x, lp.y + 0.9, lp.z + 1.1);
        g.add(bulb);
      }
      pointLight(0x58d6c4, 22, 18, -31, 7, -24);
      pointLight(PALETTE.coralGlow, 22, 18, -9, 7, -20);
      registerPickables(g, 'bridge');
    })();

    /* Policy library: colonnade, shelves of books, an open book */
    (function () {
      var g = makePlace('library');
      island(0, 0, 12, 7, g);
      box(15, 0.7, 10, M.sandPale, 0, 1.55, 0, g);
      box(14, 0.3, 9, M.sand, 0, 2.05, 0, g);
      var cols = [];
      for (var i = 0; i < 7; i++) cols.push([-6 + i * 2, 4.1]);
      for (var j = 0; j < 7; j++) cols.push([-6 + j * 2, -4.1]);
      cols.push([-6.4, 0], [6.4, 0]);
      cols.forEach(function (p) {
        cyl(0.36, 0.42, 5.2, 18, M.sandPale, p[0], 4.8, p[1], g);
        box(1, 0.3, 1, M.sand, p[0], 7.5, p[1], g);
      });
      box(15, 0.6, 10, M.sand, 0, 7.95, 0, g);
      var ps = new T.Shape(); ps.moveTo(-7.5, 0); ps.lineTo(0, 2.1); ps.lineTo(7.5, 0); ps.lineTo(-7.5, 0);
      var ped = shadow(new T.Mesh(new T.ExtrudeGeometry(ps, { depth: 10, bevelEnabled: false }), M.sandPale), true, true);
      ped.position.set(0, 8.25, -5);
      g.add(ped);
      // Shelves with instanced books, open to the front
      var shelfX = [-4.4, -1.5, 1.5, 4.4];
      var bookGeo = new T.BoxGeometry(1, 1, 1);
      var books = new T.InstancedMesh(bookGeo, new T.MeshStandardMaterial({ roughness: 0.8 }), 420);
      books.castShadow = true; books.receiveShadow = true;
      var mtx = new T.Matrix4(), col = new T.Color(), q = new T.Quaternion(), sc = new T.Vector3(), ps3 = new T.Vector3();
      var bookCols = [0xf08a6c, 0x3fb7a8, 0xeadcc2, 0x1f6f69, 0xc8a46e, 0x2a3e5c, 0xd9705a, 0x8fcfc4];
      var r2 = rng(32);
      var n = 0;
      shelfX.forEach(function (sx) {
        box(2.4, 4.4, 0.7, M.wood, sx, 4.4, -1.4, g);
        for (var shelf = 0; shelf < 4; shelf++) {
          var y0 = 2.55 + shelf * 1.05;
          box(2.3, 0.08, 0.66, M.ink, sx, y0 - 0.02, -1.05, g);
          var x = sx - 1.05;
          while (x < sx + 1.0 && n < 420) {
            var w = 0.09 + r2() * 0.1, h = 0.55 + r2() * 0.35;
            ps3.set(x + w / 2, y0 + h / 2 + 0.02, -1.0);
            q.setFromAxisAngle(new T.Vector3(0, 0, 1), r2() < 0.08 ? 0.18 : 0);
            sc.set(w, h, 0.5);
            mtx.compose(ps3, q, sc);
            books.setMatrixAt(n, mtx);
            books.setColorAt(n, col.setHex(bookCols[Math.floor(r2() * bookCols.length)]));
            n++;
            x += w + 0.01;
          }
        }
      });
      books.count = n;
      books.instanceMatrix.needsUpdate = true;
      if (books.instanceColor) books.instanceColor.needsUpdate = true;
      books.position.set(0, 0, 0);
      g.add(books);
      // Reading table with open policy book
      box(3.4, 0.12, 1.4, M.wood, 0, 3.0, 2.0, g);
      box(0.12, 0.8, 1.2, M.ink, -1.5, 2.6, 2.0, g);
      box(0.12, 0.8, 1.2, M.ink, 1.5, 2.6, 2.0, g);
      // Monumental open book in the forecourt
      var bookStand = new T.Group(); bookStand.position.set(0, 1.9, 7.5);
      box(3.2, 0.9, 1.4, M.sand, 0, 0.45, 0, bookStand);
      var left = new T.Mesh(new T.BoxGeometry(2.0, 0.1, 1.5), M.page); left.position.set(-0.98, 1.08, 0); left.rotation.z = 0.2; shadow(left, true, true);
      var right = new T.Mesh(new T.BoxGeometry(2.0, 0.1, 1.5), M.page); right.position.set(0.98, 1.08, 0); right.rotation.z = -0.2; shadow(right, true, true);
      bookStand.add(left, right);
      var spine = box(0.14, 0.14, 1.55, M.coral, 0, 0.92, 0, bookStand); spine.castShadow = false;
      g.add(bookStand);
      lampPost(-6.5, 7.5, g); lampPost(6.5, 7.5, g);
      pointLight(PALETTE.coralGlow, 40, 20, 6, 7, -34);
      registerPickables(g, 'library');
    })();

    /* Project lab: translucent pavilion, benches, standing project panels */
    var labPanels = [];
    (function () {
      var g = makePlace('lab');
      island(0, 0, 10, 6, g);
      box(11, 0.3, 8, M.sandPale, 0, 1.35, 0, g);
      // Frame
      var fw = 10, fd = 7, fh = 4.6;
      [[-fw / 2, -fd / 2], [fw / 2, -fd / 2], [-fw / 2, fd / 2], [fw / 2, fd / 2], [0, -fd / 2], [0, fd / 2]].forEach(function (p) {
        box(0.18, fh, 0.18, M.turq, p[0], 1.5 + fh / 2, p[1], g);
      });
      box(fw + 0.4, 0.22, fd + 0.4, M.turq, 0, 1.5 + fh, 0, g);
      var roofGlass = new T.Mesh(new T.BoxGeometry(fw, 0.06, fd), M.glass); roofGlass.position.set(0, 1.5 + fh + 0.14, 0); g.add(roofGlass);
      var back = new T.Mesh(new T.PlaneGeometry(fw, fh), M.glass); back.position.set(0, 1.5 + fh / 2, -fd / 2); g.add(back);
      // Benches with small glowing screens
      for (var i = 0; i < 2; i++) {
        var bz = -1.6 + i * 2.2;
        box(6.4, 0.14, 1.1, M.wood, -0.2, 2.55, bz, g);
        box(0.12, 1.0, 1.0, M.ink, -3.2, 2.0, bz, g);
        box(0.12, 1.0, 1.0, M.ink, 2.8, 2.0, bz, g);
        for (var s = 0; s < 3; s++) {
          var scr = box(0.9, 0.6, 0.05, M.lampTurq, -2.2 + s * 2, 3.0, bz - 0.3, g);
          scr.rotation.x = -0.2; scr.castShadow = false;
        }
      }
      // Standing project panels in the forecourt
      var spots = [[-5.6, 5.8, 0.35], [-1.9, 6.6, 0.1], [1.9, 6.6, -0.1], [5.6, 5.8, -0.35]];
      var frameMats = [M.turq, M.coral, M.sandPale, M.turq];
      spots.forEach(function (sp, k) {
        var holder = new T.Group();
        holder.position.set(sp[0], 1.5, sp[1]);
        holder.rotation.y = sp[2];
        box(0.12, 1.6, 0.12, M.ink, 0, 0.8, 0, holder);
        box(3.0, 2.0, 0.12, frameMats[k], 0, 2.6, -0.02, holder);
        var face = new T.Mesh(new T.PlaneGeometry(2.8, 1.8), new T.MeshStandardMaterial({ color: 0x223349, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.0 }));
        face.position.set(0, 2.6, 0.05);
        holder.add(face);
        labPanels.push(face);
        g.add(holder);
      });
      pointLight(0x58d6c4, 26, 18, 28, 6, -14);
      registerPickables(g, 'lab');
    })();

    /* Testimonial garden: one stele with a lamp per recommendation */
    var steles = [];
    (function () {
      var g = makePlace('garden');
      island(0, 0, 11, 5, g);
      // Path ring
      var ring = new T.Mesh(new T.RingGeometry(5.6, 6.6, 48), M.sandPale);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 1.33; ring.receiveShadow = true;
      g.add(ring);
      var count = 8;
      for (var i = 0; i < count; i++) {
        var ang = Math.PI * 0.15 + (i / (count - 1)) * Math.PI * 1.1 + Math.PI;
        var x = Math.cos(ang) * 6.1, z = Math.sin(ang) * 6.1;
        var st = new T.Group();
        st.position.set(x, 1.3, z);
        st.lookAt(0, 1.3, 0);
        box(0.9, 2.4 + (i % 3) * 0.4, 0.4, M.sandPale, 0, 1.2 + (i % 3) * 0.2, 0, st);
        var lampMat = M.lamp.clone();
        var bulb = new T.Mesh(new T.SphereGeometry(0.2, 12, 8), lampMat);
        bulb.position.set(0, 2.75 + (i % 3) * 0.4, 0);
        st.add(bulb);
        var halo = new T.Mesh(new T.RingGeometry(0.7, 0.9, 32), M.ring.clone());
        halo.rotation.x = -Math.PI / 2; halo.position.y = 0.06;
        st.add(halo);
        st.traverse(function (o) { if (o.isMesh) o.userData.stele = i; });
        g.add(st);
        steles.push({ group: st, bulb: bulb, halo: halo });
      }
      // Trees
      var r3 = rng(2026);
      for (var t = 0; t < 11; t++) {
        var a2 = r3() * Math.PI * 2, rr = 7.6 + r3() * 2.3;
        var tx = Math.cos(a2) * rr, tz = Math.sin(a2) * rr;
        var hgt = 1.6 + r3() * 1.4;
        cyl(0.1, 0.17, hgt + 0.8, 10, M.bark, tx, 1.2 + (hgt + 0.8) / 2, tz, g);
        var crown = shadow(new T.Mesh(CROWN, r3() > 0.5 ? M.leaf : M.leafWarm), true, true);
        var cs = 1.0 + r3() * 0.6;
        crown.position.set(tx, 1.4 + hgt + 0.7, tz);
        crown.scale.set(cs, cs * 1.15, cs);
        crown.rotation.y = r3() * 6.28;
        g.add(crown);
      }
      // Bench and central olive-like tree
      box(2.6, 0.08, 0.6, M.wood, 2.2, 1.68, 1.6, g);
      box(0.08, 0.44, 0.5, M.ink, 1.1, 1.42, 1.6, g); box(0.08, 0.44, 0.5, M.ink, 3.3, 1.42, 1.6, g);
      cyl(0.22, 0.34, 2.6, 12, M.bark, 0, 2.5, 0, g);
      var c1 = shadow(new T.Mesh(CROWN, M.leaf), true, true); c1.position.set(0, 4.7, 0); c1.scale.set(2.2, 1.5, 2.2); g.add(c1);
      pointLight(PALETTE.coralGlow, 28, 18, 26, 6, 15);
      registerPickables(g, 'garden');
    })();

    /* Contact observatory: tower, dome, telescope, beacon */
    var beacon;
    (function () {
      var g = makePlace('observatory');
      const gold=new T.MeshStandardMaterial({color:0xebb358,metalness:.46,roughness:.36});
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5;
        const win=box(.95,2.35,.14,M.turqDeep,3.11*Math.sin(a),8.05,3.11*Math.cos(a),g);
        win.rotation.y=a;
        const arch=cyl(.48,.48,.14,16,M.turqDeep,win.position.x,9.22,win.position.z,g);
        arch.rotation.order='YXZ';arch.rotation.set(Math.PI/2,a,0);
      }
      cyl(3.22,3.22,.23,48,gold,0,12.1,0,g);
      island(0, 0, 8.5, 12, g);
      // Rock pedestal
      var rockGeo = new T.CylinderGeometry(6.2, 8, 3.6, 9, 1);
      var rock = shadow(new T.Mesh(rockGeo, M.rock), true, true); rock.position.y = 3.0; g.add(rock);
      cyl(6.4, 6.4, 0.3, 40, M.sandPale, 0, 4.95, 0, g);
      cyl(3, 3.2, 7, 32, M.sand, 0, 8.6, 0, g);
      var balc = shadow(new T.Mesh(new T.TorusGeometry(3.6, 0.12, 8, 48), M.turq), true, false);
      balc.rotation.x = Math.PI / 2; balc.position.y = 10.6; g.add(balc);
      cyl(3.7, 3.7, 0.18, 40, M.sandPale, 0, 10.45, 0, g);
      var dome = shadow(new T.Mesh(new T.SphereGeometry(3.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.turqDeep), true, true);
      dome.position.y = 12.1; g.add(dome);
      var slit = box(0.9, 3.4, 3.4, M.ink, 0, 13.2, 0.4, g); slit.rotation.x = -0.35; slit.castShadow = false;
      var scope = cyl(0.35, 0.5, 4.2, 16, M.turq, 0, 14.0, 1.6, g);
      scope.rotation.x = 0.85;
      for (var w = 0; w < 4; w++) {
        var ang = w / 4 * Math.PI * 2 + 0.4;
        var wn = box(0.7, 1.2, 0.08, M.lamp, Math.cos(ang) * 3.12, 8.2, Math.sin(ang) * 3.12, g);
        wn.lookAt(g.position.x, 8.2, g.position.z); wn.castShadow = false;
      }
      // Stair on the rock
      for (var s = 0; s < 8; s++) {
        var sa = -0.4 + s * 0.22;
        var st = box(1.6, 0.25, 0.8, M.sandPale, Math.cos(sa) * 6.9, 1.4 + s * 0.45, Math.sin(sa) * 6.9, g);
        st.lookAt(g.position.x, st.position.y, g.position.z);
      }
      beacon = new T.Mesh(new T.SphereGeometry(0.32, 14, 10), M.lamp.clone());
      beacon.position.set(0, 15.6, 0);
      g.add(beacon);
      pointLight(PALETTE.coralGlow, 50, 26, 36, 14, -42);
      registerPickables(g, 'observatory');
    })();

    /* Piers from the plaza to every island */
    (function () {
      var plaza = placeById('overview');
      var radii = { studio: 8, amphitheatre: 11, bridge: 6, library: 12, lab: 10, garden: 11, observatory: 8.5 };
      var pierGroup = new T.Group();
      PLACES.forEach(function (p) {
        if (p.id === 'overview') return;
        var tx = p.c[0], tz = p.c[1];
        if (p.id === 'bridge') { tx = p.c[0] + 11; tz = p.c[1] + 2; }
        var from = new T.Vector2(plaza.c[0], plaza.c[1]), to = new T.Vector2(tx, tz);
        var dir = to.clone().sub(from); var dist = dir.length(); dir.normalize();
        var r = p.id === 'bridge' ? 6 : radii[p.id];
        var a = from.clone().add(dir.clone().multiplyScalar(7.2));
        var b = to.clone().sub(dir.clone().multiplyScalar(r - 0.4));
        var len = a.distanceTo(b);
        if (len <= 0.5) return;
        var mid = a.clone().add(b).multiplyScalar(0.5);
        var deck = shadow(new T.Mesh(new T.BoxGeometry(1.7, 0.22, len), M.sandPale), true, true);
        deck.position.set(mid.x, 1.05, mid.y);
        deck.rotation.y = Math.atan2(dir.x, dir.y);
        pierGroup.add(deck);
        var posts = Math.floor(len / 3.2);
        for (var i = 1; i < posts; i++) {
          var pt = a.clone().add(dir.clone().multiplyScalar(i * len / posts));
          var post = cyl(0.12, 0.14, 1.4, 6, M.wood, pt.x, 0.35, pt.y, pierGroup);
          post.castShadow = false;
          if (i % 2 === 0) {
            var side = new T.Vector2(-dir.y, dir.x).multiplyScalar(0.95);
            var b2 = new T.Mesh(new T.SphereGeometry(0.11, 8, 6), M.lamp);
            b2.position.set(pt.x + side.x, 1.6, pt.y + side.y);
            pierGroup.add(b2);
            var lpost = cyl(0.04, 0.05, 0.5, 5, M.ink, pt.x + side.x, 1.35, pt.y + side.y, pierGroup); lpost.castShadow = false;
          }
        }
      });
      scene.add(pierGroup);
    })();

    // Ground selection ring
    var marker = new T.Mesh(new T.RingGeometry(1, 1.12, 96), new T.MeshBasicMaterial({ color: PALETTE.turq, transparent: true, opacity: 0.55, fog: false }));
    marker.rotation.x = -Math.PI / 2;
    marker.position.y = 0.08;
    marker.visible = false;
    scene.add(marker);
    var markerRadius = { studio: 9.5, amphitheatre: 12.5, bridge: 19, library: 13.5, lab: 11.5, garden: 12.5, observatory: 10 };

    /* ---------- Project panel textures ---------- */
    function canvasPanel(title, sub, accent) {
      var c = document.createElement('canvas'); c.width = 512; c.height = 330;
      var x = c.getContext('2d');
      var gr = x.createLinearGradient(0, 0, 512, 330);
      gr.addColorStop(0, '#13263d'); gr.addColorStop(1, '#0b1628');
      x.fillStyle = gr; x.fillRect(0, 0, 512, 330);
      x.fillStyle = accent; x.fillRect(36, 250, 120, 8);
      x.fillStyle = '#f3ebdd'; x.font = '700 50px system-ui, sans-serif'; x.fillText(title, 36, 120);
      x.fillStyle = '#bcd3d0'; x.font = '400 28px system-ui, sans-serif'; x.fillText(sub, 36, 175);
      var tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; return tx;
    }
    var panelDefs = [
      { img: 'assets/field-eduhack-panel.jpg', t: 'EduHack.AI', s: '20.8.2026', a: '#3fb7a8' },
      { img: 'assets/kaye-li-banner.jpg', t: 'Kaye-li', s: 'in development', a: '#f08a6c' },
      { img: 'assets/neve-midbar-cards.jpg', t: 'Neve Midbar', s: 'internal pilot', a: '#d8bf95' },
      { img: 'assets/field-baku-hall.jpg', t: 'Baku 2026', s: 'delegation', a: '#3fb7a8' }
    ];
    var canUseImages = /^https?:$/.test(location.protocol) || (opts.inlineImages === true);
    panelDefs.forEach(function (d, i) {
      var face = labPanels[i]; if (!face) return;
      function useCanvas() {
        face.material.map = canvasPanel(d.t, d.s, d.a); face.material.color.set(0xffffff);
        face.material.emissiveMap = face.material.map; face.material.emissiveIntensity = 0.35; face.material.needsUpdate = true; requestRender();
      }
      var src = (opts.imageSources && opts.imageSources[d.img]) || d.img;
      if (!canUseImages && src.indexOf('data:') !== 0) { useCanvas(); return; }
      new T.TextureLoader().load(src, function (tex) {
        if(disposed){tex.dispose();return;}
        tex.colorSpace = T.SRGBColorSpace;
        face.material.map = tex; face.material.color.set(0xffffff);
        face.material.emissiveMap = tex; face.material.emissiveIntensity = 0.3; face.material.needsUpdate = true;
        requestRender();
      }, undefined, useCanvas);
    });

    /* World-scale UVs (metres) for textured surfaces so stone, timber and plaster keep one texel density. */
    function applyWorldUV(root) {
      var sc = new T.Vector3();
      root.traverse(function (o) {
        if (!o.isMesh || o.isInstancedMesh || !o.material || !o.material.userData || !o.material.userData.worldUV) return;
        var gm = o.geometry, p = gm.attributes.position, n = gm.attributes.normal;
        if (!p || !n || gm.userData.wuv) return;
        o.getWorldScale(sc);
        var uv = new Float32Array(p.count * 2);
        for (var i = 0; i < p.count; i++) {
          var ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
          var x = p.getX(i) * sc.x, y = p.getY(i) * sc.y, z = p.getZ(i) * sc.z;
          if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
          else if (ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
          else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
        }
        gm.setAttribute('uv', new T.BufferAttribute(uv, 2));
        gm.userData.wuv = true;
      });
    }
    applyWorldUV(scene);
    // Bake opaque, fixed components by material; original meshes remain raycast targets.
    function batchStatic(root){
      root.updateMatrixWorld(true);
      const batches=new Map();
      root.traverse(o=>{
        if(!o.isMesh || o.isInstancedMesh || !o.visible || o.material.transparent ||
          !['BoxGeometry','CylinderGeometry'].includes(o.geometry.type) ||
          ![M.sand,M.sandPale,M.ink,M.wood,M.turq,M.turqDeep,M.coral,M.page,M.bark].includes(o.material))return;
        const key=[o.material.uuid,o.castShadow,o.receiveShadow].join(':');
        if(!batches.has(key))batches.set(key,[]);
        batches.get(key).push(o);
      });
      for(const group of batches.values()){
        if(group.length<4)continue;
        const first=group[0];
        const merged=mergeGeos(group.map(o=>{
          o.visible=false;
          return o.geometry.clone().applyMatrix4(o.matrixWorld);
        }));
        root.add(shadow(new T.Mesh(merged,first.material),first.castShadow,first.receiveShadow));
      }
    }
    batchStatic(scene);


    /* =====================================================================
       Interiors. Each of the seven areas has an enterable room built lazily
       on first entry. The exterior is hidden while a room is visible.
       Shell: 10 m x 8 m x 3.4 m. Eye at 1.6 m, opening view faces the
       information screen on the back wall (yaw 0 = looking toward -z).
       ===================================================================== */
    var exteriorObjs = scene.children.slice();
    var roomRoot = new T.Group(); roomRoot.visible = false; scene.add(roomRoot);
    var RW = 10, RD = 8, RH = 3.4;
    var SCR = { w: 3.2, h: 1.92, y: 1.72, z: -RD / 2 + 0.09 };
    var EYE = new T.Vector3(0, 1.6, SCR.z + 3.6);
    var roomData = opts.rooms || {};
    var rooms = {}, RM = null, geoCache = {};
    var room = { id: null, yaw: 0, pitch: 0, saved: null, screenVisible: false };
    var screenEl = null;
    var he = document.documentElement.lang === 'he';

    function roomMats() {
      if (RM) return RM;
      var oak = surface('timber', '#a77a4f', 1.6, 21), plaster = surface('stucco', '#ebe3d3', 3.0, 22),
        flag = surface('paving', '#cdbfa3', 2.4, 23), ash = surface('stone', '#d9cfb9', 2.4, 24);
      RM = {
        floor: pbr(oak, { roughness: 0.55, bump: 0.002 }),
        stoneFloor: pbr(flag, { roughness: 0.8 }),
        wall: pbr(plaster, { roughness: 0.92, bump: 0.003 }),
        stoneWall: pbr(ash, { roughness: 0.9 }),
        ceiling: new T.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.95 }),
        timber: pbr(oak, { color: 0xc9b39a, roughness: 0.6, bump: 0.002 }),
        bronze: M.ink,
        verdigris: M.turq,
        terracotta: M.coral,
        fabric: new T.MeshStandardMaterial({ color: 0x5b6b70, roughness: 0.97 }),
        fabricWarm: new T.MeshStandardMaterial({ color: 0x9b6a52, roughness: 0.97 }),
        rug: new T.MeshStandardMaterial({ color: 0x8c7b67, roughness: 1 }),
        mat: new T.MeshStandardMaterial({ color: 0xf3eee4, roughness: 0.9 }),
        screen: new T.MeshStandardMaterial({ color: 0x1a2128, roughness: 0.3, metalness: 0.1, envMapIntensity: 0.6 }),
        glass: new T.MeshStandardMaterial({ color: 0xcfe2e3, roughness: 0.04, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.8 }),
        lightbar: new T.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xfff0d8, emissiveIntensity: 2.0 }),
        led: new T.MeshStandardMaterial({ color: 0x9cc9c2, emissive: 0x4fb3a6, emissiveIntensity: 1.2 }),
        soil: new T.MeshStandardMaterial({ color: 0x4a3b2e, roughness: 1 })
      };
      // Daylit view through the glazing: a soft painted landscape, not a photo.
      var c = document.createElement('canvas'); c.width = 16; c.height = 256;
      var x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#9ec0dc'); gr.addColorStop(0.55, '#e6ebe6'); gr.addColorStop(0.62, '#8f9f78'); gr.addColorStop(1, '#6d7a59');
      x.fillStyle = gr; x.fillRect(0, 0, 16, 256);
      var vt = new T.CanvasTexture(c); vt.colorSpace = T.SRGBColorSpace; ownedTextures.push(vt);
      RM.view = new T.MeshBasicMaterial({ map: vt, fog: false, toneMapped: false, color: 0xdddddd });
      RM.landscape=RM.view.clone();
      new T.TextureLoader().load(oxford?'/goblinai-v2/assets/ox-campus.webp':'/goblinai-v2/assets/zin-window.webp',tex=>{
        if(disposed){tex.dispose();return;}
        tex.colorSpace=T.SRGBColorSpace;
        RM.landscape.map=tex;RM.landscape.color.set(0xffffff);RM.landscape.needsUpdate=true;
        requestRender();
      });
      return RM;
    }

    function bx(w, h, d, mat, x, y, z, parent, ry) {
      var k = w + ',' + h + ',' + d;
      var gm = geoCache[k] || (geoCache[k] = new T.BoxGeometry(w, h, d));
      var m = new T.Mesh(gm, mat);
      m.position.set(x, y, z); if (ry) m.rotation.y = ry;
      parent.add(m);
      return m;
    }
    function cy(rt, rb, h, mat, x, y, z, parent) {
      var k = 'c' + rt + ',' + rb + ',' + h;
      var gm = geoCache[k] || (geoCache[k] = new T.CylinderGeometry(rt, rb, h, 20));
      var m = new T.Mesh(gm, mat); m.position.set(x, y, z); parent.add(m); return m;
    }

    /* ---- Furniture (human scale, real legs) ---- */
    function table(g, x, z, w, d, ry, mat) {
      var t = new T.Group(); t.position.set(x, 0, z); t.rotation.y = ry || 0; g.add(t);
      bx(w, 0.04, d, mat || RM.timber, 0, 0.74, 0, t);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { bx(0.04, 0.72, 0.04, RM.bronze, s[0] * (w / 2 - 0.08), 0.36, s[1] * (d / 2 - 0.08), t); });
      return t;
    }
    function chair(g, x, z, ry, mat) {
      var c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry || 0; g.add(c);
      bx(0.44, 0.04, 0.42, mat || RM.timber, 0, 0.45, 0, c);
      bx(0.44, 0.36, 0.03, mat || RM.timber, 0, 0.7, 0.2, c);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { bx(0.025, 0.45, 0.025, RM.bronze, s[0] * 0.19, 0.225, s[1] * 0.18, c); });
      bx(0.025, 0.5, 0.025, RM.bronze, -0.19, 0.7, 0.19, c); bx(0.025, 0.5, 0.025, RM.bronze, 0.19, 0.7, 0.19, c);
      return c;
    }
    function bench(g, x, z, ry, len) {
      var b = new T.Group(); b.position.set(x, 0, z); b.rotation.y = ry || 0; g.add(b);
      for (var i = 0; i < 3; i++) bx(len, 0.03, 0.1, RM.timber, 0, 0.45, -0.13 + i * 0.13, b);
      [-1, 1].forEach(function (s) { bx(0.05, 0.44, 0.4, RM.bronze, s * (len / 2 - 0.15), 0.22, 0, b); });
      return b;
    }
    function armchair(g, x, z, ry) {
      var a = new T.Group(); a.position.set(x, 0, z); a.rotation.y = ry || 0; g.add(a);
      bx(0.8, 0.22, 0.75, RM.fabricWarm, 0, 0.32, 0, a);
      bx(0.8, 0.5, 0.16, RM.fabricWarm, 0, 0.62, 0.3, a);
      bx(0.14, 0.24, 0.75, RM.fabricWarm, -0.36, 0.5, 0, a); bx(0.14, 0.24, 0.75, RM.fabricWarm, 0.36, 0.5, 0, a);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { bx(0.04, 0.2, 0.04, RM.timber, s[0] * 0.34, 0.1, s[1] * 0.31, a); });
      return a;
    }
    function shelf(g, x, z, ry, w, h, rows, seed) {
      var s = new T.Group(); s.position.set(x, 0, z); s.rotation.y = ry || 0; g.add(s);
      bx(0.04, h, 0.36, RM.timber, -w / 2, h / 2, 0, s); bx(0.04, h, 0.36, RM.timber, w / 2, h / 2, 0, s);
      bx(w, 0.02, 0.36, RM.timber, 0, h - 0.01, 0, s); bx(w, 0.02, 0.02, RM.timber, 0, h / 2, -0.17, s);
      var books = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.75 }), rows * 40);
      var mtx = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), p = new T.Vector3(), col = new T.Color(), rb = rng(seed), n = 0;
      var palette = [0x7a3b30, 0x2f4a5e, 0x3f5a3c, 0xb08a4a, 0xe4dccb, 0x4b4f55, 0x5f9f94, 0xa2654a];
      for (var r = 0; r < rows; r++) {
        var y0 = 0.08 + r * (h - 0.1) / rows;
        bx(w, 0.025, 0.34, RM.timber, 0, y0 - 0.012, 0, s);
        var xx = -w / 2 + 0.05;
        while (xx < w / 2 - 0.12 && n < rows * 40) {
          var bw = 0.025 + rb() * 0.035, bh = 0.2 + rb() * 0.12;
          if (rb() < 0.06) { xx += 0.12; continue; }
          p.set(xx + bw / 2, y0 + bh / 2, 0.02); q.identity(); sc.set(bw, bh, 0.22);
          books.setMatrixAt(n, mtx.compose(p, q, sc)); books.setColorAt(n, col.setHex(palette[Math.floor(rb() * palette.length)]));
          n++; xx += bw + 0.004;
        }
      }
      books.count = n; s.add(books);
      return s;
    }
    function plant(g, x, z, size) {
      var p = new T.Group(); p.position.set(x, 0, z); g.add(p);
      cy(0.28 * size, 0.22 * size, 0.5 * size, RM.terracotta, 0, 0.25 * size, 0, p);
      cy(0.26 * size, 0.26 * size, 0.02, RM.soil, 0, 0.5 * size, 0, p);
      var c = new T.Mesh(CROWN, M.leaf); c.scale.setScalar(0.45 * size); c.position.y = 0.5 * size + 0.4 * size; p.add(c);
      return p;
    }

    /* ---- Shell: floor, walls with door and glazing, ceiling, info screen ---- */
    function shell(g, spec) {
      var fl = spec.stoneFloor ? RM.stoneFloor : RM.floor, wl = spec.stoneWall ? RM.stoneWall : RM.wall;
      bx(RW, 0.1, RD, fl, 0, -0.05, 0, g);
      // Back wall (screen), left wall (photographs)
      bx(RW, RH, 0.16, wl, 0, RH / 2, -RD / 2, g);
      bx(0.16, RH, RD, wl, -RW / 2, RH / 2, 0, g);
      // Front wall with a timber door (behind the opening view)
      var dw = 1.0, dh = 2.15, dx = -2.2;
      bx((RW / 2 + dx - dw / 2), RH, 0.16, wl, (-RW / 2 + (dx - dw / 2)) / 2, RH / 2, RD / 2, g);
      bx((RW / 2 - dx - dw / 2), RH, 0.16, wl, (RW / 2 + (dx + dw / 2)) / 2, RH / 2, RD / 2, g);
      bx(dw, RH - dh, 0.16, wl, dx, dh + (RH - dh) / 2, RD / 2, g);
      bx(dw - 0.04, dh - 0.02, 0.05, RM.timber, dx, dh / 2, RD / 2 - 0.05, g);
      bx(0.07, dh + 0.07, 0.2, RM.timber, dx - dw / 2, dh / 2, RD / 2, g); bx(0.07, dh + 0.07, 0.2, RM.timber, dx + dw / 2, dh / 2, RD / 2, g);
      bx(dw + 0.14, 0.07, 0.2, RM.timber, dx, dh + 0.035, RD / 2, g);
      bx(0.02, 0.02, 0.14, RM.bronze, dx + dw / 2 - 0.12, 1.02, RD / 2 - 0.1, g);
      // Right wall: sill, header and full-height glazing with mullions
      var sill = spec.lowSill ? 0.1 : 0.75;
      bx(0.2, sill, RD, wl, RW / 2, sill / 2, 0, g);
      bx(0.2, 0.45, RD, wl, RW / 2, RH - 0.225, 0, g);
      var gh = RH - 0.45 - sill;
      var glass = new T.Mesh(new T.PlaneGeometry(RD, gh), RM.glass); glass.position.set(RW / 2, sill + gh / 2, 0); glass.rotation.y = -Math.PI / 2; g.add(glass);
      for (var i = 0; i <= 6; i++) bx(0.06, gh, 0.06, RM.bronze, RW / 2 - 0.02, sill + gh / 2, -RD / 2 + i * RD / 6, g);
      bx(0.06, 0.05, RD, RM.bronze, RW / 2 - 0.02, sill + 0.02, 0, g); bx(0.06, 0.05, RD, RM.bronze, RW / 2 - 0.02, RH - 0.47, 0, g);
      var view = new T.Mesh(new T.PlaneGeometry(18.6,6.2), RM.landscape); view.position.set(RW / 2 + 6, 1.88, 0); view.rotation.y = -Math.PI / 2; g.add(view);
      // An oak rail, slatted wall and a low shelf frame the reading surface.
      const frameZ=-RD/2+.12;
      bx(4.55,.085,.34,RM.timber,0,.57,frameZ+.1,g);
      bx(3.9,.035,.04,RM.led,0,.51,frameZ+.2,g);
      for(const side of [-1,1]){
        for(let strip=0;strip<5;strip++)bx(.055,2.7,.075,RM.timber,side*(1.76+strip*.113),1.67,frameZ,g);
        for(let vol=0;vol<3;vol++){
          bx(.46,.07,.23,[M.turqDeep,M.page,M.coral][vol],side*(1.38+vol*.03),.65+.07*vol,frameZ+.09,g);
        }
      }
      // Skirting
      bx(RW, 0.1, 0.02, RM.timber, 0, 0.05, -RD / 2 + 0.09, g); bx(0.02, 0.1, RD, RM.timber, -RW / 2 + 0.09, 0.05, 0, g);
      // Ceiling
      if (spec.glassRoof) {
        var roof = new T.Mesh(new T.PlaneGeometry(RW, RD), RM.glass); roof.rotation.x = Math.PI / 2; roof.position.y = RH; g.add(roof);
        var sky = new T.Mesh(new T.PlaneGeometry(RW * 3, RD * 3), RM.view); sky.rotation.x = Math.PI / 2; sky.position.y = RH + 5; g.add(sky);
        for (var r = 0; r <= 8; r++) bx(0.07, 0.14, RD, RM.bronze, -RW / 2 + r * RW / 8, RH, 0, g);
      } else {
        bx(RW, 0.12, RD, RM.ceiling, 0, RH + 0.06, 0, g);
        var beams = spec.ribs ? 9 : 5;
        for (var b = 0; b < beams; b++) bx(RW, spec.ribs ? 0.08 : 0.22, spec.ribs ? 0.08 : 0.16, spec.ribs ? RM.verdigris : RM.timber, 0, RH - (spec.ribs ? 0.04 : 0.11), -RD / 2 + (b + 0.5) * RD / beams, g);
      }
      // Information screen: bronze frame, dark matte face, linear light above.
      bx(SCR.w + 0.16, SCR.h + 0.16, 0.05, RM.bronze, 0, SCR.y, SCR.z - 0.02, g);
      bx(SCR.w, SCR.h, 0.02, RM.screen, 0, SCR.y, SCR.z + 0.01, g);
      bx(SCR.w * 0.9, 0.03, 0.06, RM.lightbar, 0, SCR.y + SCR.h / 2 + 0.24, SCR.z + 0.04, g);
      // Room light: warm sky fill + daylight through the glazing + ceiling wash.
      // Lower sky fill so the daylight through the glazing reads as direction, not flat ambient.
      g.add(new T.HemisphereLight(0xeee9df, 0x7d6f5c, 0.5));
      // One static daylight shadow, tightly framed on the room (rendered once per entry).
      var day = new T.DirectionalLight(0xfff0dc, 2.6);
      day.position.set(12, 6.5, 2.5); day.target.position.set(-2, 0, -0.5);
      day.castShadow = true;
      day.shadow.mapSize.set(coarse ? 512 : 1024, coarse ? 512 : 1024);
      var sc = day.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 6; sc.bottom = -6; sc.near = 2; sc.far = 30;
      day.shadow.bias = -0.0004; day.shadow.normalBias = 0.02; day.shadow.radius = 3;
      g.add(day); g.add(day.target);
      var wash = new T.PointLight(0xffe8cc, 4, 9, 2); wash.position.set(0, RH - 0.4, -0.5); g.add(wash);
      if (!coarse) {
        var sp = new T.SpotLight(0xfff1dc, 12, 7, 0.55, 0.6, 2); sp.position.set(0, RH - 0.2, SCR.z + 1.6); sp.target.position.set(0, SCR.y, SCR.z); g.add(sp); g.add(sp.target);
      }
    }

    /* ---- Framed photographs with spatially anchored captions and picture lights ---- */
    var photoStats = { total: 0, loaded: 0, failed: 0 }, photoItems = [];
    function captionTex(text) {
      var c = document.createElement('canvas'); c.width = 1024; c.height = 112;
      var x = c.getContext('2d');
      x.fillStyle = '#f1ebdf'; x.fillRect(0, 0, 1024, 112);
      x.fillStyle = '#2a251f';
      x.font = '500 40px ' + (he ? 'Heebo' : 'Manrope') + ', system-ui, sans-serif';
      x.textBaseline = 'middle';
      if (he) { x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(text, 1000, 58, 976); }
      else { x.textAlign = 'left'; x.fillText(text, 24, 58, 976); }
      var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; ownedTextures.push(t);
      return t;
    }
    // wall: 'left' (x = -RW/2, faces +x), 'front' (z = +RD/2, faces -z), 'back' (faces +z)
    // Exhibits use the site's approved frames: 16:9 for event photographs, 4:5 for the portrait.
    // The original image is drawn *contained* into a canvas of that aspect (mat-coloured margins),
    // so pixels are never stretched and faces are never cropped.
    function photo(g, ph, wall, along, maxW, maxH, lights) {
      var portrait = ph.h > ph.w, a = portrait ? 4 / 5 : 16 / 9, w = maxW, h = w / a;
      if (h > maxH) { h = maxH; w = h * a; }
      photoItems.push({ src: ph.src, room: g.userData.room, frameAspect: portrait ? '4:5' : '16:9', imageAspect: +(ph.w / ph.h).toFixed(3), fit: 'contain' });
      var f = new T.Group(); g.add(f);
      if (wall === 'left') { f.position.set(-RW / 2 + 0.1, 1.65, along); f.rotation.y = Math.PI / 2; }
      else if (wall === 'front') { f.position.set(along, 1.65, RD / 2 - 0.1); f.rotation.y = Math.PI; }
      else { f.position.set(along, 1.65, -RD / 2 + 0.1); }
      bx(w + 0.26, h + 0.26, 0.05, RM.timber, 0, 0, 0, f);                    // frame
      bx(w + 0.16, h + 0.16, 0.012, RM.mat, 0, 0, 0.03, f);                   // mat board
      var mat = new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: coarse ? 0.28 : 0.1 });
      var pic = new T.Mesh(new T.PlaneGeometry(w, h), mat); pic.position.z = 0.04; f.add(pic);
      photoStats.total++;
      new T.ImageLoader().load(ph.src, function (img) {
        if(disposed)return;
        var cw = Math.min(img.naturalWidth,coarse ? 640 : 1200), chh = Math.round(cw / a);
        var c = document.createElement('canvas'); c.width = cw; c.height = chh;
        var x = c.getContext('2d');
        x.fillStyle = '#efe9dd'; x.fillRect(0, 0, cw, chh);
        var s = Math.min(cw / img.naturalWidth, chh / img.naturalHeight);
        var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        x.drawImage(img, (cw - dw) / 2, (chh - dh) / 2, dw, dh);
        var tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; ownedTextures.push(tex);
        mat.map = tex; mat.emissiveMap = tex; mat.color.set(0xffffff); mat.needsUpdate = true;
        photoStats.loaded++; requestRender();
      }, undefined, function () { photoStats.failed++; mat.color.set(0x8a8277); mat.needsUpdate = true; requestRender(); });
      var cw = w + 0.26, chh = cw * 112 / 1024;
      var cap = new T.Mesh(new T.PlaneGeometry(cw, chh), new T.MeshStandardMaterial({ map: captionTex(ph.caption), roughness: 0.8 }));
      cap.position.set(0, -h / 2 - 0.13 - chh / 2 - 0.06, 0.03); f.add(cap);
      bx(Math.min(w * 0.6, 1.0), 0.035, 0.08, RM.bronze, 0, h / 2 + 0.24, 0.12, f);  // picture light
      bx(Math.min(w * 0.55, 0.9), 0.012, 0.03, RM.lightbar, 0, h / 2 + 0.22, 0.15, f);
      if (lights && !coarse) {
        var s = new T.SpotLight(0xfff0dc, 10, 4, 0.6, 0.7, 2);
        s.position.set(0, h / 2 + 0.5, 0.9); s.target.position.set(0, 0, 0); f.add(s); f.add(s.target);
      }
      return f;
    }

    /* ---- Seven interiors ---- */
    var ROOM_SPECS = {
      studio: { build: function (g) {
        bx(3.2, 0.01, 2.2, RM.rug, -0.4, 0.005, 1.6, g);
        // Furniture faces local -z; rotation y = θ turns it to (-sinθ, -cosθ).
        table(g, -2.9, -1.2, 1.7, 0.8, Math.PI / 2); chair(g, -2.3, -1.2, Math.PI / 2);
        shelf(g, 3.4, -RD / 2 + 0.3, 0, 2.2, 2.6, 6, 7);
        armchair(g, 3.0, 1.6, Math.PI * 0.3); armchair(g, 1.2, 2.6, 0);
        table(g, 2.1, 2.0, 0.6, 0.6, 0); plant(g, 4.2, 3.4, 1.2);
      } },
      amphitheatre: { build: function (g) {
        // Stepped timber risers behind the eye point, workshop tables left and right of a clear aisle.
        for (var i = 0; i < 3; i++) {
          bx(RW - 0.4, 0.2 * (i + 1), 0.9, RM.timber, 0, 0.1 * (i + 1), 1.4 + i * 0.9, g);
          bench(g, -2.6, 1.4 + i * 0.9, 0, 3.0).position.y = 0.2 * (i + 1);
          bench(g, 2.6, 1.4 + i * 0.9, 0, 3.0).position.y = 0.2 * (i + 1);
        }
        [-3.1, 3.1].forEach(function (x) {
          table(g, x, -1.6, 1.6, 0.8, 0); chair(g, x - 0.4, -1.0, 0); chair(g, x + 0.4, -1.0, 0); chair(g, x, -2.25, Math.PI);
        });
        var lec = new T.Group(); lec.position.set(-2.0, 0, -3.2); g.add(lec);
        bx(0.6, 1.05, 0.45, RM.timber, 0, 0.52, 0, lec); bx(0.66, 0.04, 0.5, RM.bronze, 0, 1.07, 0, lec).rotation.x = 0.25;
      } },
      bridge: { build: function (g) {
        table(g, 0, 2.0, 3.4, 1.1, 0);
        [-1.2, 0, 1.2].forEach(function (x) { chair(g, x, 1.2, Math.PI); chair(g, x, 2.8, 0); });
        // Network rack: the IT side of the conversation
        var rack = new T.Group(); rack.position.set(3.9, 0, -3.3); g.add(rack);
        bx(0.7, 2.0, 0.8, RM.bronze, 0, 1.0, 0, rack);
        for (var i = 0; i < 8; i++) { bx(0.6, 0.16, 0.02, RM.screen, 0, 0.3 + i * 0.2, 0.41, rack); bx(0.05, 0.02, 0.01, RM.led, 0.22, 0.3 + i * 0.2, 0.425, rack); }
        // Pin board with session cards
        bx(1.8, 1.1, 0.03, RM.mat, -3.4, 1.6, -RD / 2 + 0.1, g);
        for (var k = 0; k < 6; k++) bx(0.36, 0.24, 0.01, k % 2 ? RM.verdigris : RM.terracotta, -3.95 + (k % 3) * 0.55, 1.85 - Math.floor(k / 3) * 0.45, -RD / 2 + 0.12, g);
        plant(g, 4.2, 3.3, 1.1);
      } },
      library: { stoneWall: true, build: function (g) {
        shelf(g, -3.4, -RD / 2 + 0.3, 0, 2.6, 2.9, 7, 31); shelf(g, 3.4, -RD / 2 + 0.3, 0, 2.6, 2.9, 7, 32);
        shelf(g, 1.4, RD / 2 - 0.3, Math.PI, 3.6, 2.9, 7, 33);
        table(g, 2.6, 0.9, 2.2, 1.0, Math.PI / 2);
        chair(g, 2.0, 0.4, -Math.PI / 2); chair(g, 2.0, 1.4, -Math.PI / 2); chair(g, 3.2, 0.4, Math.PI / 2); chair(g, 3.2, 1.4, Math.PI / 2);
        var bk = new T.Group(); bk.position.set(2.6, 0.78, 0.9); g.add(bk);
        var pl = new T.Mesh(new T.BoxGeometry(0.34, 0.012, 0.46), M.page); pl.position.x = -0.17; pl.rotation.z = 0.08; bk.add(pl);
        var pr = pl.clone(); pr.position.x = 0.17; pr.rotation.z = -0.08; bk.add(pr);
      } },
      lab: { build: function (g) {
        [-1.4, 1.6].forEach(function (z) {
          table(g, 3.6, z, 2.2, 0.8, Math.PI / 2, RM.mat);
          var mon = bx(0.7, 0.42, 0.03, RM.screen, 3.85, 1.05, z, g, -Math.PI / 2); mon.rotation.y = -Math.PI / 2;
          bx(0.04, 0.24, 0.04, RM.bronze, 3.88, 0.86, z, g);
          chair(g, 3.0, z, -Math.PI / 2);
        });
        table(g, -1.0, 2.4, 2.0, 0.9, 0, RM.mat);
        var proto = cy(0.2, 0.25, 0.3, RM.verdigris, -1.3, 0.91, 2.4, g);
        bx(0.5, 0.06, 0.35, RM.screen, -0.6, 0.79, 2.3, g);
        plant(g, -4.3, 3.4, 1.1);
        return proto;
      } },
      garden: { stoneFloor: true, glassRoof: true, lowSill: true, build: function (g) {
        // Conservatory: planted beds, benches, eight small steles for the recommendations
        [[-3.2, 2.6], [3.4, -2.6]].forEach(function (b) {
          bx(2.6, 0.4, 1.4, RM.stoneWall, b[0], 0.2, b[1], g); bx(2.4, 0.02, 1.2, RM.soil, b[0], 0.41, b[1], g);
          for (var i = 0; i < 3; i++) { var s = new T.Mesh(CROWN, i % 2 ? M.leafWarm : M.leaf); s.scale.setScalar(0.42); s.position.set(b[0] - 0.8 + i * 0.8, 0.75, b[1]); g.add(s); }
        });
        bench(g, -2.2, 0.6, Math.PI / 2, 1.8); bench(g, 2.6, 1.2, -Math.PI / 2, 1.8);
        for (var k = 0; k < 8; k++) {
          var x = -1.0 + k * 0.7; // clear of the door at x = -2.2
          bx(0.32, 0.9 + (k % 3) * 0.12, 0.16, RM.stoneWall, x, 0.45 + (k % 3) * 0.06, RD / 2 - 0.5, g);
          var lamp = bx(0.1, 0.1, 0.1, k === 0 ? RM.lightbar : M.lamp, x, 0.98 + (k % 3) * 0.12, RD / 2 - 0.5, g);
          lamp.userData.stele = k; steleLamps.push(lamp);
        }
        plant(g, -4.3, 0, 1.2); plant(g, -4.3, -3.3, 1.2);
      } },
      observatory: { ribs: true, build: function (g) {
        // Telescope on a bronze tripod at the glazing, armchairs for a first conversation
        var tel = new T.Group(); tel.position.set(3.6, 0, -1.6); g.add(tel);
        [0, 2.1, 4.2].forEach(function (a) { var l = bx(0.04, 1.3, 0.04, RM.bronze, Math.cos(a) * 0.3, 0.62, Math.sin(a) * 0.3, tel); l.rotation.z = Math.cos(a) * 0.25; l.rotation.x = -Math.sin(a) * 0.25; });
        var tube = cy(0.09, 0.12, 1.5, RM.verdigris, 0, 1.45, 0, tel); tube.rotation.z = -1.0;
        armchair(g, -1.4, 2.2, -Math.PI * 0.2); armchair(g, 0.6, 2.6, Math.PI * 0.2);
        table(g, -0.4, 2.0, 0.6, 0.6, 0);
        table(g, -3.3, -1.0, 1.6, 0.8, Math.PI / 2); chair(g, -2.7, -1.0, Math.PI / 2);
        plant(g, 4.2, 3.4, 1.2);
      } }
    };
    var steleLamps = [];

    function buildRoom(id) {
      if (rooms[id]) return rooms[id];
      roomMats();
      var g = new T.Group(); g.visible = false; g.userData.room = id; roomRoot.add(g);
      var spec = ROOM_SPECS[id];
      shell(g, spec);
      var shellCount = g.children.length;
      spec.build(g);
      var d = roomData[id] || {}, phs = d.photos || [];
      // Photographs: left wall first (yaw +90°), a third on the front wall.
      if (phs[0]) photo(g, phs[0], 'left', -1.75, 2.1, 1.45, true);
      if (phs[1]) photo(g, phs[1], 'left', 1.75, 2.1, 1.45, true);
      if (phs[2]) photo(g, phs[2], 'front', 2.2, 2.0, 1.4, false);
      // Shell (floor, walls, ceiling, glazing) only receives, so walls never black out the room;
      // furniture and frames cast small, physical contact shadows from the window light.
      g.children.forEach(function (c, i) {
        var furn = i >= shellCount;
        c.traverse(function (o) {
          if (!o.isMesh) return;
          var transparent = o.material && o.material.transparent;
          o.castShadow = furn && !transparent && o.material !== RM.view && o.material !== RM.landscape;
          o.receiveShadow = !transparent && o.material !== RM.view && o.material !== RM.landscape;
        });
      });
      applyWorldUV(g);
      var corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(function (c) {
        return new T.Vector3(c[0] * SCR.w / 2, SCR.y + c[1] * SCR.h / 2, SCR.z + 0.025);
      });
      rooms[id] = { group: g, corners: corners };
      return rooms[id];
    }

    function roomFov() {
      var a = (container.clientWidth || 1) / (container.clientHeight || 1);
      // Keep at least ~58° horizontal so the screen and its neighbours fit on narrow phones.
      return clamp(2 * Math.atan(Math.tan(29 * Math.PI / 180) / a) * 180 / Math.PI, 50, 80);
    }
    function applyRoomCamera() {
      camera.clearViewOffset();
      camera.position.copy(EYE);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(room.pitch, room.yaw, 0);
      camera.near = 0.05; camera.far = 80; camera.fov = roomFov();
      camera.updateProjectionMatrix();
    }
    function setExterior(on) {
      exteriorObjs.forEach(function (o) { o.visible = on; });
      roomRoot.visible = !on;
      scene.fog = on ? exteriorFog : null;
      scene.background = on ? exteriorBg : roomBg;
      if (on) renderer.shadowMap.needsUpdate = true;
    }
    var exteriorFog = scene.fog, exteriorBg = scene.background, roomBg = new T.Color(0xe8e2d6);

    function enterRoom(id) {
      if (!ROOM_SPECS[id]) return false;
      if (!room.id) room.saved = { t: cam.target.clone(), theta: cam.theta, phi: cam.phi, r: cam.r };
      tween = null;
      Object.keys(rooms).forEach(function (k) { rooms[k].group.visible = false; });
      var r = buildRoom(id);
      r.group.visible = true;
      room.id = id; room.yaw = 0; room.pitch = 0;
      current = id; updateMarker();
      setExterior(false);
      renderer.shadowMap.needsUpdate = true; // the room's static daylight shadow, once per entry
      applyRoomCamera();
      api.state.mode = 'room'; api.state.room = id; api.state.place = id;
      syncLook();
      requestRender();
      return true;
    }
    function exitRoom() {
      if (!room.id) return false;
      rooms[room.id].group.visible = false;
      room.id = null; room.screenVisible = false;
      if (screenEl) screenEl.style.visibility = 'hidden';
      setExterior(true);
      camera.near = 0.5; camera.far = 600; camera.rotation.order = 'XYZ';
      camera.fov = container.clientWidth < 700 ? 46 : 38; camera.updateProjectionMatrix();
      if (room.saved) setInstant(room.saved); else setInstant(viewFor(current));
      api.state.mode = 'campus'; api.state.room = null;
      requestRender();
      return true;
    }
    function look(dy, dp) {
      if (!room.id) return;
      room.yaw += dy;
      room.pitch = clamp(room.pitch + dp, -0.6, 0.6);
      applyRoomCamera(); syncLook();
      lastInteraction = performance.now();
      requestRender();
    }
    function syncLook() {
      var tau = Math.PI * 2;
      api.state.yaw = +(((room.yaw % tau) + tau) % tau).toFixed(4);
      api.state.pitch = +room.pitch.toFixed(4);
    }

    /* Map the DOM screen element onto the projected screen quad (perspective-correct matrix3d). */
    function adj(m) { return [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]]; }
    function mmul(a, b) { var c = []; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) { var s = 0; for (var k = 0; k < 3; k++) s += a[3 * i + k] * b[3 * k + j]; c[3 * i + j] = s; } return c; }
    function mvec(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; }
    function basis(p) { var m = [p[0], p[2], p[4], p[1], p[3], p[5], 1, 1, 1]; var v = mvec(adj(m), [p[6], p[7], 1]); return mmul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]); }
    var tmpC = new T.Vector3(), camFwd = new T.Vector3();
    function updateScreen() {
      if (!screenEl) return;
      if (!room.id) { screenEl.style.visibility = 'hidden'; room.screenVisible = false; return; }
      var w = container.clientWidth, h = container.clientHeight, pts = [], ok = true;
      camera.getWorldDirection(camFwd);
      // Screen faces +z; hide it when the viewer has turned away (no mirrored or edge-on text).
      if (camFwd.z > -0.25) ok = false;
      var cs = rooms[room.id].corners;
      for (var i = 0; i < 4 && ok; i++) {
        tmpC.copy(cs[i]).applyMatrix4(camera.matrixWorldInverse);
        if (tmpC.z > -0.1) { ok = false; break; }
        tmpC.copy(cs[i]).project(camera);
        pts.push((tmpC.x * 0.5 + 0.5) * w, (-tmpC.y * 0.5 + 0.5) * h);
      }
      room.screenVisible = ok;
      if (!ok) { screenEl.style.visibility = 'hidden'; return; }
      var ew = screenEl.offsetWidth, eh = screenEl.offsetHeight;
      var t = mmul(basis(pts), adj(basis([0, 0, ew, 0, 0, eh, ew, eh])));
      for (var k = 0; k < 9; k++) t[k] /= t[8];
      screenEl.style.transform = 'matrix3d(' + [t[0], t[3], 0, t[6], t[1], t[4], 0, t[7], 0, 0, 1, 0, t[2], t[5], 0, t[8]].map(function (n) { return n.toFixed(6); }).join(',') + ')';
      // Explicit: the stylesheet default for .room-screen is hidden, so '' would stay hidden.
      screenEl.style.visibility = 'visible';
    }

    /* ---------- Camera controller ---------- */
    var cam = { target: new T.Vector3(), theta: 0, phi: 1, r: 60 };
    var tween = null;
    var current = 'overview';
    var lastInteraction = performance.now();
    var userMoved = false;

    function viewFor(id) {
      var v = placeById(id).view;
      const aspect=container.clientWidth/Math.max(container.clientHeight,1);
      const radius=id==='overview'?Math.max(37,48/aspect):Math.max(9.6,10.8/aspect)*(v.r/24);
      const r=radius/Math.tan(camera.fov*Math.PI/360);
      return { t: new T.Vector3(v.t[0], v.t[1], v.t[2]), theta: v.theta, phi: v.phi, r: r };
    }
    function applyCamera() {
      var sp = Math.sin(cam.phi);
      camera.position.set(
        cam.target.x + cam.r * sp * Math.sin(cam.theta),
        cam.target.y + cam.r * Math.cos(cam.phi),
        cam.target.z + cam.r * sp * Math.cos(cam.theta));
      camera.lookAt(cam.target);
      camera.clearViewOffset();
    }
    function setInstant(v) {
      cam.target.copy(v.t); cam.theta = v.theta; cam.phi = v.phi; cam.r = v.r;
      applyCamera();
    }
    setInstant(viewFor('overview'));

    function goTo(id, o) {
      o = o || {};
      if (room.id) { room.saved = null; exitRoom(); }
      var v = viewFor(id);
      current = id;
      userMoved = false;
      updateMarker();
      lastInteraction = performance.now();
      if (reduced || o.instant) {
        tween = null; setInstant(v); requestRender(); return;
      }
      tween = {
        from: { t: cam.target.clone(), theta: cam.theta, phi: cam.phi, r: cam.r },
        to: v, start: performance.now(), dur: o.duration || 850
      };
      // Lift the arc when travelling far so the path reads as flight, not a slide.
      tween.lift = Math.min(18, tween.from.t.distanceTo(v.t) * 0.25);
      wake();
    }

    function updateMarker() {
      if (current === 'overview') { marker.visible = false; return; }
      var p = placeById(current);
      marker.visible = true;
      var r = markerRadius[current] || 10;
      marker.scale.set(r, r, 1);
      marker.position.x = p.c[0]; marker.position.z = p.c[1];
    }

    function orbit(dTheta, dPhi) {
      if (room.id) { look(dTheta, -dPhi); return; }
      tween = null;
      userMoved = true;
      cam.theta += dTheta;
      cam.phi = clamp(cam.phi + dPhi, 0.2, 1.38);
      applyCamera();
      lastInteraction = performance.now();
      requestRender();
    }
    function zoom(factor) {
      if (room.id) return; // fixed eye point inside rooms
      tween = null;
      userMoved = true;
      cam.r = clamp(cam.r * factor, 9, Math.max(150,viewFor("overview").r*1.2));
      applyCamera();
      lastInteraction = performance.now();
      requestRender();
    }

    /* ---------- Pointer input ---------- */
    var pointers = new Map();
    var dragStart = null, moved = 0, pinchDist = 0;
    var raycaster = new T.Raycaster();
    var ndc = new T.Vector2();
    var onPick = null, onStele = null;

    canvas.addEventListener('pointerdown', function (e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY }; moved = 0; }
      if (pointers.size === 2) {
        moved=10; var ps = Array.from(pointers.values());
        pinchDist = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
      var prev = pointers.get(e.pointerId);
      if (!prev) { hover(e); return; }
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      prev.x = e.clientX; prev.y = e.clientY;
      if (pointers.size === 2) {
        moved=10; var ps = Array.from(pointers.values());
        var d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        if (pinchDist > 0) zoom(pinchDist / d);
        pinchDist = d; moved += 10;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4) {
        // Inside a room the drag "grabs" the panorama: unbounded yaw, bounded pitch.
        if (room.id) look(dx * 0.005, dy * 0.004);
        else orbit(-dx * 0.0055, -dy * 0.0042);
      }
    });
    function endPointer(e) {
      var had = pointers.has(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (had && e.type === 'pointerup' && moved <= 6 && dragStart) pick(e);
      if (pointers.size === 0) dragStart = null;
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('lostpointercapture',endPointer);
    canvas.addEventListener('pointerleave', function () { canvas.style.cursor = ''; });
    canvas.addEventListener('wheel', function (e) {
      if (room.id || (!e.ctrlKey && !e.metaKey)) return; // preserve page scroll inside rooms
      e.preventDefault();
      zoom(1 + clamp(e.deltaY, -60, 60) * 0.004);
    }, { passive: false });

    function intersect(e) {
      var rect = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      var hits = raycaster.intersectObjects(pickables, false);
      return hits.length ? hits[0].object : null;
    }
    function pick(e) {
      if (room.id) return;
      var o = intersect(e);
      if (!o) return;
      if (typeof o.userData.stele === 'number' && onStele) onStele(o.userData.stele);
      if (o.userData.place && onPick) onPick(o.userData.place);
    }
    var hoverRaf = 0;
    function hover(e) {
      if (coarse || hoverRaf) return;
      hoverRaf = requestAnimationFrame(function () {
        hoverRaf = 0;
        var o = room.id ? null : intersect(e);
        canvas.style.cursor = o && o.userData.place ? 'pointer' : 'grab';
      });
    }

    /* ---------- Testimonial steles ---------- */
    var activeStele = 0;
    function setActiveStele(i) {
      activeStele = i;
      steles.forEach(function (s, k) {
        var on = k === i;
        s.bulb.material.emissiveIntensity = on ? 5 : 1.4;
        s.halo.material.opacity = on ? 0.9 : 0;
      });
      steleLamps.forEach(function (l, k) { l.material = k === i ? RM.lightbar : M.lamp; });
      requestRender();
    }
    setActiveStele(0);

    /* ---------- Hotspots ---------- */
    var hotspotEls = {};
    var tmpV = new T.Vector3();
    function updateHotspots() {
      var w = container.clientWidth, h = container.clientHeight;
      PLACES.forEach(function (p) {
        var el = hotspotEls[p.id]; if (!el) return;
        if (room.id) { el.style.visibility = 'hidden'; return; } // campus labels only outside

        tmpV.set(p.anchor[0], p.anchor[1], p.anchor[2]).project(camera);
        var vis = tmpV.z < 1 && Math.abs(tmpV.x) < 1.05 && Math.abs(tmpV.y) < 1.05;
        if (!vis) { el.style.visibility = 'hidden'; return; }
        el.style.visibility = '';
        var x = (tmpV.x * 0.5 + 0.5) * w, y = (-tmpV.y * 0.5 + 0.5) * h;
        el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-100%)';
      });
      if (opts.onHotspotsUpdated) opts.onHotspotsUpdated();
    }

    /* ---------- Loop ---------- */
    var running = false, paused = false, visible = true, needsRender = true, rafId = 0;
    var stats = { frames: 0, fps: 0, last: 0 };
    var clock = performance.now();

    function requestRender() { needsRender = true; wake(); }
    var autoOrbit=false;
    function wantsLoop() {
      if (paused || !visible || document.hidden) return false;
      // Rooms are static: render on demand there even when motion is allowed.
      return needsRender || !!tween || pointers.size > 0 || (!reduced && autoOrbit && !room.id);
    }
    function wake() {
      if (running || !wantsLoop()) return;
      running = true;
      stats.last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
    function frame(now) {
      if (!wantsLoop()) { running = false; return; }
      var elapsed = (now - stats.last) / 1000;
      var dt = Math.min(0.05, elapsed);
      stats.last = now;
      if (elapsed > 0) stats.fps = stats.fps ? stats.fps * 0.92 + (1 / elapsed) * 0.08 : 1 / elapsed;
      var t = (now - clock) / 1000;

      if (room.id) {
        /* fixed eye point; nothing to integrate */
      } else if (tween) {
        var k = clamp((now - tween.start) / tween.dur, 0, 1);
        var e = easeInOutCubic(k);
        cam.target.lerpVectors(tween.from.t, tween.to.t, e);
        cam.theta = lerpAngle(tween.from.theta, tween.to.theta, e);
        cam.phi = tween.from.phi + (tween.to.phi - tween.from.phi) * e;
        cam.r = tween.from.r + (tween.to.r - tween.from.r) * e + Math.sin(Math.PI * e) * tween.lift;
        applyCamera();
        if (k >= 1) { tween = null; if (opts.onArrive) opts.onArrive(current); }
      } else if (!reduced && autoOrbit && current === 'overview' && pointers.size === 0 && now - lastInteraction > 3500) {
        cam.theta += dt * 0.025;
        applyCamera();
      }

      if (!reduced && autoOrbit) {
        for (var i = 0; i < animated.length; i++) animated[i](t);
        if (beacon) beacon.material.emissiveIntensity = 2.2 + Math.sin(t * 2.0) * 1.2;
        marker.material.opacity = 0.35 + Math.sin(t * 1.6) * 0.18;
      }

      var t0 = performance.now();
      renderer.render(scene, camera);
      stats.cpuMs = stats.cpuMs ? stats.cpuMs * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0;
      updateHotspots();
      updateScreen();
      stats.frames++;
      needsRender = false;
      api.state.frames = stats.frames;
      api.state.fps = reduced ? null : Math.round(stats.fps);
      rafId = requestAnimationFrame(frame);
    }

    function resize() {
      var w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(dprCap,window.devicePixelRatio||1,Math.sqrt(3200000/(w*h))));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      if (room.id) { room.saved=null; applyRoomCamera(); requestRender(); return; }
      camera.fov = w < 700 ? 46 : 38;
      camera.updateProjectionMatrix();
      if (tween) tween.to=viewFor(current);
      if (!tween) {
        if (!userMoved) setInstant(viewFor(current));
        else applyCamera();
      }
      requestRender();
    }
    var ro = new ResizeObserver(resize);
    ro.observe(container);

    var io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) requestRender();
    }, { threshold: 0.01 });
    io.observe(container);
    function onVis() { if (!document.hidden) requestRender(); }
    document.addEventListener('visibilitychange', onVis);

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      paused = true;
      api.state.contextLost = true;
      if (opts.onFail) opts.onFail('context-lost');
    });

    resize();

    var api = {
      places: PLACES.map(function (p) { return p.id; }),
      state: {
        renderer: 'WebGLRenderer',
        three: T.REVISION,
        ready: true,
        place: 'overview',
        frames: 0,
        fps: 0,
        dpr: renderer.getPixelRatio(),
        shadows: renderer.shadowMap.enabled,
        reducedMotion: reduced,
        contextLost: false,
        mode: 'campus',
        room: null,
        yaw: 0,
        pitch: 0,
        build: oxford?'oxford-1':'zin-2'
      },
      rooms: Object.keys(ROOM_SPECS),
      enterRoom: function (id) { return enterRoom(id); },
      exitRoom: function () { return exitRoom(); },
      look: function (dy, dp) { look(dy, dp); },
      resetRoomView: function () { if (!room.id) return; room.yaw = 0; room.pitch = 0; applyRoomCamera(); syncLook(); requestRender(); },
      attachScreen: function (el) { screenEl = el; requestRender(); },
      refreshScreen: function () { requestRender(); },
      dispose: dispose,
      goTo: function (id, o) { if (!placeGroups[id]) return; api.state.place = id; goTo(id, o); },
      orbit: function (a, b) { orbit(a, b); },
      zoom: function (f) { zoom(f); },
      reset: function () { api.state.place = 'overview'; goTo('overview'); },
      refreshView: function () { if (room.id) applyRoomCamera(); else applyCamera(); requestRender(); },
      lookTo: function (yaw, pitch) { if (!room.id) return; room.yaw = yaw; room.pitch = clamp(pitch || 0, -0.6, 0.6); applyRoomCamera(); syncLook(); requestRender(); },
      setActiveStele: setActiveStele,
      onPick: function (cb) { onPick = cb; },
      onStele: function (cb) { onStele = cb; },
      attachHotspots: function (map) { hotspotEls = map; requestRender(); },
      spin: function(on){autoOrbit=on;lastInteraction=0;requestRender();},
      setPaused: function (p) { paused = !!p; if (paused) api.state.fps = null; if (!paused) { resize(); requestRender(); } },
      setReducedMotion: function (r) {
        reduced = !!r; api.state.reducedMotion = reduced;
        if (reduced) api.state.fps = null;
        stats.fps = 0;
        if (reduced && tween) { setInstant(tween.to); tween = null; }
        requestRender();
      },
      canvas: canvas,
      debug: function () {
        return {
          camera: { target: cam.target.toArray().map(function (n) { return +n.toFixed(2); }), theta: +cam.theta.toFixed(3), phi: +cam.phi.toFixed(3), r: +cam.r.toFixed(2) },
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          activeStele: activeStele,
          tweening: !!tween,
          running: running,
          mode: api.state.mode,
          room: room.id ? {
            id: room.id, yaw: +room.yaw.toFixed(4), yawNormalized: api.state.yaw, pitch: api.state.pitch,
            eye: camera.position.toArray().map(function (n) { return +n.toFixed(2); }),
            fov: +camera.fov.toFixed(1), screenVisible: room.screenVisible
          } : null,
          photos: { total: photoStats.total, loaded: photoStats.loaded, failed: photoStats.failed, items: photoItems.slice() },
          memory: { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures },
          programs: renderer.info.programs ? renderer.info.programs.length : null,
          // Rolling estimates from rAF intervals and CPU-side render submission; not a benchmark.
          fpsEstimate: api.state.fps, cpuSubmitMs: stats.cpuMs ? +stats.cpuMs.toFixed(2) : null,
          shadowMap: sun.shadow.mapSize.x
        };
      }
    };
    var disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true; paused = true;
      cancelAnimationFrame(rafId);cancelAnimationFrame(hoverRaf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      var geos = new Set(), mats = new Set();
      scene.traverse(function (o) {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { mats.add(m); });
      });
      Object.keys(geoCache).forEach(function (k) { geos.add(geoCache[k]); });
      if (RM) Object.keys(RM).forEach(function (k) { mats.add(RM[k]); });
      mats.forEach(function (m) {
        ['map', 'emissiveMap', 'roughnessMap', 'bumpMap'].forEach(function (k) { if (m[k]) m[k].dispose(); });
        m.dispose();
      });
      geos.forEach(function (g) { g.dispose(); });
      ownedTextures.forEach(function (t) { t.dispose(); });
      if (envRT) envRT.dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
    return api;
  }

  window.GoblinWorld = { init: init, PLACES: PLACES };
})();
