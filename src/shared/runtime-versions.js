export const NEXUS_REF = "0.0.9";
export const NEXUS_COMMIT = "c4820cd95900292ed1a704b8fbbc41e8580e0e51";
export const PROVIDERS_COMMIT = "5451893f98a89d1c3310ae4a5974de9ee39511c4";
export const KITS_COMMIT = "9fd5b10053135e278c84b8b1591aece5cc641da1";
export const PATCH_KIT_COMMIT = "6bcda82797ab7ba2929262fc9bb13eac3f9d3749";
export const PROTOKITS_COMMIT = "534e249346d94351baa4cfce9f2d3cd837362920";
export const THREE_VERSION = "0.179.1";
export const RAPIER_VERSION = "0.15.0";

// The browser uses local ESM files emitted from these exact checkout entries.
export const ENGINE_ENTRIES = Object.freeze({
  nexus: "index.js",
  nexusSequence: "core-domains/runtime/sequence/composition.js",
  nexusRuntime: "core-domains/runtime/index.js",
  nexusHost: "core-domains/host/index.js",
  nexusComputeFull: "core-domains/compute/index.js",
  nexusActor: "core-domains/actor/index.js",
  nexusSpatial: "core-domains/spatial/index.js",
  nexusInteraction: "core-domains/interaction/index.js",
  nexusSimulationRuntime: "core-domains/simulation/kits/simulation-kit/index.js",
  nexusMotion: "core-domains/simulation/motion/kits/motion-kit/index.js",
  nexusPhysics: "core-domains/simulation/physics/kits/physics-kit/index.js",
  nexusAsset: "core-domains/asset/index.js",
  nexusObject: "core-domains/object/index.js",
  nexusWorld: "core-domains/world/index.js",
  nexusFoundationSampling: "core-domains/world/world-foundation-domain/kits/foundation-sampling-kit/index.js",
  nexusPresentation: "core-domains/presentation/index.js",
  nexusCameraFraming: "core-domains/camera/kits/framing-kit/index.js",
  nexusRenderBatch: "core-domains/render/batch/index.js",
  nexusContribution: "core-domains/render/contracts/visual-contributions.js",
  nexusMotionDomain: "core-domains/simulation/motion/index.js",
  nexusAnimation: "core-domains/presentation/animation/kits/animation-kit/index.js",
  nexusLights: "core-domains/lighting/descriptors.js",
  nexusRender: "core-domains/render/index.js",
});
export const NEXUS_SOURCE_BASE = new URL("../../vendor/monarch-" + NEXUS_COMMIT.slice(0,12) + "/", import.meta.url).href;
const localModule = name => new URL(name + ".js", NEXUS_SOURCE_BASE).href;
export const RUNTIME_URLS = Object.freeze({
  ...Object.fromEntries(Object.keys(ENGINE_ENTRIES).map(name => [name, localModule(name)])),
  nexusCompute: new URL("./nexus-compute-bootstrap.js", import.meta.url).href,
  creatureKit: localModule("creatureKit"),
  three: localModule("three"),
  threeGltfLoader: localModule("threeGltfLoader"),
  // Legacy entry points outside the active menu and race graph.
  nexusSimulation: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine@${NEXUS_COMMIT}/src/core-domains/simulation/index.js`,
  seedKit: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine-Kits@${KITS_COMMIT}/kits/foundation/seed-kit/index.js`,
  batchKit: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine-Kits@${KITS_COMMIT}/kits/render-descriptors/instanced-render-batch-kit/index.js`,
  patchKit: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine-Kits@${PATCH_KIT_COMMIT}/kits/simulation/seeded-world-patch-controller-kit/index.js`,
  cameraKit: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine-Kits@${KITS_COMMIT}/kits/camera-feedback/camera-smooth-follow-kit/index.js`,
  rapier: `https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@${RAPIER_VERSION}/rapier.es.js`,
  rapierKit: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Agents/NexusEngine-ProtoKits@${PROTOKITS_COMMIT}/protokits/rapier-physics-domain-kit/index.js`,
  articulatedRapierProvider: `https://cdn.jsdelivr.net/gh/LuminaryLabs-Agents/NexusEngine-ProtoKits@${PROTOKITS_COMMIT}/protokits/rapier-physics-domain-kit/articulated-provider.js`
});

export const VALIDATED_RUNTIME_URLS = Object.freeze({
  nexusHost: RUNTIME_URLS.nexusHost,
  nexusCompute: RUNTIME_URLS.nexusComputeFull,
  nexusContribution: RUNTIME_URLS.nexusContribution,
  webgpuProviders: localModule("webgpuProviders")
});
