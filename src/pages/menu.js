import {project,pageFor} from '../shared/project.js';
import {fetchRacerModelAsset} from '../services/racer-model-service.js';
import {createThreePrebuiltRacerModel} from '../render/three-prebuilt-racer-model.js';
import {makeScreen} from '../passkit/screen.js';
import {accepted} from '../passkit/selection.js';
import {paddock} from "./paddock.js";
import {load as progress} from "../shared/championship.js";
import { loadPlayerCharacterProfile } from "../shared/player-character-store.js";
import { RUNTIME_URLS } from "../shared/runtime-versions.js";
import { applyCreaturePoseDamped, createCreatureMesh, disposeCreatureMesh } from "../render/three-procedural-creature.js";
import { MENU_TRACK_SPEC, createPrehistoricMenuEnvironment, getMenuTrackLaneLength, sampleMenuTrackLane } from "../render/prehistoric-menu-environment.js";
import { listRacerProfiles } from "../racers/racer-catalog.js";
import { createRacerCharacterProfile, getRacerRosterDetails } from "../racers/racer-roster.js";
import { loadSelectedRacerId, saveSelectedRacerId } from "../racers/racer-selection-store.js";
import { PREHISTORIC_WORLD_RECIPES, getPrehistoricRushWorldRecipe, resolvePrehistoricRushWorldId } from "../domains/prehistoric-rush/world-recipes.js";

const root = document.querySelector("#app") ?? document.body;
const RACERS = Object.freeze(listRacerProfiles({ playableOnly: true }));
const PLATFORM_TOP_Y = 0.075;
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, Number(value) || 0));
let selectedWorldId = resolvePrehistoricRushWorldId(globalThis.location);
let selectedRacerId = loadSelectedRacerId(globalThis.location);
let previewRuntime = null;
let disposeShowcase = () => {};

Object.assign(document.body.style, { margin: "0", minHeight: "100vh", overflow: "hidden", background: "#07100b", color: "#fff5d5", fontFamily: "Inter,ui-sans-serif,system-ui,sans-serif" });

root.innerHTML = `
<style>
*{box-sizing:border-box}button,a{font:inherit}.menu-shell{position:fixed;inset:0;isolation:isolate;overflow:hidden;background:#07100b}.scene{position:absolute;inset:0;z-index:0}.scene canvas{display:block;width:100%;height:100%}.shade{position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(180deg,#0207048a 0%,transparent 25%,transparent 62%,#020704bd 100%),linear-gradient(90deg,#0207048c 0%,transparent 27%,transparent 72%,#0207046b 100%)}.topbar{position:absolute;z-index:3;left:clamp(18px,3vw,48px);right:clamp(18px,3vw,48px);top:clamp(18px,3vw,42px);display:flex;align-items:flex-start;justify-content:space-between;gap:16px;pointer-events:none}.brand{margin:0;color:#fff1ca;font-size:clamp(34px,5vw,76px);font-weight:1000;letter-spacing:-.07em;line-height:.79;text-transform:uppercase;text-shadow:0 6px 24px #000d}.brand span{display:block;color:#e96c2c;text-shadow:0 5px 0 #723114,0 9px 26px #000d}.scene-status{padding:9px 12px;border:1px solid #f1dfac42;border-radius:999px;background:#07100bd1;color:#e7dfc5;font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;backdrop-filter:blur(12px)}.panel{border:1px solid #f4dfaa38;background:#07100bd9;box-shadow:0 18px 45px #0009;backdrop-filter:blur(14px)}.roster-panel{position:absolute;z-index:4;right:clamp(14px,2.5vw,38px);top:clamp(82px,15vh,132px);width:min(376px,41vw);padding:11px;border-radius:18px}.roster-heading{display:flex;justify-content:space-between;align-items:center;margin:0 2px 8px;color:#f4e7c4;font-size:10px;font-weight:950;letter-spacing:.12em;text-transform:uppercase}.roster-heading span:last-child{color:#83c56b}.roster-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.racer-button{position:relative;min-height:42px;padding:7px 7px 7px 11px;border:1px solid #ffffff1c;border-radius:10px;background:#ffffff09;color:#c8d3c3;cursor:pointer;text-align:left;overflow:hidden}.racer-button::before{content:"";position:absolute;inset:0 auto 0 0;width:4px;background:var(--accent)}.racer-button strong,.racer-button span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.racer-button strong{font-size:10px;text-transform:uppercase}.racer-button span{margin-top:2px;color:#8da18b;font-size:8px;font-weight:800;letter-spacing:.05em}.racer-button[aria-pressed="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 22%,#101810);color:#fff7dd;box-shadow:0 0 22px color-mix(in srgb,var(--accent) 25%,transparent)}.controls{position:absolute;z-index:4;left:clamp(14px,2.5vw,38px);right:clamp(14px,2.5vw,38px);bottom:clamp(14px,2.5vw,32px);display:grid;grid-template-columns:minmax(280px,1.15fr) minmax(270px,.9fr) minmax(190px,300px);align-items:end;gap:clamp(10px,1.6vw,22px)}.character-panel{min-height:98px;padding:12px;display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:11px;align-items:center;border-radius:18px}.racer-mark{width:52px;height:52px;display:grid;place-items:center;border:2px solid var(--accent);border-radius:15px;background:color-mix(in srgb,var(--accent) 22%,#101810);box-shadow:inset 0 0 20px #0005;color:#fff8dd;font-size:20px;font-weight:1000}.character-copy{min-width:0}.character-copy strong,.character-copy span,.character-copy small{display:block}.character-copy strong{font-size:15px;text-transform:uppercase}.character-copy span{margin-top:2px;color:var(--accent);font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.08em}.character-copy small{margin-top:5px;color:#b7c1b2;font-size:9px;line-height:1.35}.customize{align-self:stretch;display:grid;place-items:center;padding:0 10px;border-radius:11px;background:#ffffff0b;color:#f3e7c5;text-decoration:none;font-size:10px;font-weight:900;text-align:center;text-transform:uppercase}.customize[data-hidden="true"]{display:none}.world-panel{min-height:78px;padding:11px 14px;border-radius:18px;text-align:center}.world-name{margin:0 0 7px;color:#fff0c7;font-size:14px;font-weight:950;letter-spacing:.08em;text-transform:uppercase}.world-buttons{display:flex;justify-content:center;flex-wrap:wrap;gap:4px}.world-button{flex:0 0 auto;border:1px solid #ffffff1e;border-radius:999px;padding:7px 10px;background:#ffffff0a;color:#b9c8b4;cursor:pointer;font-size:10px;font-weight:850}.world-button[aria-pressed="true"]{border-color:#dbbd70;background:#a57f2d35;color:#fff1c9}.start-race{min-height:82px;display:grid;place-items:center;padding:0 20px;border:2px solid #d4bd77;border-radius:20px;background:linear-gradient(180deg,#65b53f,#277b29);box-shadow:inset 0 0 0 4px #153e1c,0 18px 45px #0009;color:white;text-decoration:none;text-align:center;font-size:clamp(18px,2vw,28px);font-weight:1000;letter-spacing:.03em;text-transform:uppercase;text-shadow:0 3px 0 #17441c}.hint{position:absolute;z-index:3;left:clamp(18px,3vw,48px);top:clamp(124px,20vh,178px);max-width:250px;color:#d8d7c4b8;font-size:10px;font-weight:800;line-height:1.5;letter-spacing:.05em;text-transform:uppercase}.error{position:absolute;z-index:6;left:50%;top:50%;display:none;max-width:min(520px,calc(100vw - 32px));transform:translate(-50%,-50%);padding:14px 17px;border:1px solid #e9987970;border-radius:14px;background:#24120feb;color:#ffe0d0;font-size:13px;box-shadow:0 20px 60px #000b}.error[data-visible="true"]{display:block}@media(max-width:900px){.roster-panel{top:88px;width:min(330px,48vw)}.roster-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.controls{grid-template-columns:minmax(230px,1fr) minmax(170px,.72fr)}.world-panel{grid-column:1/-1;grid-row:1}.character-panel{grid-column:1;grid-row:2}.start-race{grid-column:2;grid-row:2}.hint{display:none}}@media(max-width:620px){.brand{font-size:34px}.scene-status{font-size:8px}.roster-panel{left:10px;right:10px;top:86px;width:auto;padding:8px}.roster-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.racer-button{min-height:34px;padding:5px 4px 5px 7px}.racer-button strong{font-size:8px}.racer-button span{display:none}.controls{left:10px;right:10px;bottom:10px;grid-template-columns:1fr 138px;gap:7px}.world-panel{min-height:54px;padding:7px}.world-name{font-size:10px;margin-bottom:3px}.world-button{font-size:8px;padding:4px 6px}.character-panel{min-height:69px;padding:7px;grid-template-columns:44px minmax(0,1fr)}.racer-mark{width:44px;height:44px}.character-copy strong{font-size:10px}.character-copy small,.customize{display:none}.start-race{min-height:65px;font-size:16px;padding:0 8px}}
@media(max-height:630px) and (min-width:621px){
  .roster-panel{top:67px;width:min(55vw,440px);padding:8px;max-height:calc(100vh - 244px);overflow-y:auto}
  .roster-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
  .racer-button{min-height:30px;padding:5px 4px 5px 8px}
  .racer-button strong{font-size:9px}
  .racer-button span{display:none}
  .roster-heading{margin-bottom:5px}
  .controls{bottom:10px;gap:7px}
  .character-panel{min-height:72px;padding:7px;grid-template-columns:52px minmax(0,1fr) auto}
  .racer-mark{width:48px;height:48px}
  .world-panel{min-height:57px;padding:7px}
  .start-race{min-height:72px}
}
@media(min-width:901px) and (max-height:630px){.roster-panel{max-height:calc(100vh - 194px);width:37vw}}
@media(max-width:620px){.roster-panel{max-height:max(76px,calc(100vh - 265px));overflow-y:auto}}
.world-panel{min-width:0}
@media(min-width:621px){
  .world-button{font-size:9px;padding:5px 7px}
  .racer-button strong{white-space:normal;overflow-wrap:anywhere;text-transform:none;font-size:10px}
}
.race-choices{display:flex;flex-direction:column;gap:5px}.race-choices .start-race{min-height:46px;font-size:clamp(13px,1.2vw,19px);border-radius:13px}
#race-online{display:grid;place-items:center;min-height:34px;background:#f9c74b;color:#102824;letter-spacing:.05em;text-transform:uppercase;text-decoration:none;font:950 12px system-ui;border-radius:11px;box-shadow:0 3px 0 #876420}
#race-online:hover,#race-online:focus-visible{background:#ffe6a4}#race-online[hidden]{display:none}
@media(max-width:900px){.race-choices{grid-column:2;grid-row:2}.race-choices .start-race{font-size:12px;padding:0 5px;min-height:39px}#race-online{font-size:10px;min-height:30px}}
</style>
<main class="menu-shell" aria-label="Prehistoric Rush character selection">
  <div id="menu-scene" class="scene" aria-label="Twelve prehistoric racers running on an oval circuit"></div><div class="shade"></div>
  <header class="topbar"><h1 class="brand">Prehistoric<span>Rush</span></h1><div id="scene-status" class="scene-status">Building 12-racer circuit</div></header>
  <p class="hint">Select any live racer. Arrow keys cycle the roster. Enter starts. In-race: A/D steer, W boosts, Space jumps, E activates the signature move.</p>
  <section class="panel roster-panel" aria-label="Select racer"><div class="roster-heading"><span>Live roster</span><span>12 racers</span></div><div id="racer-selector" class="roster-grid"></div></section>
  <footer class="controls">
    <section id="character-panel" class="panel character-panel" aria-label="Selected racer"><div id="racer-mark" class="racer-mark">V</div><div class="character-copy"><strong id="racer-name">Velociraptor</strong><span id="racer-class">Speed / Traversal</span><small id="racer-mechanics">E: Vine Swing · Passive: Agile Landing</small></div><a id="customize" class="customize" href="${pageFor(project.menu.customize)}">Customize<br>Raptor</a></section>
    <section class="panel world-panel" aria-label="Select race world"><p id="world-name" class="world-name">Jurassic Circuit</p><div id="world-selector" class="world-buttons"></div></section>
    <div class="race-choices"><a id="start-run" class="start-race" href="${pageFor(project.menu.start)}">Race as Velociraptor</a>
      <a id="race-online" href="${pageFor(project.menu.start)}?online=1">Join multiplayer</a></div>
  </footer><div id="menu-error" class="error" role="status"></div>
</main>`;

const preview = document.querySelector("#menu-scene");
const sceneStatus = document.querySelector("#scene-status");
const worldName = document.querySelector("#world-name");
const worldSelector = document.querySelector("#world-selector");
const racerSelector = document.querySelector("#racer-selector");
const startRun = document.querySelector("#start-run");
const characterPanel = document.querySelector("#character-panel");
const racerMark = document.querySelector("#racer-mark");
const racerName = document.querySelector("#racer-name");
const racerClass = document.querySelector("#racer-class");
const racerMechanics = document.querySelector("#racer-mechanics");
const customize = document.querySelector("#customize");
const menuError = document.querySelector("#menu-error");

function disposeObject3D(group) { const geometries = new Set(); const materials = new Set(); group.traverse((object) => { if (object.geometry) geometries.add(object.geometry); if (Array.isArray(object.material)) object.material.forEach((material) => materials.add(material)); else if (object.material) materials.add(object.material); }); geometries.forEach((geometry) => geometry.dispose?.()); materials.forEach((material) => material.dispose?.()); group.clear(); }

function applyRecipePresentation(THREE, scene, renderer, recipe) { const atmosphere = recipe.presentation.atmosphere; scene.background = new THREE.Color(atmosphere.fogColor).offsetHSL(0.02, 0.08, 0.08); const gradeMenu=new URLSearchParams(location.search).get('passes')!=='off'&&accepted.length>0;
 if(gradeMenu){
   const tint=({'volcanic-highlands':0xc6674a,'desert-plains':0xf6ab62,'swamp-basin':0x487990,'coastal-jungle':0x27bfc2,'jurassic-valley':0x528b74})[recipe.id];
   scene.background.setHex(tint);scene.fog=new THREE.Fog(tint,60,159);
 }else scene.fog = new THREE.FogExp2(atmosphere.fogColor, Math.max(0.006, atmosphere.fogDensity * 1.7)); renderer.toneMappingExposure = clamp(atmosphere.exposure, 0.98, 1.22); }
function selectedProfile() { return RACERS.find((profile) => profile.id === selectedRacerId) ?? RACERS[0]; }
function updateStartLink() { const recipe = getPrehistoricRushWorldRecipe(selectedWorldId); const profile = selectedProfile(); startRun.href = `${pageFor(project.menu.start)}?world=${encodeURIComponent(recipe.id)}&racer=${encodeURIComponent(profile.id)}&view=${progress().settings.tour?"tour":"full"}`; startRun.textContent = `Race as ${profile.displayName}`; const online=document.querySelector("#race-online");online.hidden=false;online.href=pageFor(project.menu.online)+startRun.search+"&"+project.room.mode+"=1"; }

function renderWorldSelection() {
  worldSelector.replaceChildren();
  for (const recipe of PREHISTORIC_WORLD_RECIPES) { const button = document.createElement("button"); button.type = "button"; button.className = "world-button"; button.setAttribute("aria-pressed", String(recipe.id === selectedWorldId)); button.textContent = recipe.name; button.addEventListener("click", () => { selectedWorldId = recipe.id; const url = new URL(globalThis.location.href); url.searchParams.set("world", selectedWorldId); globalThis.history?.replaceState?.({}, "", url); renderWorldSelection(); previewRuntime?.setWorld(recipe); }); worldSelector.append(button); }
  const recipe = getPrehistoricRushWorldRecipe(selectedWorldId); worldName.textContent = `${recipe.name} Circuit`; updateStartLink();
}

function setSelectedRacer(id, { updateUrl = true } = {}) {
  selectedRacerId = saveSelectedRacerId(id); const profile = selectedProfile(); const details = getRacerRosterDetails(profile.id); characterPanel.style.setProperty("--accent", details.accent); racerMark.style.setProperty("--accent", details.accent); racerMark.textContent = profile.displayName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(); racerName.textContent = profile.displayName; racerClass.textContent = details.className; racerMechanics.textContent = `E: ${details.activeName} · Passive: ${details.passiveName}`; customize.dataset.hidden = String(profile.id !== "velociraptor"); for (const button of racerSelector.querySelectorAll("[data-racer-id]")) button.setAttribute("aria-pressed", String(button.dataset.racerId === profile.id));
  if (updateUrl) { const url = new URL(globalThis.location.href); url.searchParams.set("racer", profile.id); globalThis.history?.replaceState?.({}, "", url); }
  document.body.dataset.selectedRacer = profile.id; previewRuntime?.selectRacer(profile.id); updateStartLink();
}

function renderRacerSelection() { racerSelector.replaceChildren(); for (const profile of RACERS) { const details = getRacerRosterDetails(profile.id); const button = document.createElement("button"); button.type = "button"; button.className = "racer-button"; button.dataset.racerId = profile.id; button.style.setProperty("--accent", details.accent); button.innerHTML = `<strong>${profile.displayName}</strong><span>${details.className}</span>`; button.addEventListener("click", () => setSelectedRacer(profile.id)); racerSelector.append(button); } document.body.dataset.menuRosterCount = String(RACERS.length); setSelectedRacer(selectedRacerId, { updateUrl: false }); }

async function startShowcase() {
  const motionDomainUrl = RUNTIME_URLS.nexusMotionDomain;
  const [NexusEngine, ActorModule, SimulationModule, MotionModule, CreatureModule, THREE] = await Promise.all([import(RUNTIME_URLS.nexus), import(RUNTIME_URLS.nexusActor), import(RUNTIME_URLS.nexusSimulationRuntime), import(motionDomainUrl), import(RUNTIME_URLS.creatureKit), import(RUNTIME_URLS.three)]);
  const customization = loadPlayerCharacterProfile(); const characterProfiles = RACERS.map((profile) => createRacerCharacterProfile(profile, customization));
  const engine = NexusEngine.createEngine({ kits: [ActorModule.createActorRegistryKit(), ActorModule.createCreatureKit(), ActorModule.createCharacterKit(), SimulationModule.createSimulationKit({ resolution: true }), ...MotionModule.createMotionDomain(), CreatureModule.createProceduralCreatureBodyKit({ seed: "prehistoric-rush:live-roster", creatures: characterProfiles.map((profile) => profile.creature), requires: [] })] });
  const creatureApi = engine.n.proceduralCreatureBody; if (!creatureApi?.get || !creatureApi?.createPose) throw new Error("Procedural roster service did not install.");
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(44, 1, 0.08, 220); camera.position.set(44, 36, 48); camera.lookAt(0, 0, 0); const light=progress().settings.tour; const renderer = new THREE.WebGLRenderer({ antialias: !light, powerPreference: "high-performance" }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light?Math.min(1,960/innerWidth):1.75)); renderer.shadowMap.enabled = !light; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; preview.replaceChildren(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xfff0c7, 0x152515, 1.8)); const sun = new THREE.DirectionalLight(0xffcc7b, 3.1); sun.position.set(22, 38, 20); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = sun.shadow.camera.bottom = -48; sun.shadow.camera.right = sun.shadow.camera.top = 48; scene.add(sun); const rim = new THREE.DirectionalLight(0x94c7ff, 0.7); rim.position.set(-24, 17, -22); scene.add(rim);
  const menuFlags=new Float32Array(126);
  if(new URLSearchParams(location.search).get('passes')!=='off')for(const id of [3,13,14,15,21,23,26])if(accepted.includes(id))menuFlags[id]=1;
  const grade=menuFlags.some(Boolean)?makeScreen(THREE,renderer):null;
  let worldGroup = createPrehistoricMenuEnvironment(THREE, getPrehistoricRushWorldRecipe(selectedWorldId)); scene.add(worldGroup); applyRecipePresentation(THREE, scene, renderer, getPrehistoricRushWorldRecipe(selectedWorldId));
  const highlight = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd66e, transparent: true, opacity: 0.9 })); highlight.rotation.x = Math.PI / 2; highlight.position.y = 0.14; scene.add(highlight);
  const runners = await Promise.all(RACERS.map(async (profile, index) => { const characterProfile = characterProfiles[index]; const descriptor = creatureApi.get(characterProfile.creature.id); if (!descriptor) throw new Error(`Roster body is unavailable: ${profile.id}.`); let model;
    try {
      const {record,modelBuffer}=await fetchRacerModelAsset(profile.id);
      model=await createThreePrebuiltRacerModel(THREE,modelBuffer,{transform:record.runtimeTransform});
    } catch(error) { console.warn('Using fallback on the menu circuit',profile.id,error); }
    const mesh = model?.object ?? createCreatureMesh(THREE, descriptor);
    mesh.userData.production=!!model; mesh.name = `menu-racer:${profile.id}`; mesh.userData.racerId = profile.id; mesh.traverse((object) => { object.userData.racerId = profile.id; }); scene.add(mesh); const lane = index % MENU_TRACK_SPEC.lanes; const laneLength = getMenuTrackLaneLength(lane); return { profile, descriptor, mesh, model, lane, distance: laneLength * (index / RACERS.length), speed: 5.5 + ({ low: 0, normal: 0.8, high: 1.65 }[profile.ratings.speed] ?? 0.8), baseScale: 0.7 / Math.max(0.72, Number(getRacerRosterDetails(profile.id).proportions.bodyScale ?? 1)) }; }));

  function selectRacer(id) { for (const runner of runners) { const selected = runner.profile.id === id; const scale = runner.baseScale * (selected ? 1.57 : 1.02); runner.mesh.scale.setScalar(scale); runner.mesh.traverse((object) => { if (object.material?.emissive) { object.material.emissive.set(selected ? getRacerRosterDetails(id).accent : 0x000000); object.material.emissiveIntensity = selected ? 0.16 : 0; } }); if (selected) { highlight.material.color.set(getRacerRosterDetails(id).accent); highlight.userData.target = runner; } } }
  selectRacer(selectedRacerId);
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2(); const onPointer = (event) => { const bounds = renderer.domElement.getBoundingClientRect(); pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1; pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(runners.map((runner) => runner.mesh), true)[0]; const racerId = hit?.object?.userData?.racerId; if (racerId) setSelectedRacer(racerId); }; renderer.domElement.addEventListener("pointerdown", onPointer);
  const resize = () => { const width = Math.max(1, preview.clientWidth); const height = Math.max(1, preview.clientHeight); renderer.setSize(width, height, false); camera.aspect = width / height; camera.fov = width < 700 ? 60 : 44; camera.position.set(width < 700 ? 48 : 44, width < 700 ? 43 : 36, width < 700 ? 55 : 48); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); }; const observer = new ResizeObserver(resize); observer.observe(preview); resize();
  let running = true; let last = performance.now();
  function frame(now) { if (!running) return;
    if(document.querySelector(".tour-sheet[open]")||document.hidden){setTimeout(()=>requestAnimationFrame(frame),200);return;} const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; for (let index = 0; index < runners.length; index += 1) { const runner = runners[index]; runner.distance += runner.speed * dt; const trackPoint = sampleMenuTrackLane(runner.lane, runner.distance); runner.mesh.position.set(trackPoint.x, PLATFORM_TOP_Y, trackPoint.z); runner.mesh.rotation.y = Math.atan2(trackPoint.tangentX, trackPoint.tangentZ); if(runner.model){runner.model.update({speed:runner.speed*2},dt);continue} const pose = creatureApi.createPose(runner.descriptor.id, { speed: runner.speed * 2.5, time: now / 1000 + index * 0.17, turn: trackPoint.curvature * 1.25, jump: 0, resistance: 0 }); applyCreaturePoseDamped(runner.mesh, pose, dt, runner.profile.presentation.poseSharpness); } const target = highlight.userData.target; if (target) { highlight.position.x = target.mesh.position.x; highlight.position.z = target.mesh.position.z; highlight.scale.setScalar(0.88 + Math.sin(now / 220) * 0.08); } if(grade)grade.paint(scene,camera,{x:0,y:0,z:0,time:now*.001,speed01:0,pulse:0},menuFlags);else renderer.render(scene,camera); sceneStatus.textContent = `${RACERS.length} racers live`; document.body.dataset.menuStatus = "ready"; document.body.dataset.menuTrack = "stadium-oval"; if(light)setTimeout(()=>requestAnimationFrame(frame),42);else requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  previewRuntime = { setWorld(recipe) { scene.remove(worldGroup); disposeObject3D(worldGroup); worldGroup = createPrehistoricMenuEnvironment(THREE, recipe); scene.add(worldGroup); applyRecipePresentation(THREE, scene, renderer, recipe); }, selectRacer };
  disposeShowcase = () => { running = false; observer.disconnect(); renderer.domElement.removeEventListener("pointerdown", onPointer); for (const runner of runners) runner.model?runner.model.dispose():disposeCreatureMesh(runner.mesh); scene.remove(worldGroup); disposeObject3D(worldGroup); highlight.geometry.dispose(); highlight.material.dispose(); grade?.dispose();renderer.dispose(); previewRuntime = null; };
}

renderRacerSelection(); renderWorldSelection(); paddock(selectedProfile,updateStartLink);
addEventListener("keydown", (event) => { if (document.querySelector("dialog[open]")||!["ArrowLeft", "ArrowRight", "Enter"].includes(event.code)) return; if (event.code === "Enter") { if(document.activeElement?.matches("button,a,input,select")||document.querySelector("dialog[open]"))return; globalThis.location.href = startRun.href; return; } event.preventDefault(); const index = RACERS.findIndex((profile) => profile.id === selectedRacerId); const direction = event.code === "ArrowRight" ? 1 : -1; setSelectedRacer(RACERS[(index + direction + RACERS.length) % RACERS.length].id); });
startShowcase().catch((error) => { console.error(error); sceneStatus.textContent = "Circuit load failed"; document.body.dataset.menuStatus = "error"; document.body.dataset.menuError = String(error?.message ?? error); preview.replaceChildren(); menuError.textContent = `The live twelve-racer circuit could not start: ${error?.message ?? error}`; menuError.dataset.visible = "true"; });
addEventListener("pagehide",event=>{if(!event.persisted)disposeShowcase();});
addEventListener("pageshow",event=>{if(event.persisted)updateStartLink();});
