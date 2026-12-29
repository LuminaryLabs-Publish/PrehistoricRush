import {flags} from '../passkit/settings.js';
import {project} from '../shared/project.js';
import {buildAnimal} from '../field/animal.js';

export function createThreePrebuiltRacerModel(THREE,buffer,options={}){
  return buildAnimal(THREE,buffer,{...options,collection:project.reserve,blend:!!flags[70],tuned:!!flags[81]});
}
