import { build, version } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NEXUS_COMMIT, KITS_COMMIT, PROVIDERS_COMMIT, THREE_VERSION, NEXUS_REF, ENGINE_ENTRIES } from "../src/shared/runtime-versions.js";

const root = fileURLToPath(new URL("../",import.meta.url));
const engine = path.resolve(process.env.MONARCH_DIR ?? path.join(root,"../NexusEngine"));
const kits = path.resolve(process.env.CREATURE_KITS_DIR ?? path.join(root,"../LegacyKits"));
const providers = path.resolve(process.env.PROVIDERS_DIR ?? path.join(root,"../Providers"));
const three = path.resolve(root,"node_modules/three");
const readJson = name => JSON.parse(readFileSync(name,"utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
for (const [dir, expected] of [[engine,NEXUS_COMMIT],[kits,KITS_COMMIT],[providers,PROVIDERS_COMMIT]]) {
  const git = (...args) => execFileSync("git",["-C",dir,...args],{encoding:"utf8"}).trim();
  if (git("rev-parse","HEAD") !== expected || git("status","--porcelain")) throw Error("Expected clean checkout at "+expected+" in "+dir);
}
if (readJson(path.join(three,"package.json")).version !== THREE_VERSION || version !== "0.25.12") throw Error("Use Three.js "+THREE_VERSION+" and esbuild 0.25.12");
const pkg = readJson(path.join(engine,"package.json"));
const outdir = path.resolve(root,"vendor/monarch-"+NEXUS_COMMIT.slice(0,12));
const entries = Object.fromEntries(Object.entries(ENGINE_ENTRIES).map(([key,source])=>[key,path.join(engine,"src",source)]));
Object.assign(entries,{
  webgpuProviders:path.join(providers,"adapters/gpu/webgpu/index.js"),
  creatureKit:path.join(kits,"kits/procedural-creatures/procedural-creature-body-kit/legacy.js"),
  three:path.join(three,"build/three.module.js"),
  threeGltfLoader:path.join(three,"examples/jsm/loaders/GLTFLoader.js")
});
// Preserve shared module identity across all dynamic imports and resolve the same graph in module workers.
const result = await build({
  absWorkingDir: root, entryPoints:entries, bundle:true, platform:"browser", format:"esm",
  target:"es2022", external:["node:*"], splitting:true, keepNames:true, minifyWhitespace:true,
  chunkNames:"shared/[hash]", outdir, write:false, metafile:true, legalComments:"inline",
  plugins:[{name:"pinned-imports",setup(b){
    b.onResolve({filter:/^nexusengine(\/|$)/},({path:specifier})=>{
      const key = specifier.replace(/^nexusengine/,".");
      const source = pkg.exports[key];
      if (typeof source !== "string") throw Error("Unknown Monarch public entry: "+specifier);
      return {path:path.resolve(engine,source)};
    });
    b.onResolve({filter:/^three$/},()=>({path:entries.three}));
  }}]
});
const outputs = {};
for(const file of result.outputFiles){
  mkdirSync(path.dirname(file.path),{recursive:true});
  writeFileSync(file.path,file.contents);
  outputs[path.relative(outdir,file.path).split(path.sep).join("/")]=hash(file.contents);
}
copyFileSync(path.join(engine,"LICENSE"),path.join(outdir,"NexusEngine-LICENSE.txt"));
copyFileSync(path.join(three,"LICENSE"),path.join(outdir,"Three-LICENSE.txt"));
const receipt = {branch:NEXUS_REF, engine:NEXUS_COMMIT, packageVersion:pkg.version, kits:KITS_COMMIT, providers:PROVIDERS_COMMIT,
  three:THREE_VERSION, esbuild:version, sourceModules:Object.keys(result.metafile.inputs).length,
  physicsProvider:pkg.exports["./domains/physics/provider-contract"], entries:ENGINE_ENTRIES, outputs};
writeFileSync(path.join(outdir,"build.json"),JSON.stringify(receipt,null,2)+"\n");
console.log("Monarch",NEXUS_COMMIT,receipt.sourceModules,"modules,",result.outputFiles.length,"artifacts");
