import {project} from '../../shared/project.js';
import {traverse} from '../../field/traverse.js';

export function regionalCourse(config={}){
  const seed=config.seed??project[project.menu.defaultWorld].recipe.seed;
  const id=project.cup.order.find(k=>project[k].recipe.seed===seed);
  const trail=project.world.regions[id]?.trail;
  if(!trail)throw Error('No kit route for seed '+seed);
  const {recipe}=project[id];
  if(trail.goal!==recipe.runtime.goalDistance||trail.spacing!==recipe.route.sampleSpacing)throw Error('Stale course '+id);
  return traverse(trail,{...recipe.route,...config,seed});
}
