import {regionalCourse} from './regional-course.js';

export function createPrehistoricRushCourseImplementation({ engine, config = {} } = {}) {
  if (!engine?.n?.world || !engine?.n?.spatial) {
    throw new TypeError("PrehistoricRush Course requires Nexus World and Spatial services.");
  }

  const route = regionalCourse(config);

  // Keep the start in the same local frame as the atlas. Place the grid on its centerline and face down-track.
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
