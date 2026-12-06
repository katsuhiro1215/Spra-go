import * as THREE from "three";

export function sleighEffects(scene: THREE.Scene, calm: boolean, lite: boolean) {
  const capacity = calm ? 12 : lite ? 56 : 108;
  const particles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), capacity);
  particles.frustumCulled = false;
  const slots = Array.from({ length: capacity }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    max: 1,
    size: 0,
    color: 0xffffff,
    gravity: 5,
  }));
  const tracks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({
      color: 0xbed3e4,
      depthWrite: false,
      transparent: true,
      opacity: 0.53,
    }),
    lite ? 40 : 72,
  );
  const trail = Array.from({ length: tracks.instanceMatrix.count }, () => ({
    x: 0,
    z: 0,
    angle: 0,
    len: 0,
    age: 10,
  }));
  particles.count = tracks.count = 0;
  tracks.frustumCulled = false;
  scene.add(tracks, particles);
  const windGeo = new THREE.BufferGeometry();
  const streaks = new Float32Array(6 * 6);
  windGeo.setAttribute("position", new THREE.BufferAttribute(streaks, 3));
  const wind = new THREE.LineSegments(
    windGeo,
    new THREE.LineBasicMaterial({ color: 0xe0efff, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  wind.frustumCulled = false;
  scene.add(wind);
  let travel = 0;
  const tmp = new THREE.Object3D(),
    tint = new THREE.Color();
  let cursor = 0,
    runner = 0,
    lastX = 0,
    lastZ = 0,
    ready = false,
    dustTime = 0;
  const emit = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: number,
    gravity: number,
  ) => {
    Object.assign(slots[cursor], {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life,
      max: life,
      size,
      color,
      gravity,
    });
    cursor = (cursor + 1) % capacity;
  };
  function puff(x: number, y: number, z: number, count: number, gold = false) {
    const total = calm ? 2 : lite ? Math.ceil(count * 0.6) : count;
    for (let i = 0; i < total; i++) {
      const a = i * 2.4,
        spread = 1 + Math.random() * 2.8;
      emit(
        x,
        y,
        z,
        Math.cos(a) * spread,
        1.6 + Math.random() * 3,
        Math.sin(a) * spread,
        0.55 + Math.random() * 0.32,
        gold ? 0.24 : 0.29,
        gold ? (i % 2 ? 0xffcb59 : 0xffeed0) : 0xe1efff,
        6,
      );
    }
  }
  function glitter(x: number, y: number, z: number) {
    emit(x, y, z, 0, 0.45, 0, 0.28, 0.14, 0xffdf8d, 1);
  }
  function ride(x: number, z: number, heading: number, steer: number, speed: number, dt: number) {
    wind.visible = !calm && speed > 13;
    if (wind.visible) {
      travel += dt * speed;
      for (let i = 0; i < 6; i++) {
        const f = (travel * 0.12 + i * 0.389) % 1,
          side = i % 2 ? 1 : -1,
          angle = -heading;
        const lateral = side * (2.9 + (i % 3) * 0.85),
          along = f * 10 - 7;
        const px = x + Math.cos(angle) * lateral + Math.sin(angle) * along;
        const pz = z - Math.sin(angle) * lateral + Math.cos(angle) * along;
        streaks.set([px, 0.11, pz, px + Math.sin(angle) * 0.85, 0.11, pz + Math.cos(angle) * 0.85], i * 6);
      }
      windGeo.attributes.position.needsUpdate = true;
    }
    dustTime += dt;
    if (!ready || Math.hypot(x - lastX, z - lastZ) > 4) {
      lastX = x;
      lastZ = z;
      ready = true;
    }
    const dx = x - lastX,
      dz = z - lastZ,
      len = Math.hypot(dx, dz);
    if (len > 0.48) {
      const angle = Math.atan2(dx, dz);
      for (const side of [-1, 1]) {
        const mark = trail[runner];
        runner = (runner + 1) % trail.length;
        Object.assign(mark, {
          x: (x + lastX) / 2 + side * 0.53 * Math.cos(angle),
          z: (z + lastZ) / 2 - side * 0.53 * Math.sin(angle),
          angle,
          len: len + 0.09,
          age: 0,
        });
      }
      lastX = x;
      lastZ = z;
      if (dustTime > (calm ? 0.45 : lite ? 0.13 : 0.074) / (1 + speed * 0.022)) {
        dustTime = 0;
        const side = steer ? -steer : Math.random() > 0.5 ? 1 : -1;
        emit(
          x + side * 0.57,
          0.27,
          z + 1.05,
          side * (1 + Math.abs(steer) * 2) - Math.sin(heading),
          1.4,
          2.4,
          0.51,
          0.22 + speed * 0.005,
          0xe6f4ff,
          4,
        );
      }
    }
    let n = 0;
    for (const p of slots) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= dt * p.gravity;
      tmp.position.set(p.x, Math.max(0.04, p.y), p.z);
      tmp.rotation.set(0, p.life * 3, p.life);
      tmp.scale.setScalar(p.size * Math.min(1, (p.life / p.max) * 2));
      tmp.updateMatrix();
      particles.setMatrixAt(n, tmp.matrix);
      particles.setColorAt(n++, tint.setHex(p.color));
    }
    particles.count = n;
    particles.instanceMatrix.needsUpdate = true;
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
    n = 0;
    for (const m of trail) {
      m.age += dt;
      if (m.age > 2.3) continue;
      tmp.position.set(m.x, 0.025, m.z);
      tmp.rotation.set(-Math.PI / 2, 0, m.angle);
      tmp.scale.set(0.085 * (1 - m.age / 2.3), m.len, 1);
      tmp.updateMatrix();
      tracks.setMatrixAt(n++, tmp.matrix);
    }
    tracks.count = n;
    tracks.instanceMatrix.needsUpdate = true;
  }
  return { puff, glitter, ride };
}
