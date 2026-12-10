import type { AircraftId } from "../shared/types";

export interface AerodynamicState {
  speed: number;
  pitch: number;
  verticalSpeed: number;
  altitude: number;
  gearExtension: number;
  flapSetting?: number;
  spoilers?: number;
  aircraftId?: AircraftId;
}

export interface AerodynamicForces {
  angleOfAttack: number;
  flightPathAngle: number;
  liftAcceleration: number;
  dragAcceleration: number;
  stall: number;
}

const AIR_DENSITY_AT_SEA_LEVEL = 1.225;
const ZERO_LIFT_DRAG = 0.024;
const INDUCED_DRAG_FACTOR = 0.045;
const LIFT_CURVE_SLOPE = 5.2;
const MAX_LIFT_COEFFICIENT = 1.55;
const STALL_ANGLE = 0.24;
const GRAVITY = 9.81;
const AIRCRAFT_PERFORMANCE: Record<AircraftId, { massKg: number; wingAreaM2: number }> = {
  a320: { massKg: 64_000, wingAreaM2: 122.6 },
  b777: { massKg: 250_000, wingAreaM2: 436.8 }
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function getPitchInput(pressedW: boolean, pressedS: boolean): number {
  return Number(pressedS) - Number(pressedW);
}

export function calculateAerodynamicForces(state: AerodynamicState): AerodynamicForces {
  const flightPathAngle = Math.atan2(state.verticalSpeed, Math.max(state.speed, 1));
  const angleOfAttack = state.pitch - flightPathAngle;
  const density = AIR_DENSITY_AT_SEA_LEVEL * Math.exp(-Math.max(0, state.altitude) / 8500);
  const dynamicPressure = 0.5 * density * state.speed * state.speed;
  const aircraft = AIRCRAFT_PERFORMANCE[state.aircraftId ?? "a320"];
  const flaps = clamp(state.flapSetting ?? 0, 0, 1);
  const spoilers = clamp(state.spoilers ?? 0, 0, 1);
  const maximumLiftCoefficient = MAX_LIFT_COEFFICIENT + flaps * 0.75;
  const stallAngle = STALL_ANGLE + flaps * 0.035;

  let liftCoefficient = clamp(
    0.25 + flaps * 0.35 + LIFT_CURVE_SLOPE * angleOfAttack,
    -maximumLiftCoefficient,
    maximumLiftCoefficient
  );
  const stall = clamp((Math.abs(angleOfAttack) - stallAngle) / 0.16, 0, 1);
  if (stall > 0) {
    const postStallLift = Math.sign(angleOfAttack) * (0.45 + flaps * 0.1);
    liftCoefficient += (postStallLift - liftCoefficient) * stall;
  }
  liftCoefficient *= 1 - spoilers * 0.65;

  const gearDrag = clamp(state.gearExtension, 0, 1) * 0.014;
  const dragCoefficient = ZERO_LIFT_DRAG
    + INDUCED_DRAG_FACTOR * liftCoefficient * liftCoefficient
    + gearDrag
    + flaps * 0.035
    + spoilers * 0.12
    + stall * 0.12;

  return {
    angleOfAttack,
    flightPathAngle,
    liftAcceleration: dynamicPressure * aircraft.wingAreaM2 * liftCoefficient / aircraft.massKg,
    dragAcceleration: dynamicPressure * aircraft.wingAreaM2 * dragCoefficient / aircraft.massKg,
    stall
  };
}

export function calculateStallSpeed(
  altitude: number,
  flapSetting = 0,
  aircraftId: AircraftId = "a320"
): number {
  const density = AIR_DENSITY_AT_SEA_LEVEL * Math.exp(-Math.max(0, altitude) / 8500);
  const maximumLiftCoefficient = MAX_LIFT_COEFFICIENT + clamp(flapSetting, 0, 1) * 0.75;
  const aircraft = AIRCRAFT_PERFORMANCE[aircraftId];
  return Math.sqrt(
    (2 * aircraft.massKg * GRAVITY)
      / (density * aircraft.wingAreaM2 * maximumLiftCoefficient)
  );
}

export function calculateGroundAcceleration(
  thrustAcceleration: number,
  dragAcceleration: number,
  verticalLiftAcceleration: number,
  brakeInput: number,
  surface: "runway" | "pavement" | "grass" = "runway"
): number {
  const friction = surface === "runway"
    ? { rolling: 0.018, braking: 0.38 }
    : surface === "pavement"
      ? { rolling: 0.022, braking: 0.32 }
      : { rolling: 0.055, braking: 0.22 };
  const normalLoadAcceleration = Math.max(0, GRAVITY - verticalLiftAcceleration);
  const rollingResistance = friction.rolling * normalLoadAcceleration;
  const brakingDeceleration = friction.braking
    * normalLoadAcceleration
    * clamp(brakeInput, 0, 1);
  return thrustAcceleration - dragAcceleration - rollingResistance - brakingDeceleration;
}
