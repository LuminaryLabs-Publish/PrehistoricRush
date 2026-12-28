import { createDrunkRouteGenerator } from "./kits/drunk-route-generator.js";

export function createPrehistoricRushCourseImplementation({ engine, config = {} } = {}) {
  if (!engine?.n?.world || !engine?.n?.spatial) {
    throw new TypeError("PrehistoricRush Course requires Nexus World and Spatial services.");
  }

  const route = createDrunkRouteGenerator({
    seed: config.seed ?? 238991,
    segmentLength: config.segmentLength ?? 18,
    sampleSpacing: config.sampleSpacing ?? 2.5,
    pathHalfWidth: config.pathHalfWidth ?? 3.1,
    vergeWidth: config.vergeWidth ?? 3.2
  });

  // The seeded path bends before z=0. Place the grid on its centerline and face down-track.
  const start = route.nearest(0, 0);
  const startingGrid = Object.freeze({
    x: start.x - start.z * start.tangentX / start.tangentZ,
    z: 0,
    yaw: Math.atan2(start.tangentX, start.tangentZ),
    routeIndex: start.index
  });

  return Object.freeze({
    startingGrid,
    id: "prehistoric-rush-course",
    route,
    nearest: (...args) => route.nearest(...args),
    classify: (...args) => route.classify(...args),
    snapshot: () => ({
      id: "prehistoric-rush-course",
      authority: "prehistoric-rush-course-implementation",
      coreWorld: "n:world",
      coreSpatial: "n:spatial",
      route: route.snapshot()
    })
  });
}
