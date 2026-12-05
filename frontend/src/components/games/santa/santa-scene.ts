import * as THREE from "three";
import { sleighEffects } from "./santa-fx";
import { chaletTexture, festivalBlock, fairyLamp, horizonTexture, snowTexture, softShadow } from "./santa-town";

import { FIELD_HALF, FINISH_Z, HOUSE_R, GOOD_R, PERFECT_R, TREE_R, type ObstacleKind, type SantaState } from "./santa-engine";
import { ART_HAS_SLED, SLED_ART_ASPECT, SLED_SPRITES, type SledPose } from "./santa-assets";

/**
 * サンタ便の3Dの場面(docs/design/2026-12-05-spru-santa-design.md 第2版 5章)。
 * エンジンの状態を受け取って、物の位置を写すだけ。エンジンの (x, z) は、Three.js では (x, -z) に置く(坂を下るほど -z)。
 * 物はほぼ全部コードで作る(箱・円すい・球。ローポリ)。広場の全体に物を置いておき、近いものだけ表示する
 */
const DECOR_STEP = 15;
const VISIBLE_RADIUS = 150;
const FOG_COLOR = 0xffd6c8;
const PRESENT_FLIGHT_MS = 480;
const WINDUP_MS = 85;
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
  const renderer = new THREE.WebGLRenderer({
    antialias: !options.lite,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lite ? 1.25 : 1.5));
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, 68, 194);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 700);

  scene.add(new THREE.AmbientLight(0xffeff5, 1.6));
  const moon = new THREE.DirectionalLight(0xffe5ce, 1.65);
  moon.position.set(-18, 30, 10);
  scene.add(moon);

  // 地面(カメラについてくる広い雪原)
  const snowMap = snowTexture();
  const skyline = horizonTexture(state0.seed);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: snowMap }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 空: グラデーションの大きな球 + 星 + オーロラ
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      uniforms: { skyline: { value: skyline } },
      vertexShader:
        "varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `varying vec3 dir;
         uniform sampler2D skyline;
         void main(){
           vec3 d=normalize(dir);
           float h=d.y;
           vec3 c=mix(vec3(1.,.81,.68),vec3(.96,.64,.73),smoothstep(-.01,.14,h));
           c=mix(c,vec3(.46,.54,.80),smoothstep(.09,.37,h));
           c=mix(c,vec3(.13,.21,.48),smoothstep(.31,.78,h));
           float sun=distance(d,normalize(vec3(-.39,.17,-1.)));
           c+=vec3(.19,.14,.05)*exp(-sun*6.);
           c=mix(c,vec3(1.,.94,.77),1.-smoothstep(.035,.038,sun));
           vec4 ridge=texture2D(skyline,vec2(atan(d.x,-d.z)/6.283185+.5,clamp(h/.24,0.,1.)));
           c=mix(c,pow(ridge.rgb,vec3(1./2.2)),ridge.a);
           gl_FragColor=vec4(c,1.);
         }`,
    }),
  );
  scene.add(sky);
  const starCount = options.lite ? 90 : 180;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const a = hash(i) * Math.PI * 2;
    const e = 0.14 + hash(i + 500) * 0.7;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 280;
    starPos[i * 3 + 1] = Math.sin(e) * 280;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 280;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.15,
      sizeAttenuation: false,
      fog: false,
    }),
  );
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
  const snow = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.18,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  snow.frustumCulled = false;
  scene.add(snow);

  // ---- 物を作る部品 ----
  const houseColors = [0xc8453d, 0x2f7d55, 0xd89a3c, 0x4a6fb5, 0x9b5aa8];
  const bodyGeo = new THREE.BoxGeometry(5, 3.2, 5);
  const roofGeo = new THREE.ConeGeometry(4.3, 2.2, 4);
  roofGeo.rotateY(Math.PI / 4);
  const winGeo = new THREE.PlaneGeometry(0.77, 0.86);
  const winMat = basic(0xffebb1);
  const snowRoofMat = mat(0xf4f8ff);
  const chimneyGeo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
  const chimneyMat = mat(0x8a4b3a);
  const facadeMaps = houseColors.map((_, i) => chaletTexture(i));
  const bodyMats = facadeMaps.map((map) => new THREE.MeshBasicMaterial({ map }));
  const trimMats = [mat(0xb53651), mat(0x327987), mat(0x634982)];
  const roofEdges = new THREE.BoxGeometry(6.04, 0.28, 6.04);
  const gable = new THREE.Shape();
  gable.moveTo(-3, -1.2);
  gable.lineTo(0, 1.2);
  gable.lineTo(3, -1.2);
  gable.closePath();
  const roofSlope = new THREE.ExtrudeGeometry(gable, {
    depth: 5.9,
    bevelEnabled: false,
  });
  roofSlope.translate(0, 0, -2.95);
  const cornice = [mat(0xb74a60), mat(0x497e94), mat(0xb66c4d)];

  function makeHouse(colorIndex: number, big: boolean): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMats[colorIndex % bodyMats.length]);
    body.position.y = 1.6;
    const variant = colorIndex % 3;
    const roof = new THREE.Mesh(variant === 1 ? roofSlope : roofGeo, snowRoofMat);
    roof.scale.y = [1, 1.5, 0.76][variant];
    const eave = new THREE.Mesh(roofEdges, trimMats[variant]);
    eave.position.y = 3.2;
    g.add(eave);
    roof.position.y = 3.25 + (variant === 1 ? 1.2 : 1.1) * roof.scale.y;
    const skirt = new THREE.Mesh(roof.geometry, cornice[variant]);
    skirt.scale.copy(roof.scale);
    skirt.scale.x *= 1.028;
    skirt.scale.z *= 1.028;
    skirt.position.copy(roof.position);
    skirt.position.y -= 0.22;
    g.add(skirt);
    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.position.set(1.2, variant === 1 ? 5.25 : 4.6, 0.6);
    g.add(body, roof, chimney);
    if (big) g.scale.setScalar(1.15);
    return g;
  }

  const treeGeo = [new THREE.ConeGeometry(2.0, 3, 7), new THREE.ConeGeometry(1.6, 2.6, 7), new THREE.ConeGeometry(1.1, 2.2, 7)];
  const treeMat = mat(0x448b91);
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
  snow.material.map = haloTex;
  snow.material.size = 0.25;
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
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
    const hands = new THREE.Group();
    for (const [length, angle] of [
      [0.69, 0.23],
      [0.5, 1.95],
    ]) {
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, length, 0.05), lampPostMat);
      hand.rotation.z = angle;
      hand.position.set((-Math.sin(angle) * length) / 2, 8.6 + (Math.cos(angle) * length) / 2, 1.77);
      hands.add(hand);
    }
    g.add(body, roof, face, hands);
    return g;
  }

  const mountainGeo = new THREE.ConeGeometry(30, 38, 5);
  const mountainMat = new THREE.MeshLambertMaterial({ color: 0xb2afcd });

  // 広場のはし: 雪の土手と柵の柱
  const bankLen = FINISH_Z + 500;
  const bankGeo = new THREE.BoxGeometry(3, 1.1, bankLen);
  const bankMat = mat(0xf4f8ff);
  for (const side of [-1, 1]) {
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.set(side * (FIELD_HALF + 1.5), 0.55, -(FINISH_Z / 2 + 100));
    scene.add(bank);
  }
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.6, 4, 1, true);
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
  const lampMap = fairyLamp();
  const blocks: ReturnType<typeof festivalBlock>[] = [];
  for (let z = -35; z < FINISH_Z + 70; z += 78) {
    const block = festivalBlock(z, FIELD_HALF, options.lite, lampMap);
    scene.add(block.group);
    blocks.push(block);
  }
  const ornamentGeo = new THREE.OctahedronGeometry(0.24);
  const ornamentMat = basic(0xffffff);
  const ornamentMatrix = new THREE.Matrix4();
  function dressTree(tree: THREE.Object3D) {
    const n = options.lite ? 7 : 15,
      jewels = new THREE.InstancedMesh(ornamentGeo, ornamentMat, n);
    for (let i = 0; i < n; i++) {
      const tier = i % 3,
        t = (i + 0.5) / n,
        a = i * 2.4,
        r = [1.64, 1.3, 0.91][tier];
      ornamentMatrix.makeTranslation(r * Math.cos(a), 1.03 + t * 0.22 + tier * 1.98, r * Math.sin(a));
      jewels.setMatrixAt(i, ornamentMatrix);
      jewels.setColorAt(i, new THREE.Color([0xffbb82, 0xf07690, 0x9ef5e6][i % 3]));
    }
    tree.add(jewels);
  }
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
        dressTree(obj);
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
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      rad = i % 2 ? 0.46 : 1;
    if (i === 0) outline.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else outline.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  outline.closePath();
  const starShape = new THREE.ShapeGeometry(outline);
  const starMat = basic(0xffdb64);
  starMat.side = THREE.DoubleSide;
  const goodBand = new THREE.RingGeometry(PERFECT_R, GOOD_R, 48);
  const perfectBand = new THREE.RingGeometry(HOUSE_R, PERFECT_R, 48);
  const outerLine = new THREE.RingGeometry(GOOD_R - 0.28, GOOD_R, 56);
  const innerLine = new THREE.RingGeometry(PERFECT_R - 0.28, PERFECT_R, 56);
  const goodBandMat = new THREE.MeshBasicMaterial({
    color: 0xf2ab41,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  });
  const perfectBandMat = new THREE.MeshBasicMaterial({
    color: 0xffce63,
    transparent: true,
    opacity: 0.39,
    depthWrite: false,
  });
  const outerLineMat = new THREE.MeshBasicMaterial({
    color: 0xffba40,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const innerLineMat = new THREE.MeshBasicMaterial({
    color: 0xffb83c,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const roofPresentGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const roofPresentMats = [mat(0xd8353a), mat(0x2f9a5a), mat(0x3a74d8)];
  type TargetView = {
    windows: THREE.Group;
    house: THREE.Group;
    star: THREE.Mesh;
    pad: THREE.Group;
    outer: THREE.Mesh;
    roof: THREE.Mesh;
    top: THREE.Vector3;
    x: number;
    z: number;
  };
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
    roof.position.set(t.x + 1.38, 6.4, -t.z + 0.72);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.94, 0.94), starMat);
    roof.add(sash);
    const windows = new THREE.Group();
    for (const dx of [-1.24, 1.15]) {
      const w = new THREE.Mesh(winGeo, winMat);
      w.position.set(dx, 1.68, 2.515);
      windows.add(w);
    }
    house.add(windows);
    roof.visible = false;
    scene.add(roof);
    return { house, star, pad, outer, roof, top, windows, x: t.x, z: t.z };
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
      hat.name = "hat";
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
      for (const [lx, lz] of [
        [-0.3, -0.6],
        [0.3, -0.6],
        [-0.3, 0.6],
        [0.3, 0.6],
      ]) {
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
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0xfff1a0,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_HALF * 2, 1.2), lineMat);
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.07, -FINISH_Z);
  scene.add(finishLine);
  const bonusZone = new THREE.Mesh(
    new THREE.PlaneGeometry(TREE_R * 2, 9),
    new THREE.MeshBasicMaterial({
      color: 0xffd45a,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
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
  const bigStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.64), bigStarMat);
  bigStar.position.y = 7.35;
  finish.add(bigStar);
  scene.add(finish);
  const garlandMat = basic(0xffffff);
  garlandMat.fog = false;
  const jewelCount = options.lite ? 36 : 72;
  const jewels = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16), garlandMat, jewelCount);
  for (let i = 0; i < jewelCount; i++) {
    const tier = i % 3,
      t = (Math.floor(i / 3) + 0.5) / (jewelCount / 3),
      a = t * 8 + 2 * tier;
    const h = t * 0.75 + 0.2,
      r = [2, 1.6, 1.1][tier] * (1 - h / [3, 2.6, 2.2][tier]) + 0.08;
    ornamentMatrix.makeTranslation(Math.cos(a) * r, [0.5, 2.6, 4.7][tier] + h, Math.sin(a) * r);
    jewels.setMatrixAt(i, ornamentMatrix);
    jewels.setColorAt(i, new THREE.Color([0xff617d, 0xffdc87, 0x8afbe2, 0xffaae1][i % 4]));
  }
  finish.add(jewels);

  // スプラ(後ろ姿の板)とソリ
  const loader = new THREE.TextureLoader();
  const textures = {} as Record<SledPose, THREE.Texture>;
  (Object.keys(SLED_SPRITES) as SledPose[]).forEach((pose) => {
    const tex = loader.load(SLED_SPRITES[pose]);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures[pose] = tex;
  });
  const spriteMat = new THREE.SpriteMaterial({
    map: textures.straight,
    transparent: true,
    depthWrite: false,
  });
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

  const shadowMap = softShadow();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.65, 3.6),
    new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.scale.setScalar(0.75);
  scene.add(shadow);

  // プレゼント(なげたとき飛ばす。使い回し)
  const presentGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
  const ribbonGeo = new THREE.BoxGeometry(0.15, 0.73, 0.73);
  const presentMats = [mat(0xd8353a), mat(0x2f9a5a), mat(0x3a74d8)];
  type Flight = {
    mesh: THREE.Group;
    from: THREE.Vector3;
    to: THREE.Vector3;
    startMs: number;
    active: boolean;
    target: number | null;
    result: "good" | "perfect" | "miss";
    trailAt: number;
  };
  const flights: Flight[] = Array.from({ length: 6 }, (_, i) => {
    const mesh = new THREE.Group();
    const box = new THREE.Mesh(presentGeo, presentMats[i % presentMats.length]);
    const ribbon = new THREE.Mesh(ribbonGeo, basic(0xffe07a));
    const ribbon2 = new THREE.Mesh(ribbonGeo, basic(0xffe07a));
    ribbon2.rotation.y = Math.PI / 2;
    mesh.add(box, ribbon, ribbon2);
    mesh.visible = false;
    scene.add(mesh);
    return {
      mesh,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      startMs: 0,
      active: false,
      target: null,
      result: "miss" as const,
      trailAt: 0,
    };
  });
  const chimneyCount = options.calm ? 3 : options.lite ? 9 : 18;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), basic(0xfff4ef, 0.4), chimneyCount);
  smoke.material.depthWrite = false;
  smoke.frustumCulled = false;
  scene.add(smoke);
  const smokeShape = new THREE.Object3D();
  const chimneys = [...plainHouses.map((p) => p.obj), ...targetViews.map((p) => p.house)];
  const fx = sleighEffects(scene, options.calm, options.lite);
  const pulses = targetViews.map((t) => {
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.87, 1, 30), basic(0xffdc82, 0.8));
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(t.x, 0.12, -t.z);
    wave.visible = false;
    scene.add(wave);
    return { wave, born: -Infinity };
  });
  const loose = Array.from({ length: 2 }, (_, i) => {
    const mesh = new THREE.Mesh(presentGeo, presentMats[i]);
    mesh.add(new THREE.Mesh(ribbonGeo, starMat));
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  const birds = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(starShape, starMat);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const hitTimes = state0.obstacles.map(() => -Infinity);
  let impactX = 0,
    impactZ = 0;
  let previousX = state0.x,
    previousZ = state0.z,
    speed = 0,
    dodgeAt = state0.lastDodgeAtMs;
  // ---- 毎コマの更新 ----
  let camHeading = 0;
  let visHeading = 0;
  let lastThrowId = 0;
  let lastHitCount = 0;
  let bumpUntil = 0;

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

  const near = (x: number, z: number, sx: number, sz: number) =>
    (x - sx) * (x - sx) + (z - sz) * (z - sz) < VISIBLE_RADIUS * VISIBLE_RADIUS;

  function update(state: SantaState, nowMs: number, dtMs: number) {
    const dt = Math.min(dtMs, 100) / 1000;
    const { x, z } = state;
    camHeading += (state.heading - camHeading) * Math.min(1, dt * 3.2);
    visHeading += (state.heading - visHeading) * Math.min(1, dt * 8);

    if (state.hitCount > lastHitCount) {
      lastHitCount = state.hitCount;
      bumpUntil = nowMs + 700;
      impactX = x;
      impactZ = z;
      fx.puff(x, 0.35, -z + 1, 14);
      const bumped = state.houses.concat(state.targets).find((h) => Math.hypot(h.x - x, h.z - z) < HOUSE_R + 1.2);
      if (bumped) fx.puff(bumped.x, 4.7, -bumped.z, 9);
    }

    const bumping = nowMs < bumpUntil;
    const throwing = state.lastThrow !== null && nowMs - throwStartMs < 280;

    // スプラ: 曲がっている間と、向きが変わっている間は、左右の絵にする
    const measured = dt > 0 ? Math.min(22, Math.hypot(x - previousX, z - previousZ) / dt) : 0;
    speed += (measured - speed) * Math.min(1, dt * 5);
    previousX = x;
    previousZ = z;
    const bumpProgress = 1 - (bumpUntil - nowMs) / 700;
    const bob = options.calm ? 0 : Math.sin(nowMs / 145) * 0.042 * Math.min(1, speed / 10);
    const hop = bumping && !options.calm ? Math.sin(bumpProgress * Math.PI) * 0.76 : 0;
    sprite.position.set(x, 0.16 + bob + hop, -z);
    sled.position.set(x, 0, -z);
    shadow.position.set(x, 0.04, -z);
    sled.rotation.y = -visHeading;
    const lean = state.steer !== 0 ? state.steer : visHeading < -0.12 ? -1 : visHeading > 0.12 ? 1 : 0;
    const pose: SledPose = bumping ? "bump" : throwing ? "throw" : lean < 0 ? "left" : lean > 0 ? "right" : "straight";
    if (spriteMat.map !== textures[pose]) spriteMat.map = textures[pose];
    const throwAge = nowMs - throwStartMs;
    const squash = options.calm
      ? 0
      : throwAge >= 0 && throwAge < WINDUP_MS
        ? -0.09 * Math.sin((Math.PI * throwAge) / WINDUP_MS)
        : throwAge >= WINDUP_MS && throwAge < 310
          ? 0.09 * Math.sin((Math.PI * (throwAge - WINDUP_MS)) / (310 - WINDUP_MS))
          : 0;
    sprite.scale.set((pose === "throw" ? throwSide : 1) * SPRITE_H * SLED_ART_ASPECT * (1 - squash), SPRITE_H * (1 + squash), 1);
    spriteMat.rotation = options.calm
      ? 0
      : -state.steer * 0.085 - visHeading * 0.065 + (bumping ? Math.sin(bumpProgress * Math.PI * 3) * (1 - bumpProgress) * 0.45 : 0);
    spriteMat.opacity = 1 - 0.22 * THREE.MathUtils.clamp(state.invincibleMs / 450, 0, 1);
    if (dodgeAt !== state.lastDodgeAtMs) {
      dodgeAt = state.lastDodgeAtMs;
      fx.puff(x, 0.25, -z + 1, 5);
    }
    loose.forEach((m, i) => {
      m.visible = bumping && !options.calm;
      if (m.visible) {
        const p = bumpProgress;
        m.position.set(impactX + (i ? 1 : -1) * (1 + p * 1.5), 0.36 + Math.sin(p * Math.PI) * (i ? 1.5 : 2.1), -impactZ + 1 + p);
        m.rotation.set(p * 3, 0, p * (i ? 3 : -3));
        m.scale.setScalar(Math.min(1, (1 - p) * 5));
      }
    });
    birds.forEach((m, i) => {
      m.visible = bumping && !options.calm;
      if (m.visible) {
        const a = bumpProgress * 5 + i * 2.094;
        m.position.set(x + Math.cos(a) * 0.73, 4.65 + hop + Math.sin(a) * 0.14, -z);
        m.scale.setScalar(0.16);
        m.quaternion.copy(camera.quaternion);
      }
    });
    fx.ride(x, -z, visHeading, state.steer, speed, dt);
    const wanted = (camera.aspect < 0.7 ? 66 : 58) + (options.calm ? 0 : speed * 0.12);
    if (Math.abs(camera.fov - wanted) > 0.035) {
      camera.fov += (wanted - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
    }

    // なげた
    if (state.lastThrow && state.lastThrow.id !== lastThrowId) {
      lastThrowId = state.lastThrow.id;
      throwStartMs = nowMs;
      throwSide = state.lastThrow.rel;
      const f = flights.find((q) => !q.active) ?? flights[0];
      f.from.set(state.lastThrow.fromX, 2.1, -state.lastThrow.fromZ);
      f.result = state.lastThrow.result;
      f.target = state.lastThrow.targetIndex;
      f.trailAt = nowMs;
      const t = state.lastThrow.targetIndex !== null ? targetViews[state.lastThrow.targetIndex] : null;
      if (t && f.result !== "miss") f.to.copy(t.roof.position);
      else f.to.set(state.lastThrow.toX, 0.3, -state.lastThrow.toZ);
      f.startMs = nowMs + WINDUP_MS;
      f.active = true;
      f.mesh.visible = true;
      f.mesh.visible = false;
    }
    for (const f of flights) {
      if (!f.active) continue;
      const p = (nowMs - f.startMs) / PRESENT_FLIGHT_MS;
      if (p < 0) continue;
      f.mesh.visible = true;
      if (p >= 1) {
        fx.puff(f.to.x, f.to.y, f.to.z, f.result === "perfect" ? 27 : f.result === "good" ? 10 : 5, f.result !== "miss");
        if (f.result === "perfect" && f.target !== null) pulses[f.target].born = nowMs;
        f.active = false;
        f.mesh.visible = false;
        continue;
      }
      f.mesh.position.lerpVectors(f.from, f.to, p);
      f.mesh.position.y += Math.sin(p * Math.PI) * 3.2;
      f.mesh.rotation.x = p * 9;
      f.mesh.rotation.z = p * 5;
      if (!options.calm && nowMs - f.trailAt > (options.lite ? 75 : 43)) {
        fx.glitter(f.mesh.position.x, f.mesh.position.y, f.mesh.position.z);
        f.trailAt = nowMs;
      }
    }
    for (const { wave, born } of pulses) {
      const progress = (nowMs - born) / 600;
      wave.visible = !options.calm && progress < 1;
      if (wave.visible) {
        wave.scale.setScalar(3 + progress * 4);
        wave.material.opacity = 0.7 * (1 - progress);
      }
    }
    // カメラ(スプラの向きの真後ろ・少し上。向きのかわりをゆっくり追う)
    const forwardX = Math.sin(camHeading);
    const fz = Math.cos(camHeading);
    camera.position.set(x - forwardX * 8.2, 4.3, -z + fz * 8.2);
    camera.lookAt(x + forwardX * 14, 1.7, -z - fz * 14);

    let plume = 0;
    for (let i = 0; i < chimneys.length && plume < chimneyCount; i++) {
      const home = chimneys[i];
      if (Math.abs(home.position.z + z) > 72 || Math.abs(home.position.x - x) > 52) continue;
      for (let k = 0; k < (options.calm ? 1 : 3) && plume < chimneyCount; k++) {
        const progress = (i * 0.381 + k / 3 + (options.calm ? 0 : nowMs * 0.00029)) % 1;
        smokeShape.position.set(1.2, 5.9, 0.6);
        home.localToWorld(smokeShape.position);
        smokeShape.position.x += progress * 0.9;
        smokeShape.position.y += progress * 2.1;
        smokeShape.scale.setScalar(0.42 * Math.sin(Math.PI * progress));
        smokeShape.updateMatrix();
        smoke.setMatrixAt(plume++, smokeShape.matrix);
      }
    }
    smoke.count = plume;
    smoke.instanceMatrix.needsUpdate = true;
    // 地面・空・雪は、カメラについてくる
    ground.position.set(x, 0, -z);
    snowMap.offset.set(x / 20, z / 20);
    sky.position.set(camera.position.x, 0, camera.position.z);
    stars.position.copy(camera.position);
    aurora.position.set(x, 95, -z - 230);
    auroraMat.uniforms.t.value = options.calm ? 0 : nowMs / 1000;
    for (const b of blocks) {
      b.group.visible = Math.abs(z + b.group.position.z - 35) < 165;
      if (b.group.visible && !options.calm) b.bulbMat.color.setScalar(0.94 + 0.06 * Math.sin(nowMs / 900 + b.group.position.z * 0.17));
    }
    for (const halo of halos) halo.quaternion.copy(camera.quaternion);

    // 飾り・家・じゃまものは、近いものだけ表示
    for (const d of decors) d.obj.visible = Math.abs(d.z - z) < VISIBLE_RADIUS + 40;
    for (const p of plainHouses) p.obj.visible = near(p.x, p.z, x, z);
    targetViews.forEach((tv, i) => {
      const result = state.targets[i].result;
      const open = result === null;
      const visible = near(tv.x, tv.z, x, z);
      tv.house.visible = visible;
      const delivered = (result === "perfect" || result === "good") && !flights.some((f) => f.active && f.target === i);
      tv.windows.visible = delivered;
      tv.pad.visible = visible && open;
      tv.star.visible = visible && open;
      tv.roof.visible = visible && delivered;
      if (visible && open) {
        tv.outer.scale.setScalar(1);
        tv.star.position.set(tv.x, tv.top.y + 2.4 + (options.calm ? 0 : Math.sin(nowMs / 440 + i) * 0.18), -tv.z);
        tv.star.quaternion.copy(camera.quaternion);
      }
    });
    obstacleViews.forEach((g, i) => {
      const o = state.obstacles[i];
      g.visible = near(o.x, o.z, x, z);
      if (o.hit && hitTimes[i] === -Infinity) {
        hitTimes[i] = nowMs;
        if (o.kind === "drift") fx.puff(o.x, 1, -o.z, 18);
      }
      const p = (nowMs - hitTimes[i]) / 700;
      if (o.hit && p <= 1 && !options.calm) {
        const bounce = Math.sin(p * Math.PI);
        if (o.kind === "reindeer") g.position.y = bounce * 1.1;
        if (o.kind === "tree") g.rotation.z = Math.sin(p * Math.PI * 3) * (1 - p) * 0.42;
        if (o.kind === "snowman") {
          const hat = g.getObjectByName("hat");
          if (hat) {
            hat.position.y = 3.75 + bounce * 1.7;
            hat.rotation.z = bounce * 0.58;
          }
        }
        if (o.kind === "drift") g.scale.y = 1 - bounce * 0.24;
      } else if (o.hit) {
        g.position.y = 0;
        g.rotation.z = 0;
        g.scale.y = 1;
        const hat = g.getObjectByName("hat");
        if (hat) {
          hat.position.y = 3.75;
          hat.rotation.z = 0;
        }
      }
    });
    const warmth = state.reachedGoal ? 1 : THREE.MathUtils.clamp(1 - (FINISH_Z - z) / 240, 0, 0.84);
    garlandMat.color.setScalar(0.53 + warmth * 0.85);
    finishTreeMat.emissive.setRGB(0.018 + warmth * 0.08, 0.05 + warmth * 0.16, 0.06 + warmth * 0.12);
    bigStar.scale.setScalar(1 + warmth * 0.32);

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

  function dispose() {
    scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
    Object.values(textures).forEach((t) => t.dispose());
    shadowMap.dispose();
    lampMap.dispose();
    haloTex.dispose();
    snowMap.dispose();
    skyline.dispose();
    facadeMaps.forEach((t) => t.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  }

  return { update, resize, dispose };
}
