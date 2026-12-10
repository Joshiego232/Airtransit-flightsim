# Airtransit development roadmap

## Milestone 0.1 — Single-airport foundation

- One airport: Norman Manley International (MKJP), Kingston.
- One flyable A320-style aircraft.
- Gate stand and runway start positions.
- Procedural ground, grass, trees, a glazed terminal concourse with check-in and waiting areas, five marked stands with passenger bridges, airport entrance and curbside roads, surface and multilevel car parking, maintenance apron and hangars, control tower, city edge and ramp props.
- Manual passenger-bridge deployment/retraction while parked.
- Basic flight controls, chase/cinematic camera, HUD and persistent flight-event API.
- Baseline build verification.

## Milestone 0.2 — Visual and handling refinement

- Profile frame time and memory on Chromebook-class integrated graphics.
- Improve terrain height transitions, coastal vegetation distribution and ground material detail.
- Add better runway rubber deposits, seams, drainage, painted wear and stand numbering.
- Refine terminal interiors, gate equipment, service roads, animated windsocks and airport lighting.
- Improve aircraft control response, ground friction, lift/drag/stall behaviour and landing feedback.
- Add optional low/medium/high graphics presets without changing the scene design.

## Milestone 0.3 — Airport operations

- More detailed gate/stand definitions and user-requested bridge motion for each supported stand.
- User-selectable parked aircraft positions and ramp equipment.
- Ground-service vehicles and traffic with safe, predictable movement.
- Better taxi guidance and airport signage.

## Milestone 0.4 — Geographic expansion

- Expand the surrounding terrain and city footprint.
- Add coastline, elevation and road-network detail beyond the initial airport area.
- Introduce a data-driven scenery/terrain tile system so the world can expand without rebuilding the entire scene.
- Add a map only after the first airport environment is stable.

## Later milestones — More airports and interface work

- Add additional airports as independent airport definitions and scenery packages.
- Introduce airport selection and route planning.
- Rework the launch, pause, settings and flight-planning UI after the simulation and scenery foundation is dependable.
- Add aircraft types only after the first aircraft's handling, visuals and performance are reliable.

## Guardrails

- Preserve the current airport and flight experience while expanding.
- Avoid large unbounded object counts. Use instancing, LOD and visibility ranges for foliage and city assets.
- Keep the world usable on integrated graphics and browser-based Chromebook sessions.
- Airport equipment that is explicitly user-controlled must never move automatically.


## Milestone 0.5 — Jamaica island terrain

- Add a near-full-scale 1:1 geographic Jamaica terrain mesh around the existing MKJP airport scene.
- Stream Copernicus GLO-30 elevation tiles and retain a procedural fallback for offline or blocked requests.
- Add Jamaica-wide WRA river and seasonal-waterway centerlines.
- Add population-scaled satellite-style placeholders for 2022 community locations.
- Add approximate quarry/mining terrain scars from JAMMIA site points.
- Keep the existing NMIA airport scene and local airport objects unchanged.
- Do not add island-wide buildings, streets or highways in this terrain-only phase.



## Milestone 0.6 — Streamed island terrain and imagery

- Replace the dense island-wide terrain mesh with a lightweight overview and active 8 km terrain chunks.
- Use distance-based 64/32/16 segment terrain levels around the aircraft and evict chunks outside the active region.
- Increase sampled Copernicus DEM tile resolution while retaining a fallback terrain surface.
- Add geographically aligned Esri World Imagery textures to nearby chunks with visible attribution and procedural fallback.
- Keep detailed NMIA scenery separate and untouched by terrain chunk replacement.
