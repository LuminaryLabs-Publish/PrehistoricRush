import {project} from './shared/project.js';
import {raceClock,racePoses} from './living/race-clock.js';
import {timing,queueJump} from './passkit/feedback.js';
import {solo} from './passkit/settings.js';
import {raceCompanion} from "./pages/race-companion.js";
import {load as loadProgress} from "./shared/championship.js";
import { createRaceField } from "./domains/prehistoric-rush/race-field.js";
import { createRaceHud } from "./pages/race-hud.js";
import { NEXUS_REF, NEXUS_COMMIT, RUNTIME_URLS } from "./shared/runtime-versions.js";
import { loadPlayerCharacterProfile } from "./shared/player-character-store.js";
import { getPrehistoricRushWorldRecipe, resolvePrehistoricRushWorldId } from "./domains/prehistoric-rush/world-recipes.js";
import { createPrehistoricRushCoreKits } from "./domains/prehistoric-rush/core-assembly.js";
import { createPrehistoricRushCourseImplementation } from "./domains/prehistoric-rush/course-implementation.js";
import { createPrehistoricRushWorldImplementation } from "./domains/prehistoric-rush/world-implementation.js";
import { installPrehistoricRushPlayerActor } from "./domains/prehistoric-rush/player-actor-binding.js";
import { createPrehistoricRushPlayerImplementation } from "./domains/prehistoric-rush/player-implementation.js";
import { createPrehistoricRushGameplayImplementation } from "./domains/prehistoric-rush/gameplay-implementation.js";
import {
  createPrehistoricRushRenderSurface,
  createPrehistoricRushRenderingImplementation
} from "./domains/prehistoric-rush/rendering-implementation.js";
import { installPrehistoricRushStartupAssets } from "./domains/prehistoric-rush/startup-asset-policy.js";
import { resolvePlayableRacerProfile } from "./racers/racer-catalog.js";
import { createRacerCharacterProfile, getRacerRosterDetails } from "./racers/racer-roster.js";
import { loadSelectedRacerId, saveSelectedRacerId } from "./racers/racer-selection-store.js";
import { resolveCameraTerrainClearance, resolveCloseChasePosition, resolveRacerCameraResponse, smoothCameraValue } from "./domains/prehistoric-rush/camera-response.js";

export async function launchRace(session){
const signal=session?.signal;
const startupStartedAt = performance.now();
const app = session?.host??document.querySelector("#app")??document.body;
app.innerHTML = `<section data-race-screen="true" style="position:fixed;inset:0;background:#101b13;color:#f3e7ba;font:14px system-ui,sans-serif;overflow:hidden"><div id="prehistoric-render-host" data-race-renderer="true" style="position:absolute;inset:0"></div><aside data-race-hud="true" style="position:absolute;inset:0;z-index:4;pointer-events:none"><span id="prehistoric-racer-badge" style="position:absolute;left:24px;top:20px;color:#f3e7ba;font-size:16px;font-weight:900;letter-spacing:.08em;text-transform:uppercase"></span><div id="prehistoric-status" data-race-status="true" style="position:absolute;left:24px;top:48px;line-height:1.45">Loading Nexus World…</div><div id="prehistoric-stamina" role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" data-stamina-phase="gold" style="position:absolute;left:50%;bottom:24px;transform:translateX(-50%);width:80vw;height:10px;border-radius:999px;overflow:visible;background:linear-gradient(90deg,#c85b55 0%,#c85b55 30%,#d5ad55 30%,#d5ad55 60%,#72b87b 60%,#72b87b 92%,#e2bd55 92%,#e2bd55 100%);box-shadow:0 2px 12px #0008"><span id="prehistoric-stamina-fill" style="position:absolute;inset:0;transform-origin:left center;transform:scaleX(1);border-radius:999px;background:#fff;opacity:.2"></span><span id="prehistoric-stamina-marker" style="position:absolute;left:100%;top:50%;width:3px;height:18px;border-radius:999px;background:#fff;box-shadow:0 0 8px #fff;transform:translate(-50%,-50%)"></span><span id="prehistoric-stamina-orb" aria-hidden="true" style="position:absolute;left:100%;top:50%;width:11px;height:11px;border-radius:50%;background:#fff3ae;box-shadow:0 0 9px 3px #ffd85c,0 0 20px 7px #f4b83f88;transform:translate(-50%,-50%);animation:prehistoric-rush-stamina-burst 1s ease-in-out infinite"><i style="position:absolute;left:50%;top:-10px;width:2px;height:31px;border-radius:2px;background:#ffe18a;transform:translateX(-50%)"></i><i style="position:absolute;left:-10px;top:50%;width:31px;height:2px;border-radius:2px;background:#ffe18a;transform:translateY(-50%)"></i><i style="position:absolute;left:50%;top:50%;width:2px;height:31px;border-radius:2px;background:#fff;transform:translate(-50%,-50%) rotate(45deg)"></i><i style="position:absolute;left:50%;top:50%;width:2px;height:31px;border-radius:2px;background:#fff;transform:translate(-50%,-50%) rotate(-45deg)"></i></span></div></aside><style>@keyframes prehistoric-rush-stamina-burst{0%,100%{opacity:.75;transform:translate(-50%,-50%) scale(.85)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}}</style></section>`;
const host = document.querySelector("#prehistoric-render-host");
const statusNode = document.querySelector("#prehistoric-status");
const racerBadge = document.querySelector("#prehistoric-racer-badge");
const staminaBar = document.querySelector("#prehistoric-stamina");
const staminaFill = document.querySelector("#prehistoric-stamina-fill");
const staminaMarker = document.querySelector("#prehistoric-stamina-marker");
const staminaOrb = document.querySelector("#prehistoric-stamina-orb");
const runtimeSearch = new URLSearchParams(globalThis.location?.search ?? "");
const diagnosticFoundationOnly = runtimeSearch.get("diagnostic") === "foundation";
const setLoading = (progress, detail) => {
  const percent = Math.max(0, Math.min(100, Math.round(Number(progress || 0) * 100)));
  statusNode.textContent = `${detail} · ${percent}% · ${diagnosticFoundationOnly ? "Foundation diagnostic" : "production world"}`;
};

function markStartup(id, phase) {
  globalThis.performance?.mark?.(`prehistoric-rush:${id}:${phase}`);
}

function measureStartup(id, work) {
  markStartup(id, "start");
  try { return work(); }
  finally {
    markStartup(id, "end");
    globalThis.performance?.measure?.(`prehistoric-rush:${id}`, `prehistoric-rush:${id}:start`, `prehistoric-rush:${id}:end`);
  }
}

async function measureStartupAsync(id, work) {
  markStartup(id, "start");
  try { return await work(); }
  finally {
    markStartup(id, "end");
    globalThis.performance?.measure?.(`prehistoric-rush:${id}`, `prehistoric-rush:${id}:start`, `prehistoric-rush:${id}:end`);
  }
}

function yieldStartupFrame() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    globalThis.requestAnimationFrame?.(finish);
    globalThis.setTimeout?.(finish, 16);
  });
}

setLoading(0.04, "Loading Nexus semantic domains");
const [Nexus, Runtime, Actor, Spatial, Interaction, SimulationRuntime, Motion, Physics, Asset, ObjectDomain, World, FoundationSampling, Presentation, Camera, RenderBatch, Animation, Render, Compute, CreatureModule, THREE] = await measureStartupAsync("domainImports", () => Promise.all([
  import(RUNTIME_URLS.nexus),
  import(RUNTIME_URLS.nexusRuntime),
  import(RUNTIME_URLS.nexusActor),
  import(RUNTIME_URLS.nexusSpatial),
  import(RUNTIME_URLS.nexusInteraction),
  import(RUNTIME_URLS.nexusSimulationRuntime),
  import(RUNTIME_URLS.nexusMotion),
  import(RUNTIME_URLS.nexusPhysics),
  import(RUNTIME_URLS.nexusAsset),
  import(RUNTIME_URLS.nexusObject),
  import(RUNTIME_URLS.nexusWorld),
  import(RUNTIME_URLS.nexusFoundationSampling),
  import(RUNTIME_URLS.nexusPresentation),
  import(RUNTIME_URLS.nexusCameraFraming),
  import(RUNTIME_URLS.nexusRenderBatch),
  import(RUNTIME_URLS.nexusAnimation),
  import(RUNTIME_URLS.nexusRender),
  import(RUNTIME_URLS.nexusCompute),
  import(RUNTIME_URLS.creatureKit),
  import(RUNTIME_URLS.three)
]));
if (typeof Compute.createComputeHost !== "function" || typeof Compute.createJavaScriptComputeProvider !== "function") {
  throw new Error("Nexus Compute Host is unavailable from the pinned Monarch runtime.");
}

const computeProviders = [Compute.createJavaScriptComputeProvider({ id: "prehistoric-rush-javascript-compute", priority: 10 })];
let webgpuAdapter = null;
if (globalThis.navigator?.gpu && typeof Compute.createWebGPUComputeProvider === "function") {
  try {
    webgpuAdapter = await globalThis.navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (webgpuAdapter) computeProviders.unshift(Compute.createWebGPUComputeProvider({ id: "prehistoric-rush-webgpu-compute", adapter: webgpuAdapter, priority: 100, awaitCompletion: false }));
  } catch {
    webgpuAdapter = null;
  }
}
const computeHost = Compute.createComputeHost({ id: "prehistoric-rush-compute-host", providers: computeProviders });
const computeSelection = computeHost.selectProvider({ preferredBackends: ["webgpu", "javascript"], allowFallback: true });

setLoading(0.12, "Composing Prehistoric Rush");
const Simulation = Object.freeze({ ...SimulationRuntime, ...Motion, ...Physics });
const modules = { Nexus, Runtime, Actor, Spatial, Interaction, Simulation, Asset, Object: ObjectDomain, World, Presentation, Camera, RenderBatch, Animation, Render };
const worldRecipe = getPrehistoricRushWorldRecipe(resolvePrehistoricRushWorldId());
const requestedRacerId = loadSelectedRacerId(globalThis.location);
let room=null;
if(runtimeSearch.get("online")==="1"&&!diagnosticFoundationOnly){
  try{
    const {joinValley}=await import("./network/valley-room.js");
    room=await joinValley(resolvePlayableRacerProfile(requestedRacerId).id,text=>{setLoading(0.13,text);session?.notice(text)}, worldRecipe);
    if(session)session.room=room;
  }catch(error){
    if(session)throw error;
    statusNode.style.pointerEvents="auto";
    statusNode.textContent=error.message+" ";
    const a=document.createElement("a");a.href="./menu.html";a.textContent="Return to menu";a.style.color="#ffd15c";statusNode.appendChild(a);
    await new Promise(()=>{});
  }
}
const map=room&&runtimeSearch.get("view")==="map"?await import("./render/valley-map.js"):null;
const useTour=!map&&!diagnosticFoundationOnly&&(!!session||runtimeSearch.get("view")==="tour");
const tour=useTour?await import("./render/tour-view.js"):null;
const racerProfile = resolvePlayableRacerProfile(room?.racer??requestedRacerId);
const racerModelVariant = racerProfile.id === "triceratops" && runtimeSearch.get("model") === "reviewed-candidate"
  ? "reviewed-candidate"
  : "production";
saveSelectedRacerId(racerProfile.id);
const rosterDetails = getRacerRosterDetails(racerProfile.id);
const playerProfile = createRacerCharacterProfile(racerProfile, loadPlayerCharacterProfile());
racerBadge.textContent = racerProfile.displayName;
racerBadge.style.color = rosterDetails.accent;
const coreKits = createPrehistoricRushCoreKits(modules);
const rootKit = coreKits.pop();
const kits = [
  ...coreKits,
  CreatureModule.createProceduralCreatureBodyKit({ seed: worldRecipe.seed, creatures: [playerProfile.creature], requires: [] }),
  ...(typeof World.createRouteFieldKit === "function" ? [World.createRouteFieldKit()] : []),
  rootKit
];
const engine = measureStartup("engineConstruction", () => Nexus.createEngine({ kits }));
globalThis.PrehistoricRushEngine = engine;
const startup = engine.n.startup;
if (!startup?.launch || !engine.n.runtime?.recordInstallation) throw new Error("Nexus Runtime Lifecycle and Core Startup did not install.");
startup.launch({
  launchId: `prehistoric-rush:${worldRecipe.id}:${racerProfile.id}`,
  projectId: "prehistoric-rush",
  continuation: { mode: "new" },
  preparations: [
    { id: "engine", label: "Nexus domains", required: true, weight: 1 },
    { id: "renderer", label: "Renderer and canvas", required: true, weight: 1 },
    { id: "playable-assets", label: "Four playable asset groups", required: true, weight: 1 },
    { id: "course", label: "Race route", required: true, weight: 0.5 },
    { id: "world", label: "World semantics", required: true, weight: 1 },
    { id: "player", label: "Player and gameplay", required: true, weight: 1 },
    { id: "foundation", label: "Visible Foundation presentation", required: true, weight: 2 }
  ],
  metadata: { nexusCommit: NEXUS_COMMIT, worldId: worldRecipe.id, racerId: racerProfile.id }
});
const domainImportMeasure = performance.getEntriesByName("prehistoric-rush:domainImports", "measure").at(-1);
engine.n.runtime.recordInstallation({
  id: "prehistoric-rush-domain-imports",
  status: "ready",
  durationMs: domainImportMeasure?.duration ?? null
});
startup.working("engine", 1, "Registering Nexus domains");
startup.ready("engine", { runtimeStatus: engine.n.runtime.getStatus() }, "Nexus domains registered");

const failActiveStartup = (error, source) => {
  if (startup.getDescriptor().status !== "starting") return;
  startup.fail({ code: "prehistoric-rush.startup.failed", message: error?.message ?? String(error), source, retryable: true });
};
const onStartupError = (event) => failActiveStartup(event?.error ?? new Error(String(event?.message ?? "Unknown startup error")), "window.error");
const onStartupRejection = (event) => failActiveStartup(event?.reason ?? new Error("Unhandled startup rejection"), "unhandledrejection");
globalThis.addEventListener?.("error", onStartupError);
globalThis.addEventListener?.("unhandledrejection", onStartupRejection);

startup.working("renderer", 0, "Creating the WebGL canvas");
setLoading(startup.getDescriptor().progress, "Preparing renderer");
const renderSurface = session?.surface??(map?map.mapSurface(host):tour?tour.compactSurface(THREE,host):measureStartup("rendererSurfaceCreation", () => createPrehistoricRushRenderSurface(THREE, { host })));
if(session)host.appendChild(renderSurface.renderer.domElement);
startup.ready("renderer", { canvas: true, backend: map?"map":"webgl2" }, "Renderer and canvas ready");
await yieldStartupFrame();

startup.working("playable-assets", 0, "Loading playable assets: 0/4");
setLoading(startup.getDescriptor().progress, "Loading playable assets: 0/4");
const assetSession = installPrehistoricRushStartupAssets(engine, { Nexus, racerId: racerProfile.id, racerModelVariant, worldId: worldRecipe.id });
await measureStartupAsync("playableAssetGroups", () => assetSession.preparePlayable((progress) => {
  const completed = Math.min(4, Math.floor(progress * 4));
  startup.working("playable-assets", progress, `Loading playable assets: ${completed}/4`);
  setLoading(startup.getDescriptor().progress, `Loading playable assets: ${completed}/4`);
}));
startup.ready("playable-assets", { groupCount: 4, owner: "n:asset" }, "Loading playable assets: 4/4");
await yieldStartupFrame();

measureStartup("worldDefinitionRegistration", () => {
  if (!engine.n.world.getWorldDefinition(worldRecipe.id)) engine.n.world.registerWorld({
    id: worldRecipe.id,
    seed: String(worldRecipe.seed),
    focus: { position: { x: 0, y: 0, z: 0 } },
    partition: World.createUniformGridPartition({ id: `${worldRecipe.id}:foundation-grid`, cellSize: 96, radius: 4 }),
    surface: World.createFlatWorldSurface({ id: `${worldRecipe.id}:surface` }),
    providers: [],
    settings: { recipeId: worldRecipe.id, recipeRevision: worldRecipe.revision }
  });
});

startup.working("course", 0, "Preparing route");
setLoading(startup.getDescriptor().progress, "Preparing route");
const course = measureStartup("courseConstruction", () => createPrehistoricRushCourseImplementation({ engine, config: { seed: worldRecipe.seed, ...worldRecipe.route } }));
startup.ready("course", { sampleCount: course.snapshot?.().samples?.length ?? null }, "Route ready");
await yieldStartupFrame();

startup.working("world", 0, "Shaping "+worldRecipe.name);
setLoading(startup.getDescriptor().progress, "Shaping "+worldRecipe.name);
const heights=session?.atlas.routes.get(worldRecipe.id)?.heights;
const world = measureStartup("worldConstruction", () => createPrehistoricRushWorldImplementation({ engine, World, FoundationSampling, recipe: worldRecipe, cellSize: 96, heights }));
startup.ready("world", { worldId: worldRecipe.id, revision: worldRecipe.revision }, "World semantics ready");
await yieldStartupFrame();

startup.working("player", 0, "Installing selected racer");
setLoading(startup.getDescriptor().progress, "Installing selected racer");
measureStartup("playerActorInstallation", () => installPrehistoricRushPlayerActor(engine, { profile: racerProfile }));
const player = measureStartup("playerConstruction", () => createPrehistoricRushPlayerImplementation({ engine, course, world, profile: racerProfile }));
startup.working("player", 0.7, "Preparing race rules");
const goalDistance = worldRecipe.runtime.goalDistance;
const field = !diagnosticFoundationOnly
  ? createRaceField({engine, course, world, player, goalDistance, rotation:room?room.report().rotation:runtimeSearch.has("cup")?Number(runtimeSearch.get("round")||0)*5%12:null}) : null;
const gameplay = measureStartup("gameplayConstruction", () => createPrehistoricRushGameplayImplementation({ player, course, world, goalDistance, field, pickupHeights:heights?.pickups }));
function restartRace(){
  if(room){const p=room.report().phase;if(p==="lobby"||p==="results")room.ready();}
  else if(!companion?.advance()){gameplay.start();resetPacing()}
}
if(session)session.restart=restartRace;
const raceHud = field ? createRaceHud(field, rosterDetails, restartRace, worldRecipe) : null;
const roomHud=room?(await import("./pages/room-hud.js")).createRoomHud(room,field,worldRecipe):null;
const companion=field?raceCompanion(field,room,runtimeSearch,rosterDetails,session):null;
startup.ready("player", { racerId: racerProfile.id }, "Player and gameplay ready");
engine.n.prehistoricRush.bindCompute({ computeHost, selection: computeSelection });
await yieldStartupFrame();
const creatureApi = engine.n.proceduralCreatureBody;
if (!creatureApi?.get || !creatureApi?.createPose) throw new Error("Procedural racer body service did not install.");
const playerBody = creatureApi.get(playerProfile.creature.id);
if (!playerBody) throw new Error(`Procedural racer body is unavailable: ${playerProfile.creature.id}.`);
engine.n.prehistoricRush.bindSimulation({ course, world, player, gameplay, worldRecipe, racerProfile, playerProfile, playerBody });
const racerPresentation = Object.freeze({
  racerId: racerProfile.id,
  bodyDescriptor: playerBody,
  accent: rosterDetails.accent,
  ...racerProfile.presentation
});

startup.working("foundation", 0, "Committing visible Foundation terrain");
setLoading(startup.getDescriptor().progress, "Preparing starting area");
let foundationStartupProgressActive = true;
const rendering = map?map.createMapView(THREE,{renderSurface,gameplay,world}):tour?await tour.createTourView(THREE,{surface:renderSurface,field,world,assets:assetSession,session}):await measureStartupAsync("rendererStartup", () => createPrehistoricRushRenderingImplementation(THREE, {
  host,
  world,
  course,
  gameplay,
  creatureApi,
  racerPresentation,
  renderSurface,
  assetSession,
  diagnosticFoundationOnly,
  Nexus,
  engine,
  onProgress(progress, detail) {
    // The renderer also reports optional fidelity changes after gameplay begins.
    // Core Startup only accepts preparation updates while a launch is active.
    if (!foundationStartupProgressActive) return;
    startup.working("foundation", progress, detail);
    setLoading(startup.getDescriptor().progress, detail);
  },
  onFidelityState(state) {
    if (state.error) console.warn(`Optional tree fidelity retained proxy presentation: ${state.error}`);
  }
}));
startup.ready("foundation", { terrainPatchCount: rendering.snapshot().terrainPatchCount }, "Visible Foundation terrain committed");
foundationStartupProgressActive = false;
engine.n.prehistoricRush.bindPresentation({ rendering, renderSurface, assetSession });
const framing = engine.n.cameraFraming.create({
  id: `prehistoric-rush-${racerProfile.id}`,
  padding: racerProfile.camera.padding * racerProfile.camera.closePaddingScale,
  minimumDistance: racerProfile.camera.closeDistance,
  maximumDistance: racerProfile.camera.maximumDistance,
  smoothTime: racerProfile.camera.smoothTime
});
document.body.dataset.racerId = racerProfile.id;
const reducedMotionQuery = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
let reducedMotion = Boolean(loadProgress().settings.steady||reducedMotionQuery?.matches);
const cameraMotion = {
  fov: racerProfile.camera.verticalFov,
  runId: null
};
const cameraResponseOptions = {
  movement: field ? { ...racerProfile.movement, boostSpeed: field.human.pace[1] } : racerProfile.movement,
  camera: { ...racerProfile.camera, jumpNormalization: racerProfile.presentation.jumpNormalization }
};
const syncReducedMotion = () => {
  reducedMotion = Boolean(loadProgress().settings.steady||reducedMotionQuery?.matches);
  document.documentElement.dataset.prehistoricReducedMotion = reducedMotion ? "true" : "false";
};
syncReducedMotion();
if(session)session.syncMotion=syncReducedMotion;
reducedMotionQuery?.addEventListener?.("change", syncReducedMotion);

let left = false;
let right = false;
let boost = false;


let jumpTime=-1,hitAge=1,bonusAge=1,previousChoice=-1,previousRun=-1;
let lastSteer = 0;
let lastBoost = false;
  function pollControls(){
  const steer = (left ? 1 : 0) - (right ? 1 : 0);
  if (steer !== lastSteer || boost !== lastBoost) {
    gameplay.setInput({ steer, boost });
    lastSteer = steer;
    lastBoost = boost;
  }
  }

addEventListener("keydown", (event) => {
  if(companion?.paused||!session?.ready&&session)return;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyE"].includes(event.code)) event.preventDefault();
  if (["KeyA", "ArrowLeft"].includes(event.code)) left = true;
  if (["KeyD", "ArrowRight"].includes(event.code)) right = true;
  if (["KeyW", "ArrowUp"].includes(event.code)) boost = true;
  pollControls();
  if (event.code === "Space") {
    if(solo[94]&&!gameplay.readState().grounded)jumpTime=performance.now()/1000;
    else gameplay.setInput({jump:true});
  }
  if (event.code === "KeyE") gameplay.setInput({ ability: true });
  if (event.code === "Enter" && !event.repeat && !event.target.closest?.("button,a")) { restartRace(); last = performance.now(); }
},{signal});
addEventListener("keyup", (event) => {
  if (["KeyA", "ArrowLeft"].includes(event.code)) left = false;
  if (["KeyD", "ArrowRight"].includes(event.code)) right = false;
  if (["KeyW", "ArrowUp"].includes(event.code)) boost = false;
  pollControls();
},{signal});
addEventListener("blur", () => {
  left = false; right = false; boost = false;
  lastSteer = 0; lastBoost = false;
  gameplay.setInput({ steer: 0, boost: false });
},{signal});
addEventListener("resize", () => {
  rendering.camera.aspect = innerWidth / innerHeight;
  rendering.camera.updateProjectionMatrix();
  rendering.renderer.setSize(innerWidth, innerHeight);
},{signal});

const subjectBounds = { min: [0, 0, 0], max: [0, 0, 0] };
const cameraRequest = {
  subjectBounds,
  viewport: { width: innerWidth, height: innerHeight },
  padding: racerProfile.camera.padding * racerProfile.camera.closePaddingScale,
  camera: {
    projection: "perspective",
    verticalFov: racerProfile.camera.verticalFov,
    preferredDirection: [...racerProfile.camera.preferredDirection]
  },
  deltaTime: 1 / 60
};
function cameraFrame(state, dt) {
  const response = resolveRacerCameraResponse({
    state,
    ...cameraResponseOptions,
    reducedMotion
  });
  if (cameraMotion.runId !== state.runId) {
    cameraMotion.pack = 1;
    cameraMotion.lift = 0;
    cameraMotion.lead = 0;
    cameraMotion.runId = state.runId;
    cameraMotion.fov = racerProfile.camera.verticalFov;
  }
  cameraMotion.fov = smoothCameraValue(cameraMotion.fov, response.targetFov, dt, racerProfile.camera.fovSmoothing);
  const lookAhead = Math.max(6, Number(state.speed ?? 0) * response.lookAheadSeconds);
  subjectBounds.min[0] = state.x - racerProfile.camera.halfWidth;
  subjectBounds.min[1] = state.y;
  subjectBounds.min[2] = state.z - racerProfile.camera.halfDepth;
  subjectBounds.max[0] = state.x + racerProfile.camera.halfWidth;
  subjectBounds.max[1] = state.y + racerProfile.camera.height;
  subjectBounds.max[2] = state.z + racerProfile.camera.halfDepth;
  cameraRequest.viewport.width = innerWidth;
  cameraRequest.viewport.height = innerHeight;
  cameraRequest.padding = racerProfile.camera.padding * response.paddingScale;
  cameraRequest.camera.verticalFov = cameraMotion.fov;
  cameraRequest.camera.preferredDirection[0] = -Math.sin(state.yaw);
  cameraRequest.camera.preferredDirection[1] = racerProfile.camera.preferredDirection[1];
  cameraRequest.camera.preferredDirection[2] = -Math.cos(state.yaw);
  cameraRequest.deltaTime = dt;
  if (field) {
    const hero = field.human;
    let pressure = 0;
    for (const rival of field.rivals) {
      const ahead = rival.track.metres - hero.track.metres;
      if (rival.finish != null || ahead < -4 || ahead > 16) continue;
      const tall = rival.profile.id === "brachiosaurus";
      pressure += (tall ? 0.7 : 0.22) * Math.min(1, (16 - ahead) / 8);
    }
    cameraMotion.pack = smoothCameraValue(cameraMotion.pack, reducedMotion ? 0.55 : Math.min(1,pressure), dt, 3);
    cameraMotion.lift = smoothCameraValue(cameraMotion.lift, Math.min(3.8,state.jumpHeight * 0.66), dt, 8);
    cameraMotion.lead = smoothCameraValue(cameraMotion.lead, response.turnLead, dt, 4.5);
  }
  const frame = framing.update(cameraRequest);
  const subjectCenter = [state.x, state.y + racerProfile.camera.height * 0.55, state.z];
  const distanceRange = Math.max(0, racerProfile.camera.minimumDistance - racerProfile.camera.closeDistance);
  const chaseDistance = racerProfile.camera.closeDistance + (reducedMotion ? 0 : response.speed01 * distanceRange * 0.4);
  const chasePosition = resolveCloseChasePosition(frame.position, subjectCenter, chaseDistance);
  if(room||tour){
    // A render frame can skip several simulation ticks. Keep the camera
    // anchored to the local runner instead of chasing an obsolete focus point.
    const tilt=0.44;
    const back=Math.sqrt(1-tilt*tilt)*chaseDistance;
    chasePosition[0]=state.x-Math.sin(state.yaw)*back;
    chasePosition[1]=subjectCenter[1]+tilt*chaseDistance;
    chasePosition[2]=state.z-Math.cos(state.yaw)*back;
  }
  const position = resolveCameraTerrainClearance(chasePosition, world.sampleElevation, 2.2);
  if (field) {
    // Give the grid additional vertical separation, then ease into chase position.
    const opening = Math.max(0, 1 - field.clock/3.5);
    const reveal = reducedMotion ? 0 : opening*opening*(3-2*opening);
    const bend= Math.min(1,Math.abs(cameraMotion.lead)*2);
    const pullBack = 1.06*cameraMotion.pack + 1.18*reveal + (reducedMotion?0:0.55*bend);
    position[1] += 1.18 + 1.77*cameraMotion.pack + 1.52*reveal + cameraMotion.lift;
    position[0] -= Math.sin(state.yaw)*pullBack;
    position[2] -= Math.cos(state.yaw)*pullBack;
  }
  const target = room||tour ? [...subjectCenter] : frame.target && typeof frame.target.length === "number" ? Array.from(frame.target) : frame.target;
  if (Array.isArray(target)) {
    const routeSamples = course?.route?.samples ?? [];
    const routeSampleOffset = Math.max(1, Math.round(lookAhead / 2.5));
    const routePoint = routeSamples[Math.min(routeSamples.length - 1, Math.max(0, Number(state.routeIndex ?? 0) + routeSampleOffset))];
    const headingX = state.x + Math.sin(state.yaw) * lookAhead;
    const headingZ = state.z + Math.cos(state.yaw) * lookAhead;
    const routeWeight = state.region === "path" ? 0.5 : 0.78;
    const focusX = routePoint ? headingX + (routePoint.x - headingX) * routeWeight : headingX;
    const focusZ = routePoint ? headingZ + (routePoint.z - headingZ) * routeWeight : headingZ;
    const focusDx = focusX - state.x;
    const focusDz = focusZ - state.z;
    const focusLength = Math.hypot(focusDx, focusDz) || 1;
    const targetLead = Math.min(4, Math.max(1.5, lookAhead * 0.34));
    target[0] += focusDx / focusLength * targetLead;
    target[2] += focusDz / focusLength * targetLead;
    target[1] += response.targetLift;
    if (field) target[1] += cameraMotion.lift + 0.36*cameraMotion.pack;
    const turnLead = field ? cameraMotion.lead : response.turnLead;
    target[0] += Math.cos(state.yaw) * turnLead;
    target[2] -= Math.sin(state.yaw) * turnLead;
  }
  const { near: _subjectNear, far: _subjectFar, ...worldFrame } = frame;
  return { ...worldFrame, position, target, fov: cameraMotion.fov, speed01: response.speed01, sprint01: response.sprint01, jump01: response.jump01 };
}

const startPosition = gameplay.getState();
measureStartup("foundationFocusCommit", () => world.focus({ x: startPosition.x, y: startPosition.y, z: startPosition.z }));
let worldFocusCell = `${Math.floor(startPosition.x / world.cellSize)}:${Math.floor(startPosition.z / world.cellSize)}`;
const pacing=raceClock(project.flow.settings);
const poses=field&&tour?racePoses(field,room?project.room.tickRate:0):null;
let last = performance.now(), simulatedAt=last;
function resetPacing(){
  pacing.reset();
  last=simulatedAt=performance.now();
}
document.addEventListener('visibilitychange',resetPacing,{signal});
let lastHudAt = -Infinity;
let lastDatasetStatus = "";
let lastDatasetDistanceBucket = -1;
const HUD_INTERVAL_MS = 200;

function updateStaminaHud(now, state) {
  if (now - lastHudAt < HUD_INTERVAL_MS) return;
  lastHudAt = now;
  const capacity = Math.max(1, Number(racerProfile.stamina?.capacity ?? 100));
  const stamina = Math.max(0, Math.min(capacity, Number(state.stamina ?? 0)));
  const ratio = stamina / capacity;
  const phase = ratio <= 0.3 ? "red" : ratio <= 0.6 ? "yellow" : ratio < 0.92 ? "green" : "gold";
  const phaseColor = phase === "red" ? "#e56b5d" : phase === "yellow" ? "#e6b45c" : phase === "gold" ? "#e2bd55" : "#8fd694";
  staminaBar.dataset.staminaPhase = phase;
  staminaBar.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
  staminaFill.style.transform = `scaleX(${ratio})`;
  staminaFill.style.background = phaseColor;
  staminaMarker.style.left = `${ratio * 100}%`;
  staminaMarker.style.background = phase === "gold" ? "#fff3ae" : phaseColor;
  staminaMarker.style.boxShadow = `0 0 8px ${phaseColor}`;
  staminaOrb.hidden = phase !== "gold";
  staminaOrb.setAttribute("aria-hidden", String(phase !== "gold"));
}

function updateAutomationDataset(state) {
  const distanceBucket = Math.floor(state.distance);
  if (state.status !== lastDatasetStatus) {
    document.body.dataset.raceStatus = state.status;
    lastDatasetStatus = state.status;
  }
  if (distanceBucket !== lastDatasetDistanceBucket) {
    document.body.dataset.raceDistance = String(state.distance);
    lastDatasetDistanceBucket = distanceBucket;
  }
}

// Explicit capture throttling is limited to the multi-client test harness.
const captureDelay=Math.max(0,Math.min(1500,Number(runtimeSearch.get('captureInterval'))||0));
function requestNextFrame() {
  requestAnimationFrame(loop);
}

function advanceSolo(now){
  const elapsed=Math.max(0,now-simulatedAt)/1000;
  simulatedAt=Math.max(simulatedAt,now);
  // The room advances separately at 20 Hz. This clock only drives local play.
  return pacing.advance(elapsed,(step,final)=>{
    if(final)poses?.capture();
    const pre=gameplay.readState(),mark=field?.human.lastChoice;
    if(previousRun!==pre.runId){hitAge=bonusAge=1;previousRun=pre.runId;previousChoice=-1;jumpTime=-1}
    if(mark&&mark.i!==previousChoice){
      previousChoice=mark.i;
      if(mark.outcome==='miss')hitAge=0;
      if(mark.outcome==='clear'&&mark.value===4)bonusAge=0;
    }
    if(queueJump(jumpTime,now/1000,pre.grounded,solo)){gameplay.setInput({jump:true});jumpTime=-1}
    const scale=timing(hitAge,bonusAge,reducedMotion,solo);hitAge+=step;bonusAge+=step;
    if(scale>0){gameplay.tick(step*scale,step);engine.tick(step*scale)}
  });
}

function loop(now) {
  if(signal?.aborted)return;
  const wallDt = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, wallDt);
  last = now;
  if(companion?.paused||(!room&&document.hidden)){resetPacing();requestNextFrame();return;}
  pollControls();
  const alpha=room?1:advanceSolo(now);
  const state = gameplay.readState();
  const nextWorldFocusCell = `${Math.floor(state.x / world.cellSize)}:${Math.floor(state.z / world.cellSize)}`;
  if (nextWorldFocusCell !== worldFocusCell) {
    world.focus({ x: state.x, y: state.y, z: state.z });
    worldFocusCell = nextWorldFocusCell;
  }
  raceHud?.update(state);
  roomHud?.();
  companion?.update(state);
  updateAutomationDataset(state);
  updateStaminaHud(now, state);
  const predicted=room?.prediction();
  const target=predicted ? {...state,...predicted,y:world.sampleElevation(predicted.x,predicted.z)} : state;
  const display=poses?.present(target,alpha,now);
  const pose=display?{...target,...display.get(field.human)}:target;
  rendering.draw(pose, cameraFrame(pose, dt), dt,display);
  try { engine.n.prehistoricRush.dispatchFrame({ now, dt, state, camera: rendering.camera }); }
  catch (error) { console.warn("PrehistoricRush frame hook failed:", error); }
  if (room && document.hidden) setTimeout(requestNextFrame,200);
  else if (room && captureDelay) setTimeout(requestNextFrame,captureDelay);
  else requestNextFrame();
}

const initial = gameplay.readState();
rendering.draw(initial, cameraFrame(initial, 1 / 60), 1 / 60);
// Let the actual streaming pipeline settle behind the starting grid.
if(session)await session.reveal(rendering,field,room);
if(field&&!map&&!tour){
  for(let pass=0;pass<14;pass++){
    const view=rendering.snapshot();
    if(view.activeForestPatches>0 && view.treeFidelityPackageCount>0)break;
    await yieldStartupFrame();
    rendering.draw(initial,cameraFrame(initial,1/60),1/60);
  }
}
raceHud?.update(initial);
roomHud?.();
updateAutomationDataset(initial);
updateStaminaHud(performance.now(), initial);
startup.presentFirstFrame({
  frameId: "prehistoric-rush:first-foundation-frame",
  presentationId: map?"prehistoric-rush:map":"prehistoric-rush:webgl2",
  backend: map?"map":"webgl2",
  receipt: { terrainPatchCount: rendering.snapshot().terrainPatchCount }
});
startup.enter({ inputReady: true });
setLoading(1, "Ready to race");
statusNode.remove();
const startupMs = performance.now() - startupStartedAt;
const getState = () => {
  const presentation = rendering.snapshot();
  const worldState = world.snapshot();
  const coreWorld = worldState.coreWorld ?? {};
  const playerSnapshot = player.snapshot();
  const startupState = startup.getDescriptor();
  const assetState = assetSession.getSnapshot();
  const gpuPresentation = engine.n.prehistoricRush.getComponent("gpuNative");
  const gpuNative = gpuPresentation?.snapshot?.() ?? null;
  return {
    racer: {
      id: racerProfile.id,
      displayName: racerProfile.displayName,
      activeAbility: racerProfile.abilities.active,
      passiveAbility: racerProfile.abilities.passive,
      availability: racerProfile.availability
    },
    game: gameplay.snapshot(),
    player: playerSnapshot,
    world: worldState,
    course: course.snapshot(),
    tick: engine.getLastTickCommit(),
    simulation: engine.n.simulation?.getCommittedFrame?.() ?? null,
    rendering: presentation,
    compute: { selected: computeSelection, providers: computeHost.listProviders(), webgpuAdapterReady: Boolean(webgpuAdapter) },
    performance: { startupMs, startupBudgetMs: 60000, withinStartupBudget: startupMs < 60000 },
    startup: startupState,
    readiness: {
      engineReady: startup.getPreparation("engine"),
      rendererReady: startup.getPreparation("renderer"),
      playableAssetsReady: startup.getPreparation("playable-assets"),
      playerReady: startup.getPreparation("player"),
      foundationVisible: startup.getPreparation("foundation"),
      playable: startupState.playable
    },
    streamingReadiness: {
      foundationReady: true,
      rendererReady: !!map || presentation.terrainPatchCount >= 9,
      terrainPatchCount: presentation.terrainPatchCount,
      vegetationRequired: !map && !diagnosticFoundationOnly,
      vegetationReady: diagnosticFoundationOnly || (tour ? presentation.activeForestPatches>0 : presentation.treeFidelityPackageCount === 12),
      backgroundForestPending: diagnosticFoundationOnly ? 0 : Math.max(0, presentation.forestTargetPatchCount - presentation.activeForestPatches)
    },
    worldUpdate: {
      worldId: worldState.recipe.id,
      worldRevision: worldState.recipe.revision,
      focus: worldState.focus ?? coreWorld.focus ?? null,
      focusCell: worldFocusCell,
      focusUpdateCount: worldState.focusUpdateCount ?? 0,
      terrainPatchIds: presentation.terrainPatchIds,
      activeForestPatchIds: presentation.activeForestPatchIds,
      streamingHoleCount: map?null:Math.max(0, 9 - presentation.terrainPatchCount),
      playerWorldPosition: playerSnapshot
    },
    treeFidelity: { disabled: diagnosticFoundationOnly, packageCount: presentation.treeFidelityPackageCount, counts: presentation.treeFidelityCounts, treeCount: presentation.treeCount },
    lushFoliage: { disabled: diagnosticFoundationOnly, grassCount: presentation.grassCount, activeForestPatches: presentation.activeForestPatches },
    vegetation: { enabled: presentation.vegetationEnabled },
    playerPresentation: presentation.playerPresentation,
    gpuNative,
    camera: { x: rendering.camera.position.x, y: rendering.camera.position.y, z: rendering.camera.position.z },
    assetStartup: {
      mode: diagnosticFoundationOnly ? "foundation-diagnostic" : "progressive-four-group",
      owner: assetState.owner,
      persistentCache: assetState.persistentCache,
      requiredGroupCount: assetState.requiredGroupCount,
      required: assetState.required,
      optional: assetState.optional
    },
    versions: { nexus: NEXUS_REF, nexusValidatedCommit: NEXUS_COMMIT }
  };
};
engine.n.prehistoricRush.bindSnapshotReader(getState);
if(room){
  room.bind(gameplay,engine);
  engine.n.prehistoricRush.bindOptionalPresentation("room",room);
}
const detach = () => {
  globalThis.removeEventListener?.("error", onStartupError);
  globalThis.removeEventListener?.("unhandledrejection", onStartupRejection);
  reducedMotionQuery?.removeEventListener?.("change", syncReducedMotion);
};
globalThis.addEventListener?.("pagehide",detach,{once:true,signal});
signal?.addEventListener("abort",()=>{
  detach();room?.disconnect();rendering.dispose?.();world.dispose();
  if(globalThis.PrehistoricRushEngine===engine)delete globalThis.PrehistoricRushEngine;
},{once:true});
if(session)session.ready=true;
resetPacing();
if(!room&&signal&&!signal.aborted){
  // When presentation stalls, keep input and simulation moving without another
  // draw. Both callbacks charge the same monotonic clock, never the same time twice.
  const interval=1000/project.room.tickRate;
  const pump=setInterval(()=>{
    if(field?.complete)return;
    if(document.hidden||companion?.paused){resetPacing();return}
    const now=performance.now();
    if(now-simulatedAt>=interval)advanceSolo(now);
  },interval);
  signal.addEventListener('abort',()=>clearInterval(pump),{once:true});
}
requestAnimationFrame(loop);

}
