import * as T from 'three';
import { Jumper } from './jumper';
import { texture, Venue } from './venue';
import { track, clamp, smooth, mix, weathers, type Conditions, type Frame } from './physics';
import panorama from './tatry.webp';

const moods = [
  {
    sky: 0xd9e6ff,
    ground: 0xafa0c8,
    key: 0xffe6d5,
    sun: 1.79,
    ambient: 1.59,
    haze: 0x7593c3,
    density: 0.0039,
    tint: 0xffffff,
  },
  {
    sky: 0xe6f4ff,
    ground: 0xa7bbe0,
    key: 0xfff3d9,
    sun: 2.13,
    ambient: 1.62,
    haze: 0xa8cde5,
    density: 0.0026,
    tint: 0xffffff,
  },
  {
    sky: 0xdce9fb,
    ground: 0x71819b,
    key: 0xeaf0ff,
    sun: 1.42,
    ambient: 2.35,
    haze: 0xa8b9cf,
    density: 0.013,
    tint: 0xc2cbdd,
  },
  {
    sky: 0xa9c9ff,
    ground: 0x586299,
    key: 0xd5e7ff,
    sun: 2.36,
    ambient: 1.09,
    haze: 0x142853,
    density: 0.005,
    tint: 0x50498a,
  },
];
function sky() {
  const map = new T.TextureLoader().load(panorama);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.MirroredRepeatWrapping;
  const geometry = new T.BufferGeometry(),
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2 - Math.PI / 2;
    for (const j of [0, 1]) {
      pos.push(Math.cos(a) * 480, (j - 0.655) * 475, Math.sin(a) * 480);
      uv.push(i / 72, j);
    }
    const n = i * 2;
    if (i < 144) idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  const material = new T.ShaderMaterial({
    uniforms: {
      tex: { value: map },
      tint: { value: new T.Color() },
      shade: { value: 0 },
      mist: { value: new T.Color() },
    },
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;
      uniform sampler2D tex; uniform vec3 tint; uniform float shade; uniform vec3 mist;
      void main(){
        vec3 col=texture2D(tex,v).rgb*tint;
        if(shade==1.){
          float l=dot(col,vec3(.30,.5,.20));
          col=mix(col*vec3(1.7,2.4,1.9),vec3(l*.78+.12,l+.25,l+.48),smoothstep(.42,.64,v.y));
        }
        if(shade==2.)col=mix(col,mist,.88);
        if(shade==3.)col*=vec3(.42,.59,.78);
        gl_FragColor=vec4(mix(mist,col,smoothstep(.0,.24,v.y)),1.);
        #include <colorspace_fragment>
      }`,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = -5;
  return mesh;
}

const V = T.Vector3;
const wrap = (n: number, d: number) => n - d * Math.floor(n / d + 0.5);
function flakes(size: number) {
  const sphere = texture(32, 32, (g) => {
    const v = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    v.addColorStop(0, 'white');
    v.addColorStop(0.4, '#ffffffdd');
    v.addColorStop(1, '#ffffff00');
    g.fillStyle = v;
    g.fillRect(0, 0, 32, 32);
  });
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.BufferAttribute(new Float32Array(size * 3), 3));
  const m = new T.PointsMaterial({
    map: sphere,
    size: 0.058,
    depthWrite: false,
    transparent: true,
    opacity: 0.88,
  });
  const obj = new T.Points(geom, m);
  obj.frustumCulled = false;
  return obj;
}
export class World {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(54, 1, 0.04, 720);
  private renderer: T.WebGLRenderer;
  private stadium = new Venue(this.scene);
  private athlete = new Jumper();
  private dome = sky();
  private sun = new T.DirectionalLight();
  private fill = new T.HemisphereLight();
  private rim = new T.DirectionalLight(0xcfe8ff, 1.3);
  private snow = flakes(4200);
  private spray = flakes(176);
  private specks = Float32Array.from({ length: 4200 * 3 }, () => Math.random());
  private grooves = [-1, 1].map((side) => {
    const geom = new T.BufferGeometry(),
      indices: number[] = [];
    geom.setAttribute('position', new T.BufferAttribute(new Float32Array(2 * 41 * 3), 3));
    for (let i = 0; i < 80; i += 2) indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    geom.setIndex(indices);
    const mesh = new T.Mesh(
      geom,
      new T.MeshBasicMaterial({ color: 0x5277a8, transparent: true, opacity: 0.37, side: T.DoubleSide }),
    );
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { mesh, side };
  });
  private weather = 0;
  private snowCount = 0;
  private shadow = new T.Mesh(
    new T.PlaneGeometry(3.55, 1.4),
    new T.MeshBasicMaterial({
      map: texture(128, 128, (g) => {
        const v = g.createRadialGradient(64, 64, 5, 64, 64, 64);
        v.addColorStop(0, '#0c193cba');
        v.addColorStop(1, '#0c193c00');
        g.fillStyle = v;
        g.fillRect(0, 0, 128, 128);
      }),
      depthWrite: false,
      transparent: true,
    }),
  );
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.sun.castShadow = true;
    const c = this.sun.shadow.camera;
    c.left = -6;
    c.right = 6;
    c.top = 6;
    c.bottom = -6;
    c.near = 0.1;
    c.far = 45;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.00032;
    this.sun.shadow.normalBias = 0.018;
    this.rim.position.set(6, 3, -4);
    this.scene.add(
      this.athlete.root,
      this.sun,
      this.sun.target,
      this.rim,
      this.fill,
      this.dome,
      this.snow,
      this.spray,
      this.shadow,
    );
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65, Math.sqrt(2350000 / (w * h))));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }
  setup(opts: Conditions) {
    this.weather = opts.weather;
    const mood = moods[this.weather]!;
    this.stadium.configure(opts.gate, this.weather);
    this.sun.color.set(mood.key);
    this.sun.intensity = mood.sun;
    this.fill.color.set(mood.sky);
    this.fill.groundColor.set(mood.ground);
    this.fill.intensity = mood.ambient;
    this.scene.background = new T.Color(mood.haze);
    this.scene.fog = new T.FogExp2(mood.haze, mood.density);
    const u = this.dome.material.uniforms;
    u.mist!.value.set(mood.haze);
    u.tint!.value.set(mood.tint);
    u.shade!.value = this.weather;
    this.snowCount = Math.round(4200 * weathers[this.weather]!.snow);
    this.snow.geometry.setDrawRange(0, this.snowCount);
    this.snow.material.size = this.weather === 2 ? 0.104 : 0.088;
  }
  private tracks(f: Frame) {
    for (const { mesh, side } of this.grooves) {
      mesh.visible = f.roll > 0.01 && f.height === 0 && f.s > 0;
      if (!mesh.visible) continue;
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i <= 40; i++) {
        const fraction = i / 40;
        const p = track(mix(Math.max(f.contact, f.s - 18), f.s, fraction));
        const z = mix(f.contactZ, f.z, Math.min(1, (p.s - f.contact) / 10)) + side * 0.183;
        pos.setXYZ(2 * i, p.x, p.y + 0.015, z - 0.063);
        pos.setXYZ(2 * i + 1, p.x, p.y + 0.015, z + 0.063);
      }
      pos.needsUpdate = true;
    }
  }
  private particles(f: Frame) {
    const t = f.time,
      attr = this.snow.geometry.getAttribute('position'),
      r = this.specks;
    this.snow.position.copy(this.camera.position);
    for (let i = 0; i < this.snowCount; i++) {
      const n = i * 3;
      attr.setXYZ(
        i,
        wrap(r[n]! * 40 - f.x - t * 1.05 - f.head * 0.8, 40),
        wrap(r[n + 1]! * 22 - f.y - t * (1.9 + r[n]!) + 0.32 * Math.sin(i + t), 22),
        wrap(r[n + 2]! * 33 - f.z + f.side * 0.73 + t * 0.45, 33),
      );
    }
    attr.needsUpdate = true;
    const trail = this.spray.geometry.getAttribute('position');
    const spraying = f.roll > 0;
    this.spray.visible = f.speed > 3 && f.height === 0;
    if (this.spray.visible) {
      this.spray.position.set(f.x, f.y, f.z);
      this.spray.rotation.z = f.angle;
      const shower = spraying ? 0.26 + 0.75 * Math.max(0, 1 - f.roll * 1.26) : 0.049;
      this.spray.material.size = spraying ? 0.073 : 0.035;
      for (let i = 0; i < trail.count; i++) {
        const a = (r[i]! + t * 2.83) % 1;
        trail.setXYZ(
          i,
          -a * 4 - 0.44,
          Math.sin(Math.PI * a) * r[i + 250]! * shower + 0.024,
          (i % 2 ? 1 : -1) * (0.155 + shower * a * r[i + 490]! * 2),
        );
      }
      trail.needsUpdate = true;
    }
  }
  render(f: Frame, view: number) {
    this.athlete.pose(f);
    this.stadium.update(f);
    this.sun.target.position.set(f.x, f.y, f.z);
    this.sun.position.set(f.x - 8, f.y + 17, f.z + 8);
    const onGround = track(f.s);
    this.shadow.position.set(f.x, onGround.y + 0.043, f.z);
    this.shadow.rotation.set(-Math.PI / 2, 0, onGround.angle, 'ZXY');
    this.shadow.material.opacity = 0.6 / (1 + 0.38 * f.height);
    this.shadow.scale.setScalar(1 + f.height * 0.21);
    const cam = this.camera,
      portrait = clamp((1.28 - cam.aspect) * 0.93);
    const fly = smooth(f.flight / 1.76) * (1 - smooth(f.roll / 2.57));
    const off = smooth(f.flight / 0.8),
      end = smooth(f.roll / 2);
    const speed = clamp(f.speed / 26),
      atGate = 1 - smooth((f.time - 1) / 2.4);
    const pitch = mix(f.flight > 0 ? -0.192 : f.angle, -0.385, off) * (1 - end) + f.angle * end;
    const shake =
      (Math.sin(f.time * 72) * 0.006 + Math.sin(f.time * 113) * 0.004) * speed * (1 - fly) +
      (f.roll > 0 ? Math.sin(f.roll * 24) * Math.exp(-f.roll * 7) * 0.2 : 0);
    const crash = smooth(f.stumble / 0.56);
    const target = new V(f.x, f.y, f.z);
    const axis = new V(0, 0, 1);
    const local = (x: number, y: number, z: number) => new V(x, y, z).applyAxisAngle(axis, pitch).add(target);
    let eye = local(
      -3.38 - 0.63 * atGate - 0.79 * portrait - 0.56 * fly,
      1.33 + 0.46 * atGate + shake + 0.17 * fly + 0.56 * end,
      (0.88 + 2.67 * fly) * (1 - 0.73 * portrait),
    );
    let aim = local(1.05 + 0.6 * speed, 0.83 - 0.39 * fly + 0.25 * end + 0.13 * atGate, 0.04);
    cam.fov = 56 + speed * 5 + portrait * 7 - 10 * fly;
    if (view === 1) {
      eye = local(1.27 - 2.95 * off, 2.38 + shake + 0.47 * fly, 4.35 + 2.35 * portrait + 4.41 * fly);
      aim = local(0.78, 0.45, 0.04);
      cam.fov = 41 - fly * 7 + portrait * 10;
    }
    if (crash > 0) {
      eye.lerp(
        local(
          view === 1 ? -0.82 : -2.96,
          (view === 1 ? 3.2 : 2.25) + shake,
          view === 1 ? 3.95 + portrait : 2.14 - 0.52 * portrait,
        ),
        crash,
      );
      aim.lerp(local(-0.5, 0.51, 0), crash);
    }
    if (view === 2) {
      eye = local(0.42 + fly * 0.39, 0.95 + shake + 0.55 * atGate + 0.52 * end, 0);
      aim = local(9, -0.35 + fly * 0.12, 0);
      if (crash > 0) eye.lerp(local(-0.81, 0.46 + shake, 0.25), smooth(f.roll / 0.42));
      cam.fov = 79 + speed * 6;
    }
    this.athlete.firstPerson(view === 2);
    cam.position.copy(eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(aim);
    cam.rotateZ(f.side * 0.014 * fly + crash * (view === 2 ? 0.71 : 0.055) * smooth(f.roll / 0.35));
    cam.updateProjectionMatrix();
    this.dome.position.copy(eye);
    this.tracks(f);
    this.particles(f);
    this.renderer.render(this.scene, cam);
  }
}
