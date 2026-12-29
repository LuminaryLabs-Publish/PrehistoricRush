// Host code is allowlisted. Project documents can select scenes, never arbitrary scripts.
const host=document.querySelector('script[data-scene]');
const mounts={menu:()=>import('./menu.js'),creator:()=>import('./character-creator.js'),race:()=>import('./game.js')};
try{
 const {project}=await import('../shared/project.js');
 const id=host.dataset.scene;
 if(!project[id]||!Object.hasOwn(mounts,id))throw Error('Unknown page '+id);
 document.documentElement.dataset.scene=id;
 const query=new URLSearchParams(location.search);
 const classic=query.has('diagnostic')||query.has('model')||query.get('view')==='map'||query.get('view')==='legacy';
 if(classic)await mounts[id]();
 else await (await import('../living/session.js')).start(id);
}catch(error){
 if (import.meta.url.includes("/releases/")) throw error;
 console.error(error);
 const message=document.createElement('p');
 message.textContent='Prehistoric Rush could not load. '+error.message;
 document.body.replaceChildren(message);
}
