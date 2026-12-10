import type * as THREE from "three";

export interface AirbusA320MasterSwitches {
  nav?: boolean;
  strobe?: boolean;
  beacon?: boolean;
  landing?: boolean;
  taxi?: boolean;
  logo?: boolean;
}

export interface AirbusA320Controller {
  setAilerons(rollInput: number): void;
  setElevators(pitchInput: number): void;
  setRudder(yawInput: number): void;
  setHorizontalTrim(angleRadians: number): void;
  setFlaps(stage: number): void;
  setSpoilers(deployAmount: number): void;
  setGearExtension(progress: number): void;
  setGearCompression(noseLoad: number, leftLoad: number, rightLoad: number): void;
  setSteering(angleRadians: number): void;
  spinWheels(deltaAngleRadians: number): void;
  updateEngines(n1Rpm: number, deltaTime: number): void;
  setThrustReversers(deployAmount: number): void;
  setDoors(cabinOpen: boolean, cargoOpen: boolean): void;
  setRAT(deployed: boolean): void;
  updateLights(elapsedTime: number, masterSwitches?: AirbusA320MasterSwitches): void;
  readonly gearExtension: number;
  readonly engineN1: number;
  readonly gearLoads: { nose: number; left: number; right: number };
}

export interface AirbusA320Model {
  aircraft: THREE.Group;
  controller: AirbusA320Controller;
}

export interface AirbusA320LandingGear {
  group: THREE.Group;
  setExtension(progress: number): void;
  spinWheels(deltaAngleRadians: number): void;
}

export interface AirbusA320Options {
  lights?: boolean;
}

export function createAirbusA320(
  liveryColor?: THREE.ColorRepresentation,
  options?: AirbusA320Options
): AirbusA320Model;
export function createAirbusA320LandingGear(): AirbusA320LandingGear;
export default createAirbusA320;
