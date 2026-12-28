import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { NEXUS_SOURCE_BASE, NEXUS_COMMIT, NEXUS_REF, THREE_VERSION, KITS_COMMIT,
  PROVIDERS_COMMIT, RUNTIME_URLS, VALIDATED_RUNTIME_URLS, ENGINE_ENTRIES } from "../src/shared/runtime-versions.js";
import { PREHISTORIC_WORLD_RECIPES } from "../src/domains/prehistoric-rush/world-recipes.js";
import { createPrehistoricRushCourseImplementation } from "../src/domains/prehistoric-rush/course-implementation.js";

const manifest = JSON.parse(readFileSync(new URL("build.json", NEXUS_SOURCE_BASE), "utf8"));
assert.equal(NEXUS_COMMIT, "7f5f0125d267c2b42e067b9f914b9d0c8bec60b3");
assert.equal(NEXUS_REF, "0.0.8");
for (const [key, expected] of Object.entries({engine:NEXUS_COMMIT, branch:NEXUS_REF,
    three:THREE_VERSION, kits:KITS_COMMIT, providers:PROVIDERS_COMMIT, entries:ENGINE_ENTRIES})) {
  assert.deepEqual(manifest[key], expected, key);
}
for (const [name, digest] of Object.entries(manifest.outputs)) {
  const data = readFileSync(new URL(name, NEXUS_SOURCE_BASE));
  assert.equal(createHash("sha256").update(data).digest("hex"), digest, name);
}
for (const entry of [...Object.keys(ENGINE_ENTRIES), "creatureKit", "three", "threeGltfLoader"]) {
  assert.equal(RUNTIME_URLS[entry], new URL(entry+".js", NEXUS_SOURCE_BASE).href);
  assert.ok(manifest.outputs[entry+".js"]);
}
console.log("Verified", Object.keys(manifest.outputs).length, "bundled files at", NEXUS_COMMIT);
for (const [url, exports] of [
  [RUNTIME_URLS.nexusCameraFraming, ["createCameraFramingKit"]],
  [RUNTIME_URLS.nexusRenderBatch, ["createRenderBatchKit"]],
  [VALIDATED_RUNTIME_URLS.webgpuProviders, ["createWebGPUHostProvider", "createWebGPUComputeProvider", "createWebGPUFrameExecutor"]]
]) {
  const module = await import(url);
  for (const key of exports) assert.equal(typeof module[key], "function", key);
  console.log("Verified exports only", exports.join(", "));
}
// Exercise route geometry in isolation. Browser checks cover the installed game.
assert.equal(PREHISTORIC_WORLD_RECIPES.length, 5);
for (const recipe of PREHISTORIC_WORLD_RECIPES) {
  const course = createPrehistoricRushCourseImplementation({engine:{n:{world:{},spatial:{}}}, config:{seed:recipe.seed}});
  const {x,z,yaw} = course.startingGrid;
  assert.ok(Number.isFinite(x) && Number.isFinite(yaw));
  assert.equal(z, 0);
  for (const metres of [0, 1, 2, 3]) {
    const near = course.nearest(x + Math.sin(yaw)*metres, z + Math.cos(yaw)*metres);
    assert.equal(course.classify(near.distance, near.width), "path", recipe.id);
  }
  console.log(recipe.id, "starts on path", {x,z,yaw});
}
