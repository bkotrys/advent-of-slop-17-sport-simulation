import * as T from 'three';
import { track, clamp, smooth, mix, gate, type Point, type Frame } from './physics';

export function texture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function randomSource(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const rand = randomSource(17321);
const metal = 0x203450;
const frost = 0xdceafb;
const navy = 0x122547;
const red = 0xee1034;
const width = (s: number) => 6.1 + clamp(s / 162) * 14.4;
function pine() {
  return texture(384, 1024, (g) => {
    g.fillStyle = '#192330';
    g.fillRect(186, 285, 12, 739);
    for (let i = 0; i < 150; i++) {
      const side = i % 2 ? 1 : -1;
      const t = 1 - i / 154,
        y = 19 + t * 891;
      const reach = (0.54 + rand() * 0.46) * (16 + 163 * t ** 0.73);
      const fall = 14 + rand() * 48 + reach * 0.25;
      const branch = (color: string, offset: number, depth: number) => {
        g.beginPath();
        g.moveTo(192, y + offset);
        for (let j = 1; j <= 20; j++) {
          const a = j / 20;
          const by = y + offset + fall * (a * 1.35 - a * a * 0.38);
          g.lineTo(192 + side * a * reach, by - (rand() - 0.28) * depth);
        }
        for (let j = 20; j >= 0; j--) {
          const a = j / 20;
          g.lineTo(
            192 + side * a * reach,
            y + offset + fall * (a * 1.35 - a * a * 0.38) + (rand() + 0.39) * depth * (1 - a * 0.57),
          );
        }
        g.fillStyle = color;
        g.fill();
      };
      branch('#101f31', 6, 35);
      branch('#233e52', 0, 22);
      branch(rand() > 0.36 ? '#60809d' : '#395271', -4, 17);
      if (rand() > 0.29) branch(rand() > 0.35 ? '#bad0de' : '#f1f8fe', -9, 10);
    }
  });
}
function powder() {
  return texture(768, 768, (g) => {
    g.fillStyle = '#f0f5ff';
    g.fillRect(0, 0, 768, 768);
    for (let i = 0; i < 72000; i++) {
      const shade = rand();
      g.fillStyle = shade > 0.4 ? 'rgba(255,255,255,.62)' : 'rgba(98,136,188,.18)';
      g.fillRect(rand() * 768, rand() * 768, rand() * 3, 1 + rand() * 2);
    }
    for (let i = 0; i < 340; i++) {
      g.fillStyle = 'rgba(75,109,158,' + rand() * 0.12 + ')';
      g.fillRect(rand() * 768, rand() * 768, rand() * 104, rand() * 1.8);
    }
    for (let i = 0; i < 768; i += 5) {
      g.fillStyle = 'rgba(67,94,137,.09)';
      g.fillRect(0, i, 768, 1);
    }
  });
}
type Batch = { geometry: T.BufferGeometry; material: T.Material; matrices: T.Matrix4[]; colors: T.Color[] };
function batch(geometry: T.BufferGeometry, material: T.Material): Batch {
  return { geometry, material, matrices: [], colors: [] };
}
function add(
  b: Batch,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt = 0,
  yaw = 0,
  roll = 0,
) {
  const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(roll, yaw, tilt, 'ZYX'));
  m.scale(new T.Vector3(w, h, d));
  m.setPosition(x, y, z);
  b.matrices.push(m);
  b.colors.push(new T.Color(color));
}
const basic = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });
export class Venue {
  scene: T.Scene;
  boxes = batch(new T.BoxGeometry(), new T.MeshLambertMaterial());
  glow = batch(new T.BoxGeometry(), basic(0xffffff));
  trees = batch(
    new T.PlaneGeometry(),
    new T.MeshLambertMaterial({ map: pine(), alphaTest: 0.49, side: T.DoubleSide }),
  );
  fans = batch(new T.CylinderGeometry(0.42, 0.54, 1, 6), new T.MeshLambertMaterial());
  lights: T.Sprite[] = [];
  flags: T.Mesh[] = [];
  seat = new T.Group();
  private lamps = new T.SpriteMaterial({
    map: texture(128, 128, (g) => {
      const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      v.addColorStop(0, '#ffffff');
      v.addColorStop(0.21, '#c2e9ffb3');
      v.addColorStop(0.55, '#99c9ff35');
      v.addColorStop(1, '#80aaff00');
      g.fillStyle = v;
      g.fillRect(0, 0, 128, 128);
    }),
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  private snow: T.MeshLambertMaterial;
  constructor(scene: T.Scene) {
    this.scene = scene;
    const map = powder();
    map.wrapS = map.wrapT = T.RepeatWrapping;
    this.snow = new T.MeshLambertMaterial({ map, side: T.DoubleSide, color: 0xe4efff });
    this.hill();
    this.inrun();
    this.surroundings();
    for (const b of [this.boxes, this.fans, this.trees, this.glow]) {
      const inst = new T.InstancedMesh(b.geometry, b.material, b.matrices.length);
      b.matrices.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        inst.setColorAt(i, b.colors[i]!);
      });
      scene.add(inst);
      b.matrices.length = 0;
      b.colors.length = 0;
    }
  }
  private ribbon(
    start: number,
    end: number,
    path: (s: number, side: number) => number[],
    mat: T.Material,
    step = 2,
  ) {
    const geometry = new T.BufferGeometry(),
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const count = Math.ceil((end - start) / step);
    for (let i = 0; i <= count; i++) {
      for (let j = 0; j <= 1; j++) {
        const point = path(mix(start, end, i / count), j);
        pos.push(point[0]!, point[1]!, point[2]!);
        uv.push(point[3]!, point[4]!);
      }
      const n = 2 * i;
      if (i < count) idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (mat.vertexColors) {
      const colors: number[] = [];
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i]!,
          z = pos[i + 2]!;
        const color = new T.Color(0x86a2c6).multiplyScalar(
          0.96 + 0.15 * Math.sin(0.28 * x + 0.13 * z) + 0.12 * Math.cos(0.17 * x - 0.24 * z),
        );
        colors.push(color.r, color.g, color.b);
      }
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    }
    geometry.setIndex(idx);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }
  private along(
    p: Point,
    col: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    b = this.boxes,
  ) {
    add(b, col, p.x - y * Math.sin(p.angle), p.y + y * Math.cos(p.angle), z, w, h, d, p.angle);
  }
  private hill() {
    const blue = 0x1772cb;
    this.ribbon(
      0,
      374,
      (s, j) => {
        const p = track(s),
          z = width(s) * (j * 2 - 1);
        return [p.x, p.y, z, s / 7, z / 7];
      },
      this.snow,
      1,
    );
    const brand = texture(1024, 128, (g) => {
      g.fillStyle = '#173161';
      g.fillRect(0, 0, 1024, 128);
      g.fillStyle = '#e8143f';
      g.fillRect(0, 0, 430, 128);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = 'italic 900 68px Arial';
      g.fillText('POLSKA', 215, 88);
      g.fillText('ZAKOPANE', 729, 88);
    });
    brand.wrapS = T.RepeatWrapping;
    const advert = new T.MeshBasicMaterial({ map: brand, side: T.DoubleSide });
    const marks = texture(512, 512, (g) => {
      g.font = '900 114px Arial';
      g.fillStyle = '#142d53';
      g.textAlign = 'center';
      for (let i = 0; i < 4; i++) g.fillText(String(110 + i * 10), 256, i * 128 + 106);
    });
    const ink = new T.MeshBasicMaterial({
      map: marks,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    });
    for (const side of [-1, 1]) {
      this.ribbon(
        0,
        280,
        (s, j) => {
          const p = track(s);
          return [p.x, p.y + 1.15 * j, side * width(s), (-side * s) / 9, j];
        },
        advert,
      );
      for (let i = 0; i < 4; i++) {
        const m = 110 + 10 * i;
        this.ribbon(
          m - 1.6,
          m + 1.6,
          (s, j) => {
            const p = track(s);
            return [
              p.x,
              p.y + 0.043,
              (width(m) - 3.7) * side + (j - 0.5) * 8,
              j,
              0.75 - 0.25 * i + (s - m + 1.6) / 12.8,
            ];
          },
          ink,
          0.4,
        );
      }
      for (let s = 1; s < 274; s += 2) {
        const p = track(s);
        this.along(p, metal, 0.45, side * (width(s) + 0.43), 2.16, 1.26, 0.34);
        this.along(p, frost, 1.18, side * (width(s) + 0.26), 2.22, 0.12, 0.58);
      }
      for (const [a, b, col] of [
        [85, 125, blue],
        [125, 140, red],
        [140, 163, 0x04a88c],
      ] as const) {
        this.ribbon(
          a,
          b,
          (s, j) => {
            const p = track(s);
            return [p.x, p.y + 0.035, side * (width(s) - 1 - j * 0.26), 0, 0];
          },
          basic(col),
        );
      }
      for (let s = 50; s <= 165; s++) {
        const p = track(s);
        this.along(p, navy, 0.023, side * (width(s) - 1.9), 0.09, 0.025, s % 5 === 0 ? 1.32 : 0.55);
        if (s % 5 === 0) {
          for (let offset = 0; offset < width(s) - 2; offset += 1.3) {
            this.along(p, 0x154039, 0.022, side * offset, 0.075, 0.039, 0.41);
          }
        }
      }
    }
    for (const s of [90, 100, 110, 120, 125, 130, 135, 140, 145, 150, 185]) {
      const col = s === 125 ? red : s === 140 ? 0x00a269 : s === 185 ? red : blue;
      this.along(track(s), col, 0.025, 0, s === 125 || s === 140 ? 0.46 : 0.159, 0.028, width(s) * 2);
    }
  }
  private inrun() {
    const ice = new T.MeshPhongMaterial({
      color: 0x7094bf,
      specular: 0xd9eeff,
      shininess: 47,
      side: T.DoubleSide,
    });
    const a = -98.7,
      b = -0.0001;
    this.ribbon(
      a,
      b,
      (s, j) => {
        const p = track(s);
        return [p.x, p.y - 0.014, j * 3.1 - 1.55, s / 5, j * 0.66];
      },
      this.snow,
      0.5,
    );
    for (const side of [-1, 1]) {
      this.ribbon(
        a,
        b,
        (s, j) => {
          const p = track(s);
          return [p.x, p.y + 0.001, side * 0.155 + (j - 0.5) * 0.148, 0, 0];
        },
        ice,
        0.5,
      );
      for (let s = -98.5; s < 0; s += 0.5) {
        const p = track(s + 0.25);
        this.along(p, 0xe1f8ff, 0.008, side * 0.093, 0.51, 0.015, 0.014);
        this.along(p, 0x274876, 0.012, side * 0.231, 0.51, 0.023, 0.019);
        this.along(p, 0x7d95ae, 0.079, side * 1.42, 0.51, 0.19, 0.16);
        this.along(p, s > -5 ? 0xff2950 : 0x174782, 0.095, side * 0.785, 0.51, 0.2, 0.11);
        this.along(p, s > -5 ? 0xff2241 : 0xefffff, 0.2, side * 0.785, 0.51, 0.028, 0.13, this.glow);
        this.along(p, metal, 0.8, side * 1.418, 0.52, 0.057, 0.063);
        this.along(p, s < -6 ? 0x4777ac : 0xe30937, 0.46, side * 1.42, 0.51, 0.47, 0.063);
        if (s % 2 === 0) {
          this.along(p, navy, 0.45, side * 1.42, 0.085, 0.84, 0.12);
          this.along(p, s > -10 ? red : frost, 0.51, side * 1.35, 0.043, 0.19, 0.014, this.glow);
        }
        if (s % 5 === 0) this.along(p, s > -10 ? red : metal, 0.012, side * 0.54, 0.117, 0.013, 0.32);
        if (side === -1) {
          this.along(p, 0x7388a8, -0.25, 0, 0.52, 0.45, 3.04);
          if (s < -52) add(this.boxes, 0xb7c9db, p.x, p.y - 0.05, -2, 0.42, 0.3, 0.99);
        }
      }
      for (let s = -96; s < 0; s += 6) {
        const p = track(s);
        const base = baseHeight(s);
        add(this.boxes, metal, p.x, (base + p.y) * 0.5 - 0.16, side * 1.18, 0.38, p.y - base - 0.32, 0.36);
        if (s < -16) {
          add(this.boxes, metal, p.x + 2.6, p.y - 4, side * 1.16, 7.3, 0.19, 0.17, -0.76);
          add(this.boxes, metal, p.x, p.y - 6, 0, 0.23, 0.26, 2.7);
        }
        // Keep the side used by the tracking camera clear of poles.
        if (side < 0 && s % 18 === 0 && s > -86) this.flag(p.x, p.y, side * 1.55, 3.3);
      }
    }
    this.along(track(-0.13), 0xfc2250, -0.013, 0, 0.255, 0.023, 2.88);
    const bench = new T.Mesh(
      new T.BoxGeometry(0.19, 0.084, 2.74),
      new T.MeshStandardMaterial({ color: red }),
    );
    this.seat.add(bench);
    bench.rotation.z = -0.12;
    this.scene.add(this.seat);
  }
  private flag(x: number, y: number, z: number, h: number) {
    add(this.boxes, 0x879eb8, x, y + h * 0.5, z, 0.06, h, 0.06);
    const flag = new T.Mesh(
      new T.PlaneGeometry(1.46, 0.86, 10, 1),
      new T.MeshLambertMaterial({ side: T.DoubleSide, map: flagTex }),
    );
    flag.geometry.translate(0.73, 0, 0);
    flag.position.set(x, y + h - 0.44, z);
    this.flags.push(flag);
    this.scene.add(flag);
  }
  private mast(x: number, y: number, z: number, h: number) {
    add(this.boxes, 0x334968, x, y + h / 2, z, 0.33, h, 0.33);
    const a = Math.atan2(-z, -6);
    add(this.boxes, metal, x, y + h, z, 5.01, 2.95, 0.36, 0, Math.PI * 0.5 - a);
    for (let j = -1; j <= 1; j++)
      for (let i = -3; i <= 3; i++)
        add(
          this.glow,
          0xf0fbff,
          x + i * 0.675 * Math.sin(a) + Math.cos(a) * 0.22,
          y + h + j * 0.81,
          z - i * 0.675 * Math.cos(a) + Math.sin(a) * 0.22,
          0.52,
          0.61,
          0.12,
          0,
          Math.PI * 0.5 - a,
        );
    const sprite = new T.Sprite(this.lamps);
    sprite.scale.set(13, 11, 1);
    sprite.position.set(x - 1, y + h, z - Math.sign(z) * 1.8);
    this.scene.add(sprite);
    this.lights.push(sprite);
  }
  private surroundings() {
    const palette = [
      0xfffaff, 0x0b2548, 0xeb233c, 0x273b63, 0x283749, 0xf2bd26, 0xcb1743, 0x1d63ab, 0x491a39, 0x78b5e1,
    ];
    const terrain = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const base = texture(64, 64, (g) => {
      const v = g.createRadialGradient(32, 32, 1, 32, 32, 32);
      v.addColorStop(0, '#13274fd6');
      v.addColorStop(1, '#13274f00');
      g.fillStyle = v;
      g.fillRect(0, 0, 64, 64);
    });
    const treeShade = batch(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map: base, depthWrite: false, transparent: true, side: T.DoubleSide }),
    );
    const hillPoint = (s: number, z: number) => {
      const p = track(s);
      return [
        p.x,
        baseHeight(s) +
          Math.max(0, Math.abs(z) - (s < 0 ? 6 : width(s) + 6)) *
            (0.21 + 0.065 * Math.sin(s * 0.081 + z * 0.012)) -
          0.4,
        z,
        0,
        0,
      ];
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        this.ribbon(-116, 374, (s, j) => hillPoint(s, side * (i + j) * 14), terrain, 4);
      }
      for (let i = 0; i < 1560; i++) {
        const s = rand() * 463 - 103;
        const z = side * ((s < 0 ? 7 : s < 74 ? width(s) + 4 : width(s) + 19) + rand() ** 1.33 * 122);
        const [x, y] = hillPoint(s, z),
          h = 5 + rand() * 15;
        if (s > 241 && s < 296 && Math.abs(z) < 63) continue;
        const col = [0xcedeef, 0x8097ad, 0xdbeaff, 0x92acbc][Math.floor(rand() * 4)]!;
        if (Math.abs(z) < 48)
          add(
            treeShade,
            0xffffff,
            x!,
            y! + 0.16,
            z,
            h * 0.62,
            h * 0.44,
            1,
            track(s).angle,
            0,
            -Math.PI * 0.5,
          );
        for (const a of [0, Math.PI / 2])
          add(this.trees, col, x!, y! + h * 0.41, z, h * 0.42, h, 1, 0, a + rand() * 0.44);
      }
      for (let s = 78; s < 258; s += 1.16) {
        const p = track(s);
        const tiers = s > 118 ? 10 : 5;
        for (let i = 0; i < tiers; i++) {
          const z = side * (width(s) + 2.4 + i * 1.05),
            y = p.y + 0.54 * i;
          add(this.boxes, 0x405778, p.x, y - 1.78, z, 1.25, 3.53, 1.1, p.angle);
          for (let k = 0; k < 2; k++) {
            const h = 1.06 + rand() * 0.57;
            const x = p.x + (k - 0.5) * 0.48 + rand() * 0.12;
            const base = y + rand() * 0.28;
            const coat = palette[Math.floor(rand() * 10)]!;
            const hat = palette[Math.floor(rand() * 10)]!;
            add(this.fans, navy, x, base + h * 0.24, z, 0.395, h * 0.54, 0.32);
            add(this.fans, coat, x, base + h * 0.76, z, 0.517, h * 0.6, 0.42);
            add(this.fans, 0xd09c84, x, base + h + 0.14, z - 0.066 * side, 0.23, 0.27, 0.25);
            add(this.fans, hat, x, base + h + 0.25, z - 0.054 * side, 0.26, 0.155, 0.275);
            const up = rand() > 0.71;
            add(
              this.fans,
              coat,
              x + 0.22,
              base + h * (up ? 1.12 : 0.84),
              z - 0.13 * side,
              0.16,
              0.66,
              0.17,
              up ? -0.22 : 0.35,
              0,
              side * (up ? -0.43 : 0.67),
            );
          }
          if (rand() < 0.039) this.flag(p.x, y, z, 2.8 + rand() * 1.3);
        }
      }
      for (const s of [-84, -39, -9, 34, 76, 108, 149, 186, 229, 264]) {
        const p = track(s),
          z = side * (s < 0 ? 6.2 : width(s) + (s < 78 ? 3.5 : 15));
        const y = baseHeight(s);
        this.mast(p.x, y, z, p.y - y + (s < 0 ? 10 : 19));
      }
    }
    for (let i = 0; i < 330; i++) {
      const s = 299 + rand() * 65,
        z = rand() * 164 - 82,
        h = 10 + rand() * 16;
      const [x, y] = hillPoint(s, z);
      add(this.trees, 0xaac2df, x!, y! + h * 0.42, z, h * 0.42, h, 1, 0, 1.56);
    }
    const shade = new T.InstancedMesh(treeShade.geometry, treeShade.material, treeShade.matrices.length);
    treeShade.matrices.forEach((m, i) => shade.setMatrixAt(i, m));
    this.scene.add(shade);
    const last = track(262);
    for (let i = -6; i <= 6; i++) {
      const x = last.x + rand() * 26,
        z = i * 12;
      const h = 7 + rand() * 9;
      add(this.boxes, 0x39435c, x, last.y + h * 0.5 - 2, z, 12, h + 4, 10);
      for (const sign of [-1, 1])
        add(this.boxes, frost, x, last.y + h + 0.52, z + sign * 2.83, 13, 0.44, 6.82, 0, 0, -sign * 0.43);
      for (let row = 1; row * 3 < h; row++)
        for (let j = -2; j <= 2; j++)
          add(
            this.glow,
            rand() > 0.36 ? 0xffc685 : navy,
            x - 6.02,
            last.y + row * 3,
            z + j * 1.85,
            0.14,
            1.39,
            1.26,
          );
    }
    const board = texture(1024, 384, (g) => {
      g.fillStyle = '#08152c';
      g.fillRect(0, 0, 1024, 384);
      g.textAlign = 'center';
      g.fillStyle = '#ff1539';
      g.fillRect(0, 0, 1024, 35);
      g.fillStyle = 'white';
      g.font = 'italic 900 141px Arial';
      g.fillText('ZAKOPANE', 512, 212);
      g.font = 'bold 54px Arial';
      g.fillText('WIELKA KROKIEW    •    HS 140', 512, 316);
    });
    const panel = new T.Mesh(new T.PlaneGeometry(24, 9), new T.MeshBasicMaterial({ map: board }));
    panel.position.set(last.x - 7, last.y + 6, 0);
    panel.rotation.y = -Math.PI * 0.5;
    this.scene.add(panel);
    for (let z = -36; z <= 36; z += 3.8) this.flag(last.x - 6, last.y, z, 12.5);
  }
  configure(level: number, weather: number) {
    const p = track(gate(level));
    this.seat.position.set(p.x + 0.023, p.y + 0.672, 0);
    this.lamps.opacity = [0.82, 0.14, 0.53, 1][weather]!;
  }
  update(f: Frame) {
    this.seat.visible = f.time < 2.1;
    this.seat.position.z = 3.1 * smooth((f.time - 1.42) / 0.64);
    this.flags.forEach((flag, i) => {
      flag.rotation.y = (f.head > 0 ? Math.PI : 0) + f.side * 0.34 + 0.21 * Math.sin(i + f.time * 5.2);
      const vertices = flag.geometry.getAttribute('position');
      for (let j = 0; j < vertices.count; j++) {
        const x = vertices.getX(j);
        vertices.setZ(j, x * 0.113 * Math.sin(x * 5.8 - f.time * 7.7 + i));
      }
      vertices.needsUpdate = true;
      flag.rotation.z =
        -Math.max(0.06, 0.92 - clamp(Math.abs(f.head) * 0.51)) + 0.115 * Math.sin(i + f.time * 8.6);
    });
  }
}
function baseHeight(s: number) {
  if (s < 0) return track(s).y - 3.13 - 14 * smooth(-s / 46);
  return track(s).y;
}
const flagTex = texture(32, 32, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 32, 16);
  g.fillStyle = '#ed133c';
  g.fillRect(0, 16, 32, 16);
});
