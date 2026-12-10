<<<<<<< HEAD
import * as THREE from "three";

const AIRCRAFT_DIMENSIONS = {
  length: 37.57,
  wingspan: 35.8,
  height: 11.76,
  fuselageDiameter: 3.95,
  horizontalTailSpan: 12.45,
  engineSpacing: 11.51,
  mainGearTrack: 7.59,
  noseToMainGear: 12.64,
  noseToNoseGear: 5.07
} as const;

function material(
  color: THREE.ColorRepresentation,
  roughness = 0.52,
  metalness = 0.06
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addMesh(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  mat: THREE.Material,
  position: [number, number, number],
  rotation?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a horizontal lifting surface from its actual planform outline.
 * Input points use aircraft coordinates (x span, z chord); the aircraft nose
 * is -Z. Extruding along local Z and rotating -90 degrees makes thickness Y.
 */
function addHorizontalSurface(
  parent: THREE.Group,
  points: Array<[number, number]>,
  thickness: number,
  y: number,
  mat: THREE.Material,
  bevel = 0.12
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], -points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    shape.lineTo(points[i][0], -points[i][1]);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel * 0.45,
    curveSegments: 4
  });
  return addMesh(parent, geometry, mat, [0, y, 0], [-Math.PI / 2, 0, 0]);
}

function addFuselageStripe(parent: THREE.Group, side: -1 | 1, zStart: number, zEnd: number, y: number, mat: THREE.Material) {
  const points: THREE.Vector3[] = [];
  const radius = AIRCRAFT_DIMENSIONS.fuselageDiameter / 2;
  for (let i = 0; i <= 30; i += 1) {
    const z = zStart + (zEnd - zStart) * (i / 30);
    const axial = Math.abs(z);
    let localRadius = radius;
    if (axial > 13) localRadius -= Math.min(0.48, (axial - 13) * 0.12);
    const x = side * Math.sqrt(Math.max(0, localRadius * localRadius - y * y));
    points.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const stripe = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.065, 6, false), mat);
  stripe.castShadow = false;
  stripe.receiveShadow = false;
  parent.add(stripe);
}

function addDoor(parent: THREE.Group, side: -1 | 1, z: number, isExit = false) {
  const edge = material(0x9ca7a8, 0.72);
  const inset = material(0xd7dedc, 0.72);
  const x = side * 1.94;
  const width = isExit ? 0.78 : 1.02;
  const height = isExit ? 1.9 : 2.25;
  addMesh(parent, new THREE.BoxGeometry(0.07, height + 0.12, width + 0.12), edge, [x, 0.02, z]);
  addMesh(parent, new THREE.BoxGeometry(0.075, height, width), inset, [x + side * 0.018, 0.02, z]);
  addMesh(parent, new THREE.BoxGeometry(0.04, 0.22, 0.09), material(0x34464c, 0.4), [x + side * 0.06, 0.5, z - width * 0.3]);
}

function addPassengerWindows(parent: THREE.Group, side: -1 | 1) {
  const windowMaterial = new THREE.MeshStandardMaterial({
    color: 0x172e3b,
    roughness: 0.2,
    metalness: 0.18
  });
  const windowGeometry = new THREE.SphereGeometry(1, 10, 8);
  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, 29);
  const dummy = new THREE.Object3D();
  let count = 0;

  for (let i = 0; i < 29; i += 1) {
    const z = -10.05 + i * 0.76;
    // Leave clear space for the forward/aft doors and both over-wing exits.
    const blocked = [-12.0, -1.85, 0.3, 12.4].some((doorZ) => Math.abs(z - doorZ) < (Math.abs(doorZ) < 3 ? 0.9 : 1.1));
    if (blocked) continue;
    dummy.position.set(side * 1.91, 0.48, z);
    dummy.scale.set(0.065, 0.145, 0.225);
    dummy.rotation.z = side * 0.05;
    dummy.updateMatrix();
    windows.setMatrixAt(count++, dummy.matrix);
  }
  windows.count = count;
  windows.instanceMatrix.needsUpdate = true;
  windows.castShadow = false;
  windows.receiveShadow = false;
  parent.add(windows);
}

function addCockpit(parent: THREE.Group) {
  const glass = new THREE.MeshStandardMaterial({
    color: 0x10242f,
    roughness: 0.16,
    metalness: 0.24
  });
  const seal = material(0x657277, 0.65, 0.12);

  // Four forward windscreen panes and two side panes, following the A320 nose profile.
  const frontPanes = [-0.73, -0.245, 0.245, 0.73];
  for (const x of frontPanes) {
    const pane = addMesh(
      parent,
      new THREE.BoxGeometry(0.43, 0.62, 0.09),
      glass,
      [x * 0.9, 1.17, -15.95],
      [-0.17, x * 0.09, 0]
    );
    pane.castShadow = false;
    addMesh(parent, new THREE.BoxGeometry(0.48, 0.045, 0.1), seal, [x, 1.61, -16.62], [-0.17, x * 0.09, 0]);
  }
  for (const side of [-1, 1] as const) {
    addMesh(
      parent,
      new THREE.BoxGeometry(0.1, 0.58, 0.52),
      glass,
      [side * 1.25, 0.96, -15.1],
      [0, side * 0.2, 0.05]
    );
  }
  // A slim radome joint line and lower nose sensor keep the forward profile legible.
  const noseSeam = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.018, 6, 48),
    material(0x9da7a7, 0.7)
  );
  noseSeam.position.set(0, 0, -16.25);
  noseSeam.scale.set(1, 0.92, 1);
  parent.add(noseSeam);
  addMesh(parent, new THREE.SphereGeometry(0.09, 10, 8), material(0x1c2a30, 0.3), [0, -0.98, -17.45]);
}

function addEngine(parent: THREE.Group, side: -1 | 1, engineMat: THREE.Material, metalMat: THREE.Material) {
  const x = side * (AIRCRAFT_DIMENSIONS.engineSpacing / 2);
  const y = -1.57;
  const frontZ = -1.75;
  const rearZ = 2.75;
  const engineLength = rearZ - frontZ;
  const centreZ = (frontZ + rearZ) / 2;
  const fanDark = material(0x0d151a, 0.3, 0.28);

  // CFM56-5B-style nacelle: rounded intake lip, cylindrical fan case and tapered exhaust.
  addMesh(
    parent,
    new THREE.CylinderGeometry(0.98, 1.09, engineLength, 36, 1),
    engineMat,
    [x, y, centreZ],
    [Math.PI / 2, 0, 0]
  );
  const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(1.015, 0.105, 12, 40), metalMat);
  intakeLip.position.set(x, y, frontZ + 0.08);
  intakeLip.castShadow = true;
  parent.add(intakeLip);

  addMesh(
    parent,
    new THREE.CylinderGeometry(0.91, 0.91, 0.075, 32),
    fanDark,
    [x, y, frontZ + 0.18],
    [Math.PI / 2, 0, 0]
  );

  // Fan blades are deliberately visible through the intake rather than a flat black disc.
  const bladeMat = material(0x9ba6a5, 0.32, 0.42);
  const bladeGeometry = new THREE.BoxGeometry(0.57, 0.075, 0.035);
  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2;
    const blade = addMesh(
      parent,
      bladeGeometry,
      bladeMat,
      [
        x + Math.cos(angle) * 0.47,
        y + Math.sin(angle) * 0.47,
        frontZ + 0.13
      ],
      [0, 0, angle]
    );
    blade.castShadow = false;
    blade.receiveShadow = false;
  }
  const spinner = addMesh(
    parent,
    new THREE.ConeGeometry(0.29, 0.56, 18),
    metalMat,
    [x, y, frontZ + 0.12],
    [-Math.PI / 2, 0, 0]
  );
  spinner.castShadow = false;

  // Exhaust centrebody and nozzle.
  addMesh(
    parent,
    new THREE.CylinderGeometry(0.69, 0.78, 0.18, 26),
    fanDark,
    [x, y, rearZ - 0.05],
    [Math.PI / 2, 0, 0]
  );
  const exhaustRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.055, 10, 32), metalMat);
  exhaustRing.position.set(x, y, rearZ - 0.12);
  parent.add(exhaustRing);

  // Pylon rises from the fan case to the lower wing skin.
  addMesh(parent, new THREE.BoxGeometry(1.25, 1.18, 3.6), metalMat, [x, -0.62, 0.5]);

  // Three flap-track fairings taper aft below each wing.
  for (const offset of [3.3, 6.3, 9.5]) {
    const fairing = addMesh(
      parent,
      new THREE.CapsuleGeometry(0.18, 2.1, 3, 8),
      material(0x9ca6a6, 0.62, 0.12),
      [side * offset, -0.52, 5.0],
      [Math.PI / 2, 0, side * 0.02]
    );
    fairing.scale.set(0.7, 1, 0.7);
  }
}

function applyWingDihedral(surface: THREE.Mesh) {
  // A320 wings rise gently from the root toward the Sharklet tips (about five degrees).
  const positions = surface.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i += 1) {
    const span = Math.max(0, Math.abs(positions.getX(i)) - 2.85);
    positions.setZ(i, positions.getZ(i) + span * Math.tan(5 * Math.PI / 180));
  }
  positions.needsUpdate = true;
  surface.geometry.computeVertexNormals();
  surface.geometry.computeBoundingBox();
  surface.geometry.computeBoundingSphere();
}

function addWinglet(parent: THREE.Group, side: -1 | 1, livery: THREE.Material, lower: THREE.Material) {
  const baseX = side * 17.78;
  const winglet = new THREE.Group();
  winglet.position.set(baseX, 1.07, 3.35);
  parent.add(winglet);

  const profile = new THREE.Shape();
  profile.moveTo(0, 0);
  profile.lineTo(0.38, 0.16);
  profile.lineTo(0.5, 0.72);
  profile.lineTo(0.19, 1.65);
  profile.lineTo(-0.18, 2.38);
  profile.lineTo(-0.72, 2.42);
  profile.lineTo(-0.62, 1.55);
  profile.lineTo(-0.28, 0.62);
  profile.closePath();

  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.08,
    bevelThickness: 0.05
  });
  const mesh = addMesh(
    winglet,
    geometry,
    livery,
    [0, 0, 0],
    [0, side * Math.PI / 2, 0]
  );
  if (side < 0) mesh.scale.x = -1;
  addMesh(
    winglet,
    new THREE.BoxGeometry(0.2, 0.24, 1.15),
    lower,
    [side * 0.08, 0.12, 0.4]
  );
}

function addLandingGear(parent: THREE.Group) {
  const strutMat = material(0x8b989b, 0.34, 0.58);
  const tyreMat = material(0x161b1e, 0.94);
  const hubMat = material(0x647276, 0.38, 0.55);
  const doorMat = material(0xc9d0ce, 0.56, 0.14);

  const addWheel = (x: number, y: number, z: number, radius: number, width: number) => {
    addMesh(
      parent,
      new THREE.CylinderGeometry(radius, radius, width, 24),
      tyreMat,
      [x, y, z],
      [0, 0, Math.PI / 2]
    );
    addMesh(
      parent,
      new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.025, 18),
      hubMat,
      [x, y, z],
      [0, 0, Math.PI / 2]
    );
  };

  const mainGearZ = -AIRCRAFT_DIMENSIONS.length / 2 + AIRCRAFT_DIMENSIONS.noseToMainGear;
  const mainTrackHalf = AIRCRAFT_DIMENSIONS.mainGearTrack / 2;
  for (const side of [-1, 1] as const) {
    const x = side * mainTrackHalf;
    // Main gear legs, torque links and two wheels per leg.
    addMesh(parent, new THREE.CylinderGeometry(0.12, 0.16, 2.05, 12), strutMat, [x, -2.12, mainGearZ]);
    addMesh(parent, new THREE.BoxGeometry(0.17, 0.86, 0.18), strutMat, [x, -2.75, mainGearZ - 0.16]);
    addMesh(parent, new THREE.BoxGeometry(1.55, 0.15, 1.0), doorMat, [side * 3.25, -1.92, mainGearZ + 0.1]);
    addWheel(x - 0.52, -3.18, mainGearZ, 0.54, 0.38);
    addWheel(x + 0.52, -3.18, mainGearZ, 0.54, 0.38);
  }

  const noseGearZ = -AIRCRAFT_DIMENSIONS.length / 2 + AIRCRAFT_DIMENSIONS.noseToNoseGear;
  addMesh(parent, new THREE.CylinderGeometry(0.105, 0.14, 2.2, 12), strutMat, [0, -2.05, noseGearZ]);
  addMesh(parent, new THREE.BoxGeometry(0.12, 0.72, 0.16), strutMat, [0, -2.85, noseGearZ]);
  addMesh(parent, new THREE.BoxGeometry(1.05, 0.12, 1.15), doorMat, [0, -1.92, noseGearZ + 0.12]);
  addWheel(-0.31, -3.18, noseGearZ - 0.03, 0.43, 0.31);
  addWheel(0.31, -3.18, noseGearZ - 0.03, 0.43, 0.31);
}

function addWingDetails(parent: THREE.Group) {
  const panelMat = material(0xabb4b4, 0.62, 0.1);
  const darkLine = material(0x707d80, 0.84, 0.05);
  const slatLine = material(0x879293, 0.74, 0.08);

  // Separate trailing-edge flap and aileron outlines make the A320 wing planform readable.
  for (const side of [-1, 1] as const) {
    const flap = addHorizontalSurface(
      parent,
      [
        [side * 3.4, 3.7],
        [side * 9.8, 1.15],
        [side * 10.15, 4.2],
        [side * 3.5, 5.2]
      ],
      0.075,
      -0.24,
      panelMat,
      0.025
    );
    applyWingDihedral(flap);
    flap.castShadow = false;

    const aileron = addHorizontalSurface(
      parent,
      [
        [side * 10.9, 1.0],
        [side * 16.0, -1.1],
        [side * 16.3, 1.5],
        [side * 11.0, 3.0]
      ],
      0.06,
      -0.18,
      panelMat,
      0.02
    );
    applyWingDihedral(aileron);
    aileron.castShadow = false;

    // Slat lines along the leading edge, plus a small fence at the inner wing.
    const points = [
      new THREE.Vector3(side * 3.4, 0.025, -3.35),
      new THREE.Vector3(side * 9.2, 0.025, -1.15),
      new THREE.Vector3(side * 15.7, 0.025, 1.15)
    ];
    const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, 0.022, 5, false), slatLine);
    parent.add(line);
    addMesh(parent, new THREE.BoxGeometry(0.12, 0.3, 1.0), darkLine, [side * 8.3, -0.05, -0.3]);
  }
}

function addLights(parent: THREE.Group) {
  const red = new THREE.MeshBasicMaterial({ color: 0xe23a36 });
  const green = new THREE.MeshBasicMaterial({ color: 0x39bd83 });
  const white = new THREE.MeshBasicMaterial({ color: 0xeaf4f5 });
  const redBeacon = new THREE.MeshStandardMaterial({ color: 0xf04435, emissive: 0xc72b20, emissiveIntensity: 1.4 });

  const left = addMesh(parent, new THREE.SphereGeometry(0.14, 12, 8), red, [-17.78, 0.04, 3.3]);
  const right = addMesh(parent, new THREE.SphereGeometry(0.14, 12, 8), green, [17.78, 0.04, 3.3]);
  left.castShadow = false;
  right.castShadow = false;

  const strobeLeft = addMesh(parent, new THREE.BoxGeometry(0.5, 0.07, 0.16), white, [-17.4, 0.03, 3.1]);
  const strobeRight = addMesh(parent, new THREE.BoxGeometry(0.5, 0.07, 0.16), white, [17.4, 0.03, 3.1]);
  strobeLeft.castShadow = false;
  strobeRight.castShadow = false;

  addMesh(parent, new THREE.SphereGeometry(0.22, 12, 8), redBeacon, [0, 2.0, 2.1]);
  addMesh(parent, new THREE.SphereGeometry(0.18, 12, 8), redBeacon, [0, 1.5, 17.5]);
}

export function createAircraftModel(liveryColor: THREE.ColorRepresentation = 0x256a78): THREE.Group {
  const aircraft = new THREE.Group();
  aircraft.name = "Airbus A320-200 Sharklet";

  const fuselageMat = material(0xe9ece9, 0.42, 0.12);
  const wingMat = material(0xcbd2d1, 0.5, 0.16);
  const lowerWingMat = material(0xaeb8b8, 0.62, 0.12);
  const tailMat = material(liveryColor, 0.4, 0.14);
  const stripeMat = material(liveryColor, 0.44, 0.1);
  const engineMat = material(0xbac3c2, 0.42, 0.22);
  const metalMat = material(0x7a898d, 0.32, 0.52);
  const bellyMat = material(0x828c8e, 0.66, 0.12);

  // Fuselage: 37.57 m overall, 3.95 m maximum diameter. Nose points -Z.
  const lengthHalf = AIRCRAFT_DIMENSIONS.length / 2;
  const fuselageProfile = [
    new THREE.Vector2(0, -lengthHalf),
    new THREE.Vector2(0.42, -18.45),
    new THREE.Vector2(0.96, -17.3),
    new THREE.Vector2(1.48, -15.7),
    new THREE.Vector2(1.82, -13.2),
    new THREE.Vector2(1.975, -8.5),
    new THREE.Vector2(1.975, 8.4),
    new THREE.Vector2(1.88, 12.4),
    new THREE.Vector2(1.62, 15.0),
    new THREE.Vector2(1.12, 17.0),
    new THREE.Vector2(0.55, 18.3),
    new THREE.Vector2(0, lengthHalf)
  ];
  const fuselage = addMesh(
    aircraft,
    new THREE.LatheGeometry(fuselageProfile, 64),
    fuselageMat,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0]
  );
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;

  // Subtle lower belly fairing; the upper fuselage remains a continuous round tube.
  addMesh(
    aircraft,
    new THREE.CapsuleGeometry(0.62, 19.5, 6, 12),
    bellyMat,
    [0, -1.48, 0.5],
    [Math.PI / 2, 0, 0]
  ).scale.set(0.92, 1, 0.75);

  // Main wing: 35.80 m span with Sharklets, swept leading edge and tapered tips.
  const mainWing = addHorizontalSurface(
    aircraft,
    [
      [-2.85, -4.8],
      [2.85, -4.8],
      [17.9, 2.25],
      [17.9, 4.0],
      [2.85, 3.55],
      [-2.85, 3.55],
      [-17.9, 4.0],
      [-17.9, 2.25]
    ],
    0.42,
    -0.19,
    wingMat,
    0.12
  );
  applyWingDihedral(mainWing);

  // Lower wing panel overlays, flap lines and under-wing track fairings.
  const lowerWing = addHorizontalSurface(
    aircraft,
    [
      [-2.8, -4.65],
      [2.8, -4.65],
      [17.7, 2.35],
      [17.7, 3.85],
      [2.8, 3.45],
      [-2.8, 3.45],
      [-17.7, 3.85],
      [-17.7, 2.35]
    ],
    0.08,
    -0.38,
    lowerWingMat,
    0.025
  );
  applyWingDihedral(lowerWing);
  addWingDetails(aircraft);
  addWinglet(aircraft, -1, tailMat, lowerWingMat);
  addWinglet(aircraft, 1, tailMat, lowerWingMat);

  // Horizontal stabiliser: 12.45 m tip-to-tip with the characteristic swept tailplane.
  addHorizontalSurface(
    aircraft,
    [
      [-1.35, -13.7],
      [1.35, -13.7],
      [6.225, -15.65],
      [6.225, -17.0],
      [1.35, -17.55],
      [-1.35, -17.55],
      [-6.225, -17.0],
      [-6.225, -15.65]
    ],
    0.28,
    -0.08,
    wingMat,
    0.08
  );

  // Vertical fin with swept leading edge and coloured cap.
  const finShape = new THREE.Shape();
  finShape.moveTo(-13.2, 0.0);
  finShape.lineTo(-18.0, 0.0);
  finShape.lineTo(-17.35, 3.7);
  finShape.lineTo(-15.45, 8.15);
  finShape.lineTo(-13.95, 7.95);
  finShape.lineTo(-13.45, 3.2);
  finShape.closePath();
  const finGeometry = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.74,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.12,
    bevelThickness: 0.08
  });
  addMesh(aircraft, finGeometry, tailMat, [-0.37, 0, 0], [0, Math.PI / 2, 0]);
  // Rudder hinge and trim surface.
  addMesh(aircraft, new THREE.BoxGeometry(0.09, 5.5, 0.12), material(0x899394, 0.7), [0, 4.5, 16.5]);

  // A320 twin CFM56-5B underwing engines, with 11.51 m engine-axis spacing.
  addEngine(aircraft, -1, engineMat, metalMat);
  addEngine(aircraft, 1, engineMat, metalMat);

  // Cabin windows and door placement on both sides of the fuselage.
  for (const side of [-1, 1] as const) {
    addPassengerWindows(aircraft, side);
    addDoor(aircraft, side, -12.0);
    addDoor(aircraft, side, 12.55);
    addDoor(aircraft, side, -1.9, true);
    addDoor(aircraft, side, 0.35, true);
    addFuselageStripe(aircraft, side, -11.2, 12.0, -0.6, stripeMat);
  }

  addCockpit(aircraft);
  addLandingGear(aircraft);
  addLights(aircraft);

  // Small static aerials, pitot probes, APU tail cone and belly antennae.
  addMesh(aircraft, new THREE.ConeGeometry(0.16, 0.75, 10), fuselageMat, [0, 2.0, 11.4]);
  addMesh(aircraft, new THREE.ConeGeometry(0.12, 0.54, 10), fuselageMat, [0, 1.93, -6.2]);
  addMesh(aircraft, new THREE.CylinderGeometry(0.24, 0.62, 1.25, 18), bellyMat, [0, 0, 18.2], [Math.PI / 2, 0, 0]);

  // Ensure the whole exterior catches the airport sun and can cast onto the apron.
  aircraft.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  return aircraft;
=======
import type * as THREE from "three";
import { createAirbusA320 } from "./createAirbusA320.js";

export function createAircraftModel(liveryColor: THREE.ColorRepresentation = 0x256a78): THREE.Group {
  return createAirbusA320(liveryColor, { lights: false }).aircraft;
>>>>>>> 79a8abb (New Airbus A320 flight dynamics model and landing gear simulation added. Updated README and ROADMAP with new features. Added license and package-lock files.)
}

export { AIRCRAFT_DIMENSIONS };
