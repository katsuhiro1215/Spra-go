import * as THREE from "three";

type Paint = (ctx: CanvasRenderingContext2D) => void;
function painted(width: number, height: number, paint: Paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function poly(ctx: CanvasRenderingContext2D, color: string, points: number[][]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}
function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
const randomAt = (i: number) => THREE.MathUtils.euclideanModulo(Math.sin(i * 13.7 + 9.2) * 43758.54, 1);
const paints = ["#ae394b", "#337c86", "#b77345", "#476899", "#9c5173"];
const fairy = ["#fff2ba", "#ff717e", "#8bffed", "#ffb777"];

export function chaletTexture(index: number) {
  return painted(256, 192, (c) => {
    c.fillStyle = paints[index % paints.length];
    c.fillRect(0, 0, 256, 192);
    for (let y = 5; y < 192; y += 13) {
      c.fillStyle = "#42273a36";
      c.fillRect(0, y, 256, 2);
    }
    c.fillStyle = "#592e46";
    for (const x of [5, 244]) c.fillRect(x, 0, 7, 192);
    c.fillRect(0, 169, 256, 7);
    for (const x of [43, 164]) {
      c.fillStyle = "#623746";
      c.fillRect(x - 6, 59, 57, 66);
      const light = c.createLinearGradient(0, 65, 0, 120);
      light.addColorStop(0, "#fff4bc");
      light.addColorStop(1, "#ffad52");
      c.fillStyle = light;
      c.fillRect(x, 64, 45, 56);
      c.fillStyle = "#754149";
      c.fillRect(x + 20, 64, 4, 56);
      c.fillRect(x, 85, 45, 4);
      c.fillStyle = "#fff1dc";
      c.fillRect(x - 9, 122, 63, 5);
      c.fillStyle = "#fffae2";
      c.fillRect(x + 8, 104, 4, 13);
      disc(c, x + 10, 101, 3, "#fff394");
    }
    c.fillStyle = "#523044";
    c.fillRect(103, 100, 50, 92);
    c.fillStyle = "#855443";
    c.fillRect(109, 105, 38, 87);
    disc(c, 128, 93, 17, "#204d53");
    disc(c, 128, 93, 9, paints[index % paints.length]);
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628;
      disc(c, 128 + 13 * Math.cos(a), 93 + 13 * Math.sin(a), 3, i % 3 ? "#58927f" : "#ea5756");
    }
    poly(c, "#ff686d", [
      [115, 72],
      [128, 78],
      [141, 72],
      [140, 85],
      [128, 80],
      [115, 85],
    ]);
    c.fillStyle = "#fff3e6";
    c.fillRect(0, 0, 256, 8);
    for (let x = 8; x < 256; x += 16) {
      disc(c, x, 7, 6 + randomAt(x) * 4, "#fff3e6");
    }
    c.beginPath();
    c.moveTo(0, 18);
    c.quadraticCurveTo(128, 48, 256, 18);
    c.strokeStyle = "#563a50";
    c.lineWidth = 2;
    c.stroke();
    for (let i = 0; i < 13; i++) {
      const t = (i + 0.5) / 13;
      disc(c, 256 * t, 20 + 60 * t * (1 - t), 3.6, fairy[i % 4]);
    }
  });
}

export function snowTexture() {
  const tex = painted(512, 512, (c) => {
    c.fillStyle = "#ecf2f8";
    c.fillRect(0, 0, 512, 512);
    const wash = c.createRadialGradient(235, 245, 8, 235, 245, 220);
    wash.addColorStop(0, "#fcf7f8");
    wash.addColorStop(1, "rgba(252,247,248,0)");
    c.fillStyle = wash;
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 15; i++) {
      const x = 15 + randomAt(i + 82) * 428,
        y = 20 + randomAt(i + 73) * 445;
      c.strokeStyle = "#ffffff8c";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 14, y - 3, x + 30, y - 1);
      c.stroke();
    }
    for (let i = 0; i < 260; i++) {
      const x = randomAt(i) * 512,
        y = randomAt(i + 400) * 512;
      c.fillStyle = i % 4 ? "#dae6f0" : "#ffffff";
      c.fillRect(x, y, 1 + randomAt(i + 700) * 5, 1.6);
    }
    for (let i = 0; i < 10; i++) {
      const x = 72 + i * 9 + (i % 2) * 8,
        y = 75 + i * 13;
      c.beginPath();
      c.ellipse(x, y, 2.7, 5.4, -0.52, 0, Math.PI * 2);
      c.fillStyle = "#d1e0ef";
      c.fill();
    }
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4 - j; i++) {
        c.fillStyle = (i + j) % 2 ? "#e5ebf3" : "#e0eaf3";
        c.beginPath();
        c.roundRect(270 + i * 27 + j * 13, 300 + j * 13, 25, 11, 3);
        c.fill();
      }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(45, 45);
  return tex;
}

// A single painted horizon gives distant roof lights and snowy mountains a silhouette even in portrait.
export function horizonTexture(seed: number) {
  const tex = painted(2048, 256, (c) => {
    // Keep the town low on the horizon; ridges get warmer towards the sunset.
    for (let layer = 0; layer < 3; layer++) {
      const height = (x: number) =>
        [122, 159, 192][layer] +
        [30, 19, 7][layer] * Math.cos((x * Math.PI) / 256 + layer) +
        [12, 8, 3][layer] * Math.cos((x * Math.PI) / 64 + layer);
      const path: number[][] = [[0, 256]];
      for (let x = 0; x <= 2048; x += 4) path.push([x, height(x)]);
      path.push([2048, 256]);
      poly(c, ["#c4b2cf", "#abb3d1", "#acbbce"][layer], path);
      if (layer < 2)
        for (let x = 0; x < 2048; x += 4) {
          const depth = (v: number) => Math.max(0, ([137, 160][layer] - height(v)) * 0.56 + Math.sin((v * Math.PI) / 16) * 3);
          poly(c, layer ? "#dcdfee" : "#f5deea", [
            [x, height(x)],
            [x + 4, height(x + 4)],
            [x + 4, height(x + 4) + depth(x + 4)],
            [x, height(x) + depth(x)],
          ]);
        }
    }
    for (let i = 0; i < 255; i++) {
      const x = i * 8.1 - 9,
        y = 209 + 6 * Math.cos((x * Math.PI) / 128) + randomAt(i + seed) * 15;
      if (i % 9 < 3) {
        const h = 8 + 13 * randomAt(i + 41);
        poly(c, "#889eb4", [
          [x, y],
          [x + 3, y - h],
          [x + 6, y],
        ]);
        poly(c, "#cedee7", [
          [x + 1, y - 4],
          [x + 3, y - h],
          [x + 3, y - 6],
        ]);
        continue;
      }
      const w = 6 + randomAt(i + 2) * 9,
        h = 5 + randomAt(i + 6) * 6;
      c.fillStyle = i % 3 ? "#b89aa9" : "#b39892";
      c.fillRect(x, y, w, h);
      poly(c, "#817c9c", [
        [x - 1, y],
        [x + w * 0.45, y - h],
        [x + w + 1, y],
      ]);
      poly(c, "#f4e4e1", [
        [x - 1, y],
        [x + w * 0.45, y - h - 1],
        [x + w + 1, y - 2],
        [x + w * 0.44, y - h + 2],
      ]);
      for (let k = 2; k < w - 1; k += 4) {
        c.fillStyle = "#ffdc9f";
        c.fillRect(x + k, y + 2, 1.6, 2.7);
      }
      if (i % 27 === 7) {
        c.fillStyle = "#ae8c9b";
        c.fillRect(x, y - 14, 5, 19);
        disc(c, x + 2.5, y - 15, 3.7, "#8b829e");
        poly(c, "#847c98", [
          [x, y - 16],
          [x + 2.6, y - 25],
          [x + 5, y - 16],
        ]);
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// Wires, lanterns and striped market booths are batched in short, independently culled blocks.
export function festivalBlock(start: number, width: number, lite: boolean, lamp: THREE.Texture) {
  const group = new THREE.Group();
  group.position.z = -start;
  const dummy = new THREE.Object3D();
  const cable: number[] = [];
  const shapes: { p: number[]; s: number[]; c: number; angle: number }[][] = [[], []];
  function part(k: number, x: number, y: number, z: number, a: number, b: number, d: number, c: number, angle = 0) {
    shapes[k].push({ p: [x, y, z], s: [a, b, d], c, angle });
  }
  const bulbs = [0xffde9d, 0xff7584, 0x8efae2, 0xffb789];
  for (const side of [-1, 1]) {
    const x = side * (width + 2),
      back = -42;
    part(0, x, 7, back, 0.36, 14, 0.36, 0x804554);
    for (let h = 2; h < 14; h += 2) part(0, x, h, back, 0.4, 0.7, 0.4, 0xffe3cc);
    const bx = side * (width + 8),
      bz = -15;
    part(0, bx, 1, bz, 5.5, 2, 3.8, 0xb24a52);
    for (const dx of [-2.4, 2.4]) for (const dz of [-1.5, 1.5]) part(0, bx + dx, 2.6, bz + dz, 0.18, 3.8, 0.18, 0x884b48);
    for (let j = 0; j < 7; j++)
      for (const slope of [-1, 1]) {
        part(0, bx + (j - 3) * 0.84, 4.2, bz + slope * 1.1, 0.85, 0.22, 2.6, j % 2 ? 0xffe7ce : 0xd84454, slope * 0.32);
      }
    for (let i = 0; i < (lite ? 2 : 4); i++) {
      part(0, bx - 1.9 + i, 2.25, bz + 0.6, 0.76, 0.55, 0.68, bulbs[i]);
      part(0, bx - 1.9 + i, 2.26, bz + 0.6, 0.13, 0.57, 0.7, 0xffe7c1);
    }
  }
  const n = lite ? 22 : 34;
  const point = (t: number) => [(2 * t - 1) * (width + 2), 13.9 - 23 * t * (1 - t), -42];
  for (let i = 0; i < n; i++) {
    cable.push(...point(i / n), ...point((i + 1) / n));
    const [x, y, z] = point((i + 0.5) / n);
    part(1, x, y - 0.28, z, 1.22, 1.4, 1, bulbs[i % 4]);
  }
  const wire = new THREE.BufferGeometry();
  wire.setAttribute("position", new THREE.Float32BufferAttribute(cable, 3));
  group.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: 0x806578 })));
  const bulbMat = new THREE.MeshBasicMaterial({ map: lamp, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  shapes.forEach((list, k) => {
    const mesh = new THREE.InstancedMesh(
      k ? new THREE.PlaneGeometry() : new THREE.BoxGeometry(),
      k ? bulbMat : new THREE.MeshLambertMaterial(),
      list.length,
    );
    list.forEach(({ p, s, c, angle }, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.scale.set(s[0], s[1], s[2]);
      dummy.rotation.x = angle;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new THREE.Color(c));
    });
    group.add(mesh);
  });
  return { group, bulbMat };
}
export function softShadow() {
  return painted(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, "rgba(73,95,136,.52)");
    g.addColorStop(0.53, "rgba(85,108,151,.28)");
    g.addColorStop(1, "rgba(103,128,157,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

export function fairyLamp() {
  return painted(64, 64, (c) => {
    const glow = c.createRadialGradient(32, 36, 3, 32, 36, 29);
    glow.addColorStop(0, "#ffffffd0");
    glow.addColorStop(0.38, "#ffffff60");
    glow.addColorStop(1, "#ffffff00");
    c.fillStyle = glow;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#524854";
    c.fillRect(30, 16, 4, 8);
    c.fillRect(27, 23, 10, 6);
    c.fillStyle = "#fff5dc";
    c.beginPath();
    c.ellipse(32, 36, 7, 9, 0, 0, Math.PI * 2);
    c.fill();
    disc(c, 30, 32, 2.3, "#ffffff");
  });
}
