import * as T from 'three';
import { clamp, mix, rad, smooth, type Frame } from './physics';

const unit = new T.SphereGeometry(1, 24, 16);
const box = new T.BoxGeometry();
const V = T.Vector3;
type Vec = T.Vector3;
type Paint = T.Material;
const red = new T.MeshStandardMaterial({ color: 0xf00a28, roughness: 0.48 });
const scarlet = new T.MeshStandardMaterial({ color: 0xb40821, roughness: 0.5 });
const white = new T.MeshStandardMaterial({ color: 0xfafcff, roughness: 0.34 });
const black = new T.MeshStandardMaterial({ color: 0x101725 });
const silver = new T.MeshStandardMaterial({ color: 0xaec3d8, metalness: 0.45 });
const carbon = new T.MeshStandardMaterial({ color: 0x263855 });
const group = (root: T.Object3D) => {
  const g = new T.Group();
  root.add(g);
  return g;
};
function part(
  root: T.Object3D,
  geom: T.BufferGeometry,
  mat: Paint,
  x: number,
  y: number,
  z: number,
  w = 1,
  h = 1,
  d = 1,
) {
  const m = new T.Mesh(geom, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  root.add(m);
  return m;
}
function oval(
  root: T.Object3D,
  mat: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return part(root, unit, mat, x, y, z, w, h, d);
}
function block(
  root: T.Object3D,
  mat: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return part(root, box, mat, x, y, z, w, h, d);
}
function limb(root: T.Object3D, mat: Paint, a: number, b: number) {
  const mesh = part(root, new T.CylinderGeometry(b, a, 1, 18), mat, 0, 0, 0);
  const end = oval(root, mat, 0, 0, 0, b, b, b);
  if (mat === red) {
    // Curved racing stripe along the outside of each sleeve and leg.
    for (const angle of [0, Math.PI]) {
      const seam = new T.CylinderGeometry(b + 0.001, a + 0.001, 1, 7, 1, true, angle - 0.23, 0.46);
      part(mesh, seam, scarlet, 0, 0, 0);
    }
    if (b === 0.061) {
      part(mesh, new T.CylinderGeometry(0.071, 0.072, 0.155, 18), white, 0, -0.25, 0);
      part(mesh, new T.CylinderGeometry(0.071, 0.071, 0.042, 18), scarlet, 0, -0.192, 0);
    }
    if (b === 0.047) part(mesh, new T.CylinderGeometry(0.051, 0.052, 0.079, 18), black, 0, 0.457, 0);
  }
  const up = new V(0, 1, 0),
    dir = new V();
  return (from: Vec, to: Vec) => {
    dir.subVectors(to, from);
    mesh.scale.y = dir.length();
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(up, dir.normalize());
    end.position.copy(to);
  };
}
function bibTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fafcff';
  g.fillRect(0, 0, 1024, 512);
  for (const x of [256, 768]) {
    g.textAlign = 'center';
    g.fillStyle = '#0c192e';
    g.font = '900 273px Arial';
    g.fillText('17', x, 339, 250);
    g.font = '900 39px Arial';
    g.fillText('ZAKOPANE', x, 429, 240);
    g.fillStyle = '#eb0630';
    g.fillRect(x - 48, 63, 96, 23);
    g.fillStyle = '#c0d0e0';
    g.fillRect(x - 48, 46, 96, 2);
    g.fillStyle = '#d5dfec';
    g.fillRect(x - 256, 477, 512, 9);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map });
}
function helmet(root: T.Group) {
  const head = group(root);
  oval(head, black, 0.025, -0.03, 0, 0.137, 0.144, 0.123);
  oval(head, white, 0, 0.019, 0, 0.15, 0.152, 0.145);
  oval(head, black, 0.09, 0.005, 0, 0.093, 0.083, 0.15);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!,
    gld = g.createLinearGradient(0, 0, 0, 256);
  ['#190d17', '#ff5e05', '#ffdd55', '#6c2000', '#ffffe0', '#ffa20a', '#ff4104', '#3e0718'].forEach((col, i) =>
    gld.addColorStop(i / 7, col),
  );
  g.fillStyle = gld;
  g.fillRect(0, 0, 64, 256);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  oval(head, new T.MeshBasicMaterial({ map }), 0.11, 0.008, 0, 0.081, 0.069, 0.147);
  for (const s of [-1, 1]) {
    oval(head, black, 0, -0.045, 0.116 * s, 0.065, 0.076, 0.021);
    oval(head, silver, 0.003, -0.04, 0.126 * s, 0.042, 0.044, 0.014);
    block(head, white, 0, 0.024, 0.143 * s, 0.105, 0.042, 0.011);
    block(head, red, 0, 0.013, 0.149 * s, 0.105, 0.021, 0.005);
    for (let i = 0; i < 3; i++)
      oval(head, carbon, -0.081 + i * 0.022, 0.128 + i * 0.008, 0.061 * s, 0.012, 0.008, 0.01);
    oval(head, scarlet, -0.005, 0.023, 0.074 * s, 0.13, 0.135, 0.009);
  }
  block(head, white, -0.147, 0.02, 0, 0.01, 0.049, 0.079);
  block(head, red, -0.154, 0.008, 0, 0.004, 0.024, 0.079);
  return head;
}
function ski(root: T.Group, s: number) {
  const base = group(root);
  const profile = new T.Shape();
  profile.moveTo(-0.89, 0);
  profile.lineTo(1.37, 0);
  profile.quadraticCurveTo(1.59, 0, 1.67, 0.132);
  profile.lineTo(1.67, 0.153);
  profile.quadraticCurveTo(1.59, 0.024, 1.37, 0.024);
  profile.lineTo(0.22, 0.038);
  profile.lineTo(-0.32, 0.035);
  profile.lineTo(-0.89, 0.02);
  profile.closePath();
  const blade = new T.ExtrudeGeometry(profile, {
    depth: 0.112,
    bevelSize: 0.003,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  part(base, blade, red, 0, 0, -0.056);
  for (const side of [-1, 1]) block(base, carbon, 0.245, 0.002, side * 0.057, 2.27, 0.009, 0.007);
  block(base, scarlet, 0.81, 0.029, 0, 1.09, 0.006, 0.062).rotation.z = -0.012;
  for (let i = 0; i < 3; i++) {
    block(base, white, -0.81 + i * 0.065, 0.028, 0, 0.038, 0.006, 0.114).rotation.y = -s * 0.32;
    block(base, white, 1.26 - i * 0.065, 0.03, 0, 0.037, 0.006, 0.114).rotation.y = s * 0.32;
  }
  block(base, black, 0.04, 0.055, 0, 0.375, 0.039, 0.106);
  block(base, silver, 0.183, 0.092, 0, 0.057, 0.044, 0.118);
  const boot = group(base);
  boot.position.set(0.13, 0.08, 0);
  block(boot, black, -0.108, 0.008, 0, 0.296, 0.03, 0.106);
  oval(boot, white, -0.105, 0.056, 0, 0.154, 0.064, 0.067);
  oval(boot, white, -0.157, 0.104, 0, 0.091, 0.102, 0.069);
  block(boot, carbon, -0.163, 0.127, 0, 0.164, 0.021, 0.139);
  block(boot, red, -0.139, 0.09, 0, 0.18, 0.018, 0.138);
  block(boot, scarlet, -0.22, 0.136, 0, 0.073, 0.064, 0.103);
  return { base, boot };
}

export class Jumper {
  root = new T.Group();
  trunk = group(this.root);
  head = helmet(this.trunk);
  private sides = [-1, 1].map((s) => ({
    s,
    ...ski(this.root, s),
    shin: limb(this.root, red, 0.066, 0.081),
    thigh: limb(this.root, red, 0.082, 0.103),
    arm: limb(this.root, red, 0.073, 0.061),
    sleeve: limb(this.root, red, 0.062, 0.047),
    glove: limb(this.root, white, 0.049, 0.043),
    thumb: oval(this.root, white, 0, 0, 0, 0.037, 0.031, 0.023),
    shoulder: oval(this.root, red, 0, 0, 0, 0.086, 0.084, 0.085),
  }));
  constructor() {
    const t = this.trunk;
    oval(t, scarlet, 0, 0.046, 0, 0.131, 0.15, 0.187);
    oval(t, red, 0, 0.289, 0, 0.128, 0.3, 0.189);
    oval(t, red, 0, 0.482, 0, 0.121, 0.112, 0.212);
    const bib = part(
      t,
      new T.CylinderGeometry(0.214, 0.174, 0.395, 48, 1, true),
      bibTexture(),
      0,
      0.345,
      0,
      0.695,
      1,
      1,
    );
    bib.receiveShadow = false;
    oval(t, white, 0, 0.512, 0, 0.123, 0.062, 0.193);
    oval(t, scarlet, 0, 0.562, 0, 0.105, 0.054, 0.11);
    oval(t, black, 0.022, 0.598, 0, 0.088, 0.127, 0.088);
    this.head.position.set(0.047, 0.734, 0);
    part(t, new T.CylinderGeometry(0.175, 0.171, 0.035, 36), black, 0, 0.142, 0, 0.706, 1, 1);
  }
  firstPerson(helmet: boolean) {
    for (const obj of this.root.children) obj.visible = !helmet;
    for (const a of this.sides) a.base.visible = true;
  }
  pose(f: Frame) {
    const failed = f.stumble > 0;
    const scramble = failed ? smooth((f.stumble - 0.08) / 0.31) : 0;
    const roll = f.phase === 'outrun' || f.phase === 'finish' || (failed && f.roll > 0);
    const on = f.phase === 'gate' ? smooth((f.time - 1.26) / 0.39) : 1;
    const land = failed
      ? 0
      : roll
        ? mix(Math.max(0.86, f.approach), 1, smooth(f.roll / 0.15))
        : Math.max(f.approach, 0.86 * smooth((0.31 - f.estimated) / 0.31));
    const fly = smooth(f.flight / 0.79) * (1 - land);
    const launch = smooth(f.launch) * (1 - land);
    const air = f.phase === 'flight' ? smooth(f.flight / 0.41) : roll ? 1 - smooth(f.roll / 0.16) : 0;
    const recover = roll && !failed ? smooth((f.roll - 0.65) / 1.44) : 0;
    const dip = roll ? Math.sin(clamp(f.roll / 0.63) * Math.PI) : 0;
    const fall = roll && f.landing === 'Upadek' ? smooth(f.roll / 0.43) : 0;
    const support = roll && f.landing === 'Podparcie' ? Math.sin(clamp(f.roll / 1.26) * Math.PI) : 0;
    const split = land * (!roll || f.landing === 'Telemark' ? 1 : 1 - smooth(f.roll / 0.16)) * (1 - recover);
    const bend = 0.018 * Math.sin(f.time * 4.4);
    const wobble = smooth((Math.abs(f.error) - 0.22) / 0.6) * fly;
    const pressure = f.phase === 'inrun' ? Math.sin(clamp((-f.s - 6.5) / 45) * Math.PI) : 0;
    this.root.position.set(f.x, f.y + 0.006, f.z);
    this.root.rotation.z = f.angle;
    const kneeAngle =
      mix(82, 52, on) -
      pressure * 3 -
      12 * launch -
      14 * fly +
      land * (19 - 19 * dip + 9 * recover) +
      scramble * (33 - 31 * dip);
    const thighAngle =
      mix(165, 160, on) +
      pressure * 2.1 -
      85 * launch -
      48 * fly +
      land * (-42 + 32 * dip - 16 * recover) +
      scramble * (36 + 34 * dip);
    const torsoAngle =
      mix(83, 18, on) -
      pressure * 3.1 +
      22 * launch -
      fly * (24 + f.trim * 14) +
      land * (50 - 27 * dip + 16 * recover - 46 * support) -
      fall * 56 +
      scramble * (47 + 132 * fall);
    const hip = new V(
      0.45 * Math.cos(kneeAngle * rad) + 0.45 * Math.cos(thighAngle * rad),
      0.156 + 0.45 * Math.sin(kneeAngle * rad) + 0.45 * Math.sin(thighAngle * rad) - split * 0.043,
      0,
    );
    hip.lerp(
      failed
        ? new V(-0.68, 0.17 + 0.075 * Math.abs(Math.sin(f.roll * 16)) * Math.exp(-f.roll * 2), 0.12)
        : new V(-0.57, 0.14, 0.21),
      fall,
    );
    this.trunk.position.copy(hip);
    this.trunk.rotation.set(
      air * (f.side * 0.053 + bend) +
        wobble * 0.13 * Math.sin(f.time * 8) +
        0.021 * Math.sin(f.time * 5.1) * (1 - land) +
        (failed ? 0.3 * scramble + 0.12 * Math.sin(f.stumble * 8) * (1 - fall) : fall * 0.98) +
        support * 0.36,
      0,
      (torsoAngle - 90) * rad,
      'ZXY',
    );
    this.head.rotation.z = (90 - torsoAngle) * rad * 0.7 + bend;
    const local = (x: number, y: number, z: number) =>
      new V(x, y, z).applyQuaternion(this.trunk.quaternion).add(hip);
    for (const a of this.sides) {
      const s = a.s,
        swing = split * s * 0.19;
      const kick = scramble * (1 - fall);
      const slide = failed ? s * (scramble * 0.085 + fall * 0.092) : 0;
      a.base.position.set(swing + slide, 0, s * (0.155 + 0.191 * fly + 0.031 * land + fall * 0.15));
      a.base.rotation.set(
        0.09 * fly * s + kick * s * 0.16,
        failed ? -s * 0.114 * scramble + 0.061 * fall : -s * (fly * 0.324 + 0.025 * land + fall * 0.31),
        kick * Math.min(0.135, f.height * 0.45) * (1 + s * 0.4),
      );
      a.boot.rotation.z = -0.31 * fly - 0.25 * Math.max(0, -s) * split;
      const ankle = new V(
        -0.015 + swing + slide,
        0.157 + 0.047 * fly + 0.038 * split * Math.max(0, -s),
        a.base.position.z,
      );
      const thigh = hip.clone().add(new V(0, 0, s * 0.089));
      const d = thigh.clone().sub(ankle);
      const knee = ankle.clone().lerp(thigh, 0.5);
      const extension = Math.sqrt(Math.max(0.0005, 0.45 ** 2 - 0.25 * d.lengthSq()));
      knee.addScaledVector(new V(d.y, -d.x, 0).normalize(), extension);
      knee.z += s * 0.025;
      a.shin(ankle, knee);
      a.thigh(knee, thigh);
      const shoulder = local(0, 0.485, s * 0.192);
      a.shoulder.position.copy(shoulder);
      const spread = land * (1 - recover * 0.82) * (1 - fall * 0.55);
      const armDir = new V(-1, -0.055, s * 0.117).lerp(new V(-0.93, -0.19, s * 0.245), fly);
      armDir.lerp(new V(-0.77, -0.77, s * 0.12), 1 - on);
      armDir.lerp(new V(-0.56, 0.19 * Math.sin(f.time * 9 + s), s * 0.77), wobble);
      armDir.lerp(new V(0.14 + s * 0.28, -0.04 + s * 0.09 + Math.sin(f.time * 3) * 0.07, s), spread);
      armDir.lerp(new V(-0.3, -1, s * 0.31), recover * (1 - fall));
      if (s === 1) armDir.lerp(new V(0.3, -1, 0.21), support);
      armDir.lerp(new V(0.18 + s * 0.43, 0.5 + 0.51 * Math.sin(f.stumble * 10 + s), s * 0.8), scramble);
      armDir.lerp(failed ? new V(0.83, -0.25, s * 0.44) : new V(-0.88, -0.08, s * 0.22), fall);
      const elbow = shoulder.clone().addScaledVector(armDir.normalize(), 0.295);
      armDir.y -= 0.135 * (1 - fly);
      armDir.x += 0.12 * land;
      const wrist = elbow.clone().addScaledVector(armDir.normalize(), 0.26);
      const hand = wrist.clone().addScaledVector(armDir, 0.114);
      a.arm(shoulder, elbow);
      a.sleeve(elbow, wrist);
      a.glove(wrist, hand);
      a.thumb.position.lerpVectors(wrist, hand, 0.51);
      a.thumb.position.z -= s * 0.041;
    }
  }
}
