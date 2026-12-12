import * as THREE from "three";
import { createAircraftModel } from "./aircraft";
import { AIRPORTS, WORLD_CONFIG } from "../shared/airports";
import type { AirportConfig } from "../shared/types";

export interface AirportWorld {
  root: THREE.Group;
  bridge: THREE.Group;
  bridgeAngle: number;
  getGroundHeight: (x: number, z: number) => number;
  getGroundSurface: (x: number, z: number) => "runway" | "pavement" | "grass";
  update: (delta: number, deployed: boolean, aircraftX: number, aircraftZ: number) => void;
}

const seeded = (seed: number) => {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
};

function makeNoiseTexture(kind: "grass" | "asphalt", size = 512): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas texture could not be created");
  const image = ctx.createImageData(size, size);
  const grass = kind === "grass";
  for (let i = 0; i < image.data.length; i += 4) {
    const n = Math.random();
    const grain = (Math.random() - 0.5) * 28;
    if (grass) {
      image.data[i] = 42 + n * 26 + grain;
      image.data[i + 1] = 75 + n * 43 + grain;
      image.data[i + 2] = 34 + n * 20 + grain * 0.5;
    } else {
      const value = 52 + n * 20 + grain * 0.6;
      image.data[i] = value * 0.91;
      image.data[i + 1] = value * 0.95;
      image.data[i + 2] = value;
    }
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);

  if (grass) {
    for (let i = 0; i < 2200; i += 1) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.strokeStyle = Math.random() > 0.5 ? "rgba(130,155,77,0.22)" : "rgba(17,46,22,0.2)";
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 2, y - 2 - Math.random() * 5);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 180; i += 1) {
      ctx.fillStyle = "rgba(190,190,185,0.15)";
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(grass ? 42 : 1, grass ? 48 : 1);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function makeTextTexture(text: string, width = 512, height = 256, color = "#f7f8f5"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Text texture could not be created");
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.font = "900 150px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  options: { cast?: boolean; receive?: boolean; rotationY?: number } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.y = options.rotationY || 0;
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = options.receive ?? true;
  parent.add(mesh);
  return mesh;
}

function makeMaterial(color: THREE.ColorRepresentation, roughness = 0.8, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addRoadLine(
  parent: THREE.Object3D,
  points: THREE.Vector3[],
  color: THREE.ColorRepresentation,
  radius = 0.48
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(20, points.length * 8), radius, 6, false), makeMaterial(color, 0.92));
  mesh.position.y = 0.28;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function makeBuilding(
  parent: THREE.Object3D,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  color: THREE.ColorRepresentation,
  seed: number,
  city = false
) {
  const wall = makeMaterial(color, 0.9);
  const roof = makeMaterial(city ? 0x5a5d5b : 0x3a4449, 0.78);
  const baseY = 0.2;
  const body = addBox(parent, [width, height, depth], [x, baseY + height / 2, z], wall);
  addBox(parent, [width + 1.5, 1.1, depth + 1.5], [x, baseY + height + 0.5, z], roof);

  // Windows are instanced so the distant city stays detailed without thousands of draw calls.
  const floors = Math.max(1, Math.floor(height / 4.6));
  const columns = Math.max(2, Math.floor(width / (city ? 5.5 : 7)));
  const windowWidth = Math.min(city ? 2.8 : 4.5, width / columns * 0.62);
  const windowCount = columns * floors * (depth > 16 ? 2 : 1);
  const windowGeometry = new THREE.BoxGeometry(1, 1, 0.14);
  const windowMaterial = makeMaterial(city ? 0x526d79 : 0x7898a1, 0.22, 0.22);
  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowCount);
  windows.castShadow = false;
  windows.receiveShadow = false;
  const dummy = new THREE.Object3D();
  let index = 0;
  for (let floor = 0; floor < floors; floor += 1) {
    for (let col = 0; col < columns; col += 1) {
      const wx = x - width / 2 + (col + 0.5) * width / columns;
      const wy = baseY + 2 + floor * (height - 2) / floors;
      dummy.position.set(wx, wy, z - depth / 2 - 0.08);
      dummy.scale.set(windowWidth, 1.55, 1);
      dummy.updateMatrix();
      windows.setMatrixAt(index++, dummy.matrix);
      if (depth > 16) {
        dummy.position.z = z + depth / 2 + 0.08;
        dummy.updateMatrix();
        windows.setMatrixAt(index++, dummy.matrix);
      }
    }
  }
  windows.count = index;
  windows.instanceMatrix.needsUpdate = true;
  parent.add(windows);
  if (city && height > 16) {
    addBox(parent, [width * 0.62, 0.6, 1.2], [x, baseY + height + 1.35, z], makeMaterial(0x30383c, 0.8));
  }
  return body;
}

function addPalm(parent: THREE.Object3D, x: number, z: number, scale: number, rotation: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  group.scale.setScalar(scale);
  parent.add(group);
  const trunkMat = makeMaterial(0x765337, 1);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.72, 10.2, 9, 5), trunkMat);
  trunk.position.y = 5.1;
  trunk.castShadow = true;
  group.add(trunk);

  const leafGeo = new THREE.ConeGeometry(0.52, 7.6, 6, 1);
  const leafMat = makeMaterial(0x4e7948, 0.95);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 9);
  const dummy = new THREE.Object3D();
  const crown = new THREE.Vector3(0, 10.05, 0);
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2;
    const direction = new THREE.Vector3(Math.cos(angle) * 0.94, -0.36 - (i % 3) * 0.045, Math.sin(angle) * 0.94).normalize();
    dummy.position.copy(crown).addScaledVector(direction, 3.1);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;
  leaves.castShadow = true;
  group.add(leaves);

  const coconutGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const coconuts = new THREE.InstancedMesh(coconutGeo, makeMaterial(0x604329, 0.9), 3);
  for (let i = 0; i < 3; i += 1) {
    dummy.position.set(Math.cos(i * 2.1) * 0.48, 9.85, Math.sin(i * 2.1) * 0.48);
    dummy.scale.setScalar(1);
    dummy.quaternion.identity();
    dummy.updateMatrix();
    coconuts.setMatrixAt(i, dummy.matrix);
  }
  coconuts.instanceMatrix.needsUpdate = true;
  group.add(coconuts);
}

function addBroadleaf(parent: THREE.Object3D, x: number, z: number, scale: number, seed: number, flowering = false) {
  const rand = seeded(seed);
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  parent.add(group);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.68, 7.6, 8), makeMaterial(0x62452f, 1));
  trunk.position.y = 3.8;
  trunk.castShadow = true;
  group.add(trunk);

  const canopy = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    makeMaterial(flowering ? 0x58754d : 0x47754a, 1),
    6
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 6; i += 1) {
    dummy.position.set((rand() - 0.5) * 4.4, 7.6 + rand() * 2.4, (rand() - 0.5) * 4.4);
    const size = 2.7 + rand() * 1.8;
    dummy.scale.set(size, size * (0.72 + rand() * 0.35), size);
    dummy.updateMatrix();
    canopy.setMatrixAt(i, dummy.matrix);
  }
  canopy.instanceMatrix.needsUpdate = true;
  canopy.castShadow = true;
  group.add(canopy);

  if (flowering) {
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), makeMaterial(0xc77d59, 0.9), 12);
    for (let i = 0; i < 12; i += 1) {
      dummy.position.set((rand() - 0.5) * 7, 7.6 + rand() * 3.5, (rand() - 0.5) * 7);
      dummy.scale.setScalar(0.32 + rand() * 0.15);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
    }
    flowers.instanceMatrix.needsUpdate = true;
    group.add(flowers);
  }
}

function addPine(parent: THREE.Object3D, x: number, z: number, scale: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  parent.add(group);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 8, 7), makeMaterial(0x62452f, 1));
  trunk.position.y = 4;
  group.add(trunk);
  const tiers = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), makeMaterial(0x315f42, 0.95), 4);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 4; i += 1) {
    const radius = 3.7 - i * 0.5;
    dummy.position.set(0, 4.2 + i * 1.55, 0);
    dummy.scale.set(radius, 5.5, radius);
    dummy.updateMatrix();
    tiers.setMatrixAt(i, dummy.matrix);
  }
  tiers.instanceMatrix.needsUpdate = true;
  tiers.castShadow = true;
  group.add(tiers);
}

function createTrees(scene: THREE.Object3D) {
  const rand = seeded(40291);
  // Wind-shaped palms frame the terminal approach, with a separate broadleaf belt inland.
  for (let i = 0; i < 17; i += 1) {
    const z = -610 + i * 76;
    addPalm(scene, 420 + (rand() - 0.5) * 16, z, 0.8 + rand() * 0.34, rand() * 6);
    addBroadleaf(scene, -430 + (rand() - 0.5) * 22, z + 18, 0.75 + rand() * 0.4, 100 + i, i % 5 === 0);
  }
  for (let i = 0; i < 12; i += 1) {
    const z = -230 + i * 42;
    addPalm(scene, 372 + (rand() - 0.5) * 10, z, 0.75 + rand() * 0.3, rand() * 6);
  }
  // A mixed tropical edge around the town: royal palms, broadleaf shade trees and pines.
  for (let i = 0; i < 42; i += 1) {
    const x = 480 + rand() * 270;
    const z = -720 + rand() * 1440;
    const scale = 0.55 + rand() * 0.62;
    const type = Math.floor(rand() * 4);
    if (type === 0) addPalm(scene, x, z, scale, rand() * 6);
    else if (type === 1) addBroadleaf(scene, x, z, scale, i + 400, i % 7 === 0);
    else if (type === 2) addPine(scene, x, z, scale);
    else addBroadleaf(scene, x, z, scale * 0.92, i + 800, true);
  }
  for (let i = 0; i < 21; i += 1) {
    const x = -760 + rand() * 240;
    const z = -760 + rand() * 1520;
    if (Math.abs(x) < 110) continue;
    if (i % 3 === 0) addPine(scene, x, z, 0.65 + rand() * 0.4);
    else addBroadleaf(scene, x, z, 0.66 + rand() * 0.42, i + 900);
  }
}

function createGrassTufts(scene: THREE.Object3D, groundHeight: (x: number, z: number) => number) {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0, -0.18, 0.04, 0, -0.04, 0.8, 0,
    0, 0, 0, 0.16, 0.03, 0, 0.05, 0.76, 0,
    0, 0, 0, 0, 0.03, 0.18, 0, 0.7, 0.02
  ], 3));
  blade.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  blade.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: 0x93a75c,
    roughness: 1,
    side: THREE.DoubleSide,
    vertexColors: false
  });
  const count = 6200;
  const mesh = new THREE.InstancedMesh(blade, material, count);
  const random = seeded(7721);
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < count) {
    const x = -850 + random() * 1700;
    const z = -930 + random() * 1860;
    const runwayZone = Math.abs(x) < 65 && Math.abs(z) < 780;
    const taxiZone = Math.abs(x - 78) < 34 && Math.abs(z) < 650;
    const apronZone = x > 70 && x < 420 && Math.abs(z) < 430;
    const landsideZone = x > 300 && x < 570 && z > -160 && z < 430;
    const cityZone = x > 470 && x < 780 && Math.abs(z) < 750;
    if (runwayZone || taxiZone || apronZone || landsideZone || cityZone) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.1, z);
    const scale = 0.55 + random() * 0.95;
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.12);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function createCity(scene: THREE.Object3D) {
  const roadMat = makeMaterial(0x30383b, 0.95);
  const lineMat = makeMaterial(0xe3dfc6, 0.9);
  const cityRand = seeded(91743);
  for (let row = 0; row < 6; row += 1) {
    const z = -610 + row * 210;
    const road = addBox(scene, [330, 0.22, 13], [615, 0.12, z], roadMat, { cast: false });
    road.receiveShadow = true;
    for (let d = -145; d <= 145; d += 38) {
      addBox(scene, [15, 0.04, 0.7], [615 + d, 0.26, z], lineMat, { cast: false, receive: false });
    }
  }
  for (let col = 0; col < 4; col += 1) {
    const x = 500 + col * 78;
    addBox(scene, [12, 0.22, 1280], [x, 0.12, 0], roadMat, { cast: false });
    for (let z = -620; z < 620; z += 36) {
      addBox(scene, [0.7, 0.04, 14], [x, 0.26, z], lineMat, { cast: false, receive: false });
    }
  }
  const colors = [0xc5b8a0, 0xd2c6ad, 0xb3a88e, 0x9ba6a2, 0xd1b995, 0x8b9c9b, 0xc2c0b3];
  for (let i = 0; i < 46; i += 1) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 540 + col * 78 + (cityRand() - 0.5) * 18;
    const z = -555 + row * 190 + (cityRand() - 0.5) * 46;
    const width = 24 + cityRand() * 27;
    const depth = 24 + cityRand() * 34;
    const height = 8 + cityRand() * (i % 8 === 0 ? 52 : 24);
    makeBuilding(scene, x, z, width, depth, height, colors[Math.floor(cityRand() * colors.length)], i + 101, true);
  }
  // A low-rise waterfront strip gives the distant skyline a natural, uneven profile.
  for (let i = 0; i < 14; i += 1) {
    const x = 445 + i * 21;
    const z = 820 + (cityRand() - 0.5) * 80;
    makeBuilding(scene, x, z, 18 + cityRand() * 12, 20 + cityRand() * 18, 5 + cityRand() * 9, colors[i % colors.length], i + 900, true);
  }
}

function createTerminal(scene: THREE.Object3D, airport: AirportConfig) {
  const concrete = makeMaterial(0x9ba3a2, 0.85);
  const wall = makeMaterial(0xb7c3c2, 0.55);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x4d7785,
    roughness: 0.2,
    metalness: 0.18,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const roof = makeMaterial(0x39464b, 0.68, 0.15);
  const trim = makeMaterial(0x75878a, 0.45, 0.18);

  // Open the airside facade so the passenger concourse reads through its glazing.
  addBox(scene, [116, 1.2, 176], [293, 0.6, 0], concrete, { cast: false });
  addBox(scene, [2.4, 18, 176], [351.5, 10, 0], wall);
  addBox(scene, [116, 18, 2.4], [293, 10, -87], wall);
  addBox(scene, [43, 18, 2.4], [255.5, 10, 87], wall);
  addBox(scene, [43, 18, 2.4], [330.5, 10, 87], wall);
  addBox(scene, [30, 5, 2.4], [293, 16.5, 87], wall);
  addBox(scene, [124, 2.3, 184], [293, 21.5, 0], roof);
  addBox(scene, [1.2, 15.5, 178], [233.5, 11.1, 0], glass, { cast: false });
  addBox(scene, [24, 13, 0.5], [293, 7.2, 88.5], glass, { cast: false });
  addBox(scene, [112, 2.6, 2], [293, 20, -88], trim);
  for (let i = 0; i < 18; i += 1) {
    const z = -82 + i * 9.5;
    addBox(scene, [0.8, 14.5, 6.9], [232.0, 10.4, z], trim, { cast: false });
  }
  for (const x of [281, 305]) {
    addBox(scene, [0.8, 13, 0.7], [x, 7.5, 88.4], trim, { cast: false });
  }
  // Landside forecourt, covered curb and entrance canopy.
  addBox(scene, [118, 0.4, 36], [293, 0.45, 116], concrete, { cast: false });
  addBox(scene, [118, 2.2, 18], [293, 11.8, 103], roof);
  for (let i = 0; i < 10; i += 1) {
    addBox(scene, [1.2, 10, 1.2], [238 + i * 12.2, 5.2, 110], trim);
  }
  const signTex = makeTextTexture(`${airport.name.toUpperCase()} • ${airport.region.toUpperCase()}`, 1024, 180, "#e9f0ec");
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(78, 13), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide }));
  sign.position.set(293, 17, -90.8);
  scene.add(sign);

  // Air traffic control tower with glazed observation cab.
  const towerX = 226;
  const towerZ = -118;
  addBox(scene, [17, 39, 17], [towerX, 19.5, towerZ], makeMaterial(0x98a5a3, 0.75));
  addBox(scene, [27, 11, 27], [towerX, 42, towerZ], makeMaterial(0x253d47, 0.25, 0.18));
  addBox(scene, [29, 1.4, 29], [towerX, 48, towerZ], roof);
  for (let i = -1; i <= 1; i += 1) {
    addBox(scene, [0.16, 7.2, 8], [towerX + i * 7.4, 42, towerZ - 13.7], glass, { cast: false });
    addBox(scene, [8, 7.2, 0.16], [towerX - 13.7, 42, towerZ + i * 7.4], glass, { cast: false });
    addBox(scene, [8, 7.2, 0.16], [towerX + 13.7, 42, towerZ + i * 7.4], glass, { cast: false });
  }
  addBox(scene, [3, 2, 3], [towerX, 50, towerZ], makeMaterial(0xe4e5d7, 0.5), { cast: false });
  const beacon = new THREE.PointLight(0xff3932, 22, 150, 2);
  beacon.position.set(towerX, 52, towerZ);
  scene.add(beacon);

  // Cargo and maintenance buildings around the southern apron.
  makeBuilding(scene, 306, 222, 95, 20, 13, 0x9aa8a4, 20, false);
  makeBuilding(scene, 395, 228, 72, 24, 10, 0x899b9b, 21, false);
  makeBuilding(scene, 390, -225, 90, 28, 12, 0xa4aaa4, 22, false);
  addBox(scene, [18, 1.2, 3], [260, 0.8, 186], makeMaterial(0xeee9d4, 0.8), { cast: false });
  addBox(scene, [18, 1.2, 3], [260, 0.8, -186], makeMaterial(0xeee9d4, 0.8), { cast: false });
}

function createTerminalInterior(scene: THREE.Object3D, airport: AirportConfig) {
  const seat = makeMaterial(0x24616a, 0.72);
  const counter = makeMaterial(0xd0d5d1, 0.5);
  const screen = makeMaterial(0x152b33, 0.3, 0.16);
  const screenGlow = new THREE.MeshBasicMaterial({ color: 0x90d1d6 });

  const seatPositions: THREE.Vector3[] = [];
  for (const x of [265, 283]) {
    for (let i = 0; i < 7; i += 1) {
      seatPositions.push(new THREE.Vector3(x, 1.4, -54 + i * 17));
    }
  }
  const dummy = new THREE.Object3D();
  const bases = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.55, 3.2), seat, seatPositions.length);
  const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 2.1, 3.2), seat, seatPositions.length);
  seatPositions.forEach((position, index) => {
    dummy.position.copy(position);
    dummy.updateMatrix();
    bases.setMatrixAt(index, dummy.matrix);
    dummy.position.set(position.x + 1.15, position.y + 1.05, position.z);
    dummy.updateMatrix();
    backs.setMatrixAt(index, dummy.matrix);
  });
  bases.instanceMatrix.needsUpdate = true;
  backs.instanceMatrix.needsUpdate = true;
  bases.castShadow = backs.castShadow = true;
  scene.add(bases, backs);

  for (let i = 0; i < 8; i += 1) {
    const z = -49 + i * 14;
    addBox(scene, [5.4, 1.5, 5.2], [329, 1.1, z], counter);
    addBox(scene, [0.5, 2.1, 2.8], [326.2, 2.6, z], screen);
    addBox(scene, [0.15, 1.2, 1.8], [325.9, 2.65, z], screenGlow, { cast: false });
  }
  const terminalGateCount = Math.max(5, airport.gateCount);
  const gateCounters = new THREE.InstancedMesh(new THREE.BoxGeometry(7, 1.3, 5), counter, terminalGateCount);
  const gateScreens = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 3.2, 8), screen, terminalGateCount);
  const gateSignTexture = makeTextTexture("GATE", 256, 180, "#f5d875");
  const gateSigns = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(3.2, 2.2),
    new THREE.MeshBasicMaterial({ map: gateSignTexture, transparent: true, side: THREE.DoubleSide }),
    terminalGateCount
  );
  for (let i = 0; i < terminalGateCount; i += 1) {
    const z = terminalGateCount === 1 ? 0 : -88 + (176 * i) / (terminalGateCount - 1);
    dummy.position.set(245, 1, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    gateCounters.setMatrixAt(i, dummy.matrix);
    dummy.position.set(251, 8.5, z);
    dummy.updateMatrix();
    gateScreens.setMatrixAt(i, dummy.matrix);
    dummy.position.set(250, 8.5, z - 4.1);
    dummy.updateMatrix();
    gateSigns.setMatrixAt(i, dummy.matrix);
  }
  gateCounters.instanceMatrix.needsUpdate = true;
  gateScreens.instanceMatrix.needsUpdate = true;
  gateSigns.instanceMatrix.needsUpdate = true;
  scene.add(gateCounters, gateScreens, gateSigns);
  addBox(scene, [14, 5, 0.8], [297, 13, -86.3], screen);
  addBox(scene, [12, 3.4, 0.1], [297, 13, -85.8], screenGlow, { cast: false });
  addBox(scene, [0.2, 3.4, 12], [290, 13, -85.7], screen, { cast: false });
  addBox(scene, [0.2, 3.4, 12], [304, 13, -85.7], screen, { cast: false });
}

function createJetBridge(scene: THREE.Object3D, standZ = 0): THREE.Group {
  const bridge = new THREE.Group();
  bridge.position.set(255, 5.2, standZ - 1);
  bridge.rotation.y = Math.PI / 2; // Parked parallel to the terminal until the pilot requests it.
  const shell = makeMaterial(0xb7c1c0, 0.48, 0.08);
  const roof = makeMaterial(0x66767a, 0.55, 0.12);
  const glass = makeMaterial(0x456a76, 0.25, 0.2);
  const dark = makeMaterial(0x303a3e, 0.8);
  addBox(bridge, [48, 3.8, 5.4], [-25, 0, 0], shell);
  addBox(bridge, [49, 0.45, 5.7], [-25, 2.0, 0], roof);
  addBox(bridge, [17, 4.3, 6.3], [-52, -0.05, 0], shell);
  addBox(bridge, [16, 0.3, 6.4], [-52, 2.2, 0], roof);
  addBox(bridge, [44, 2.2, 0.16], [-25, 0.3, -2.75], glass, { cast: false });
  addBox(bridge, [44, 2.2, 0.16], [-25, 0.3, 2.75], glass, { cast: false });
  addBox(bridge, [5.5, 5.6, 7.3], [-60.5, -0.1, 0], shell);
  addBox(bridge, [4.3, 3.2, 0.18], [-60.5, 0.15, -3.72], glass, { cast: false });
  addBox(bridge, [4.3, 3.2, 0.18], [-60.5, 0.15, 3.72], glass, { cast: false });
  // The support wheels and terminal hinge remain fixed to the bridge assembly.
  addBox(bridge, [2.2, 3.2, 2.2], [-31, -3.1, 0], dark);
  const wheelMat = makeMaterial(0x1c2327, 0.9);
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.55, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(-31, -4.8, side * 1.55);
    bridge.add(wheel);
  }
  scene.add(bridge);
  return bridge;
}

function createAirportGround(scene: THREE.Object3D, grassTexture: THREE.Texture, asphaltTexture: THREE.Texture, airport: AirportConfig) {
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTexture, roughness: 0.96, metalness: 0.02 });
  const concrete = makeMaterial(0x777f80, 0.94);
  const runwayLength = airport.runwayLengthM;
  const runwayHalfLength = runwayLength / 2;
  const runway = addBox(scene, [54, 0.34, runwayLength], [0, 0.08, 0], asphalt, { cast: false });
  runway.receiveShadow = true;
  addBox(scene, [74, 0.18, runwayLength + 20], [0, -0.03, 0], makeMaterial(0x5d6362, 1), { cast: false });
  const white = makeMaterial(0xe8e9df, 0.9);
  const yellow = makeMaterial(0xe0b83e, 0.92);
  const black = makeMaterial(0x242b2c, 1);

  // Each airport profile adds its own parallel runways to the same metre-scale layout.
  for (let index = 1; index < airport.runwayCount; index += 1) {
    const runwayX = -140 * index;
    addBox(scene, [74, 0.18, runwayLength + 20], [runwayX, -0.03, 0], makeMaterial(0x5d6362, 1), { cast: false });
    const secondary = addBox(scene, [54, 0.34, runwayLength], [runwayX, 0.08, 0], asphalt, { cast: false });
    secondary.receiveShadow = true;
    const markingCount = Math.max(1, Math.floor((runwayLength - 160) / 48));
    const markings = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.055, 23), white, markingCount);
    const markingDummy = new THREE.Object3D();
    for (let mark = 0; mark < markingCount; mark += 1) {
      markingDummy.position.set(runwayX, 0.28, -runwayHalfLength + 80 + mark * 48);
      markingDummy.updateMatrix();
      markings.setMatrixAt(mark, markingDummy.matrix);
    }
    markings.instanceMatrix.needsUpdate = true;
    scene.add(markings);
    for (const side of [-1, 1]) {
      for (let z = -runwayHalfLength + 30; z <= runwayHalfLength - 30; z += 48) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshStandardMaterial({
          color: 0xffe2a6, emissive: 0xffb84e, emissiveIntensity: 2.1
        }));
        lamp.position.set(runwayX + side * 29, 0.6, z);
        scene.add(lamp);
      }
    }
  }
  for (let z = -runwayHalfLength + 80; z <= runwayHalfLength - 80; z += 48) {
    addBox(scene, [1.15, 0.055, 23], [0, 0.28, z], white, { cast: false });
  }
  // Threshold "piano keys" and runway edge stripes.
  for (const end of [-1, 1]) {
    const z = end * (runwayHalfLength - 8);
    addBox(scene, [2, 0.07, 44], [-23, 0.29, z], white, { cast: false });
    addBox(scene, [2, 0.07, 44], [23, 0.29, z], white, { cast: false });
    for (let i = 0; i < 8; i += 1) {
      const x = -16.8 + i * 4.8;
      addBox(scene, [2.4, 0.06, 34], [x, 0.3, z - end * 38], white, { cast: false });
    }
    const runwayPair = airport.runway.split(" · ")[0]?.split("/") ?? ["18", "36"];
    const num = end < 0 ? runwayPair[0] : runwayPair[1] ?? runwayPair[0];
    const texture = makeTextTexture(num, 256, 256);
    const numberMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
    );
    numberMesh.rotation.x = -Math.PI / 2;
    numberMesh.position.set(0, 0.31, z - end * 92);
    scene.add(numberMesh);
  }
  for (const x of [-26, 26]) {
    addBox(scene, [0.55, 0.05, runwayLength - 90], [x, 0.27, 0], white, { cast: false });
  }
  // Darkened touchdown rubber deposits add a subtle used-runway texture.
  const rubber = makeMaterial(0x34383a, 1);
  for (const z of [-runwayLength * 0.31, runwayLength * 0.31]) {
    addBox(scene, [13, 0.025, 92], [-8.5, 0.263, z], rubber, { cast: false, receive: false });
    addBox(scene, [13, 0.025, 92], [8.5, 0.263, z], rubber, { cast: false, receive: false });
  }
  // Parallel taxiway and three lead-off connectors.
  const taxiwayLength = Math.max(1_050, runwayLength * 0.86);
  addBox(scene, [25, 0.3, taxiwayLength], [78, 0.12, 0], asphalt, { cast: false });
  addBox(scene, [0.65, 0.05, taxiwayLength - 30], [78, 0.3, 0], yellow, { cast: false });
  addBox(scene, [0.65, 0.05, taxiwayLength - 30], [66.5, 0.3, 0], white, { cast: false });
  addBox(scene, [0.65, 0.05, taxiwayLength - 30], [89.5, 0.3, 0], white, { cast: false });
  for (const z of [-330, -70, 210]) {
    addRoadLine(scene, [
      new THREE.Vector3(25, 0.3, z),
      new THREE.Vector3(42, 0.3, z),
      new THREE.Vector3(58, 0.3, z),
      new THREE.Vector3(78, 0.3, z)
    ], 0xe6c64b, 0.55);
    addBox(scene, [25, 0.22, 20], [65, 0.12, z], asphalt, { cast: false });
  }
  // Apron stand capacity scales with the airport's published gate count.
  const gateCount = Math.max(5, airport.gateCount);
  const gateScale = Math.max(1, (gateCount * 50) / 176);
  const gateSpan = 176 * gateScale;
  const apronDepth = gateSpan + 80;
  addBox(scene, [310, 0.36, apronDepth], [230, 0.15, 0], concrete, { cast: false });
  const apronEdge = makeMaterial(0x565f61, 0.98);
  addBox(scene, [5, 0.16, apronDepth], [77, 0.12, 0], apronEdge, { cast: false });
  const gateStandZs = Array.from(
    { length: gateCount },
    (_, index) => gateCount === 1 ? 0 : -88 * gateScale + (176 * gateScale * index) / (gateCount - 1)
  );
  const standLineA = new THREE.InstancedMesh(new THREE.BoxGeometry(72, 0.06, 0.8), yellow, gateCount);
  const standLineB = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.06, 48), yellow, gateCount);
  const standLineC = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.06, 28), white, gateCount);
  const standLineD = new THREE.InstancedMesh(new THREE.BoxGeometry(36, 0.05, 0.6), white, gateCount);
  const gateLabelTexture = makeTextTexture("GATE", 160, 160, "#f6d85b");
  const gateLabels = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(5, 5),
    new THREE.MeshBasicMaterial({ map: gateLabelTexture, transparent: true, side: THREE.DoubleSide }),
    gateCount
  );
  const standDummy = new THREE.Object3D();
  for (let gate = 0; gate < gateStandZs.length; gate += 1) {
    const z = gateStandZs[gate];
    standDummy.position.set(199, 0.38, z + 24);
    standDummy.rotation.set(0, 0, 0);
    standDummy.updateMatrix();
    standLineA.setMatrixAt(gate, standDummy.matrix);
    standDummy.position.set(166, 0.38, z);
    standDummy.updateMatrix();
    standLineB.setMatrixAt(gate, standDummy.matrix);
    standDummy.position.set(232, 0.38, z);
    standDummy.updateMatrix();
    standLineC.setMatrixAt(gate, standDummy.matrix);
    standDummy.position.set(192, 0.39, z);
    standDummy.updateMatrix();
    standLineD.setMatrixAt(gate, standDummy.matrix);
    standDummy.position.set(196, 0.42, z + 7);
    standDummy.rotation.set(-Math.PI / 2, 0, 0);
    standDummy.updateMatrix();
    gateLabels.setMatrixAt(gate, standDummy.matrix);
  }
  standLineA.instanceMatrix.needsUpdate = true;
  standLineB.instanceMatrix.needsUpdate = true;
  standLineC.instanceMatrix.needsUpdate = true;
  standLineD.instanceMatrix.needsUpdate = true;
  gateLabels.instanceMatrix.needsUpdate = true;
  scene.add(standLineA, standLineB, standLineC, standLineD, gateLabels);
  // Apron shoulder and apron service roads.
  addBox(scene, [38, 0.22, 348], [346, 0.1, 0], makeMaterial(0x6d7471, 0.97), { cast: false });
  addBox(scene, [360, 0.2, 15], [210, 0.1, 208], asphalt, { cast: false });
  addBox(scene, [360, 0.2, 15], [210, 0.1, -208], asphalt, { cast: false });

  // Edge lights use small emissive housings; blue taxiway lights contrast with warm runway lamps.
  const blueLight = new THREE.MeshStandardMaterial({ color: 0x77c6e8, emissive: 0x1b709b, emissiveIntensity: 2.2 });
  const warmLight = new THREE.MeshStandardMaterial({ color: 0xffe2a6, emissive: 0xffb84e, emissiveIntensity: 2.4 });
  for (let z = -runwayHalfLength + 30; z <= runwayHalfLength - 30; z += 48) {
    for (const x of [-29, 29]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), warmLight);
      lamp.position.set(x, 0.6, z);
      scene.add(lamp);
    }
  }
  for (let z = -520; z <= 520; z += 42) {
    const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), blueLight);
    const lampB = lampA.clone();
    lampA.position.set(63, 0.55, z);
    lampB.position.set(93, 0.55, z);
    scene.add(lampA, lampB);
  }
}

function createSurfaceCarPark(scene: THREE.Object3D, centerZ: number) {
  const asphalt = makeMaterial(0x42494a, 0.96);
  const paint = makeMaterial(0xe4e3d8, 0.92);
  const curb = makeMaterial(0xb1b5ad, 0.9);
  addBox(scene, [116, 0.24, 72], [425, 0.16, centerZ], asphalt, { cast: false });
  addBox(scene, [116, 0.48, 1.2], [425, 0.24, centerZ - 36], curb, { cast: false });
  addBox(scene, [116, 0.48, 1.2], [425, 0.24, centerZ + 36], curb, { cast: false });

  const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.035, 6.2), paint, 28);
  const dummy = new THREE.Object3D();
  let stripeIndex = 0;
  for (const rowZ of [centerZ - 20, centerZ + 20]) {
    for (let slot = 0; slot <= 13; slot += 1) {
      dummy.position.set(369 + slot * 8.6, 0.31, rowZ);
      dummy.updateMatrix();
      stripes.setMatrixAt(stripeIndex, dummy.matrix);
      stripeIndex += 1;
    }
  }
  stripes.instanceMatrix.needsUpdate = true;
  scene.add(stripes);

  const parkedCars: { x: number; z: number }[] = [];
  for (let row = 0; row < 2; row += 1) {
    for (let slot = 0; slot < 13; slot += 1) {
      if ((slot + row * 3) % 4 === 1) continue;
      parkedCars.push({ x: 373 + slot * 8.6, z: centerZ + (row === 0 ? -20 : 20) });
    }
  }
  const bodies = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.3, 1.35, 4.4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.43, metalness: 0.16 }),
    parkedCars.length
  );
  const cabins = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.72, 0.78, 2.1),
    makeMaterial(0x283d45, 0.25, 0.16),
    parkedCars.length
  );
  const colors = [0xe3e2d9, 0x365865, 0x9b4439, 0xc3bca7, 0x202c31, 0x738d85];
  parkedCars.forEach((car, index) => {
    dummy.position.set(car.x, 1, car.z);
    dummy.updateMatrix();
    bodies.setMatrixAt(index, dummy.matrix);
    bodies.setColorAt(index, new THREE.Color(colors[(index * 5 + Math.abs(Math.round(centerZ))) % colors.length]));
    dummy.position.set(car.x, 1.95, car.z);
    dummy.updateMatrix();
    cabins.setMatrixAt(index, dummy.matrix);
  });
  bodies.instanceMatrix.needsUpdate = true;
  cabins.instanceMatrix.needsUpdate = true;
  bodies.castShadow = cabins.castShadow = true;
  scene.add(bodies, cabins);

  for (const x of [377, 425, 473]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 12, 8), makeMaterial(0x596366, 0.55, 0.3));
    pole.position.set(x, 6.2, centerZ);
    scene.add(pole);
    addBox(scene, [2.2, 0.7, 1.2], [x, 12.2, centerZ], makeMaterial(0xffe6ad, 0.35), { cast: false });
  }
}

function createParkingGarage(scene: THREE.Object3D) {
  const concrete = makeMaterial(0x929b99, 0.78);
  const deck = makeMaterial(0x697274, 0.94);
  const rail = makeMaterial(0xc5c9c4, 0.55, 0.18);
  const x = 447;
  const z = 365;
  for (let level = 0; level < 4; level += 1) {
    const y = 1 + level * 4.1;
    addBox(scene, [100, 1.2, 78], [x, y, z], level === 0 ? concrete : deck, { cast: false });
    addBox(scene, [100, 0.8, 1], [x, y + 1.1, z - 38], rail, { cast: false });
    addBox(scene, [100, 0.8, 1], [x, y + 1.1, z + 38], rail, { cast: false });
    for (const supportX of [x - 47, x - 16, x + 16, x + 47]) {
      for (const supportZ of [z - 34, z + 34]) {
        addBox(scene, [1.2, 3.8, 1.2], [supportX, y + 2.4, supportZ], concrete);
      }
    }
  }
  addBox(scene, [102, 1.4, 80], [x, 17.4, z], concrete);
  addBox(scene, [18, 11, 12], [x + 35, 10, z], makeMaterial(0xa6aeaa, 0.72));
  addBox(scene, [26, 3, 0.8], [x, 15.4, z - 39], makeMaterial(0x244e53, 0.5));
  const signTexture = makeTextTexture("AIRPORT PARKING", 512, 128, "#f4e3a8");
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(23, 5.4),
    new THREE.MeshBasicMaterial({ map: signTexture, transparent: true, side: THREE.DoubleSide })
  );
  sign.position.set(x, 15.5, z - 39.5);
  scene.add(sign);
}

function createAirportLandside(scene: THREE.Object3D) {
  const road = makeMaterial(0x30383b, 0.96);
  const laneMark = makeMaterial(0xe5e2d5, 0.9);
  const curb = makeMaterial(0xb1b5ad, 0.9);

  // Two-way airport approach road, curbside drop-off lanes and pedestrian crossing.
  addBox(scene, [250, 0.26, 15], [435, 0.12, 160], road, { cast: false });
  addBox(scene, [250, 0.3, 1], [435, 0.22, 151.8], curb, { cast: false });
  addBox(scene, [250, 0.3, 1], [435, 0.22, 168.2], curb, { cast: false });
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 0.035, 0.22), laneMark, 22);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 22; i += 1) {
    dummy.position.set(315 + i * 11, 0.28, 160);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
  scene.add(dashes);
  addBox(scene, [124, 0.2, 9], [293, 0.12, 137], road, { cast: false });
  addBox(scene, [124, 0.2, 9], [293, 0.12, 148], road, { cast: false });
  addBox(scene, [124, 0.28, 1], [293, 0.2, 130.8], curb, { cast: false });
  addBox(scene, [124, 0.28, 1], [293, 0.2, 154.2], curb, { cast: false });
  for (let i = 0; i < 9; i += 1) {
    addBox(scene, [0.8, 0.045, 8], [343 + i * 1.7, 0.28, 142.5], laneMark, { cast: false, receive: false });
  }

  // Monumental airport gateway on the public approach.
  const monument = makeMaterial(0x788987, 0.48, 0.22);
  addBox(scene, [4, 10, 4], [520, 5, 148], monument);
  addBox(scene, [4, 10, 4], [520, 5, 172], monument);
  addBox(scene, [4.5, 1.8, 28], [520, 10.5, 160], monument);
  const entranceTexture = makeTextTexture("AIRPORT ENTRANCE", 768, 160, "#f4e3a8");
  const entranceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 5.4),
    new THREE.MeshBasicMaterial({ map: entranceTexture, transparent: true, side: THREE.DoubleSide })
  );
  entranceSign.position.set(517.6, 10.7, 160);
  entranceSign.rotation.y = Math.PI / 2;
  scene.add(entranceSign);

  createSurfaceCarPark(scene, -93);
  createSurfaceCarPark(scene, 0);
  createParkingGarage(scene);

  // A planted pedestrian refuge and low wayfinding pylons separate the forecourt from traffic.
  addBox(scene, [5, 0.5, 28], [365, 0.28, 142.5], makeMaterial(0x586c4c, 0.95), { cast: false });
  for (const z of [-20, 20]) {
    addBox(scene, [1.2, 4.8, 0.8], [375, 2.6, z], monument);
    const parkingTexture = makeTextTexture("P", 128, 128, "#f6d85b");
    const parkingSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({ map: parkingTexture, transparent: true, side: THREE.DoubleSide })
    );
    parkingSign.position.set(374.3, 3.2, z);
    parkingSign.rotation.y = Math.PI / 2;
    scene.add(parkingSign);
  }
}

function createHangar(scene: THREE.Object3D, x: number, z: number, label: string) {
  const wall = makeMaterial(0x9ca7a5, 0.82);
  const roof = makeMaterial(0x536164, 0.72, 0.12);
  const door = makeMaterial(0x667477, 0.75);
  const apron = makeMaterial(0x737b7b, 0.95);

  addBox(scene, [78, 0.3, 62], [x, 0.15, z], apron, { cast: false });
  addBox(scene, [68, 18, 50], [x, 9, z], wall);
  addBox(scene, [0.8, 15, 42], [x - 34.2, 8, z], door, { cast: false });
  for (let i = 0; i < 7; i += 1) {
    addBox(scene, [0.9, 14.6, 0.25], [x - 34.7, 8, z - 18 + i * 6], makeMaterial(0x98a4a2, 0.65), { cast: false });
  }
  const leftRoof = addBox(scene, [36, 1.4, 56], [x - 17, 18.9, z], roof);
  leftRoof.rotation.z = -0.12;
  const rightRoof = addBox(scene, [36, 1.4, 56], [x + 17, 18.9, z], roof);
  rightRoof.rotation.z = 0.12;
  addBox(scene, [2, 5, 46], [x + 33.5, 11.5, z], makeMaterial(0x687775, 0.75));
  addBox(scene, [18, 2.2, 0.7], [x - 35.2, 19, z], makeMaterial(0x243b40, 0.45));

  const labelTexture = makeTextTexture(label, 512, 128, "#f4e3a8");
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 3.8),
    new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, side: THREE.DoubleSide })
  );
  sign.position.set(x - 35, 19, z);
  sign.rotation.y = Math.PI / 2;
  scene.add(sign);
}

function createMaintenanceApron(scene: THREE.Object3D) {
  const concrete = makeMaterial(0x777f80, 0.94);
  const yellow = makeMaterial(0xe0b83e, 0.92);
  const white = makeMaterial(0xe8e9df, 0.9);
  addBox(scene, [330, 0.34, 210], [240, 0.11, 310], concrete, { cast: false });
  for (const x of [135, 205]) {
    const z = x === 135 ? 270 : 330;
    addBox(scene, [42, 0.06, 0.7], [x, 0.32, z + 17], yellow, { cast: false });
    addBox(scene, [0.7, 0.06, 34], [x - 18, 0.32, z], yellow, { cast: false });
    addBox(scene, [20, 0.05, 0.6], [x - 8, 0.33, z], white, { cast: false });
  }
  addRoadLine(scene, [
    new THREE.Vector3(78, 0.32, 210),
    new THREE.Vector3(90, 0.32, 245),
    new THREE.Vector3(110, 0.32, 280),
    new THREE.Vector3(135, 0.32, 310)
  ], 0xe6c64b, 0.5);
  createHangar(scene, 260, 370, "MAINTENANCE");
  createHangar(scene, 355, 370, "HANGAR 02");
}

function createAirportFurniture(scene: THREE.Object3D) {
  const pole = makeMaterial(0x4b5658, 0.55, 0.36);
  const glow = new THREE.MeshStandardMaterial({ color: 0xffe4af, emissive: 0xffd08a, emissiveIntensity: 2.8 });
  for (const z of [-155, -65, 65, 155]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 23, 8), pole);
    mast.position.set(132, 11.5, z);
    mast.castShadow = true;
    scene.add(mast);
    const arm = addBox(scene, [17, 0.55, 0.65], [140, 23, z], pole);
    arm.rotation.z = -0.05;
    for (let i = 0; i < 4; i += 1) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 1.3), glow);
      lamp.position.set(134 + i * 3.5, 22.4, z);
      scene.add(lamp);
    }
  }
  // Taxiway direction boards.
  const board = makeMaterial(0x173d32, 0.65);
  const signText = makeTextTexture("A  →", 256, 128, "#f6d85b");
  for (const z of [-280, 55, 310]) {
    addBox(scene, [5.8, 2.2, 0.55], [92, 1.7, z], board);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.4), new THREE.MeshBasicMaterial({ map: signText, transparent: true, side: THREE.DoubleSide }));
    label.position.set(92, 1.75, z - 0.3);
    scene.add(label);
  }
  // Static ground support vehicles.
  const vehicleBase = makeMaterial(0x3e6e69, 0.7);
  const rubber = makeMaterial(0x1d2527, 0.94);
  const amber = makeMaterial(0xffc25c, 0.4, 0.08);
  const makeVehicle = (x: number, z: number, color: THREE.Material, scale = 1, rotation = 0) => {
    const v = new THREE.Group();
    v.position.set(x, 0.2, z);
    v.rotation.y = rotation;
    v.scale.setScalar(scale);
    addBox(v, [5.6, 2, 2.6], [0, 1.5, 0], color);
    addBox(v, [2.4, 1.4, 2.4], [-0.8, 2.9, 0], makeMaterial(0x8aa1a4, 0.22, 0.1));
    for (const wx of [-1.8, 1.8]) {
      for (const wz of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.38, 10), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.65, wz);
        v.add(wheel);
      }
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), amber);
    beacon.position.set(1.8, 3.7, 0);
    v.add(beacon);
    scene.add(v);
    return v;
  };
  makeVehicle(133, 107, vehicleBase, 1.0, Math.PI / 2);
  makeVehicle(148, 150, makeMaterial(0xc5b44b, 0.68), 0.82, Math.PI / 2);
  makeVehicle(330, 175, makeMaterial(0xc8c9c2, 0.68), 1.25, 0);
  makeVehicle(350, -170, makeMaterial(0xd1d5d1, 0.68), 1.2, Math.PI);
}

export function getFictionalTerrainHeight(x: number, z: number): number {
  return fictionalTerrainHeight(x, z);
}

function rawFictionalTerrainHeight(x: number, z: number): number {
  let landmass = 0;
  for (const airport of AIRPORTS) {
    const dx = (x - airport.mapX) / 690_000;
    const dz = (z - airport.mapZ) / 560_000;
    landmass = Math.max(landmass, 1 - Math.sqrt(dx * dx + dz * dz));
  }

  const ridge = Math.sin(x * 0.000019 + Math.cos(z * 0.000011) * 1.8)
    * Math.cos(z * 0.000016 - Math.sin(x * 0.000008) * 1.4);
  const detail = Math.sin((x + z) * 0.000043) * 0.45
    + Math.cos((x - z) * 0.000031) * 0.35;
  if (landmass > 0.12) {
    const continentalRise = Math.pow(THREE.MathUtils.clamp((landmass - 0.12) / 0.88, 0, 1), 0.82);
    return 90 + continentalRise * 1750 + ridge * 250 + detail * 45;
  }
  return -2700 + landmass * 260 + ridge * 22;
}

function fictionalTerrainHeight(x: number, z: number): number {
  const raw = rawFictionalTerrainHeight(x, z);
  let height = raw;
  for (const airport of AIRPORTS) {
    const distance = Math.hypot(x - airport.mapX, z - airport.mapZ);
    // The flat core is larger than the 8 km global mesh spacing so distant runways
    // sit on the same configured elevation instead of being buried by coarse terrain.
    const flatRadius = Math.max(6_500, airport.runwayLengthM / 2 + 4_500);
    const fadeRadius = flatRadius + 8_000;
    const flatten = 1 - THREE.MathUtils.smoothstep(distance, flatRadius, fadeRadius);
    if (flatten > 0) {
      height = height * (1 - flatten) + airport.elevationM * flatten;
    }
  }
  return height;
}

function createGlobalFictionalTerrain(scene: THREE.Object3D) {
  const size = WORLD_CONFIG.sizeMetres;
  const geometry = new THREE.PlaneGeometry(size, size, 512, 512);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  const colours = new Float32Array(positions.count * 3);
  const ocean = new THREE.Color(0x315f72);
  const lowland = new THREE.Color(0x6e8a57);
  const upland = new THREE.Color(0x8e8a69);
  const mountain = new THREE.Color(0x9d9a91);

  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const height = fictionalTerrainHeight(x, z);
    positions.setY(index, height);
    const colour = height < 0
      ? ocean
      : height > 1_300
        ? mountain
        : height > 650
          ? upland
          : lowland;
    colours[index * 3] = colour.r;
    colours[index * 3 + 1] = colour.g;
    colours[index * 3 + 2] = colour.b;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 })
  );
  terrain.name = "Aurelia procedural continent terrain";
  terrain.receiveShadow = true;
  scene.add(terrain);

  const oceanSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.05, size * 1.05),
    new THREE.MeshStandardMaterial({ color: 0x28677e, roughness: 0.38, metalness: 0.08 })
  );
  oceanSurface.rotation.x = -Math.PI / 2;
  oceanSurface.position.y = 0;
  oceanSurface.name = "Aurelia ocean";
  scene.add(oceanSurface);
}

function addDistantAirport(scene: THREE.Object3D, airport: AirportConfig) {
  const airportRoot = new THREE.Group();
  airportRoot.name = `${airport.name} distant airport marker`;
  airportRoot.position.set(
    airport.mapX,
    airport.elevationM,
    airport.mapZ
  );
  const runwayMaterial = makeMaterial(0x454b4c, 0.96);
  const terminalMaterial = makeMaterial(0x9ba9a8, 0.78);
  for (let runwayIndex = 0; runwayIndex < airport.runwayCount; runwayIndex += 1) {
    const x = -140 * runwayIndex;
    const runwayHalfLength = airport.runwayLengthM / 2;
    addBox(airportRoot, [58, 0.34, airport.runwayLengthM], [x, 0.18, 0], runwayMaterial, { cast: false });
    for (const end of [-1, 1]) {
      const thresholdZ = end * (runwayHalfLength - 8);
      addBox(airportRoot, [2.2, 0.05, 45], [x - 24, 0.38, thresholdZ], makeMaterial(0xe7e9df, 0.85), { cast: false });
      addBox(airportRoot, [2.2, 0.05, 45], [x + 24, 0.38, thresholdZ], makeMaterial(0xe7e9df, 0.85), { cast: false });
    }
  }
  addBox(airportRoot, [190, 18, 56], [205, 9, 0], terminalMaterial);
  addBox(airportRoot, [196, 2.2, 62], [205, 19, 0], makeMaterial(0x45545a, 0.58, 0.12));
  const label = makeTextTexture(airport.icao, 256, 128, "#f4e3a8");
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 20),
    new THREE.MeshBasicMaterial({ map: label, transparent: true, side: THREE.DoubleSide })
  );
  sign.position.set(205, 29, -29);
  airportRoot.add(sign);
  scene.add(airportRoot);
}

export function createAirportWorld(scene: THREE.Object3D, airport: AirportConfig): AirportWorld {
  createGlobalFictionalTerrain(scene);
  AIRPORTS.filter((item) => item.id !== airport.id).forEach((item) => addDistantAirport(scene, item));

  const airportRoot = new THREE.Group();
  airportRoot.name = `${airport.name} detailed airport`;
  airportRoot.position.set(
    airport.mapX,
    airport.elevationM,
    airport.mapZ
  );

  const grassTexture = makeNoiseTexture("grass");
  const asphaltTexture = makeNoiseTexture("asphalt");
  const runwayHalfLength = airport.runwayLengthM / 2;
  const taxiwayHalfLength = Math.max(525, (airport.runwayLengthM * 0.86) / 2);
  const terrainHalfDepth = runwayHalfLength + 850;
  const terrainHalfWidth = 1_100 + airport.runwayCount * 25;
  const terrainHeight = (x: number, z: number) => {
    const lowHills = Math.sin((x + airport.seed) * 0.008) * 1.8
      + Math.cos((z - airport.seed) * 0.006) * 1.4
      + Math.sin((x + z + airport.seed) * 0.004) * 1.1;
    const distance = Math.sqrt((x / terrainHalfWidth) ** 2 + (z / terrainHalfDepth) ** 2);
    const coast = airport.environment === "coastal"
      ? THREE.MathUtils.smoothstep(distance, 0.88, 1.12)
      : 0;
    const airportFlat = (1 - THREE.MathUtils.smoothstep(Math.abs(x), 520, 680))
      * (1 - THREE.MathUtils.smoothstep(Math.abs(z), runwayHalfLength + 30, runwayHalfLength + 260));
    const cityFlat = THREE.MathUtils.smoothstep(Math.abs(x), 440, 500)
      * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 780, 860))
      * (1 - THREE.MathUtils.smoothstep(Math.abs(z), 760, 850));
    const flatten = Math.max(airportFlat, cityFlat);
    const relief = airport.environment === "highland" ? 1.9 : airport.environment === "arid" ? 0.75 : 1.25;
    return lowHills * relief * (1 - coast) * (1 - flatten)
      - airport.elevationM * coast
      - coast * 7.5;
  };

  const groundSurface = (x: number, z: number): "runway" | "pavement" | "grass" => {
    const localX = x - airport.mapX;
    const localZ = z - airport.mapZ;
    for (let index = 0; index < airport.runwayCount; index += 1) {
      if (Math.abs(localX + index * 140) <= 27 && Math.abs(localZ) <= runwayHalfLength) return "runway";
      if (Math.abs(localX + index * 140) <= 38 && Math.abs(localZ) <= runwayHalfLength + 10) return "pavement";
    }
    if (localX >= 75 && localX <= 385 && Math.abs(localZ) <= 195) return "pavement";
    if (Math.abs(localX - 78) <= 12.5 && Math.abs(localZ) <= taxiwayHalfLength) return "pavement";
    if ([-330, -70, 210].some((connectorZ) =>
      Math.abs(localZ - connectorZ) <= 10 && localX >= 52.5 && localX <= 77.5
    )) return "pavement";
    return "grass";
  };

  const localGroundHeight = (x: number, z: number) => {
    for (let index = 0; index < airport.runwayCount; index += 1) {
      const runwayX = -140 * index;
      if (Math.abs(x - runwayX) <= 27 && Math.abs(z) <= runwayHalfLength) return 0.25;
    }
    if (x >= 75 && x <= 385 && Math.abs(z) <= 195) return 0.33;
    if (Math.abs(x - 78) <= 12.5 && Math.abs(z) <= taxiwayHalfLength) return 0.27;
    if ([-330, -70, 210].some((connectorZ) =>
      Math.abs(z - connectorZ) <= 10 && x >= 52.5 && x <= 77.5
    )) return 0.23;
    if (Math.abs(x) <= 37 && Math.abs(z) <= 735) return 0.06;
    return terrainHeight(x, z);
  };

  const terrainDepth = airport.runwayLengthM + 1_700;
  const terrainGeometry = new THREE.PlaneGeometry(
    2_200,
    terrainDepth,
    220,
    Math.max(220, Math.ceil(terrainDepth / 12))
  );
  terrainGeometry.rotateX(-Math.PI / 2);
  const positions = terrainGeometry.attributes.position as THREE.BufferAttribute;
  const colours = new Float32Array(positions.count * 3);
  const grassColour = new THREE.Color(airport.environment === "arid" ? 0xa99a72 : 0x9bb17b);
  const dryColour = new THREE.Color(0xc1ad82);
  const lushColour = new THREE.Color(airport.environment === "highland" ? 0x718c65 : 0x7e9a61);
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const height = terrainHeight(x, z);
    positions.setY(index, height);
    const distance = Math.sqrt((x / terrainHalfWidth) ** 2 + (z / terrainHalfDepth) ** 2);
    const colour = airport.environment === "coastal" && distance > 0.89
      ? dryColour
      : distance < 0.5 ? lushColour : grassColour;
    colours[index * 3] = colour.r;
    colours[index * 3 + 1] = colour.g;
    colours[index * 3 + 2] = colour.b;
  }
  terrainGeometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  terrainGeometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeometry,
    new THREE.MeshStandardMaterial({
      map: grassTexture,
      bumpMap: grassTexture,
      bumpScale: 0.045,
      roughness: 1,
      vertexColors: true
    })
  );
  terrain.receiveShadow = true;
  airportRoot.add(terrain);

  createAirportGround(airportRoot, grassTexture, asphaltTexture, airport);
  const terminalRoot = new THREE.Group();
  terminalRoot.name = `${airport.name} terminal and concourse`;
  terminalRoot.scale.z = Math.max(1, (airport.gateCount * 50) / 176);
  airportRoot.add(terminalRoot);
  createTerminal(terminalRoot, airport);
  createTerminalInterior(terminalRoot, airport);
  createAirportLandside(airportRoot);
  createMaintenanceApron(airportRoot);
  createAirportFurniture(airportRoot);
  createCity(airportRoot);
  createTrees(airportRoot);
  createGrassTufts(airportRoot, terrainHeight);
  const detailedGateCount = Math.max(5, airport.gateCount);
  const gateScale = Math.max(1, (detailedGateCount * 50) / 176);
  const gatePositions = Array.from(
    { length: detailedGateCount },
    (_, index) => detailedGateCount === 1 ? 0 : -88 * gateScale + (176 * gateScale * index) / (detailedGateCount - 1)
  );
  const activeGateIndex = Math.floor(gatePositions.length / 2);
  const bridge = createJetBridge(airportRoot, gatePositions[activeGateIndex]);
  gatePositions.forEach((z, index) => {
    if (index !== activeGateIndex && index % 4 === 0) createJetBridge(airportRoot, z);
  });

  scene.add(airportRoot);

  return {
    root: airportRoot,
    bridge,
    bridgeAngle: Math.PI / 2,
    getGroundHeight: (x: number, z: number) => {
      const localX = x - airport.mapX;
      const localZ = z - airport.mapZ;
      if (Math.abs(localX) <= 1_200 && Math.abs(localZ) <= runwayHalfLength + 900) {
        return airportRoot.position.y + localGroundHeight(localX, localZ);
      }
      return fictionalTerrainHeight(x, z);
    },
    getGroundSurface: (x: number, z: number) => {
      for (const candidate of AIRPORTS) {
        const localX = x - candidate.mapX;
        const localZ = z - candidate.mapZ;
        for (let index = 0; index < candidate.runwayCount; index += 1) {
          if (Math.abs(localX + index * 140) <= 27 && Math.abs(localZ) <= candidate.runwayLengthM / 2) return "runway";
          if (Math.abs(localX + index * 140) <= 38 && Math.abs(localZ) <= candidate.runwayLengthM / 2 + 10) return "pavement";
        }
        if (localX >= 75 && localX <= 385 && Math.abs(localZ) <= 230) return "pavement";
        if (Math.abs(localX - 78) <= 12.5 && Math.abs(localZ) <= Math.max(525, candidate.runwayLengthM * 0.43)) return "pavement";
      }
      return groundSurface(x, z);
    },
    update: (delta: number, deployed: boolean, aircraftX: number, aircraftZ: number) => {
      const target = deployed ? 0 : Math.PI / 2;
      const alpha = 1 - Math.exp(-delta * 0.75);
      bridge.rotation.y += (target - bridge.rotation.y) * alpha;
      // Airport coordinates are world coordinates; the active terrain and airport root stay aligned.
      void aircraftX;
      void aircraftZ;
    }
  };
}

export function addAirportParkedAircraft(scene: THREE.Object3D) {
  const first = createAircraftModel(0x1c6775);
  first.position.set(185, 3.18, -112);
  first.rotation.y = Math.PI * 0.5;
  first.scale.setScalar(0.82);
  scene.add(first);

  const second = createAircraftModel(0xb9bfc2);
  second.position.set(188, 2.72, 112);
  second.rotation.y = Math.PI * 0.5;
  second.scale.setScalar(0.7);
  scene.add(second);

  const regional = createAircraftModel(0x9a6d3b);
  regional.position.set(335, 2.25, 302);
  regional.rotation.y = -Math.PI * 0.5;
  regional.scale.setScalar(0.58);
  scene.add(regional);
}
