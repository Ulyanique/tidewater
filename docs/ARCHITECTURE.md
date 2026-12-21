# Architecture and decomposition roadmap

This document maps the current application, not a proposed rewrite. Tidewater is a browser game with a custom WebGPU renderer; changes to initialization order, GPU passes, timing or shader code can alter the rendered result even when a build succeeds.

## Runtime map

- `src/main.js` creates `UI` and `App`, forwards loading progress, attaches `AppUI`, and starts the game or benchmark. It also owns the startup error display.
- `src/App.js` is the composition root and frame coordinator. `init()` builds and wires the engine, environment, world, ocean, effects, player, game and audio; `precompile()` prepares rendering; `frame()` / `_frame()` update and render the simulation. Initialization order matters: for example, the village changes terrain before shore fields and terrain GPU data are built.
- `src/core/` contains application-facing engine setup, input, rendering orchestration, global frame state, debugging and profiling. `core/Engine.js` and `engine/Engine.js` are different layers, not interchangeable implementations.
- `src/engine/` supplies scene graph, math, geometry, materials, shader composition and WebGPU resources. `engine/gpu/GPU.js` is a shared singleton; `engine/render/Frame.js` owns shared frame uniforms, re-exported as `G` by `core/Globals.js`. GPU encoder/pass ordering is a functional dependency.
- `src/sky/` builds atmosphere, clouds, sky and environment lighting; `src/ocean/` owns waves, water surface, shore simulation, wakes, caustics and water queries. These feed both rendering and simulation.
- `src/world/` builds terrain, village, boat, vegetation, reef and wildlife. Its subdirectories contain geometry, materials, placement and behavior; some large files include procedural data or WGSL, so line count alone is not a reason to split them.
- `src/player/` handles movement, cameras and boat control. `src/game/` handles fishing, economy, save state, vendors, game HUD and onboarding; `Game` currently receives the whole `App`, coupling game logic to scene, input and audio.
- `src/post/`, `src/materials/` and `src/fx/` provide post-processing, shared lighting and particles. `src/audio/` owns the soundscape. `src/ui/` contains settings, HUD and application bindings; `AppUI` bridges UI controls to the application.
- `public/` contains runtime assets; `tools/` contains asset preparation scripts. `test/` includes plain Node logic tests, headless GPU scripts and browser harness pages. Most GPU scripts are not included in `npm test`.

## Main dependency flows and constraints

1. Startup: `main → App.init → Engine/GPU → world and rendering systems → Game`; `AppUI` is attached after initialization. UI progress and errors must remain observable.
2. Frame: `App` coordinates player/game, simulation, shared frame values, rendering and audio. Preserve the actual call order when extracting stages; shared GPU state and the command encoder mean stages are not independent jobs.
3. Gameplay: `Game → GameState/Bites/CatchMinigame/Gear`, plus world, input, HUD and audio. Pure logic is already testable without a GPU; save compatibility uses version 1 and guarded browser storage.
4. Visuals: world and ocean systems consume shared terrain, lighting and renderer resources; post-processing consumes render targets. Asset paths must continue to work from the relative Vite base used by GitHub Pages.
5. UI: `UI` owns the panel, HUD and photo mode and delegates loader operations to `loader.js`. `containers.js` owns tabs and nested folders; `Control.js`, `SliderControl.js`, `BasicControls.js` and `TimeOfDayControl.js` define the control hierarchy, re-exported internally by `controls.js`. `dom.js` shares DOM helpers and ID generation; pure color/time helpers live in `color.js` and `timeOfDay.js`. The public `UI` API remains unchanged.

## Prioritized incremental plan

Each stage should be a separate reviewable change with no visual or gameplay changes unless explicitly intended.

1. **Characterization and boundaries.** Expand deterministic tests for save migration, game state, UI helpers and input. Establish browser screenshots and representative GPU smoke tests on a machine with a WebGPU adapter. Add PR CI for the GPU-independent tests and build when workflow permissions are available. Done in this stage: extract and test UI color/time helpers.
2. **UI components.** Controls, the time dial, container/tab types and loader operations have been extracted behind the existing `UI` API. DOM-level tests cover representative keyboard, pointer, focus, loader and overlay behavior, but do not validate layout or browser rendering. Next, add real-browser tests and extract HUD/overlays. Keep shared helpers and ID generation single-sourced; avoid changing DOM/CSS or event ownership.
3. **Composition root.** Split `App.init` into explicit construction stages (engine, sky, world, ocean, gameplay, rendering) with documented inputs/outputs and ordering. Keep `App` as a compatibility facade initially. Extract frame stages only after recording update/render order and performance baselines.
4. **Game boundaries.** Replace `Game`'s broad `app` dependency incrementally with explicit services for input, water queries, scene, audio and UI. Separate fishing state transitions from presentation; add seeded tests for casting, biting, fights, sales and save/reload.
5. **World and rendering.** Split large geometry/placement/shader modules by coherent ownership (species, materials, placement, passes), not arbitrary file length. Preserve WGSL composition and resource lifetimes; verify screenshots, adapter limits and frame timings on representative hardware.
6. **Resource lifecycle.** Define ownership and disposal for listeners, GPU resources, audio and animation loops; add startup-failure and restart tests. Reduce singleton/global access only after explicit contexts exist and compatibility is covered.

## Verification and outstanding risks

Run `npm run test:logic`, `npm run test:ui` and `npm run build` for GPU-independent checks. `npm test` additionally runs the headless engine smoke test and requires compatible native `webgpu` libraries and an adapter. Browser/WebGPU checks remain necessary for shader compilation, rendering, input and audio; a successful production build is not a visual regression test. In the current sandbox the engine smoke test cannot load because the system `libstdc++` lacks `GLIBCXX_3.4.32`. The GitHub App also rejected workflow changes without workflow permission, so PR CI is a follow-up rather than an existing guarantee.
