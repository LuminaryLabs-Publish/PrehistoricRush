import {paintedHide} from './surface.js';
import {gait} from './motion.js';
import {shapeAnimal} from './anatomy.js';
import { RUNTIME_URLS } from "../shared/runtime-versions.js";

function parseGltf(loader, buffer) {
  return new Promise((resolve, reject) => loader.parse(buffer, "", resolve, reject));
}

function materialsOf(object) {
  const result = [];
  object.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    result.push(...(Array.isArray(node.material) ? node.material : [node.material]));
  });
  return result;
}

export async function buildAnimal(THREE, modelBuffer, options = {}) {
  if (!(modelBuffer instanceof ArrayBuffer)) throw new TypeError("A racer GLB ArrayBuffer is required.");
  const { GLTFLoader } = await import(options.loaderModuleUrl ?? RUNTIME_URLS.threeGltfLoader);
  const gltf = await parseGltf(new GLTFLoader(), modelBuffer.slice(0));
  const sourceObject = gltf.scene;
  const collection=options.collection;
  const id=collection&&Object.keys(collection.actors).find(k=>sourceObject.getObjectByName(k+'-spine'));
  const species=collection?.actors[id];
  if(species)shapeAnimal(sourceObject,id,species);
  const transform = options.transform ?? null;
  let object = sourceObject;
  if (transform) {
    object = new THREE.Group();
    object.add(sourceObject);
    sourceObject.position.fromArray(transform.position ?? [0, 0, 0]);
    sourceObject.rotation.fromArray(transform.rotation ?? [0, 0, 0]);
    sourceObject.scale.fromArray(transform.scale ?? [1, 1, 1]);
  }
  object.name = options.name ?? object.name ?? "prehistoric-rush-prebuilt-racer";
  sourceObject.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  if(species)for(const material of new Set(materialsOf(object)))paintedHide(material,collection.look);
  const mixer = new THREE.AnimationMixer(sourceObject);
  const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  const idle = actions.get("idle") ?? actions.values().next().value ?? null;
  const run = actions.get("run") ?? idle;
  const ability = actions.get("ability") ?? null;
  idle?.play();
  run?.play();
  if (idle && run && idle !== run) {
    idle.setEffectiveWeight(1);
    run.setEffectiveWeight(0);
  }
  const layer=species&&gait(THREE,sourceObject,id,species,collection.response);
  let blend=0;
  let abilityActive = false;
  function update(state, dt) {
    const moving = Number(state?.speed ?? 0) > 0.8;
    if (idle && run && idle !== run) {
      blend=options.blend!==false?blend+(Number(moving)-blend)*(1-Math.exp(-14*dt)):Number(moving);
      idle.setEffectiveWeight(1-blend);run.setEffectiveWeight(blend);
      run.timeScale = Math.max(0.45, Math.min(2.4, Number(state?.speed ?? 0) / (options.tuned!==false?12.6:11)));
    }
    const nextAbility = state?.abilityStatus === "active";
    if (ability && nextAbility && !abilityActive) {
      ability.reset().setLoop(THREE.LoopOnce, 1).play();
      ability.clampWhenFinished = true;
    }
    if(!nextAbility&&abilityActive)ability?.fadeOut(.15);
    if(nextAbility&&!abilityActive)ability?.fadeIn(.07);
    abilityActive = nextAbility;
    layer?.advance(state??{},Math.max(0,Math.min(.3,dt||0)),run!==idle?run:null);
    mixer.update(Math.max(0, Number(dt) || 0));
    layer?.after(state??{},blend);
  }
  function dispose() {
    mixer.stopAllAction();
    object.traverse((node) => {
      node.geometry?.dispose?.();
      const surfaces = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const surface of surfaces) surface.dispose?.();
    });
  }
  return Object.freeze({ object, motion:layer?.state, animations: Object.freeze([...actions.keys()]), update, dispose, materialCount: materialsOf(object).length });
}
