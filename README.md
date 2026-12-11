# Airtransit Flight Simulator

Airtransit is a browser-based, full-stack flight-simulation project. The first milestone is intentionally narrow: one coastal airport, one A320-200 Sharklet aircraft, a handcrafted airport environment and a small persistent flight-services API.

## First playable slice

- **Airport:** Norman Manley International Airport (MKJP), Kingston, Jamaica. The environment is a custom, locally generated interpretation for the simulator rather than a survey-accurate airport reconstruction.
- **Flyable aircraft:** one dimensioned Airbus A320-200 with Sharklets and CFM56-style engines. A few stationary aircraft provide apron activity; they are not separately flyable.
- **Start positions:** gate stand or runway 12.
- **Airport detail:** runway and threshold paint, runway edge lights, taxiway centerlines and blue edge lights, apron stands, terminal glazing, a control tower, service buildings, support vehicles and static aircraft.
- **Gate operation:** the passenger boarding bridge starts retracted. It moves only after a user request while the aircraft is parked at the designated stand. It does not automatically chase or attach to a moving aircraft.
- **Scenery:** a coastal terrain mesh, water, procedural grass and asphalt textures, instanced grass blades, palm trees, broadleaf trees, flowering trees, pines, roadside detail and a small city district.
- **Lighting:** directional sunlight, hemisphere fill, a restrained ambient contribution, tone mapping, soft shadow maps and distance fog.
- **Full-stack services:** an Express API provides airport/aircraft configuration, a persisted pilot session and a local flight-event log. Data is stored under .data/ and is intentionally ignored by Git.

The airport, aircraft and most environmental objects are generated from code. No paid model packs or external 3D asset downloads are required for the first slice.

## Run locally

Requires Node.js 20 or newer.

~~~
npm install
npm run dev
~~~

The Vite client runs on **5173** and the Express API runs on **3001**. Open the Vite URL shown by the terminal.

### GitHub Codespaces

1. Open this repository in a Codespace.
2. In the terminal, run npm install.
3. Run npm run dev.
4. Open the forwarded **5173** port in the Ports tab. The client proxies /api requests to the API service on port **3001**.

The Vite server binds to 0.0.0.0, so the forwarded preview is reachable from the browser. Port 3001 does not need to be made public.

## Production build

~~~
npm run build
npm start
~~~

The build creates the client in dist/. The Express server serves that build and the API from the same origin.

## Flight controls

| Input | Action |
|---|---|
| W / S | Pitch up / down |
| A / D | Bank left / right |
| Q / E | Rudder / ground steering |
| Shift | Increase throttle |
| Ctrl | Decrease throttle |
| Space | Apply wheel brakes while held |
| C | Toggle chase / cinematic camera |
| Mouse wheel | Zoom camera |
| On-screen slider | Set throttle |
| Parking brake button | Toggle wheel brakes |
| Request jet bridge | Deploy/retract the bridge when stationary at stand 01 |

To depart from the gate, release the parking brake if set, increase throttle, and steer away from the terminal. For a runway start, build speed along runway 12 and gently raise the nose near takeoff speed. The flight model is deliberately simplified and is a starting point for later aerodynamic work, not a certified aircraft-performance model.

## Project layout

~~~
src/
  App.tsx                 Launch screen and in-flight HUD
  components/
    FlightCanvas.tsx      Three.js canvas lifecycle
  shared/
    types.ts              Shared client/server data contracts
  sim/
    aircraft.ts           Procedural aircraft geometry
    world.ts              Airport, terrain, trees, city and lighting scene
    FlightSimulator.ts    Input, simplified flight dynamics and camera
  main.tsx
  styles.css
server/
  index.ts                Express API and local persistence
docs/
  ROADMAP.md
~~~

## API endpoints

- GET /api/health — service health.
- GET /api/config — airport and aircraft metadata.
- GET /api/session and PUT /api/session — read or update pilot callsign and preferred start.
- GET /api/flights — recent flight events.
- POST /api/flights — log session start, takeoff or landing.

## Development notes

- Keep the first milestone focused on visual quality, airport layout and one reliable aircraft.
- Prefer instanced meshes for repeated foliage, grass and facade elements to control draw calls.
- Keep the scene playable on integrated graphics: cap device pixel ratio, use a single primary shadow-casting sun, and profile before increasing foliage or shadow-map density.
- Keep the jet bridge command-driven. Do not add proximity-based automatic movement.
- Avoid adding map/airport selection complexity until the current airport has a stable visual baseline.

See docs/ROADMAP.md for the staged expansion plan.


## Jamaica island world

The geographic expansion keeps the detailed Norman Manley International Airport (MKJP) scene as the local high-detail airport environment and adds a near-full-scale Jamaica terrain mesh around it.

- The island is mapped in real-world metres around NMIA, with a geographic coastline, Caribbean water plane and terrain heights.
- Terrain uses a low-resolution full-island overview plus streamed 8 km chunks around the aircraft. Nearby chunks use 64-segment grids, mid-distance chunks use 32 segments and outer chunks use 16 segments; chunks outside the active 5×5 region are removed.
- Elevation uses public Copernicus DEM GLO-30 COG tiles, sampled to 1024×1024 per 1° source tile for a browser/memory compromise. The source is a 30 m digital surface model; vegetation and structures can affect some elevation values. If public tiles are unavailable, the world uses a procedural relief fallback.
- Nearby terrain chunks request geographically aligned Esri World Imagery satellite tiles and assemble only the images required for those chunks. Far terrain keeps the lightweight overview texture. Imagery is online-only and uses a procedural fallback when tiles cannot be loaded.
- Rivers and seasonal streams are loaded from the Water Resources Authority of Jamaica centerline layer.
- Community areas are represented by muted satellite-style ground patches using the 2022 preliminary Jamaica community dataset and population/dwelling attributes. These are geographic placeholders only, not buildings or streets.
- Quarry and mining locations are represented by approximate exposed-earth terrain scars from JAMMIA point layers. The source layers are point locations, not surveyed excavation footprints.
- No new buildings, streets or highways are generated outside the existing NMIA airport environment.

### Geographic data acknowledgements

- Copernicus DEM GLO-30 public COG tiles: https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/readme.html
- Esri World Imagery tiles: https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer (visible attribution is provided in the simulator).
- Jamaica administrative boundary polygons (island mask/coastline): https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/ALL_JAMAICA_ADMIN_BND/FeatureServer/0
- Water Resources Authority of Jamaica, River layer: https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/Ground_and_Surface_Water_Monitoring_Network__Jamaica_WFL1/FeatureServer/2
- Jamaica 2022 community boundaries (preliminary): https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/JAMAICA_2022_COMMUNITIES___PRELIMINARY_WFL1/FeatureServer/0
- Jamaica Minerals Information Administration (JAMMIA) quarry layers: https://services6.arcgis.com/3R3y1KXaPJ9BFnsU/ArcGIS/rest/services/JAMMIA_web_map/FeatureServer
