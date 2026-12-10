import * as THREE from "three";

const DEG = Math.PI / 180;
const clamp = (value, min, max) => THREE.MathUtils.clamp(value, min, max);
let fuselageTextureCache;
let wingTextureCache;
let spiralTextureCache;
let glowTextureCache;
const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

function standardMaterial(color, roughness = 0.55, metalness = 0.08, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addMesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], castShadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function canvasTexture(draw, width = 1024, height = 1024) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create a procedural aircraft texture");
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function makeFuselageTexture() {
  if (fuselageTextureCache) return fuselageTextureCache;
  fuselageTextureCache = canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#e7e9e7";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(54, 68, 72, 0.24)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 55; y < height; y += 86) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(32, 54, 63, 0.86)";
    for (const band of [height * 0.29, height * 0.71]) {
      for (let x = 16; x < width; x += 42) {
        ctx.beginPath();
        ctx.roundRect(x, band, 18, 30, 8);
        ctx.fill();
      }
    }
    ctx.strokeStyle = "rgba(205, 70, 50, 0.85)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.51);
    ctx.lineTo(width, height * 0.51);
    ctx.stroke();
    ctx.fillStyle = "rgba(170, 45, 37, 0.9)";
    for (const x of [width * 0.12, width * 0.88]) {
      ctx.fillRect(x, height * 0.43, 26, height * 0.16);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    for (let x = 15; x < width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.stroke();
    }
  }, 2048, 1024);
  return fuselageTextureCache;
}

function makeWingTexture() {
  if (wingTextureCache) return wingTextureCache;
  wingTextureCache = canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#cbd1d0";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(62, 72, 73, 0.23)";
    ctx.lineWidth = 2;
    for (let y = 0; y <= height; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(230, 233, 228, 0.92)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.13);
    ctx.lineTo(width, height * 0.13);
    ctx.stroke();
    ctx.strokeStyle = "rgba(33, 39, 39, 0.65)";
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.moveTo(0, height * 0.78);
    ctx.lineTo(width, height * 0.78);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#b52d25";
    for (let i = 0; i < 12; i += 1) {
      ctx.save();
      ctx.translate(width * 0.1 + i * width * 0.067, height * 0.42);
      ctx.rotate(-0.15);
      ctx.fillRect(0, 0, 15, 70);
      ctx.restore();
    }
  }, 1024, 1024);
  return wingTextureCache;
}

function makeSpiralTexture() {
  if (spiralTextureCache) return spiralTextureCache;
  spiralTextureCache = canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#20282b";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#d7d9d4";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(width * 0.5, 0);
    ctx.bezierCurveTo(width * 0.18, height * 0.2, width * 0.82, height * 0.36, width * 0.5, height * 0.52);
    ctx.bezierCurveTo(width * 0.15, height * 0.7, width * 0.78, height * 0.83, width * 0.5, height);
    ctx.stroke();
  }, 256, 512);
  return spiralTextureCache;
}

function createFuselageGeometry() {
  const outline = [
    [0, -18.785], [0.25, -18.55], [0.78, -17.9], [1.32, -16.8],
    [1.7, -15.4], [1.9, -13.1], [1.98, -9.5], [1.98, -4],
    [1.98, 4], [1.94, 10.5], [1.78, 14.2], [1.46, 16.4],
    [0.95, 17.8], [0.45, 18.55], [0, 18.785]
  ].map(([radius, z]) => new THREE.Vector2(radius, z));
  const curve = new THREE.SplineCurve(outline);
  const profile = curve.getPoints(128);
  return new THREE.LatheGeometry(profile, 64).rotateX(Math.PI / 2);
}

function wingStation(absX, isTail = false) {
  if (isTail) {
    const t = clamp((absX - 1.3) / 5.4, 0, 1);
    const leading = 12.7 + t * 1.45;
    return { leading, chord: 4.7 - t * 2.15, dihedral: 2.9 + t * 0.12 };
  }
  const t = clamp((absX - 2.5) / 15.4, 0, 1);
  return {
    leading: -4.25 + t * 3.5,
    chord: 8.8 - t * 6.05,
    dihedral: 0.15 + t * 0.88
  };
}

function createWingGeometry(side, isTail = false) {
  const spanStart = isTail ? 1.3 : 2.5;
  const spanEnd = isTail ? 6.7 : 17.9;
  const spanSteps = isTail ? 28 : 52;
  const chordSteps = 20;
  const positions = [];
  const indices = [];
  for (const face of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= spanSteps; i += 1) {
      const t = i / spanSteps;
      const absX = spanStart + (spanEnd - spanStart) * t;
      const { leading, chord, dihedral } = wingStation(absX, isTail);
      for (let j = 0; j <= chordSteps; j += 1) {
        const c = j / chordSteps;
        const thickness = (isTail ? 0.13 : 0.11) * Math.sin(c * Math.PI) * (1 - 0.28 * t);
        const camber = 0.12 * Math.sin(c * Math.PI);
        positions.push(
          side * absX,
          dihedral + camber + face * thickness * 0.5,
          leading + chord * c
        );
      }
    }
    for (let i = 0; i < spanSteps; i += 1) {
      for (let j = 0; j < chordSteps; j += 1) {
        const a = base + i * (chordSteps + 1) + j;
        const b = a + chordSteps + 1;
        if (face === 1) indices.push(a, b, a + 1, b, b + 1, a + 1);
        else indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createPanelGeometry(points, thickness = 0.16) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    curveSegments: 2
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, thickness * 0.5, 0);
  return geometry;
}

function createGearWheel(parent, x, y, z, radius, width, materials, wheelRefs) {
  const wheel = new THREE.Group();
  wheel.name = "A320 landing gear wheel";
  wheel.position.set(x, y, z);
  parent.add(wheel);
  const tire = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius, radius, width, 28, 1),
    materials.rubber,
    [0, 0, 0],
    [0, 0, Math.PI / 2]
  );
  tire.castShadow = true;
  const hub = addMesh(
    wheel,
    new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.04, 20),
    materials.metal,
    [0, 0, 0],
    [0, 0, Math.PI / 2]
  );
  hub.castShadow = false;
  wheelRefs.push(wheel);
  return wheel;
}

function addGlowSprite(parent, color, size = 1) {
  if (!glowTextureCache) {
    glowTextureCache = canvasTexture((ctx, width, height) => {
      const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.18, "rgba(255,255,255,0.8)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }, 128, 128);
  }
  const texture = glowTextureCache;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  sprite.scale.setScalar(size);
  parent.add(sprite);
  return sprite;
}

function createEngine(parent, side, materials, engineRefs) {
  const engine = new THREE.Group();
  engine.position.set(side * 5.8, -1.15, -0.15);
  parent.add(engine);

  const nacelleProfile = [
    [0.1, -5.15], [1.1, -5.05], [1.72, -4.65], [1.88, -4.15],
    [1.9, -3.2], [1.78, -1.4], [1.66, 1.5], [1.62, 3.5],
    [1.53, 4.2], [1.12, 4.55], [0.2, 4.62], [0.2, 4.1],
    [1.25, 3.9], [1.38, 1], [1.46, -2.6], [1.45, -4.0], [0.1, -4.4]
  ].map(([radius, z]) => new THREE.Vector2(radius, z));
  const cowling = addMesh(
    engine,
    new THREE.LatheGeometry(nacelleProfile, 48).rotateX(Math.PI / 2),
    materials.engine,
    [0, 0, 0]
  );
  cowling.castShadow = true;

  const lip = addMesh(
    engine,
    new THREE.TorusGeometry(1.76, 0.14, 12, 48),
    materials.metal,
    [0, 0, -4.75]
  );
  lip.castShadow = false;

  const fanSpinner = new THREE.Group();
  fanSpinner.position.z = -4.28;
  engine.add(fanSpinner);
  addMesh(fanSpinner, new THREE.CylinderGeometry(1.42, 1.42, 0.13, 48), materials.dark, [0, 0, 0], [Math.PI / 2, 0, 0], false);
  const fanDisk = new THREE.Group();
  fanSpinner.add(fanDisk);
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.16, 0.2);
  bladeShape.bezierCurveTo(0.43, 0.48, 0.82, 0.9, 1.23, 1.12);
  bladeShape.lineTo(1.32, 0.82);
  bladeShape.bezierCurveTo(0.98, 0.62, 0.57, 0.25, 0.28, 0.03);
  bladeShape.closePath();
  const bladeGeometry = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.075, bevelEnabled: false });
  bladeGeometry.rotateX(Math.PI / 2);
  bladeGeometry.translate(0, 0.0375, 0);
  const blades = new THREE.InstancedMesh(bladeGeometry, materials.fan, 36);
  const bladeTransform = new THREE.Object3D();
  for (let i = 0; i < 36; i += 1) {
    bladeTransform.rotation.set(0, 0, (i / 36) * Math.PI * 2);
    bladeTransform.updateMatrix();
    blades.setMatrixAt(i, bladeTransform.matrix);
  }
  blades.instanceMatrix.needsUpdate = true;
  blades.castShadow = false;
  fanDisk.add(blades);
  const spinnerTexture = makeSpiralTexture();
  const spinnerMaterial = standardMaterial(0xffffff, 0.28, 0.58, { map: spinnerTexture });
  const spinner = addMesh(
    fanDisk,
    new THREE.LatheGeometry([
      new THREE.Vector2(0, -0.55),
      new THREE.Vector2(0.25, -0.48),
      new THREE.Vector2(0.52, -0.16),
      new THREE.Vector2(0.68, 0.04),
      new THREE.Vector2(0.02, 0.08)
    ], 24).rotateX(Math.PI / 2),
    spinnerMaterial,
    [0, 0, -0.02],
    [0, 0, 0],
    false
  );
  spinner.castShadow = false;

  const blurDisc = addMesh(
    fanSpinner,
    new THREE.CircleGeometry(1.3, 32),
    new THREE.MeshBasicMaterial({ color: 0x879397, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    [0, 0, -0.11],
    [Math.PI / 2, 0, 0],
    false
  );
  blurDisc.name = "fanBlurDisc";

  const reverser = new THREE.Group();
  reverser.position.z = 2.05;
  engine.add(reverser);
  const sleeve = addMesh(
    reverser,
    new THREE.CylinderGeometry(1.65, 1.58, 2.1, 40, 1, true),
    materials.engine,
    [0, 0, 0],
    [Math.PI / 2, 0, 0]
  );
  sleeve.castShadow = true;
  const blockerDoors = [];
  for (let i = 0; i < 8; i += 1) {
    const door = addMesh(
      reverser,
      new THREE.BoxGeometry(0.12, 1.05, 0.55),
      materials.dark,
      [Math.cos(i * Math.PI / 4) * 1.42, Math.sin(i * Math.PI / 4) * 1.42, 0],
      [0, 0, 0]
    );
    blockerDoors.push(door);
  }

  const pylon = addMesh(parent, new THREE.BoxGeometry(1.5, 1.3, 4.8), materials.metal, [side * 5.8, -0.1, 0.6]);
  pylon.castShadow = true;
  engineRefs.push({ fanDisk, blurDisc, reverser, blockerDoors, pylon });
  return engine;
}

function createAirframe(root, materials, refs) {
  addMesh(root, createFuselageGeometry(), materials.fuselage, [0, 0, 0]);

  const belly = addMesh(root, new THREE.SphereGeometry(1, 32, 16), materials.underside, [0, -0.78, 1.5]);
  belly.scale.set(1.78, 0.86, 11.6);

  const windows = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.095, 0.34, 0.52),
    materials.window,
    46
  );
  const dummy = new THREE.Object3D();
  for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
    const side = sideIndex === 0 ? -1 : 1;
    for (let i = 0; i < 23; i += 1) {
      const z = -10.7 + i * 0.83;
      const radius = z < -8.5 ? 1.83 : z > 14 ? 1.75 : 1.99;
      dummy.position.set(side * (radius + 0.015), 0.42, z);
      dummy.rotation.set(0, side < 0 ? -0.1 : 0.1, 0);
      dummy.updateMatrix();
      windows.setMatrixAt(sideIndex * 23 + i, dummy.matrix);
    }
  }
  windows.instanceMatrix.needsUpdate = true;
  windows.castShadow = false;
  root.add(windows);

  for (const side of [-1, 1]) {
    for (const z of [-11.4, -2.1, 8.6, 14.1]) {
      const doorFrame = addMesh(root, new THREE.BoxGeometry(0.06, 3.2, 1.45), materials.trim, [side * 1.94, 0.25, z], [0, 0, 0], false);
      doorFrame.receiveShadow = false;
    }
  }

  const cockpitGlass = standardMaterial(0x10232d, 0.1, 0.8, { color: new THREE.Color(0x10232d) });
  for (const side of [-1, 1]) {
    const window = addMesh(
      root,
      new THREE.BoxGeometry(0.78, 0.62, 0.09),
      cockpitGlass,
      [side * 0.49, 0.78, -16.25],
      [0.1, side * 0.16, side * -0.12],
      false
    );
    window.receiveShadow = false;
  }
  addMesh(root, new THREE.BoxGeometry(0.12, 0.52, 0.12), materials.trim, [0, 0.77, -16.3], [0.1, 0, 0], false);
  addMesh(root, new THREE.BoxGeometry(1.8, 0.12, 0.65), materials.dark, [0, 0.28, -15.65], [0.08, 0, 0], false);
  addMesh(root, new THREE.BoxGeometry(1.65, 0.08, 0.45), materials.dark, [0, 0.08, -15.35], [0.08, 0, 0], false);

  const verticalShape = new THREE.Shape();
  verticalShape.moveTo(0, 0);
  verticalShape.lineTo(5.2, 0);
  verticalShape.lineTo(4.5, 1.5);
  verticalShape.lineTo(2.9, 8.8);
  verticalShape.lineTo(1.8, 11.7);
  verticalShape.lineTo(-1.5, 11.2);
  verticalShape.lineTo(-1.8, 8);
  verticalShape.lineTo(-2.2, 1.2);
  verticalShape.closePath();
  const fin = addMesh(
    root,
    new THREE.ExtrudeGeometry(verticalShape, { depth: 0.42, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.12, bevelThickness: 0.08 }),
    materials.livery,
    [0, 0.25, 13],
    [0, Math.PI / 2, 0]
  );
  fin.castShadow = true;

  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(0, 4.25, 17.1);
  root.add(rudderPivot);
  addMesh(rudderPivot, new THREE.BoxGeometry(0.16, 6.6, 1.65), materials.livery, [0, 2.7, 0.6]);
  refs.rudder = rudderPivot;

  refs.thsPivot = new THREE.Group();
  refs.thsPivot.position.set(0, 3.0, 0);
  root.add(refs.thsPivot);
  for (const side of [-1, 1]) {
    addMesh(refs.thsPivot, createWingGeometry(side, true), materials.wing, [0, 0, 0]);
  }
  refs.elevators = [];
  for (const side of [-1, 1]) {
    const sign = side;
    const hingeX = sign * 3.8;
    const hingeZ = 15.65;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 3.08, hingeZ);
    refs.thsPivot.add(pivot);
    addMesh(pivot, createPanelGeometry([
      [0, -0.15], [sign * 2.7, -0.15], [sign * 2.7, 1.72], [0, 1.72]
    ]), materials.control);
    refs.elevators.push(pivot);
  }

  for (const side of [-1, 1]) {
    const wing = addMesh(root, createWingGeometry(side), materials.wing, [0, 0, 0]);
    wing.castShadow = true;
    const fence = addMesh(root, new THREE.BoxGeometry(0.13, 1.55, 2.1), materials.wing, [side * 17.45, 0.45, 1.6]);
    fence.rotation.z = side * 0.12;
    addMesh(root, new THREE.BoxGeometry(0.13, 0.95, 1.9), materials.wing, [side * 17.45, -0.48, 1.7]);

    const aileronStart = side * 12.3;
    const aileronPivot = new THREE.Group();
    const aileronStation = wingStation(Math.abs(aileronStart));
    aileronPivot.position.set(aileronStart, aileronStation.dihedral + 0.08, aileronStation.leading + aileronStation.chord * 0.68);
    root.add(aileronPivot);
    addMesh(aileronPivot, createPanelGeometry([
      [0, 0], [side * 5.1, 0], [side * 5.1, 1.62], [0, 1.62]
    ]), materials.control);
    refs.ailerons.push({ side, pivot: aileronPivot });

    const flapPivot = new THREE.Group();
    flapPivot.position.set(side * 4.8, 0.04, 4.2);
    root.add(flapPivot);
    addMesh(flapPivot, createPanelGeometry([
      [0, 0], [side * 7.7, 0], [side * 7.7, 2.72], [0, 2.72]
    ], 0.22), materials.wing);
    refs.flaps.push({ side, pivot: flapPivot });

    const slatPivot = new THREE.Group();
    slatPivot.position.set(side * 4.2, 0.02, -3.5);
    root.add(slatPivot);
    addMesh(slatPivot, createPanelGeometry([
      [0, -1.3], [side * 11.9, -1.3], [side * 11.9, 0], [0, 0]
    ], 0.13), materials.metal);
    refs.slats.push({ side, pivot: slatPivot });

    for (let i = 0; i < 5; i += 1) {
      const start = 6.6 + i * 1.25;
      const spoiler = new THREE.Group();
      const { leading, chord } = wingStation(start);
      spoiler.position.set(side * start, 0.1, leading + chord * 0.5);
      root.add(spoiler);
      addMesh(spoiler, createPanelGeometry([
        [0, -0.03], [side * 0.88, -0.03], [side * 0.88, 1.02], [0, 1.02]
      ], 0.12), materials.control);
      refs.spoilers.push(spoiler);
    }

    const slatTrackMaterial = materials.metal;
    for (const trackX of [side * 5.0, side * 9.0, side * 13.0]) {
      const track = addMesh(
        root,
        new THREE.BoxGeometry(0.15, 0.18, 1.05),
        slatTrackMaterial,
        [trackX, -0.17, -3.0]
      );
      track.castShadow = false;
    }
    for (const trackX of [side * 6.0, side * 10.0, side * 13.7]) {
      addMesh(root, new THREE.BoxGeometry(0.18, 0.22, 1.75), materials.metal, [trackX, -0.52, 5.2]);
    }

    createEngine(root, side, materials, refs.engines);
  }

  const pitotMaterial = materials.metal;
  for (const side of [-1, 1]) {
    const pitot = new THREE.Group();
    pitot.position.set(side * 1.78, 0.7, -14.9);
    pitot.rotation.x = Math.PI / 2;
    root.add(pitot);
    addMesh(pitot, new THREE.CylinderGeometry(0.035, 0.055, 0.68, 8), pitotMaterial, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
    addMesh(root, new THREE.CylinderGeometry(0.025, 0.04, 1.1, 8), pitotMaterial, [side * 1.72, -0.3, -15.2], [Math.PI / 2, 0, side * 0.2]);
  }
  for (const z of [-2.7, 2.8, 7.6, 11.6]) {
    addMesh(root, new THREE.ConeGeometry(0.11, 0.75, 8), materials.metal, [0, 1.9, z], [Math.PI, 0, 0], false);
  }
  addMesh(root, new THREE.ConeGeometry(0.06, 1.35, 8), materials.metal, [0, -1.0, 12.2], [0, 0, 0], false);

  const liveryStripe = addMesh(root, new THREE.BoxGeometry(0.035, 0.18, 23), materials.livery, [0, -0.18, -0.1], [0, 0, 0], false);
  liveryStripe.receiveShadow = false;
  const emblem = addMesh(root, new THREE.BoxGeometry(0.06, 1.2, 4.2), materials.livery, [0, 1.0, 16.1], [0, 0, 0], false);
  emblem.receiveShadow = false;
}

function createLandingGear(root, materials, refs) {
  const noseBayDoor = new THREE.Group();
  noseBayDoor.position.set(0, -1.8, -12.35);
  root.add(noseBayDoor);
  addMesh(noseBayDoor, new THREE.BoxGeometry(1.35, 0.12, 2.15), materials.underside, [0, 0, 0]);
  refs.gearDoors.push({ pivot: noseBayDoor, axis: "x", direction: 1, maxAngle: 1.08 });

  const noseGear = new THREE.Group();
  noseGear.position.set(0, -1.15, -13.1);
  root.add(noseGear);
  const noseStrut = addMesh(noseGear, new THREE.CylinderGeometry(0.1, 0.16, 2.35, 12), materials.metal, [0, -1.25, 0]);
  noseStrut.castShadow = true;
  const noseOleo = addMesh(noseGear, new THREE.CylinderGeometry(0.065, 0.09, 0.78, 12), materials.oleo, [0, -0.82, 0]);
  noseOleo.castShadow = false;
  const noseSteer = new THREE.Group();
  noseSteer.position.set(0, -1.95, 0);
  noseGear.add(noseSteer);
  addMesh(noseSteer, new THREE.BoxGeometry(0.13, 0.9, 0.13), materials.metal, [0, 0.45, 0]);
  const noseWheels = [];
  createGearWheel(noseSteer, -0.28, -0.1, 0, 0.38, 0.22, materials, noseWheels);
  createGearWheel(noseSteer, 0.28, -0.1, 0, 0.38, 0.22, materials, noseWheels);
  refs.noseGear = noseGear;
  refs.noseOleo = noseOleo;
  refs.noseSteer = noseSteer;
  refs.wheels.push(...noseWheels);

  for (const side of [-1, 1]) {
    const bayDoor = new THREE.Group();
    bayDoor.position.set(side * 3.8, -1.65, 3.8);
    root.add(bayDoor);
    addMesh(bayDoor, new THREE.BoxGeometry(1.55, 0.13, 3.1), materials.underside, [side * 0.1, 0, 0]);
    refs.gearDoors.push({ pivot: bayDoor, axis: "z", direction: side, maxAngle: 0.72 });

    const mainGear = new THREE.Group();
    mainGear.position.set(side * 3.8, -1.3, 3.8);
    root.add(mainGear);
    mainGear.rotation.z = side * 0.08;
    const oleo = addMesh(mainGear, new THREE.CylinderGeometry(0.14, 0.22, 1.72, 14), materials.metal, [side * 0.12, -0.86, 0]);
    oleo.castShadow = true;
    const oleoChrome = addMesh(mainGear, new THREE.CylinderGeometry(0.09, 0.12, 0.82, 12), materials.oleo, [side * 0.12, -1.31, 0]);
    oleoChrome.castShadow = false;
    const bogie = new THREE.Group();
    bogie.position.set(side * 0.16, -1.71, 0);
    mainGear.add(bogie);
    addMesh(bogie, new THREE.BoxGeometry(1.42, 0.28, 0.3), materials.metal, [0, 0, 0]);
    const wheels = [];
    createGearWheel(bogie, -0.43, 0, 0, 0.58, 0.28, materials, wheels);
    createGearWheel(bogie, 0.43, 0, 0, 0.58, 0.28, materials, wheels);
    const scissorUpper = addMesh(mainGear, new THREE.BoxGeometry(0.1, 0.78, 0.12), materials.metal, [side * 0.24, -1.15, 0]);
    scissorUpper.rotation.z = side * -0.35;
    const scissorLower = addMesh(mainGear, new THREE.BoxGeometry(0.1, 0.78, 0.12), materials.metal, [side * 0.32, -1.55, 0]);
    scissorLower.rotation.z = side * 0.35;
    refs.mainGear.push({ group: mainGear, oleo: oleoChrome, bogie, wheels, side });
    refs.wheels.push(...wheels);
  }
  refs.noseWheels = noseWheels;
}

function setLandingGearExtension(refs, progress) {
  const gearProgress = smooth(progress);
  const retraction = 1 - gearProgress;
  refs.noseGear.position.y = -1.15 + retraction * 0.68;
  refs.noseGear.rotation.x = retraction * 0.78;
  refs.mainGear.forEach(({ group, side }) => {
    group.position.y = -1.3 + retraction * 0.48;
    group.rotation.z = -side * retraction * 0.86;
    group.rotation.x = -retraction * 0.44;
  });
  refs.gearDoors.forEach(({ pivot, axis, direction, maxAngle }) => {
    pivot.rotation[axis] = direction * maxAngle * smooth(
      gearProgress < 0.82 ? gearProgress / 0.82 : (1 - gearProgress) / 0.18
    );
  });
}

export function createAirbusA320LandingGear() {
  const group = new THREE.Group();
  group.name = "A320neo retractable landing gear";
  const materials = {
    fairing: standardMaterial(0xb0b9ba, 0.58, 0.16),
    steel: standardMaterial(0x58666a, 0.34, 0.68),
    chrome: standardMaterial(0xc8cece, 0.2, 0.82),
    rubber: standardMaterial(0x15191a, 0.94),
    rim: standardMaterial(0x7d898a, 0.38, 0.72)
  };

  const wheelRefs = [];
  const doors = [];
  const upAxis = new THREE.Vector3(0, 1, 0);
  const addStrut = (parent, start, end, radiusTop, radiusBottom, material, name) => {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = to.clone().sub(from);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, direction.length(), 14),
      material
    );
    mesh.name = name;
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(upAxis, direction.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addWheel = (parent, x, y, radius, width, name) => {
    const wheel = new THREE.Group();
    wheel.name = name;
    wheel.position.set(x, y, 0);
    parent.add(wheel);

    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.77, radius * 0.23, 14, 32),
      materials.rubber
    );
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    const sidewall = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.76, radius * 0.76, width * 0.72, 28),
      materials.rubber
    );
    sidewall.rotation.z = Math.PI / 2;
    sidewall.castShadow = true;
    wheel.add(sidewall);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 0.84, 24),
      materials.rim
    );
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, width * 0.94, 20),
      materials.chrome
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    wheelRefs.push(wheel);
    return wheel;
  };

  const addDoor = (name, side, position, size, offsetX) => {
    const pivot = new THREE.Group();
    pivot.name = `${name} bay door hinge`;
    pivot.position.set(...position);
    group.add(pivot);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(...size), materials.fairing);
    panel.name = `${name} bay door`;
    panel.position.x = side * offsetX;
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);
    doors.push({ pivot, side });
  };

  for (const side of [-1, 1]) {
    const fairing = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), materials.fairing);
    fairing.name = "A320neo main gear wing-root fairing";
    fairing.position.set(side * 3.8, 0.98, -3.0);
    fairing.scale.set(0.62, 0.23, 0.98);
    fairing.castShadow = true;
    group.add(fairing);

    const gear = new THREE.Group();
    gear.name = side < 0 ? "A320neo left main gear" : "A320neo right main gear";
    gear.position.set(side * 3.8, 1.1, -3.0);
    group.add(gear);

    addStrut(gear, [0, 0, 0], [side * 0.16, -2.7, 0], 0.2, 0.17, materials.steel, "main gear shock strut");
    addStrut(gear, [side * 0.16, -2.25, 0.04], [side * 0.18, -3.94, 0.04], 0.09, 0.075, materials.chrome, "main gear oleo piston");
    addStrut(gear, [side * 0.18, -3.86, 0], [side * 0.18, -4.1, 0], 0.11, 0.11, materials.steel, "main gear axle fork");
    addStrut(gear, [-side * 0.58, -0.12, 0.45], [side * 0.16, -2.55, 0.12], 0.064, 0.064, materials.steel, "main gear drag brace");
    addStrut(gear, [-side * 0.48, -0.12, -0.34], [side * 0.16, -2.55, 0.08], 0.055, 0.055, materials.chrome, "main gear side brace");

    const bogie = new THREE.Group();
    bogie.name = "A320neo twin-wheel main bogie";
    bogie.position.set(side * 0.18, -4.17, 0);
    gear.add(bogie);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.22, 0.28), materials.steel);
    beam.name = "main bogie axle beam";
    beam.castShadow = true;
    bogie.add(beam);
    addWheel(bogie, -0.39, 0, 0.49, 0.24, "A320neo main gear wheel");
    addWheel(bogie, 0.39, 0, 0.49, 0.24, "A320neo main gear wheel");
    gear.userData.bogie = bogie;
    gear.userData.side = side;

    addDoor("main gear", side, [side * 0.12, -0.365, -3.0], [1.55, 0.045, 3.45], 0.72);
  }

  const noseFairing = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), materials.fairing);
  noseFairing.name = "A320neo nose gear fairing";
  noseFairing.position.set(0, -0.2, -13.15);
  noseFairing.scale.set(0.42, 0.18, 1.12);
  noseFairing.castShadow = true;
  group.add(noseFairing);

  const noseGear = new THREE.Group();
  noseGear.name = "A320neo nose gear";
  noseGear.position.set(0, -0.3, -13.1);
  group.add(noseGear);
  addStrut(noseGear, [0, 0, 0], [0, -2.48, 0], 0.15, 0.12, materials.steel, "nose gear shock strut");
  addStrut(noseGear, [0, -1.72, 0.035], [0, -2.8, 0.035], 0.08, 0.07, materials.chrome, "nose gear oleo piston");
  addStrut(noseGear, [0, -2.61, 0], [0, -2.92, 0], 0.09, 0.09, materials.steel, "nose gear fork");
  addStrut(noseGear, [-0.38, -0.18, 0.28], [0, -2.48, 0.08], 0.047, 0.047, materials.steel, "nose gear drag brace");
  const noseAxle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.18), materials.steel);
  noseAxle.name = "nose gear axle";
  noseAxle.position.set(0, -2.97, 0);
  noseAxle.castShadow = true;
  noseGear.add(noseAxle);
  addWheel(noseGear, -0.25, -2.97, 0.32, 0.19, "A320neo nose gear wheel");
  addWheel(noseGear, 0.25, -2.97, 0.32, 0.19, "A320neo nose gear wheel");

  for (const side of [-1, 1]) {
    addDoor("nose gear", side, [side * 0.08, -0.365, -15.0], [0.72, 0.045, 3.2], 0.33);
  }

  return {
    group,
    setExtension(progress) {
      const extension = smooth(progress);
      const retraction = 1 - extension;
      noseGear.position.y = -0.3 + retraction * 0.7;
      noseGear.rotation.x = retraction * 1.45;
      group.children.forEach((child) => {
        const side = child.userData.side;
        if (side === -1 || side === 1) {
          child.position.y = 1.1 + retraction * 1.0;
          child.rotation.set(-retraction * 0.55, 0, -side * retraction * 1.25, "ZYX");
          child.userData.bogie.rotation.x = retraction * 0.65;
        }
      });
      const doorOpening = smooth(Math.min(extension / 0.2, 1))
        * smooth(Math.min((1 - extension) / 0.2, 1));
      doors.forEach(({ pivot, side }) => {
        pivot.rotation.z = -side * doorOpening * 0.85;
      });
    },
    spinWheels(deltaAngle) {
      for (const wheel of wheelRefs) wheel.rotation.x += deltaAngle;
    }
  };
}

function createDoorsAndRat(root, materials, refs) {
  for (const side of [-1, 1]) {
    for (const z of [-11.45, 8.5]) {
      const door = new THREE.Group();
      door.position.set(side * 1.92, 0.24, z);
      root.add(door);
      addMesh(door, new THREE.BoxGeometry(0.12, 3.0, 1.35), materials.trim, [side * 0.06, 0, 0]);
      refs.cabinDoors.push({ pivot: door, side });
    }
    const cargoDoor = new THREE.Group();
    cargoDoor.position.set(side * 1.92, -0.7, 4.7);
    root.add(cargoDoor);
    addMesh(cargoDoor, new THREE.BoxGeometry(0.12, 1.35, 2.4), materials.dark, [side * 0.04, 0, 0]);
    refs.cargoDoors.push({ pivot: cargoDoor, side });
  }

  const rat = new THREE.Group();
  rat.position.set(0, -1.5, 7.4);
  root.add(rat);
  const hub = addMesh(rat, new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10), materials.metal, [0, 0, 0], [Math.PI / 2, 0, 0]);
  hub.castShadow = false;
  const rotor = new THREE.Group();
  rat.add(rotor);
  for (let i = 0; i < 4; i += 1) {
    const blade = addMesh(rotor, new THREE.BoxGeometry(0.12, 1.15, 0.08), materials.metal, [0, 0.64, 0]);
    blade.rotation.z = (i * Math.PI) / 2;
    blade.castShadow = false;
  }
  rat.visible = false;
  refs.rat = rat;
}

function createLights(root, materials, refs) {
  const lights = new THREE.Group();
  root.add(lights);
  const addEmitter = (position, color, intensity, distance, size = 0.8) => {
    const housing = addMesh(lights, new THREE.SphereGeometry(0.16, 12, 8), materials.lightHousing, position, [0, 0, 0], false);
    housing.material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.8,
      roughness: 0.25
    });
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(...position);
    lights.add(light);
    const sprite = addGlowSprite(lights, color, size);
    sprite.position.set(...position);
    return { light, sprite, housing };
  };
  const nav = [
    addEmitter([-17.65, 0.18, 0.2], 0xff293a, 2.8, 90, 1.5),
    addEmitter([17.65, 0.18, 0.2], 0x2dff7a, 2.8, 90, 1.5)
  ];
  const strobes = [
    addEmitter([-17.65, 0.2, 0.25], 0xffffff, 3.4, 120, 1.8),
    addEmitter([17.65, 0.2, 0.25], 0xffffff, 3.4, 120, 1.8),
    addEmitter([0, 0.15, 18.0], 0xffffff, 2.8, 100, 1.5)
  ];
  const beacons = [
    addEmitter([0, 2.08, 1.5], 0xff3328, 2.5, 80, 1.7),
    addEmitter([0, 2.0, 16.5], 0xff3328, 2.5, 80, 1.7)
  ];
  const landing = [];
  for (const side of [-1, 1]) {
    const spot = new THREE.SpotLight(0xfff1d5, 0, 220, 0.32, 0.6, 1.4);
    spot.position.set(side * 7.5, -0.1, -2.7);
    spot.target.position.set(side * 7.5, -1, -45);
    lights.add(spot, spot.target);
    const sprite = addGlowSprite(lights, 0xffe6bc, 0.8);
    sprite.position.copy(spot.position);
    landing.push({ light: spot, sprite });
  }
  const taxi = addEmitter([0, -0.15, -17.5], 0xfff2d2, 0, 80, 0.9);
  const logo = [
    addEmitter([-0.8, 8.8, 16.6], 0x8bc4ff, 0, 45, 1.0),
    addEmitter([0.8, 8.8, 16.6], 0x8bc4ff, 0, 45, 1.0)
  ];
  refs.lights = { nav, strobes, beacons, landing, taxi, logo };
}

function makeMaterials(liveryColor) {
  const fuselageMap = makeFuselageTexture();
  const wingMap = makeWingTexture();
  return {
    fuselage: standardMaterial(0xffffff, 0.38, 0.16, { map: fuselageMap, metalness: 0.12 }),
    wing: standardMaterial(0xffffff, 0.52, 0.28, { map: wingMap }),
    livery: standardMaterial(liveryColor, 0.4, 0.12),
    underside: standardMaterial(0x9ca8aa, 0.62, 0.12),
    control: standardMaterial(0x9ca5a5, 0.54, 0.22, { map: wingMap }),
    metal: standardMaterial(0x64757a, 0.33, 0.62),
    oleo: standardMaterial(0xc5cacc, 0.2, 0.85),
    trim: standardMaterial(0x8b9697, 0.48, 0.32),
    dark: standardMaterial(0x172329, 0.32, 0.24),
    window: standardMaterial(0x1b303a, 0.18, 0.55),
    engine: standardMaterial(0xcbd0cf, 0.42, 0.26),
    fan: standardMaterial(0x818b8c, 0.34, 0.68),
    rubber: standardMaterial(0x161b1d, 0.92),
    lightHousing: standardMaterial(0xe4e8e4, 0.24, 0.3)
  };
}

/**
 * Builds a procedural metre-scale A320-200.
 * Local axes: nose -Z, wings +/-X, up +Y; origin is at the wing-root/CG datum.
 */
export function createAirbusA320(liveryColor = 0x1f7582, options = {}) {
  const aircraft = new THREE.Group();
  aircraft.name = "Airbus A320-200";
  const materials = makeMaterials(liveryColor);
  const refs = {
    ailerons: [],
    elevators: [],
    flaps: [],
    slats: [],
    spoilers: [],
    gearDoors: [],
    mainGear: [],
    wheels: [],
    noseWheels: [],
    cabinDoors: [],
    cargoDoors: [],
    engines: [],
    lights: null,
    rudder: null,
    thsPivot: null,
    noseGear: null,
    noseOleo: null,
    noseSteer: null,
    rat: null
  };

  createAirframe(aircraft, materials, refs);
  createLandingGear(aircraft, materials, refs);
  createDoorsAndRat(aircraft, materials, refs);
  if (options.lights !== false) createLights(aircraft, materials, refs);

  let gearProgress = 1;
  let noseLoad = 0;
  let leftLoad = 0;
  let rightLoad = 0;
  let engineN1 = 0;
  let lightClock = 0;

  const controller = {
    setAilerons(rollInput) {
      const input = clamp(rollInput, -1, 1) * 22 * DEG;
      for (const { side, pivot } of refs.ailerons) pivot.rotation.x = -side * input;
    },
    setElevators(pitchInput) {
      const input = clamp(pitchInput, -1, 1) * 24 * DEG;
      for (const pivot of refs.elevators) pivot.rotation.x = input;
    },
    setRudder(yawInput) {
      refs.rudder.rotation.y = clamp(yawInput, -1, 1) * 25 * DEG;
    },
    setHorizontalTrim(angle) {
      refs.thsPivot.rotation.x = clamp(angle, -8 * DEG, 8 * DEG);
    },
    setFlaps(stage) {
      const amount = smooth(stage);
      for (const { pivot } of refs.flaps) {
        pivot.position.z = 4.2 + amount * 0.82;
        pivot.position.y = 0.04 - amount * 0.22;
        pivot.rotation.x = amount * 28 * DEG;
      }
      for (const { pivot } of refs.slats) {
        pivot.position.z = -3.5 - amount * 0.36;
        pivot.position.y = 0.02 + amount * 0.08;
        pivot.rotation.x = -amount * 5 * DEG;
      }
    },
    setSpoilers(deployAmount) {
      const amount = smooth(deployAmount);
      refs.spoilers.forEach((pivot, index) => {
        pivot.rotation.x = (index % 2 === 0 ? 1 : 0.92) * amount * 48 * DEG;
      });
    },
    setGearExtension(progress) {
      gearProgress = smooth(progress);
      setLandingGearExtension(refs, gearProgress);
    },
    setGearCompression(nose, left, right) {
      noseLoad = smooth(nose);
      leftLoad = smooth(left);
      rightLoad = smooth(right);
      refs.noseOleo.scale.y = 1 - noseLoad * 0.24;
      refs.noseOleo.position.y = -0.82 + noseLoad * 0.22;
      refs.noseSteer.position.y = -1.95 + noseLoad * 0.28;
      refs.mainGear.forEach(({ side, oleo, bogie }) => {
        const load = side < 0 ? leftLoad : rightLoad;
        oleo.scale.y = 1 - load * 0.28;
        oleo.position.y = -1.31 + load * 0.18;
        bogie.position.y = -1.71 + load * 0.35;
      });
    },
    setSteering(angle) {
      refs.noseSteer.rotation.y = clamp(angle, -75 * DEG, 75 * DEG);
    },
    spinWheels(deltaAngle) {
      for (const wheel of refs.wheels) wheel.rotation.x += deltaAngle;
    },
    updateEngines(n1Rpm, deltaTime) {
      const target = clamp(n1Rpm, 0, 100);
      const dt = clamp(deltaTime, 0, 0.1);
      engineN1 += (target - engineN1) * (1 - Math.exp(-dt * 2.6));
      const radiansPerSecond = (engineN1 / 100) * 150;
      refs.engines.forEach(({ fanDisk, blurDisc }) => {
        fanDisk.rotation.z -= radiansPerSecond * dt;
        blurDisc.material.opacity = THREE.MathUtils.smoothstep(engineN1, 75, 100) * 0.22;
      });
    },
    setThrustReversers(deployAmount) {
      const amount = smooth(deployAmount);
      refs.engines.forEach(({ reverser, blockerDoors }) => {
        reverser.position.z = 2.05 + amount * 0.85;
        blockerDoors.forEach((door, index) => {
          door.rotation.x = amount * (index % 2 === 0 ? 0.72 : -0.72);
        });
      });
    },
    setDoors(cabinOpen, cargoOpen) {
      refs.cabinDoors.forEach(({ pivot, side }) => {
        pivot.rotation.z = (cabinOpen ? 1 : 0) * -side * 1.05;
      });
      refs.cargoDoors.forEach(({ pivot, side }) => {
        pivot.rotation.z = (cargoOpen ? 1 : 0) * -side * 0.95;
      });
    },
    setRAT(deployed) {
      refs.rat.visible = Boolean(deployed);
      refs.rat.rotation.x = deployed ? -0.52 : 0;
    },
    updateLights(elapsedTime, masterSwitches = {}) {
      if (!refs.lights) return;
      lightClock = elapsedTime;
      const switches = {
        nav: masterSwitches.nav ?? true,
        strobe: masterSwitches.strobe ?? true,
        beacon: masterSwitches.beacon ?? true,
        landing: masterSwitches.landing ?? false,
        taxi: masterSwitches.taxi ?? false,
        logo: masterSwitches.logo ?? true
      };
      const flash = (time, offset = 0) => {
        const cycle = (time + offset) % 1;
        return cycle < 0.085 || (cycle > 0.16 && cycle < 0.245) ? 1 : 0;
      };
      for (const emitter of refs.lights.nav) {
        emitter.light.intensity = switches.nav ? 2.8 : 0;
        emitter.sprite.visible = switches.nav;
      }
      refs.lights.strobes.forEach((emitter, index) => {
        const active = switches.strobe ? flash(lightClock, index === 1 ? 0.02 : 0) : 0;
        emitter.light.intensity = active * 4.2;
        emitter.sprite.visible = active > 0;
      });
      refs.lights.beacons.forEach((emitter, index) => {
        const active = switches.beacon ? (Math.sin((lightClock * 2 + index * 0.5) * Math.PI) > 0.94 ? 1 : 0) : 0;
        emitter.light.intensity = active * 3.8;
        emitter.sprite.visible = active > 0;
      });
      refs.lights.landing.forEach(({ light, sprite }) => {
        light.intensity = switches.landing ? 5.5 : 0;
        sprite.visible = switches.landing;
      });
      refs.lights.taxi.light.intensity = switches.taxi ? 2.8 : 0;
      refs.lights.taxi.sprite.visible = switches.taxi;
      refs.lights.logo.forEach((emitter) => {
        emitter.light.intensity = switches.logo ? 0.9 : 0;
        emitter.sprite.visible = switches.logo;
      });
    },
    get gearExtension() {
      return gearProgress;
    },
    get engineN1() {
      return engineN1;
    },
    get gearLoads() {
      return { nose: noseLoad, left: leftLoad, right: rightLoad };
    }
  };

  controller.setGearExtension(1);
  controller.setGearCompression(0, 0, 0);
  controller.setFlaps(0);
  controller.updateLights(0, { landing: false, taxi: false });

  return { aircraft, controller };
}

export default createAirbusA320;
