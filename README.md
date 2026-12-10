# Airtransit Flight Simulator

Airtransit is a browser-based, full-stack flight-simulation project. The first milestone is intentionally narrow: one coastal airport, one A320-200 Sharklet aircraft, a handcrafted airport environment and a small persistent flight-services API.

## First playable slice

- **Airport:** Norman Manley International Airport (MKJP), Kingston, Jamaica. The environment is a custom, locally generated interpretation for the simulator rather than a survey-accurate airport reconstruction.
<<<<<<< HEAD
- **Flyable aircraft:** one dimensioned Airbus A320-200 with Sharklets and CFM56-style engines. A few stationary aircraft provide apron activity; they are not separately flyable.
=======
- **Flyable aircraft:** an Airbus A320neo and Boeing 777, selectable before flight. A few stationary aircraft provide apron activity; they are not separately flyable.
>>>>>>> eb49de4 (newly added boeing777 model and textures, updated FlightSimulator.ts to handle model loading errors, modified server/index.ts to validate aircraft ID, and updated App.tsx to display aircraft options with icons.)
- **Start positions:** gate stand or runway 12.
- **Airport detail:** runway and threshold paint, runway edge lights, taxiway centerlines and blue edge lights, five terminal stands with passenger bridges, a visible check-in and waiting concourse, curbside drop-off, a signed airport entrance, two surface car parks, a multilevel garage, a maintenance apron and hangars, a control tower, service buildings, support vehicles and static aircraft.
- **Gate operation:** the passenger boarding bridge starts retracted. It moves only after a user request while the aircraft is parked at the designated stand. It does not automatically chase or attach to a moving aircraft.
- **Scenery:** a coastal terrain mesh, water, procedural grass and asphalt textures, instanced grass blades, palm trees, broadleaf trees, flowering trees, pines, roadside detail and a small city district.
- **Lighting:** directional sunlight, hemisphere fill, a restrained ambient contribution, tone mapping, soft shadow maps and distance fog.
- **Full-stack services:** an Express API provides airport/aircraft configuration, a persisted pilot session and a local flight-event log. Data is stored under .data/ and is intentionally ignored by Git.

The airport and most environmental objects are generated from code. The A320neo uses a separate animated landing-gear assembly: a twin-wheel nose gear and a two-wheel bogie on each main leg. The Boeing 777 model has custom animated 14-wheel gear with aft-raked main legs and staged bay doors. The procedural A320 remains as a fallback while its model loads or if it fails to load.

The A320 model is based on "A320neo" (https://sketchfab.com/3d-models/a320neo-b14863d4091e41e6abe25832a0af3b00) by pranav27 (https://sketchfab.com/pranav27), licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). The Boeing model is based on "Boeing777" (https://sketchfab.com/3d-models/boeing777-67725bbdf3f148a69e16e9d8aecbc71b) by manilov.ap (https://sketchfab.com/manilov.ap), also licensed under CC-BY-4.0. The source models have no embedded gear animation; the simulator animates its custom retractable gear assemblies. See [license.txt](./license.txt) and [the Boeing model attribution](./public/boeing777/license.txt) for the full credits.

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
| W / S | Pitch down / up |
| A / D | Bank left / right |
| Q / E | Rudder / ground steering |
| Shift | Increase throttle |
| Ctrl | Decrease throttle |
| F | Cycle flaps through clean, takeoff, approach and landing settings |
| Space | Apply wheel brakes while held |
| B | Apply reverse thrust while on the ground |
| G | Retract / extend landing gear (cannot retract on the ground) |
| Escape | Pause / resume; pause menu includes settings and return to aircraft selection |
| C | Toggle chase / cinematic camera |
| Left-drag on the scene | Orbit the camera around the aircraft |
| Mouse wheel | Zoom camera |
| On-screen slider | Set throttle |
| Parking brake button | Toggle wheel brakes |
| Request jet bridge | Deploy/retract the bridge when stationary at stand 01 |

To depart from the gate, release the parking brake if set, select takeoff flaps with **F**, increase throttle, and steer away from the terminal. A runway start begins with takeoff flaps selected. Build speed along runway 12 and use **S** to raise the nose near takeoff speed. In flight, **F** cycles flap settings; use the higher settings for approach and landing, then reduce them after touchdown. The flight model uses airspeed- and density-dependent lift and drag, angle of attack, flap/gear/spoiler effects, a stall response, bank-coordinated turns, ground rolling and load-limited braking with runway/pavement/grass friction, reverse thrust, and damped control response. The A320 and 777 use different approximate mass, wing area and thrust values. Touchdown sink rate drives a brief landing-gear compression effect. This is still a simplified desktop simulation: it does not model wind, detailed engine spool/transients, runway condition/weather variation, aircraft damage, or certified Airbus/Boeing performance, and should not be used for real-world training or flight planning.

## Project layout

~~~
public/
  scene.gltf              A320neo aircraft visual
  scene.bin               Aircraft mesh data required by scene.gltf
  boeing777/              Boeing 777 visual, textures and attribution
src/
  App.tsx                 Launch screen and in-flight HUD
  components/
    FlightCanvas.tsx      Three.js canvas lifecycle
  shared/
    types.ts              Shared client/server data contracts
  sim/
    aircraft.ts           Compatibility factory for static airport aircraft
    createAirbusA320.js   Procedural metre-scale A320 and animation controller
    createBoeing777LandingGear.ts Custom animated Boeing 777 landing gear
    createAirbusA320.d.ts TypeScript contract for the JavaScript module
    flightDynamics.ts     Airspeed, angle-of-attack, lift, drag and stall model
    world.ts              Airport, terrain, trees, city and lighting scene
    FlightSimulator.ts    Input, simplified flight dynamics and camera
  main.tsx
  styles.css
server/
  index.ts                Express API and local persistence
docs/
  ROADMAP.md
~~~

### Procedural A320 integration

The aircraft points nose-first along local **−Z**, wings run along **X**, and **+Y** is up. Its origin is the wing-root/CG datum; dimensions are in metres. The factory returns the aircraft group and a controller for animation:

~~~js
import * as THREE from "three";
import { createAirbusA320 } from "./sim/createAirbusA320.js";

const { aircraft, controller } = createAirbusA320(0x1f7582);
scene.add(aircraft);

const clock = new THREE.Clock();
function animate() {
  const delta = clock.getDelta();
  controller.setAilerons(rollInput);       // -1 .. 1
  controller.setElevators(pitchInput);     // -1 .. 1
  controller.setRudder(yawInput);          // -1 .. 1
  controller.setFlaps(flapStage);          // 0 .. 1
  controller.setGearExtension(gearDown ? 1 : 0);
  controller.updateEngines(engineN1Percent, delta); // N1 percent: 0 .. 100
  controller.updateLights(clock.elapsedTime, {
    nav: true, strobe: true, beacon: true, landing: false, taxi: false, logo: true
  });
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
~~~

The controller also exposes trim, spoilers, oleo compression, nosewheel steering, wheel spin, thrust reversers, cabin/cargo doors and RAT deployment. Parked airport aircraft omit the dynamic light rig to reduce scene overhead.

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
