import * as THREE from "three";

import { FIELD_HALF, FINISH_Z, HOUSE_R, GOOD_R, PERFECT_R, TREE_R, type ObstacleKind, type SantaState } from "./santa-engine";
import { ART_HAS_SLED, SLED_ART_ASPECT, SLED_SPRITES, type SledPose } from "./santa-assets";

/**
 * サンタ便の3Dの場面(docs/design/2026-12-05-spru-santa-design.md 第2版 5章)。
 * エンジンの状態を受け取って、物の位置を写すだけ。エンジンの (x, z) は、Three.js では (x, -z) に置く(坂を下るほど -z)。
 * 物はほぼ全部コードで作る(箱・円すい・球。ローポリ)。広場の全体に物を置いておき、近いものだけ表示する
 */
const DECOR_STEP = 15;
const VISIBLE_RADIUS = 150;
const FOG_COLOR = 0x2b2466;
const PRESENT_FLIGHT_MS = 480;
const TREE_Z = FINISH_Z + 28;

export type SantaScene = {
  update: (state: SantaState, nowMs: number, dtMs: number) => void;
  resize: () => void;
  dispose: () => void;
};

export type SceneOptions = {
  /** 動きを減らす設定: 雪を減らし、画面のゆれをなくす */
  calm: boolean;
  /** 画面が小さい・遅い端末: 雪や飾りを減らす */
  lite: boolean;
};

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });

export function createSantaScene(container: HTMLElement, state0: SantaState, options: SceneOptions): SantaScene {
  const renderer = new THREE.WebGLRenderer({ antialias: !options.lite, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lite ? 1.25 : 1.5));
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, 55, 160);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 700);

  scene.add(new THREE.AmbientLight(0x8d86d8, 1.25));
  const moon = new THREE.DirectionalLight(0xcfd8ff, 1.5);
  moon.position.set(-18, 30, 10);
  scene.add(moon);

  // 地面(カメラについてくる広い雪原)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat(0xdfe8ff));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 空: グラデーションの大きな球 + 星 + オーロラ
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      uniforms: {},
      vertexShader: "varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader:
        "varying float h; void main(){ vec3 low = vec3(0.78,0.36,0.52); vec3 mid = vec3(0.30,0.20,0.62); vec3 top = vec3(0.07,0.07,0.27); float t = clamp(h,0.0,1.0); vec3 c = mix(low, mid, smoothstep(0.0,0.25,t)); c = mix(c, top, smoothstep(0.2,0.8,t)); gl_FragColor = vec4(c,1.0); }",
    }),
  );
  scene.add(sky);
  const starCount = options.lite ? 90 : 180;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const a = hash(i) * Math.PI * 2;
    const e = 0.25 + hash(i + 500) * 0.7;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 280;
    starPos[i * 3 + 1] = Math.sin(e) * 280;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 280;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
  scene.add(stars);

  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { t: { value: 0 } },
    vertexShader: "varying vec2 uv2; void main(){ uv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader:
      "varying vec2 uv2; uniform float t; void main(){ float band = sin(uv2.x*14.0 + t*0.6) * 0.5 + sin(uv2.x*5.0 - t*0.4) * 0.5; float fade = smoothstep(0.0,0.25,uv2.y) * (1.0 - smoothstep(0.55,1.0,uv2.y)); float a = fade * (0.28 + 0.22*band); vec3 c = mix(vec3(0.2,1.0,0.6), vec3(0.5,0.4,1.0), uv2.y); gl_FragColor = vec4(c*a, a); }",
  });
  const aurora = new THREE.Mesh(new THREE.PlaneGeometry(760, 90, 1, 1), auroraMat);
  aurora.position.set(0, 95, -230);
  scene.add(aurora);

  // 雪
  const snowCount = options.calm ? 120 : options.lite ? 320 : 600;
  const snowPos = new Float32Array(snowCount * 3);
  const SNOW_W = 70;
  const SNOW_H = 20;
  const SNOW_D = 70;
  for (let i = 0; i < snowCount; i += 1) {
    snowPos[i * 3] = (hash(i + 11) - 0.5) * SNOW_W;
    snowPos[i * 3 + 1] = hash(i + 77) * SNOW_H;
    snowPos[i * 3 + 2] = -hash(i + 123) * SNOW_D + 8;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.9, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);

  // ---- 物を作る部品 ----
  const houseColors = [0xc8453d, 0x2f7d55, 0xd89a3c, 0x4a6fb5, 0x9b5aa8];
  const bodyGeo = new THREE.BoxGeometry(5, 3.2, 5);
  const roofGeo = new THREE.ConeGeometry(4.3, 2.2, 4);
  roofGeo.rotateY(Math.PI / 4);
  const winGeo = new THREE.PlaneGeometry(0.9, 1.1);
  const winMat = basic(0xffd36b);
  const snowRoofMat = mat(0xf4f8ff);
  const chimneyGeo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
  const chimneyMat = mat(0x8a4b3a);
  const bodyMats = houseColors.map((c) => mat(c));

  function makeHouse(colorIndex: number, big: boolean): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMats[colorIndex % bodyMats.length]);
    body.position.y = 1.6;
    const roof = new THREE.Mesh(roofGeo, snowRoofMat);
    roof.position.y = 4.3;
    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.position.set(1.2, 4.6, 0.6);
    g.add(body, roof, chimney);
    for (const sx of [-1.2, 1.2]) {
      const w = new THREE.Mesh(winGeo, winMat);
      w.position.set(sx, 1.8, 2.52);
      g.add(w);
    }
    if (big) g.scale.setScalar(1.15);
    return g;
  }

  const treeGeo = [new THREE.ConeGeometry(2.0, 3, 7), new THREE.ConeGeometry(1.6, 2.6, 7), new THREE.ConeGeometry(1.1, 2.2, 7)];
  const treeMat = mat(0x1f6b45);
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 1, 6);
  const trunkMat = mat(0x6b4630);
  const tipGeo = new THREE.SphereGeometry(0.28, 8, 6);
  function makeTree(scale: number, body: THREE.Material = treeMat, tipMaterial: THREE.Material = basic(0xffe9a0)): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.5;
    g.add(trunk);
    treeGeo.forEach((geo, i) => {
      const m = new THREE.Mesh(geo, body);
      m.position.y = 2 + i * 1.9;
      g.add(m);
    });
    const tip = new THREE.Mesh(tipGeo, tipMaterial);
    tip.position.y = 7.4;
    g.add(tip);
    g.scale.setScalar(scale);
    return g;
  }

  const lampPostGeo = new THREE.CylinderGeometry(0.1, 0.14, 4.2, 6);
  const lampPostMat = mat(0x2a2a3a);
  const lampGlowGeo = new THREE.SphereGeometry(0.4, 8, 6);
  const lampGlowMat = basic(0xffd98a);
  const haloGeo = new THREE.PlaneGeometry(4.2, 4.2);
  const haloCanvas = document.createElement("canvas");
  haloCanvas.width = 64;
  haloCanvas.height = 64;
  const haloCtx = haloCanvas.getContext("2d");
  if (haloCtx) {
    const grad = haloCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,200,110,0.9)");
    grad.addColorStop(0.35, "rgba(255,180,90,0.35)");
    grad.addColorStop(1, "rgba(255,170,80,0)");
    haloCtx.fillStyle = grad;
    haloCtx.fillRect(0, 0, 64, 64);
  }
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const haloMat = new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  function makeLamp(): THREE.Group {
    const g = new THREE.Group();
    const post = new THREE.Mesh(lampPostGeo, lampPostMat);
    post.position.y = 2.1;
    const glow = new THREE.Mesh(lampGlowGeo, lampGlowMat);
    glow.position.y = 4.4;
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = 4.4;
    halo.userData.billboard = true;
    g.add(post, glow, halo);
    return g;
  }

  function makeTower(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11, 3.4), mat(0x7a4f3a));
    body.position.y = 5.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4, 4), mat(0x2f4a8a));
    roof.position.y = 13;
    roof.rotation.y = Math.PI / 4;
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), basic(0xfff1c2));
    face.position.set(0, 8.6, 1.72);
    g.add(body, roof, face);
    return g;
  }

  const mountainGeo = new THREE.ConeGeometry(30, 38, 5);
  const mountainMat = new THREE.MeshLambertMaterial({ color: 0x3b3a8a });

  // 広場のはし: 雪の土手と柵の柱
  const bankLen = FINISH_Z + 500;
  const bankGeo = new THREE.BoxGeometry(3, 1.1, bankLen);
  const bankMat = mat(0xf4f8ff);
  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.set(side * (FIELD_HALF + 1.5), 0.55, -(FINISH_Z / 2 + 100));
    scene.add(bank);
  }
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.6, 6);
  const postStep = 10;
  const postCount = Math.ceil((FINISH_Z + 60) / postStep);
  const posts = new THREE.InstancedMesh(postGeo, mat(0x8a5a36), postCount * 2);
  const postM = new THREE.Matrix4();
  for (let i = 0; i < postCount; i += 1) {
    [-1, 1].forEach((side, k) => {
      postM.makeTranslation(side * (FIELD_HALF + 0.2), 1.1, -(i * postStep - 30));
      posts.setMatrixAt(i * 2 + k, postM);
    });
  }
  posts.frustumCulled = false;
  scene.add(posts);

  // 飾り(広場の外がわの家・木・街灯・時計台・山)を、坂の全体に置く
  type Decor = { obj: THREE.Object3D; z: number };
  const decors: Decor[] = [];
  const halos: THREE.Object3D[] = [];
  const slots = Math.ceil((FINISH_Z + 120) / DECOR_STEP);
  for (let i = -3; i < slots; i += 1) {
    for (const side of [-1, 1]) {
      const h = hash(i * 2 + (side > 0 ? 1 : 0) + state0.seed * 0.013);
      const z = i * DECOR_STEP + (hash(i + side * 9) - 0.5) * 4;
      let obj: THREE.Object3D;
      if (h < 0.34) {
        obj = makeHouse(Math.floor(h * 100), false);
        obj.position.set(side * (FIELD_HALF + 9 + hash(i + 3) * 8), 0, -z);
        obj.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else if (h < 0.78) {
        obj = makeTree(0.9 + hash(i + 8) * 0.7);
        obj.position.set(side * (FIELD_HALF + 5 + hash(i + 20) * 14), 0, -z);
      } else {
        obj = makeLamp();
        obj.position.set(side * (FIELD_HALF + 3.6), 0, -z);
        obj.children.forEach((c) => {
          if (c.userData.billboard) halos.push(c);
        });
      }
      scene.add(obj);
      decors.push({ obj, z });
    }
    if (i % 9 === 0 && i > 2) {
      const side = i % 18 === 0 ? 1 : -1;
      const tower = makeTower();
      tower.position.set(side * (FIELD_HALF + 24), 0, -(i * DECOR_STEP));
      tower.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(tower);
      decors.push({ obj: tower, z: i * DECOR_STEP });
    }
    if (i % 6 === 0) {
      const side = i % 12 === 0 ? 1 : -1;
      const m = new THREE.Mesh(mountainGeo, mountainMat);
      m.position.set(side * (FIELD_HALF + 110 + hash(i) * 50), 14, -(i * DECOR_STEP) - 60);
      m.scale.set(1 + hash(i + 4), 0.8 + hash(i + 6) * 0.7, 1);
      scene.add(m);
      decors.push({ obj: m, z: i * DECOR_STEP + 60 });
    }
  }
  // ゴールのうしろの山
  for (let k = 0; k < 7; k += 1) {
    const m = new THREE.Mesh(mountainGeo, mountainMat);
    m.position.set((k - 3) * 75 + (hash(k + 60) - 0.5) * 20, 14, -(TREE_Z + 110 + hash(k + 70) * 40));
    m.scale.set(1.3 + hash(k + 4), 1 + hash(k + 6) * 0.8, 1);
    scene.add(m);
    decors.push({ obj: m, z: TREE_Z + 110 });
  }

  // ふつうの家(広場の中。ぶつかる)
  type Placed = { obj: THREE.Object3D; x: number; z: number };
  const plainHouses: Placed[] = state0.houses.map((h, i) => {
    const obj = makeHouse(i + 5, true);
    obj.position.set(h.x, 0, -h.z);
    obj.rotation.y = (hash(i + 300) - 0.5) * 0.5;
    scene.add(obj);
    return { obj, x: h.x, z: h.z };
  });

  // とどけ先の家(光る輪の帯と星つき)
  const starShape = new THREE.OctahedronGeometry(0.7, 0);
  const starMat = basic(0xfff1a0);
  const goodBand = new THREE.RingGeometry(PERFECT_R, GOOD_R, 48);
  const perfectBand = new THREE.RingGeometry(HOUSE_R, PERFECT_R, 48);
  const outerLine = new THREE.RingGeometry(GOOD_R - 0.28, GOOD_R, 56);
  const innerLine = new THREE.RingGeometry(PERFECT_R - 0.28, PERFECT_R, 56);
  const goodBandMat = new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.14, depthWrite: false });
  const perfectBandMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.34, depthWrite: false });
  const outerLineMat = new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.55, depthWrite: false });
  const innerLineMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.85, depthWrite: false });
  const roofPresentGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const roofPresentMats = [mat(0xd8353a), mat(0x2f9a5a), mat(0x3a74d8)];
  type TargetView = { house: THREE.Group; star: THREE.Mesh; pad: THREE.Group; outer: THREE.Mesh; roof: THREE.Mesh; top: THREE.Vector3; x: number; z: number };
  const targetViews: TargetView[] = state0.targets.map((t, i) => {
    const house = makeHouse(i + 2, true);
    house.position.set(t.x, 0, -t.z);
    scene.add(house);
    const top = new THREE.Vector3(t.x, 5.6, -t.z);
    const star = new THREE.Mesh(starShape, starMat);
    scene.add(star);
    const pad = new THREE.Group();
    const parts: [THREE.BufferGeometry, THREE.Material, number][] = [
      [goodBand, goodBandMat, 0.05],
      [perfectBand, perfectBandMat, 0.06],
      [innerLine, innerLineMat, 0.08],
    ];
    for (const [geo, material, y] of parts) {
      const m = new THREE.Mesh(geo, material);
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      pad.add(m);
    }
    const outer = new THREE.Mesh(outerLine, outerLineMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.07;
    pad.add(outer);
    pad.position.set(t.x, 0, -t.z);
    scene.add(pad);
    const roof = new THREE.Mesh(roofPresentGeo, roofPresentMats[i % roofPresentMats.length]);
    roof.position.copy(top).add(new THREE.Vector3(0.6, 0.1, 0));
    roof.visible = false;
    scene.add(roof);
    return { house, star, pad, outer, roof, top, x: t.x, z: t.z };
  });

  // じゃまもの
  const matSnow = mat(0xffffff);
  const carrot = mat(0xff8a2a);
  const coal = mat(0x222233);
  const brown = mat(0x8a5a36);
  function makeObstacle(kind: ObstacleKind): THREE.Group {
    const g = new THREE.Group();
    if (kind === "snowman") {
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), matSnow);
      a.position.y = 0.95;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), matSnow);
      b.position.y = 2.2;
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), matSnow);
      c.position.y = 3.15;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 6), carrot);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 3.15, 0.55);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.55, 10), coal);
      hat.position.y = 3.75;
      g.add(a, b, c, nose, hat);
    } else if (kind === "drift") {
      const d = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 8), matSnow);
      d.scale.set(1.2, 0.75, 1);
      d.position.y = 0.2;
      g.add(d);
    } else if (kind === "tree") {
      g.add(makeTree(0.45));
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 1.7), brown);
      body.position.y = 1.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.7), brown);
      head.position.set(0, 2.1, 1.1);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), basic(0xff3b3b));
      nose.position.set(0, 2.05, 1.5);
      g.add(body, head, nose);
      for (const [lx, lz] of [[-0.3, -0.6], [0.3, -0.6], [-0.3, 0.6], [0.3, 0.6]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), brown);
        leg.position.set(lx, 0.55, lz);
        g.add(leg);
      }
      for (const ax of [-0.22, 0.22]) {
        const antler = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), brown);
        antler.position.set(ax, 2.7, 1.05);
        antler.rotation.z = ax > 0 ? -0.4 : 0.4;
        g.add(antler);
      }
    }
    return g;
  }
  const obstacleViews = state0.obstacles.map((o) => {
    const g = makeObstacle(o.kind);
    g.position.set(o.x, 0, -o.z);
    g.rotation.y = hash(o.x * 7 + o.z) * Math.PI * 2;
    scene.add(g);
    return g;
  });

  // ゴール: 光る線(真ん中の太い帯はツリーのボーナスの範囲)と、遠くからも光って見える大きなツリー
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.7, depthWrite: false });
  const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_HALF * 2, 1.2), lineMat);
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.07, -FINISH_Z);
  scene.add(finishLine);
  const bonusZone = new THREE.Mesh(new THREE.PlaneGeometry(TREE_R * 2, 9), new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.32, depthWrite: false }));
  bonusZone.rotation.x = -Math.PI / 2;
  bonusZone.position.set(0, 0.06, -(FINISH_Z + 3));
  scene.add(bonusZone);
  const finishTreeMat = mat(0x1f6b45);
  finishTreeMat.fog = false;
  const finishTipMat = basic(0xfff1a0);
  finishTipMat.fog = false;
  const finish = makeTree(3.2, finishTreeMat, finishTipMat);
  finish.position.set(0, 0, -TREE_Z);
  const bigStarMat = basic(0xfff1a0);
  bigStarMat.fog = false;
  const bigStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), bigStarMat);
  bigStar.position.set(0, 7.9 * 3.2 + 1.5, 0);
  finish.add(bigStar);
  scene.add(finish);
  const ballColors = [0xff4d4d, 0xffd45a, 0x5ab8ff, 0xff7ad6];
  for (let i = 0; i < 18; i += 1) {
    const ballMat = basic(ballColors[i % 4]);
    ballMat.fog = false;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), ballMat);
    const h = 1.6 + hash(i + 40) * 6.5;
    const r = Math.max(0.4, (8.2 - h) * 0.36) * 3.2 * 0.62;
    const a = hash(i + 90) * Math.PI * 2;
    ball.position.set(Math.cos(a) * r, h * 3.2 * 0.78 + 1.5, Math.sin(a) * r);
    ball.scale.setScalar(3.2 * 0.5);
    finish.add(ball);
  }

  // スプラ(後ろ姿の板)とソリ
  const loader = new THREE.TextureLoader();
  const textures = {} as Record<SledPose, THREE.Texture>;
  (Object.keys(SLED_SPRITES) as SledPose[]).forEach((pose) => {
    const tex = loader.load(SLED_SPRITES[pose]);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures[pose] = tex;
  });
  const spriteMat = new THREE.SpriteMaterial({ map: textures.straight, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.center.set(0.5, 0.0);
  const SPRITE_H = 3.6;
  sprite.scale.set(SPRITE_H * SLED_ART_ASPECT, SPRITE_H, 1);
  scene.add(sprite);

  const sled = new THREE.Group();
  sled.scale.setScalar(0.75);
  if (!ART_HAS_SLED) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 2.6), mat(0xc4352e));
    base.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.2), mat(0xc4352e));
    back.position.set(0, 0.8, -1.2);
    for (const rx of [-0.75, 0.75]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.0), mat(0xe8c458));
      runner.position.set(rx, 0.15, 0);
      sled.add(runner);
    }
    sled.add(base, back);
  }
  scene.add(sled);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20), new THREE.MeshBasicMaterial({ color: 0x2a2f66, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.scale.setScalar(0.75);
  scene.add(shadow);

  // プレゼント(なげたとき飛ばす。使い回し)
  const presentGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
  const ribbonGeo = new THREE.BoxGeometry(0.76, 0.14, 0.76);
  const presentMats = [mat(0xd8353a), mat(0x2f9a5a), mat(0x3a74d8)];
  type Flight = { mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; startMs: number; active: boolean };
  const flights: Flight[] = Array.from({ length: 6 }, (_, i) => {
    const mesh = new THREE.Group();
    const box = new THREE.Mesh(presentGeo, presentMats[i % presentMats.length]);
    const ribbon = new THREE.Mesh(ribbonGeo, basic(0xffe07a));
    const ribbon2 = new THREE.Mesh(ribbonGeo, basic(0xffe07a));
    ribbon2.rotation.y = Math.PI / 2;
    mesh.add(box, ribbon, ribbon2);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), startMs: 0, active: false };
  });
  const sparkles: { mesh: THREE.Mesh; vel: THREE.Vector3; born: number }[] = [];
  const sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
  const sparkMat = basic(0xfff2a0);
  for (let i = 0; i < 14; i += 1) {
    const mesh = new THREE.Mesh(sparkGeo, sparkMat);
    mesh.visible = false;
    scene.add(mesh);
    sparkles.push({ mesh, vel: new THREE.Vector3(), born: -9999 });
  }

  // ---- 毎コマの更新 ----
  let camHeading = 0;
  let visHeading = 0;
  let lastThrowId = 0;
  let lastHitCount = 0;
  let bumpUntil = 0;
  let shake = 0;

  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 縦長の画面ほど、視野を広くして左右が見えるようにする
    camera.fov = w / h < 0.7 ? 66 : 58;
    camera.updateProjectionMatrix();
  }
  resize();

  function spawnSparkles(at: THREE.Vector3, nowMs: number) {
    for (const sp of sparkles) {
      sp.mesh.position.copy(at);
      sp.vel.set((Math.random() - 0.5) * 7, 3 + Math.random() * 5, (Math.random() - 0.5) * 7);
      sp.born = nowMs;
      sp.mesh.visible = true;
    }
  }

  const near = (x: number, z: number, sx: number, sz: number) => (x - sx) * (x - sx) + (z - sz) * (z - sz) < VISIBLE_RADIUS * VISIBLE_RADIUS;

  function update(state: SantaState, nowMs: number, dtMs: number) {
    const dt = Math.min(dtMs, 100) / 1000;
    const { x, z } = state;
    camHeading += (state.heading - camHeading) * Math.min(1, dt * 3.2);
    visHeading += (state.heading - visHeading) * Math.min(1, dt * 8);

    if (state.hitCount > lastHitCount) {
      lastHitCount = state.hitCount;
      bumpUntil = nowMs + 700;
      shake = options.calm ? 0 : 0.5;
    }
    shake = Math.max(0, shake - dt * 1.6);
    const bumping = nowMs < bumpUntil;
    const throwing = state.lastThrow !== null && nowMs - throwStartMs < 280;

    // スプラ: 曲がっている間と、向きが変わっている間は、左右の絵にする
    const bob = Math.sin(nowMs / 140) * 0.05;
    const hop = bumping ? Math.abs(Math.sin((bumpUntil - nowMs) / 90)) * 0.5 : 0;
    sprite.position.set(x, 0.5 + bob + hop, -z);
    sled.position.set(x, 0, -z);
    shadow.position.set(x, 0.04, -z);
    sled.rotation.y = -visHeading;
    const lean = state.steer !== 0 ? state.steer : visHeading < -0.12 ? -1 : visHeading > 0.12 ? 1 : 0;
    const pose: SledPose = bumping ? "bump" : throwing ? "throw" : lean < 0 ? "left" : lean > 0 ? "right" : "straight";
    if (spriteMat.map !== textures[pose]) spriteMat.map = textures[pose];
    sprite.scale.x = (pose === "throw" ? throwSide : 1) * SPRITE_H * SLED_ART_ASPECT;
    spriteMat.rotation = -visHeading * 0.12 + (bumping ? Math.sin(nowMs / 55) * 0.12 : 0);
    sprite.visible = !(state.invincibleMs > 0 && Math.floor(nowMs / 90) % 2 === 0 && !bumping);

    // なげた
    if (state.lastThrow && state.lastThrow.id !== lastThrowId) {
      lastThrowId = state.lastThrow.id;
      throwStartMs = nowMs;
      throwSide = state.lastThrow.rel;
      const f = flights.find((q) => !q.active) ?? flights[0];
      f.from.set(x, 2.6, -z);
      const t = state.lastThrow.targetIndex !== null ? targetViews[state.lastThrow.targetIndex] : null;
      if (t) f.to.copy(t.top).add(new THREE.Vector3(0.6, 0.4, 0));
      else f.to.set(state.lastThrow.toX, 0.3, -state.lastThrow.toZ);
      f.startMs = nowMs;
      f.active = true;
      f.mesh.visible = true;
      if (t) pendingBursts.push({ at: f.to.clone(), when: nowMs + PRESENT_FLIGHT_MS });
    }
    for (const f of flights) {
      if (!f.active) continue;
      const p = (nowMs - f.startMs) / PRESENT_FLIGHT_MS;
      if (p >= 1) {
        f.active = false;
        f.mesh.visible = false;
        continue;
      }
      f.mesh.position.lerpVectors(f.from, f.to, p);
      f.mesh.position.y += Math.sin(p * Math.PI) * 3.2;
      f.mesh.rotation.x = p * 9;
      f.mesh.rotation.z = p * 5;
    }
    for (let i = pendingBursts.length - 1; i >= 0; i -= 1) {
      if (nowMs >= pendingBursts[i].when) {
        spawnSparkles(pendingBursts[i].at, nowMs);
        pendingBursts.splice(i, 1);
      }
    }
    for (const sp of sparkles) {
      if (!sp.mesh.visible) continue;
      const age = (nowMs - sp.born) / 1000;
      if (age > 0.8) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vel.y -= 14 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.y += dt * 8;
      sp.mesh.scale.setScalar(1 - age / 0.9);
    }

    // カメラ(スプラの向きの真後ろ・少し上。向きのかわりをゆっくり追う)
    const sx = shake * (Math.random() - 0.5);
    const sy = shake * (Math.random() - 0.5);
    const fx = Math.sin(camHeading);
    const fz = Math.cos(camHeading);
    camera.position.set(x - fx * 8.2 + sx, 4.3 + sy, -z + fz * 8.2);
    camera.lookAt(x + fx * 14, 1.7, -z - fz * 14);

    // 地面・空・雪は、カメラについてくる
    ground.position.set(x, 0, -z);
    sky.position.set(camera.position.x, 0, camera.position.z);
    stars.position.copy(camera.position);
    aurora.position.set(x, 95, -z - 230);
    auroraMat.uniforms.t.value = nowMs / 1000;
    for (const halo of halos) halo.quaternion.copy(camera.quaternion);

    // 飾り・家・じゃまものは、近いものだけ表示
    for (const d of decors) d.obj.visible = Math.abs(d.z - z) < VISIBLE_RADIUS + 40;
    for (const p of plainHouses) p.obj.visible = near(p.x, p.z, x, z);
    targetViews.forEach((tv, i) => {
      const result = state.targets[i].result;
      const open = result === null;
      const visible = near(tv.x, tv.z, x, z);
      tv.house.visible = visible;
      tv.pad.visible = visible && open;
      tv.star.visible = visible && open;
      tv.roof.visible = visible && (result === "perfect" || result === "good");
      if (visible && open) {
        tv.outer.scale.setScalar(1 + Math.sin(nowMs / 220 + i) * 0.025);
        tv.star.position.set(tv.x, tv.top.y + 2.4 + Math.sin(nowMs / 300 + i) * 0.3, -tv.z);
        tv.star.rotation.y = nowMs / 400;
      }
    });
    obstacleViews.forEach((g, i) => {
      const o = state.obstacles[i];
      g.visible = near(o.x, o.z, x, z);
      if (o.hit) g.rotation.z = Math.min(1.2, g.rotation.z + dt * 6);
    });
    finish.rotation.y = Math.sin(nowMs / 1500) * 0.1;
    bigStar.rotation.y = nowMs / 500;

    // 雪(スプラのまわりで、落ちながらぐるぐる使い回す)
    const arr = snowGeo.attributes.position.array as Float32Array;
    const fall = options.calm ? 1.2 : 2.6;
    for (let i = 0; i < snowCount; i += 1) {
      let px = arr[i * 3];
      let py = arr[i * 3 + 1];
      let pz = arr[i * 3 + 2];
      py -= fall * dt;
      px += Math.sin(nowMs / 900 + i) * 0.4 * dt;
      if (py < 0) py += SNOW_H;
      const rx = px - camera.position.x;
      if (rx > SNOW_W / 2) px -= SNOW_W;
      else if (rx < -SNOW_W / 2) px += SNOW_W;
      const rz = pz - camera.position.z + 22;
      if (rz > SNOW_D / 2) pz -= SNOW_D;
      else if (rz < -SNOW_D / 2) pz += SNOW_D;
      arr[i * 3] = px;
      arr[i * 3 + 1] = py;
      arr[i * 3 + 2] = pz;
    }
    snowGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }

  let throwStartMs = -9999;
  let throwSide: -1 | 1 = 1;
  const pendingBursts: { at: THREE.Vector3; when: number }[] = [];

  function dispose() {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
    Object.values(textures).forEach((t) => t.dispose());
    haloTex.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { update, resize, dispose };
}
