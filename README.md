# Airtransit Flight Simulator

Airtransit is a browser-based flight simulator set in **Aurelia**, a fictional world created entirely for the project. Airports, cities, terrain and geography are generated for the simulator; the world is not based on Jamaica or any real-world airport, map, satellite image or elevation dataset.

## The Aurelia world

- **World size:** 4,096 × 4,096 km, represented in metre-based world coordinates.
- **Terrain:** procedural landmasses, broad lowlands, elevated regions, mountain-like ridges and ocean. The current world uses a coarse global terrain mesh with detailed scenery around the selected airport.
- **Airports:** four fictional airports are defined in data, with different runway counts, sizes, environments and gate counts.
- **Airport selection:** choose the departure airport before entering the simulator. The selected airport is persisted with the pilot session.
- **Airport scenery:** the active airport receives the detailed terminal, concourse, apron, taxiways, parking, service buildings, hangars, control tower, city-edge buildings, trees, grass and ground equipment. Other airports are currently represented by simplified distant runway and terminal silhouettes.

### Fictional airports

| Airport | Code | Type | Runways | Gates | Longest runway |
|---|---|---|---:|---:|---:|
| Aurelia Crownport International | AUCP | Mega hub | 4 | 72 | 4,200 m |
| Silverstrand International | AUSI | Major hub | 3 | 42 | 3,600 m |
| Northwind International Airport | AUNW | International | 2 | 24 | 3,100 m |
| Meridian Fields Regional | AUMF | Regional | 1 | 8 | 2,450 m |

Airport definitions live in `src/shared/airports.ts`. They include world position, configured elevation, airport class, environment profile, runway/gate metadata and a deterministic scenery seed. Runway lengths, parallel runway count, apron depth, terminal/concourse length and gate-stand capacity are generated from the selected airport definition. Repeated gate markings and terminal counters use instanced meshes to limit draw calls.

## Aircraft and flight systems

- **Airbus A320neo** and **Boeing 777** are selectable flyable aircraft.
- The simulator includes separate aircraft performance values, simplified aerodynamic forces, lift/drag, stall response, flap settings, reverse thrust, ground friction and braking.
- Both aircraft use animated landing-gear assemblies. The Boeing 777 includes its own gear arrangement and optional Lufthansa livery.
- Passenger boarding bridges remain parked until the pilot requests bridge movement while stopped at the supported stand.
- The 3D renderer uses Three.js, adjustable camera orbit/zoom, shadows, tone mapping and distance fog.

This is a simplified game simulation, not certified aircraft software or a tool for real-world training, flight planning or operational decisions.

## Run in GitHub Codespaces

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

The Vite client runs on port **5173** and the Express API runs on port **3001**. In Codespaces, open the forwarded **5173** port from the Ports tab. The Vite development server proxies API requests to port 3001.

## Production build

```bash
npm run build
npm start
```

The client build is written to `dist/`. The Express server serves the production client and the API from the same origin.

## Flight controls

| Input | Action |
|---|---|
| W / S | Pitch down / up |
| A / D | Bank left / right |
| Q / E | Rudder / ground steering |
| Shift | Increase throttle |
| Ctrl | Decrease throttle |
| F | Cycle flaps |
| Space | Apply wheel brakes while held |
| B | Apply reverse thrust on the ground |
| G | Retract / extend landing gear |
| Escape | Pause / resume |
| C | Toggle chase / cinematic camera |
| Left-drag | Orbit the camera |
| Mouse wheel | Zoom camera |
| On-screen slider | Set throttle |
| Parking-brake button | Toggle wheel brakes |
| Request jet bridge | Move the bridge only after a user request while parked at the supported stand |

To depart from a gate, release the parking brake if set, select takeoff flaps with **F**, increase throttle and steer toward the runway. A runway start begins with takeoff flaps selected. In flight, cycle flap settings for approach and landing, then reduce them after touchdown.

## Project layout

```
src/
  App.tsx                 Airport/aircraft selection, launch screen and HUD
  components/
    FlightCanvas.tsx      Three.js canvas lifecycle
  shared/
    airports.ts           Aurelia world and airport definitions
    types.ts              Shared client/server contracts
  sim/
    aircraft.ts           Static A320 factory for airport traffic
    createAirbusA320.js   A320 model and animation controller
    createBoeing777LandingGear.ts
    flightDynamics.ts     Simplified aerodynamic and ground model
    world.ts              Fictional terrain and detailed airport generation
    FlightSimulator.ts    Input, aircraft dynamics, camera and telemetry
server/
  index.ts                Express API and local session/flight persistence
docs/
  ROADMAP.md
```

## Performance and development notes

- The world currently uses a coarse global terrain mesh and detailed local airport scenery. Distance-based terrain chunk streaming, airport-to-airport route planning and richer distant scenery are planned follow-up work, not yet implemented.
- Prefer instanced meshes for repeated vegetation, lights, windows and runway markings.
- Keep Chromebook-class integrated graphics in mind: cap device pixel ratio, limit shadow-map cost and profile before increasing object counts.
- Preserve the manual jet-bridge control. Do not make airport equipment move automatically.
- Keep real-world map, satellite imagery and geospatial data dependencies out of the fictional world pipeline.

See [docs/ROADMAP.md](./docs/ROADMAP.md) for the staged expansion plan.

## Aircraft model credits

The A320 model is based on "A320neo" (https://sketchfab.com/3d-models/a320neo-b14863d4091e41e6abe25832a0af3b00) by pranav27 (https://sketchfab.com/pranav27), licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

The Boeing model is based on "Boeing777" (https://sketchfab.com/3d-models/boeing777-67725bbdf3f148a69e16e9d8aecbc71b) by manilov.ap (https://sketchfab.com/manilov.ap), also licensed under CC-BY-4.0.

See [license.txt](./license.txt) and [the Boeing model attribution](./public/boeing777/license.txt) for full credits.
