import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createBoeing777LandingGear } from "./createBoeing777LandingGear";

test("Boeing 777 gear has ground-contacting tandem trucks and fully stows", () => {
  const landingGear = createBoeing777LandingGear();
  landingGear.setExtension(1);
  landingGear.group.updateMatrixWorld(true);
  const extendedBounds = new THREE.Box3().setFromObject(landingGear.group);
  const noseGear = landingGear.group.getObjectByName("Boeing 777 nose gear");
  let wheelCount = 0;
  const doors: THREE.Object3D[] = [];
  landingGear.group.traverse((object) => {
    if (object.name === "Boeing 777 landing gear wheel") wheelCount += 1;
    if (object.name.endsWith("bay door hinge")) doors.push(object);
  });

  assert.ok(Math.abs(extendedBounds.min.y + 3.59) < 0.02);
  assert.equal(wheelCount, 14);
  assert.equal(doors.length, 6);
  assert.ok(noseGear && noseGear.position.z < -22);
  for (const gearName of [
    "Boeing 777 nose gear",
    "Boeing 777 left main gear",
    "Boeing 777 right main gear"
  ]) {
    const gear = landingGear.group.getObjectByName(gearName);
    assert.ok(gear);
    assert.ok(Math.abs(new THREE.Box3().setFromObject(gear).min.y + 3.59) < 0.02);
  }

  for (let step = 0; step <= 20; step += 1) {
    landingGear.setExtension(step / 20);
    landingGear.group.updateMatrixWorld(true);
    assert.ok(new THREE.Box3().setFromObject(landingGear.group).min.y > -3.6);
  }
  landingGear.setExtension(1);

  const leftMain = landingGear.group.getObjectByName("Boeing 777 left main gear");
  assert.ok(leftMain);
  assert.ok(Math.abs(leftMain.rotation.x) < 0.001);
  const shockStrut = leftMain.getObjectByName("777 aft-raked main shock strut");
  assert.ok(shockStrut);
  assert.ok(shockStrut.position.z > 0);

  landingGear.setExtension(0.5);
  assert.ok(doors.some((door) => Math.abs(door.rotation.z) > 0.5));

  landingGear.setExtension(0);
  landingGear.group.updateMatrixWorld(true);
  const retractedBounds = new THREE.Box3().setFromObject(landingGear.group);
  const stowedMain = landingGear.group.getObjectByName("Boeing 777 left main gear");
  const stowedNose = landingGear.group.getObjectByName("Boeing 777 nose gear");
  assert.ok(retractedBounds.min.y > -0.15);
  assert.ok(stowedMain && stowedMain.rotation.x > 1.4);
  assert.ok(stowedNose && stowedNose.rotation.x < -1.3);
  assert.ok(doors.every((door) => Math.abs(door.rotation.z) < 0.001));
});
