import type * as THREE from "three";
import { createAirbusA320 } from "./createAirbusA320.js";

/** Shared static A320 factory used by parked traffic around the fictional airports. */
export function createAircraftModel(liveryColor: THREE.ColorRepresentation = 0x256a78): THREE.Group {
  return createAirbusA320(liveryColor, { lights: false }).aircraft;
}
