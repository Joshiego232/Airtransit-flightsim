import type { AirportConfig } from "./types";

export const WORLD_CONFIG = {
  name: "Aurelia",
  sizeKm: 4096,
  sizeMetres: 4_096_000,
  halfSizeMetres: 2_048_000,
  targetTerrainChunkKm: 16
} as const;

/**
 * Fictional airport locations are expressed in metres on a 4,096 km square
 * world. They are deliberately not tied to real-world coordinates or layouts.
 */
export const AIRPORTS: AirportConfig[] = [
  {
    id: "crownport",
    name: "Aurelia Crownport International",
    icao: "AUCP",
    city: "Crownport",
    country: "Aurelia",
    runway: "09/27 · 18/36 · 04/22 · 13/31",
    runwayLengthM: 4200,
    elevationM: 42,
    runwayCount: 4,
    gateCount: 72,
    airportClass: "Mega hub",
    region: "Central Aurelia",
    environment: "coastal",
    mapX: -420_000,
    mapZ: -260_000,
    seed: 41821
  },
  {
    id: "silverstrand",
    name: "Silverstrand International",
    icao: "AUSI",
    city: "Silverstrand",
    country: "Aurelia",
    runway: "08/26 · 17/35 · 12/30",
    runwayLengthM: 3600,
    elevationM: 18,
    runwayCount: 3,
    gateCount: 42,
    airportClass: "Major hub",
    region: "Silver Coast",
    environment: "coastal",
    mapX: 720_000,
    mapZ: -480_000,
    seed: 72913
  },
  {
    id: "northwind",
    name: "Northwind International Airport",
    icao: "AUNW",
    city: "Northwind",
    country: "Aurelia",
    runway: "11/29 · 02/20",
    runwayLengthM: 3100,
    elevationM: 620,
    runwayCount: 2,
    gateCount: 24,
    airportClass: "International",
    region: "Northern Highlands",
    environment: "highland",
    mapX: -1_080_000,
    mapZ: 820_000,
    seed: 10577
  },
  {
    id: "meridian",
    name: "Meridian Fields Regional",
    icao: "AUMF",
    city: "Meridian Fields",
    country: "Aurelia",
    runway: "14/32",
    runwayLengthM: 2450,
    elevationM: 260,
    runwayCount: 1,
    gateCount: 8,
    airportClass: "Regional",
    region: "Eastern Plains",
    environment: "temperate",
    mapX: 1_390_000,
    mapZ: 1_020_000,
    seed: 88301
  }
];

export const DEFAULT_AIRPORT_ID = "crownport";

export function getAirportById(id: string): AirportConfig {
  return AIRPORTS.find((airport) => airport.id === id) ?? AIRPORTS[0];
}
