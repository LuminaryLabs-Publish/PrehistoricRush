import {project} from '../../shared/project.js';
export const DEFAULT_PREHISTORIC_WORLD_ID = project.menu.defaultWorld;
export const PREHISTORIC_WORLD_RECIPES = Object.freeze(project.cup.order.map(id=>project[id].recipe));
const deepFreeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};
const WORLD_RECIPE_BY_ID = new Map(PREHISTORIC_WORLD_RECIPES.map((recipe) => [recipe.id, recipe]));

export function getPrehistoricRushWorldRecipe(id = DEFAULT_PREHISTORIC_WORLD_ID) {
  return WORLD_RECIPE_BY_ID.get(String(id ?? "")) ?? WORLD_RECIPE_BY_ID.get(DEFAULT_PREHISTORIC_WORLD_ID);
}

export function resolvePrehistoricRushWorldId(locationLike = globalThis.location) {
  try {
    const url = new URL(locationLike?.href ?? String(locationLike ?? ""), "http://prehistoric-rush.local/");
    return getPrehistoricRushWorldRecipe(url.searchParams.get("world")).id;
  } catch {
    return DEFAULT_PREHISTORIC_WORLD_ID;
  }
}

export function createPrehistoricRushWorldRuntimeConfig(recipeInput, terrainPolicy) {
  const recipe = getPrehistoricRushWorldRecipe(recipeInput?.id ?? recipeInput);
  return Object.freeze({
    worldId: recipe.id,
    worldRevision: recipe.revision,
    seed: recipe.seed,
    chunk: Number(terrainPolicy.patchSize),
    segments: Number(terrainPolicy.sourceResolution),
    trees: Number(recipe.runtime.trees),
    grass: Number(recipe.runtime.grass),
    groundCover: Number(recipe.runtime.groundCover),
    goal: Number(recipe.runtime.goalDistance)
  });
}
