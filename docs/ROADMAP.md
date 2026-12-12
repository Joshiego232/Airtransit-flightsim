# Airtransit development roadmap

## Milestone 0.1 — Simulator foundation

- Preserve the Airbus A320neo and Boeing 777 as selectable flyable aircraft.
- Maintain the simplified aerodynamic, ground handling, camera, telemetry and flight-event systems.
- Keep the passenger bridge user-controlled; it must never move automatically.
- Establish reproducible typecheck and production-build checks.

## Milestone 0.2 — Aurelia fictional world

- Remove Jamaica-specific geography, airport references, map tiles and real-world elevation sources.
- Create the fictional Aurelia world on a 4,096 × 4,096 km metre-based coordinate system.
- Add a shared data model for airports, with fictional names/codes, region, world position, scenery profile, runway count, gate count and runway-length metadata.
- Add a launch-screen airport selector and persist the selected airport with the pilot session.
- Generate procedural global terrain and ocean; keep high-detail scenery around the selected airport.
- Define four initial airports: one-, two-, three- and four-runway profiles.
- Keep other airports visible as simplified distant runway/terminal silhouettes until their detailed scenery is loaded.

## Milestone 0.3 — Airport scale and operations

- Expand airport templates to support regional, international, major-hub and mega-hub footprints.
- Make runway geometry, taxiway networks, terminal wings, gate stands, apron space and lighting respond to airport profile data.
- Add multiple terminal piers and scalable gate systems while preserving performance on integrated graphics.
- Support user-selected gate stands and user-requested jet-bridge motion at supported stands.
- Add airport signs, taxi routing, ramp traffic and ground-service vehicles with predictable movement.

## Milestone 0.4 — Large-world terrain streaming

- Replace the current coarse global terrain mesh with streamed 16 km terrain chunks.
- Introduce distance-based 64/32/16 segment levels of detail and evict chunks outside the active radius.
- Generate fictional coastlines, mountain systems, valleys, rivers, lakes, forests, plains, deserts and urban regions from procedural seeds.
- Add deterministic scenery placement and biome-aware vegetation.
- Profile memory, frame time and load spikes in Chromebook-class browsers.

## Milestone 0.5 — Airport-to-airport flights

- Add a world overview/route planner using only fictional geography.
- Show airport position, runway count, airport class and estimated route distance.
- Add a flight-plan flow that selects departure and arrival airports.
- Spawn and land at the chosen airport using the same global world coordinates.
- Add basic navigation aids and route-following assistance without replacing manual control.

## Later milestones — Airport content and simulation depth

- Build fully detailed scenery packages for all airports, not just simplified distant markers.
- Expand each major airport with distinct terminal architecture, cargo areas, hangars, maintenance zones, aprons and city districts.
- Add more aircraft only after current aircraft handling and visuals remain reliable.
- Improve lighting, weather, time-of-day, water, vegetation and runway surface detail.
- Rework the launch, flight-planning, pause and settings screens as the world and airport systems mature.

## Guardrails

- The simulation world is fictional. Do not reintroduce real-world airport layouts, map tiles, satellite imagery or geographic elevation datasets.
- Keep airport data separate from rendering code so more fictional airports can be added without hard-coded scene rewrites.
- Use instancing, LOD and visibility ranges to control object counts.
- Keep world generation deterministic by airport/world seed.
- Preserve the A320 and 777, current controls and pilot session/flight log behaviour.
- Do not trade Chromebook playability for unbounded terrain resolution or airport object counts.
- Airport equipment explicitly controlled by the pilot must never animate without a user command.
