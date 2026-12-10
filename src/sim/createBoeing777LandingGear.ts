import * as THREE from "three";

export interface Boeing777LandingGear {
  group: THREE.Group;
  setExtension(progress: number): void;
  spinWheels(deltaAngleRadians: number): void;
}

const clamp = (value: number, min: number, max: number) => THREE.MathUtils.clamp(value, min, max);
const NOSE_GEAR_STATION_Z = -23;
const smooth = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function createBoeing777LandingGear(): Boeing777LandingGear {
  const group = new THREE.Group();
  group.name = "Boeing 777 retractable landing gear";
  const materials = {
    fairing: new THREE.MeshStandardMaterial({ color: 0xb8c0c1, roughness: 0.62, metalness: 0.12 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x566367, roughness: 0.36, metalness: 0.64 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd1d5d4, roughness: 0.2, metalness: 0.82 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x171b1c, roughness: 0.96 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x818b8c, roughness: 0.4, metalness: 0.7 })
  };
  const wheels: THREE.Group[] = [];
  const doors: Array<{ pivot: THREE.Group; direction: number }> = [];
  const mainGears: Array<{ pivot: THREE.Group; bogie: THREE.Group; side: number }> = [];
  const up = new THREE.Vector3(0, 1, 0);

  const addStrut = (
    parent: THREE.Group,
    start: [number, number, number],
    end: [number, number, number],
    topRadius: number,
    bottomRadius: number,
    material: THREE.Material,
    name: string
  ) => {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = to.clone().sub(from);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(topRadius, bottomRadius, direction.length(), 14),
      material
    );
    mesh.name = name;
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addWheel = (parent: THREE.Group, x: number, y: number, z: number, radius: number, width: number) => {
    const wheel = new THREE.Group();
    wheel.name = "Boeing 777 landing gear wheel";
    wheel.position.set(x, y, z);
    parent.add(wheel);

    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.77, radius * 0.23, 14, 32),
      materials.rubber
    );
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    const casing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.76, radius * 0.76, width * 0.72, 28),
      materials.rubber
    );
    casing.rotation.z = Math.PI / 2;
    casing.castShadow = true;
    wheel.add(casing);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 0.84, 24),
      materials.rim
    );
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.27, radius * 0.27, width * 0.94, 20),
      materials.chrome
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    wheels.push(wheel);
  };

  const addDoor = (
    name: string,
    position: [number, number, number],
    size: [number, number, number],
    direction: number,
    offsetX: number
  ) => {
    const pivot = new THREE.Group();
    pivot.name = `${name} bay door hinge`;
    pivot.position.set(...position);
    group.add(pivot);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(...size), materials.fairing);
    panel.name = `${name} bay door`;
    panel.position.x = direction * offsetX;
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);
    doors.push({ pivot, direction });
  };

  for (const side of [-1, 1]) {
    const fairing = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), materials.fairing);
    fairing.name = "Boeing 777 main gear fairing";
    fairing.position.set(side * 6.5, 2.65, 3.2);
    fairing.scale.set(0.78, 0.24, 1.18);
    fairing.castShadow = true;
    group.add(fairing);

    const mainGear = new THREE.Group();
    mainGear.name = side < 0 ? "Boeing 777 left main gear" : "Boeing 777 right main gear";
    mainGear.position.set(side * 6.5, 2.85, 3.2);
    group.add(mainGear);
    addStrut(mainGear, [0, 0, 0], [side * 0.2, -5.42, 0.95], 0.29, 0.24, materials.steel, "777 aft-raked main shock strut");
    addStrut(mainGear, [side * 0.2, -4.7, 0.81], [side * 0.22, -5.72, 1.08], 0.12, 0.1, materials.chrome, "777 main oleo piston");
    addStrut(mainGear, [side * 0.22, -5.55, 0.93], [side * 0.22, -5.82, 1.08], 0.14, 0.14, materials.steel, "777 main axle fork");
    addStrut(mainGear, [-side * 0.68, -0.18, -0.25], [side * 0.2, -5.3, 0.8], 0.09, 0.09, materials.steel, "777 main drag brace");
    addStrut(mainGear, [-side * 0.5, -0.2, 0.42], [side * 0.2, -5.25, 0.88], 0.07, 0.07, materials.chrome, "777 main side brace");

    const bogie = new THREE.Group();
    bogie.name = "Boeing 777 six-wheel main bogie";
    bogie.position.set(side * 0.22, -5.82, 1.08);
    mainGear.add(bogie);
    for (const axleZ of [-0.95, 0, 0.95]) {
      const axle = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.2, 0.24), materials.steel);
      axle.name = "777 main bogie axle";
      axle.position.z = axleZ;
      axle.castShadow = true;
      bogie.add(axle);
      addWheel(bogie, -0.57, 0, axleZ, 0.62, 0.3);
      addWheel(bogie, 0.57, 0, axleZ, 0.62, 0.3);
    }
    mainGears.push({ pivot: mainGear, bogie, side });

    for (const leaf of [-1, 1]) {
      addDoor(
        "777 main gear",
        [side * 6.5 + leaf * 0.68, 0.72, 3.2],
        [1.32, 0.07, 4.1],
        leaf,
        0.62
      );
    }
  }

  const noseFairing = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), materials.fairing);
  noseFairing.name = "Boeing 777 nose gear fairing";
  noseFairing.position.set(0, 0.12, NOSE_GEAR_STATION_Z - 0.1);
  noseFairing.scale.set(0.58, 0.1, 1.48);
  noseFairing.castShadow = true;
  group.add(noseFairing);

  const noseGear = new THREE.Group();
  noseGear.name = "Boeing 777 nose gear";
  noseGear.position.set(0, 1.25, NOSE_GEAR_STATION_Z);
  group.add(noseGear);
  addStrut(noseGear, [0, 0, 0], [0, -4.08, 0], 0.21, 0.17, materials.steel, "777 nose shock strut");
  addStrut(noseGear, [0, -2.95, 0.03], [0, -4.28, 0.03], 0.105, 0.09, materials.chrome, "777 nose oleo piston");
  addStrut(noseGear, [0, -4.08, 0], [0, -4.34, 0], 0.12, 0.12, materials.steel, "777 nose axle fork");
  const noseAxle = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.22), materials.steel);
  noseAxle.name = "777 nose axle";
  noseAxle.position.set(0, -4.38, 0);
  noseAxle.castShadow = true;
  noseGear.add(noseAxle);
  addWheel(noseGear, -0.34, -4.38, 0, 0.46, 0.23);
  addWheel(noseGear, 0.34, -4.38, 0, 0.46, 0.23);

  for (const leaf of [-1, 1]) {
    addDoor(
      "777 nose gear",
      [leaf * 0.28, 0.02, NOSE_GEAR_STATION_Z - 0.1],
      [0.56, 0.06, 3.2],
      leaf,
      0.25
    );
  }

  return {
    group,
    setExtension(progress) {
      const extension = smooth(progress);
      const retraction = 1 - extension;
      noseGear.position.y = 1.25 + retraction;
      noseGear.rotation.x = -retraction * 1.4;
      mainGears.forEach(({ pivot, bogie, side }) => {
        pivot.rotation.set(retraction * 1.5, 0, side * retraction * 0.08, "ZYX");
        bogie.position.y = -5.82 + retraction * 1.45;
        bogie.rotation.x = -retraction * 1.5;
      });
      const doorOpening = smooth(Math.min(extension / 0.2, 1))
        * smooth(Math.min((1 - extension) / 0.2, 1));
      doors.forEach(({ pivot, direction }) => {
        pivot.rotation.z = direction * doorOpening * 0.82;
      });
    },
    spinWheels(deltaAngleRadians) {
      wheels.forEach((wheel) => {
        wheel.rotation.x += deltaAngleRadians;
      });
    }
  };
}
