export type StartMode = "gate" | "runway";
export type AircraftId = "a320" | "b777";
export type LiveryId = "default" | "lufthansa";

export interface AirportConfig {
  id: string;
  name: string;
  icao: string;
  city: string;
  country: string;
  runway: string;
  runwayLengthM: number;
  elevationM: number;
  runwayCount: number;
  gateCount: number;
  airportClass: "Regional" | "International" | "Major hub" | "Mega hub";
  region: string;
  environment: "coastal" | "temperate" | "highland" | "arid";
  mapX: number;
  mapZ: number;
  seed: number;
}

export interface AircraftConfig {
  id: string;
  name: string;
  model: string;
  cruiseSpeedKt: number;
  maxTakeoffMassKg: number;
}

export interface PilotSession {
  callsign: string;
  preferredStart: StartMode;
  flightsLogged: number;
  lastFlightEvent: string | null;
  updatedAt: string;
}

export interface FlightLogEntry {
  id: string;
  event: "session-start" | "takeoff" | "landing";
  callsign: string;
  airport: string;
  aircraft: string;
  speedKt: number;
  altitudeFt: number;
  createdAt: string;
}

export interface Telemetry {
  speedKt: number;
  altitudeFt: number;
  verticalSpeedFpm: number;
  heading: number;
  throttle: number;
  flapSetting: number;
  onGround: boolean;
  phase: string;
  gateAvailable: boolean;
  bridgeDeployed: boolean;
  cameraMode: "chase" | "cinematic";
  gearDown: boolean;
}
