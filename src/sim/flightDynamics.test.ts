import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAerodynamicForces,
  calculateGroundAcceleration,
  calculateStallSpeed,
  getPitchInput
} from "./flightDynamics";

test("W lowers the nose and S raises it", () => {
  assert.equal(getPitchInput(true, false), -1);
  assert.equal(getPitchInput(false, true), 1);
  assert.equal(getPitchInput(true, true), 0);
});

test("lift grows with airspeed below the stall", () => {
  const slow = calculateAerodynamicForces({
    speed: 60, pitch: 0.16, verticalSpeed: 0, altitude: 0, gearExtension: 1
  });
  const fast = calculateAerodynamicForces({
    speed: 90, pitch: 0.16, verticalSpeed: 0, altitude: 0, gearExtension: 1
  });
  assert.ok(fast.liftAcceleration > slow.liftAcceleration);
});

test("high angle of attack stalls and adds drag", () => {
  const normal = calculateAerodynamicForces({
    speed: 80, pitch: 0.16, verticalSpeed: 0, altitude: 0, gearExtension: 0
  });
  const stalled = calculateAerodynamicForces({
    speed: 80, pitch: 0.42, verticalSpeed: 0, altitude: 0, gearExtension: 0
  });
  assert.ok(stalled.stall > 0);
  assert.ok(stalled.liftAcceleration < normal.liftAcceleration);
  assert.ok(stalled.dragAcceleration > normal.dragAcceleration);
});

test("retracted gear creates less drag", () => {
  const state = { speed: 90, pitch: 0.08, verticalSpeed: 0, altitude: 0 };
  const gearDown = calculateAerodynamicForces({ ...state, gearExtension: 1 });
  const gearUp = calculateAerodynamicForces({ ...state, gearExtension: 0 });
  assert.ok(gearDown.dragAcceleration > gearUp.dragAcceleration);
});

test("takeoff flap setting lowers stall speed and adds lift", () => {
  const cleanStallSpeed = calculateStallSpeed(0, 0);
  const takeoffStallSpeed = calculateStallSpeed(0, 0.35);
  const clean = calculateAerodynamicForces({
    speed: 70, pitch: 0.18, verticalSpeed: 0, altitude: 0, gearExtension: 1
  });
  const takeoffFlaps = calculateAerodynamicForces({
    speed: 70,
    pitch: 0.18,
    verticalSpeed: 0,
    altitude: 0,
    gearExtension: 1,
    flapSetting: 0.35
  });

  assert.ok(cleanStallSpeed > 70 && cleanStallSpeed < 76);
  assert.ok(takeoffStallSpeed < cleanStallSpeed);
  assert.ok(takeoffFlaps.liftAcceleration > clean.liftAcceleration);
});

test("Boeing 777 uses its wide-body mass and wing area", () => {
  const a320StallSpeed = calculateStallSpeed(0, 0, "a320");
  const b777StallSpeed = calculateStallSpeed(0, 0, "b777");

  assert.ok(b777StallSpeed > a320StallSpeed);
  const a320Lift = calculateAerodynamicForces({
    speed: 80, pitch: 0.18, verticalSpeed: 0, altitude: 0, gearExtension: 1, aircraftId: "a320"
  }).liftAcceleration;
  const b777Lift = calculateAerodynamicForces({
    speed: 80, pitch: 0.18, verticalSpeed: 0, altitude: 0, gearExtension: 1, aircraftId: "b777"
  }).liftAcceleration;
  assert.ok(b777Lift < a320Lift);
});

test("ground braking is limited by wheel load and lift unloads the wheels", () => {
  const rolling = calculateGroundAcceleration(0, 0, 0, 0);
  const braking = calculateGroundAcceleration(0, 0, 0, 1);
  const lightlyLoaded = calculateGroundAcceleration(0, 0, 8, 1);
  const grassBraking = calculateGroundAcceleration(0, 0, 0, 1, "grass");

  assert.ok(rolling < 0);
  assert.ok(braking < rolling);
  assert.ok(lightlyLoaded > braking);
  assert.ok(grassBraking > braking);
});
