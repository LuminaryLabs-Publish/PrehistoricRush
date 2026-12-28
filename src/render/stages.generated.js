// Preserve the existing consumer API. Only race renderers need the generated scenery.
import {loadStages} from '../shared/project.js';
export const stages=await loadStages();
