import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createAirbusA320LandingGear } from "./createAirbusA320.js";

test("A320 landing gear retracts into the aircraft", () => {
  const landingGear = createAirbusA320LandingGear();
  landingGear.setExtension(1);
  landingGear.group.updateMatrixWorld(true);
  const extendedBounds = new THREE.Box3().setFromObject(landingGear.group);
  const extendedNoseGear = landingGear.group.getObjectByName("A320neo nose gear");
  assert.ok(extendedNoseGear);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(extendedNoseGear).min.y + 3.59) < 0.02);
  let wheelCount = 0;
  const doors: THREE.Object3D[] = [];
  landingGear.group.traverse((object) => {
    if (object.name.endsWith("gear wheel")) wheelCount += 1;
    if (object.name.endsWith("bay door hinge")) doors.push(object);
  });

  landingGear.setExtension(0);
  landingGear.group.updateMatrixWorld(true);
  const retractedBounds = new THREE.Box3().setFromObject(landingGear.group);
  const stowedMainGear = landingGear.group.getObjectByName("A320neo left main gear");
  const stowedNoseGear = landingGear.group.getObjectByName("A320neo nose gear");

  assert.ok(retractedBounds.min.y > extendedBounds.min.y);
  assert.ok(Math.abs(extendedBounds.min.y + 3.59) < 0.02);
  assert.ok(retractedBounds.min.y > -0.39);
  assert.ok(stowedMainGear);
  assert.ok(stowedNoseGear);
  assert.ok(new THREE.Box3().setFromObject(stowedMainGear).min.y > -0.39);
  assert.ok(new THREE.Box3().setFromObject(stowedNoseGear).min.y > -0.39);
  assert.equal(wheelCount, 6);
  assert.equal(doors.length, 4);
  assert.ok(doors.every((door) => Math.abs(door.rotation.z) < 0.001));

  landingGear.setExtension(0.5);
  assert.ok(doors.some((door) => Math.abs(door.rotation.z) > 0.5));
  landingGear.setExtension(1);
  assert.ok(doors.every((door) => Math.abs(door.rotation.z) < 0.001));
  assert.ok(landingGear.group.children.length >= 3);
});
