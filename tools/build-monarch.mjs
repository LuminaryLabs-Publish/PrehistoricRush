import { build, version } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NEXUS_COMMIT, KITS_COMMIT, PROVIDERS_COMMIT, THREE_VERSION, NEXUS_REF, ENGINE_ENTRIES } from "../src/shared/runtime-versions.js";

const root = fileURLToPath(new URL("../",import.meta.url));
const engine = path.resolve(process.env.MONARCH_DIR ?? path.join(root,"../NexusEngine"));
const three = path.resolve(root,"node_modules/three");
const readJson = name => JSON.parse(readFileSync(name,"utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
for (const [dir, expected] of [[engine,NEXUS_COMMIT]]) {
  const git = (...args) => execFileSync("git",["-C",dir,...args],{encoding:"utf8"}).trim();
  if (git("rev-parse","HEAD") !== expected || git("status","--porcelain")) throw Error("Expected clean checkout at "+expected+" in "+dir);
}
if (readJson(path.join(three,"package.json")).version !== THREE_VERSION || version !== "0.25.12") throw Error("Use Three.js "+THREE_VERSION+" and esbuild 0.25.12");
const pkg = readJson(path.join(engine,"package.json"));
const outdir = path.resolve(root,"vendor/monarch-"+NEXUS_COMMIT.slice(0,12));
const entries = Object.fromEntries(Object.entries(ENGINE_ENTRIES).map(([key,source])=>[key,path.join(engine,"src",source)]));
Object.assign(entries,{
  webgpuProviders:path.join(root,"tools/adapters/webgpuProviders.js"),
  creatureKit:path.join(root,"tools/adapters/creatureKit.js"),
  three:path.join(three,"build/three.module.js"),
  threeGltfLoader:path.join(three,"examples/jsm/loaders/GLTFLoader.js")
});
// Preserve shared module identity across all dynamic imports and resolve the same graph in module workers.
const result = await build({
  absWorkingDir: root, entryPoints:entries, bundle:true, platform:"browser", format:"esm",
  target:"es2022", external:["node:*"], splitting:true, keepNames:true, minifyWhitespace:true,
  chunkNames:"shared/[hash]", outdir, write:false, metafile:true, legalComments:"inline",
  plugins:[{name:"pinned-imports",setup(b){
    b.onResolve({filter:/^engine-source\//},({path:p})=>({path:path.join(engine,"src",p.slice(14))}));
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
const receipt = {adapterSource:"51f7c0e", branch:NEXUS_REF, engine:NEXUS_COMMIT, packageVersion:pkg.version, kits:KITS_COMMIT, providers:PROVIDERS_COMMIT,
  three:THREE_VERSION, esbuild:version, sourceModules:Object.keys(result.metafile.inputs).length,
  physicsProvider:pkg.exports["./domains/physics/provider-contract"], entries:ENGINE_ENTRIES, outputs};
writeFileSync(path.join(outdir,"build.json"),JSON.stringify(receipt,null,2)+"\n");
console.log("Monarch",NEXUS_COMMIT,receipt.sourceModules,"modules,",result.outputFiles.length,"artifacts");

// Room contracts must share the runtime's source revision, even on the static host.
const network = "src/core-domains/network/";
const repository = "https://github.com/LuminaryLabs-Dev/NexusEngine";
const networkDir = path.resolve(root,"vendor/network-"+NEXUS_COMMIT.slice(0,12));
const files = {};
for(const file of ["portable.js",...["","authority/","replication/","session/","tick-sync/"].map(p=>"multiplayer/"+p+"contracts.js")]){
 const src=network+file;
 const dest=path.join(networkDir,file);
 mkdirSync(path.dirname(dest),{recursive:true});
 copyFileSync(path.resolve(engine,src),dest);
 files[file]={gitBlob:execFileSync("git",["-C",engine,"rev-parse","HEAD:"+src],{encoding:"utf8"}).trim(),source:repository+"/blob/"+NEXUS_COMMIT+"/"+src};
}
writeFileSync(path.join(networkDir,"source.json"),JSON.stringify({repository,branch:NEXUS_REF,commit:NEXUS_COMMIT,root:network,files},null,2)+"\n");
