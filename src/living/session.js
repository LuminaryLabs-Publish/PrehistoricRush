import {project,pageFor,loadSurvey} from '../shared/project.js';
import {RUNTIME_URLS} from '../shared/runtime-versions.js';
import {load,circuit as ids,formatTime} from '../shared/championship.js';
import {laneLabel} from '../domains/prehistoric-rush/trail.js';
import {loadSelectedRacerId,saveSelectedRacerId} from '../racers/racer-selection-store.js';
import {getRacerRosterDetails as details} from '../racers/racer-roster.js';
import {resolvePrehistoricRushWorldId} from '../domains/prehistoric-rush/world-recipes.js';
import {paddock} from '../pages/paddock.js';
import {compactSurface} from '../render/tour-view.js';
import {selectMode} from '../passkit/settings.js';
import {makeAtlas} from './atlas.js';
import {actors,racers,paint,preset,saveLook,releaseSet} from './actors.js';
import {cartography} from './chart.js';
import {film,flight} from './director.js';

const $=s=>document.querySelector(s);
for(const name of ['cream','amber','rush','ink','safe','draft']){
  document.documentElement.style.setProperty('--'+name,project.reserve.look[name]);
}
const profile=id=>racers.find(p=>p.id===id);
const one=(id,label)=>'<button id="'+id+'">'+label+'</button>';
const next='<span aria-hidden="true">›</span>';
const roster=racers.map((r,i)=>`<button data-racer-id="${r.id}" style="--accent:${details(r.id).accent}"><i style="background-position:${(i%4)*100/3}% ${Math.floor(i/4)*50}%"></i><span>${r.displayName}</span></button>`).join('');
const layout=`
  <section class="menu-shell" aria-label="Race setup">
    <div id="vista"></div><div id="tint"></div>
    <section id="home">
      <h1>Prehistoric<strong>Rush</strong></h1>
      <div id="modes">
        ${one('start-run','Race '+next)}
        ${one('race-online','Multiplayer '+next)}
        ${one('settings','Settings & journal '+next)}
      </div>
      <div class="caption"><span class="eyebrow" id="habitat"></span><strong id="watching"></strong></div>
    </section>
    <div id="headbar">${one('back','‹ &nbsp; Back')}<span id="route-mode"></span></div>
    <section id="picker">
      <aside id="rail" aria-label="Racers">${roster}</aside>
      <div id="selection" aria-live="polite"><span class="eyebrow" id="discipline"></span><h2 id="who"></h2><div id="traits"></div></div>
      <div class="advance">${one('customize','Customize')}${one('confirm','Choose circuit '+next)}</div>
    </section>
    <section id="editor">
      <div id="tools"><span class="eyebrow">Racer studio</span><h2 id="editing"></h2><div id="options"></div>
      <div id="design-feedback" role="status"></div><div class="editor-actions">${one('restore','Reset')}${one('apply','Apply look')}</div></div>
    </section>
    <section id="railmap">
      <div id="map-frame" aria-label="3D circuit map">
        <div id="stations"></div>
        <span id="north" aria-hidden="true">N</span>
        <span id="distance-key"></span>
        <button id="scale-toggle" aria-controls="stations">Inspect route</button>
        <div id="pins">${ids.map((w,i)=>`<button data-pin="${w}" aria-label="${project[w].recipe.name}">${i+1}</button>`).join('')}</div>
      </div>
      <div id="map-info">
      <div id="chart-title" class="eyebrow">Choose your circuit</div>
      <div id="circuits" aria-label="Circuit selection">${ids.map((w,i)=>`<button data-route="${w}"><span>${i+1}</span>${project[w].recipe.name}</button>`).join('')}</div>
      <div id="destination"><div><span class="eyebrow" id="course-stat"></span><h2 id="course-name"></h2><p id="risk"></p></div>${one('grid','Go to grid '+next)}</div>
      </div>
    </section>
  </section>
  <div id="event"></div><div id="veil" role="status"><strong>Prehistoric <em>Rush</em></strong><span id="loading">Preparing the pack…</span></div>`;

export async function start(entry){
  const sheet=document.createElement('link');sheet.rel='stylesheet';
  sheet.href=new URL('./session.css',import.meta.url);document.head.append(sheet);
  const app=$('#app');app.removeAttribute('aria-label');app.innerHTML=layout;
  const menu=$('.menu-shell'),host=$('#event'),vista=$('#vista'),cover=$('#veil');
  const notice=text=>{$('#loading').textContent=text};
  const T=await import(RUNTIME_URLS.three);
  const surface=compactSurface(T,vista),{renderer,scene,camera}=surface;
  const [survey,pack]=await Promise.all([loadSurvey(),actors(T)]);
  const atlas=makeAtlas(T,survey);
  const ctx={surface,pack,atlas,compact:true};
  const canvas=renderer.domElement,chart=cartography(T,ctx);
  let id=loadSelectedRacerId(location,entry==='menu'?project.world.director.first:undefined);
  let region=resolvePrehistoricRushWorldId(),state='loading',online=false;
  if(!ids.includes(region))region=ids[0];
  let preview=null,ticket,draft,race,busy=false,hover=null,selectedBefore=id;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function prefs(){
    const settings=load().settings;
    document.documentElement.dataset.prehistoricReducedMotion=String(settings.steady||reduced.matches);
    ctx.compact=settings.tour;
    race?.applyPreferences?.(settings);
    race?.syncMotion?.();
  }
  const tours=paddock(()=>profile(id),prefs,link=>navigate(link));
  const dialog=$('dialog.tour-sheet');
  const setURL=url=>history.replaceState(null,'',url);
  function mode(name){
    if(state==='map'&&name!=='map')chart.reset();
    state=name;document.body.dataset.stage=name;menu.dataset.screen=name;
    document.documentElement.dataset.scene=name==='race'?'race':name==='create'?'creator':'menu';
    $('#route-mode').textContent=(online?'Multiplayer':'Single race')+'   /   '+({pick:'Choose racer',map:'Choose circuit',create:'Customize'}[name]||'');
    menu.inert=name==='loading'||name==='flight';
    menu.hidden=false;
  }
  const attribute=(el,active)=>el.setAttribute('aria-pressed',String(active));
  function detail(who){
    const def=details(who);
    $('#who').textContent=profile(who).displayName;
    const actor=project.reserve.actors[who];
    $('#discipline').textContent=def.className+'  /  '+actor.movement;
    $('#traits').innerHTML='<b>E</b> '+def.activeName+' <span>·</span> '+def.passiveName;
  }
  function select(who,scroll=false){
    id=who;hover=null;detail(id);
    menu.style.setProperty("--racer",details(id).accent);
    for(const b of $('#rail').children){
      attribute(b,b.dataset.racerId===id);
      if(scroll&&b.dataset.racerId===id)b.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    document.body.dataset.selectedRacer=id;
  }
  function lock(){
    selectedBefore=id;saveSelectedRacerId(id);
    const url=new URL(location.href);url.searchParams.set('racer',id);url.searchParams.set('world',region);setURL(url);
  }
  function animate(now){
    if(!preview||!['title','pick','create'].includes(state))return;
    if(!document.hidden)preview.draw(now,state,hover||id,p=>{$('#watching').textContent=p.displayName},dialog.open);
    ticket=requestAnimationFrame(animate);
  }
  function watch(next='title'){
    cancelAnimationFrame(ticket);
    prefs();selectMode(new URLSearchParams(location.search));
    if(!preview||atlas.active!==region||preview.compact!==ctx.compact){
      preview?.dispose();vista.append(canvas);
      preview=film(T,ctx,region,id);
    }else preview.reset(id);
    const home=project.reserve.places[region];
    $('#habitat').textContent=home.name+'  /  '+home.landmark;
    mode(next);
    canvas.style.opacity=1;
    if(next==='pick')select(id,true);
    tours.reflectCup();
    animate(performance.now());
    document.body.dataset.menuStatus='ready';document.body.dataset.menuRosterCount=String(pack.size);
    cover.hidden=true;
  }
  function choose(isOnline){
    // Follow the actual shot without saving a choice until the player confirms.
    online=isOnline;mode('pick');select(preview.subject,true);$('#open-cup').hidden=online;
    $('#rail [aria-pressed=true]').focus({preventScroll:true});
  }
  function course(w,zoom=false,animate=true){
    region=w;
    const r=atlas.routes.get(w),{stage}=r;
    const completed=chart.display(w,zoom,animate);
    $('#course-name').textContent=project[w].recipe.name;
    const records=load().bests,best=records[w+'/'+id];
    const count=ids.reduce((n,k)=>n+Number(!!records[k+'/'+id]),0);
    const habitat=project.reserve.places[w];
    $('#route-mode').textContent=(online?'Multiplayer':'Single race')+'  /  '+count+' of '+ids.length+' raced';
    const first=stage.gates[0];
    $('#course-stat').textContent=[profile(id).displayName,(stage.goal/1000).toFixed(1)+' km',stage.gates.length+' shortcuts',
      ...(best?['Best '+formatTime(best)]:[])].join('  /  ');
    $('#risk').textContent=habitat.landmark+' · '+laneLabel(first.side)+' at '+first.m+' m · '+stage.hint+' or stay in the middle.';
    $('#grid').innerHTML=(online?'Find a room ':'Go to grid ')+next;
    for(const el of $('#circuits').children){
      attribute(el,el.dataset.route===w);
      const time=records[el.dataset.route+'/'+id];
      el.classList.toggle('recorded',!!time);
      el.title=time?'Personal best '+formatTime(time):'Set a first time';
    }
    return completed;
  }
  async function chooseMap(){
    if(busy)return;
    busy=true;lock();cancelAnimationFrame(ticket);mode('flight');canvas.style.opacity=1;
    await flight(T,ctx,region,true,preview.target);
    mode('map');course(region);busy=false;
  }
  function edit(){
    hover=null;mode('create');draft=preset(id);$('#editing').textContent=profile(id).displayName;
    $('#design-feedback').textContent='';
    $('#options').innerHTML=['skin','belly','accent','motif','feature'].map(k=>{
      const colors=!['feature','motif'].includes(k);
      const choices=colors?project.models.dyes:k==='feature'?['Sleek','Classic','Bold']:project.models.patterns;
      return '<fieldset><legend>'+({skin:'Skin',belly:'Underbelly',accent:'Markings',motif:'Pattern',feature:'Head shape'}[k])+'</legend>'+
      choices.map((v,i)=>'<button data-field="'+k+'" data-value="'+i+'" aria-label="'+(colors?['Natural','Clay','Amber','Fern','Ocean','Orchid','Umber','Ivory'][i]:v)+'" '+(colors?'class="swatch" style="--ink:'+(i?v:'transparent')+'"':'')+'>'+(colors?(i?'':'×'):v)+'</button>').join('')+'</fieldset>';
    }).join('');
    repaint();
  }
  function repaint(){
    paint(T,pack.get(id),draft);
    for(const el of $('#options').querySelectorAll('button'))attribute(el,draft[el.dataset.field]===Number(el.dataset.value));
  }
  function endRace(){
    if(!race)return;
    race.controller.abort();race=null;
    releaseSet(scene,pack,atlas);vista.append(canvas);host.replaceChildren();
    $('.valley-online')?.remove();dialog.close();
    delete document.body.dataset.room;delete document.body.dataset.raceStatus;
    delete document.body.dataset.raceDistance;delete document.body.dataset.racerId;
  }
  async function navigate(link,direct=false){
    if(busy)return;
    const url=new URL(link,location.href);
    if(!url.pathname.endsWith('/game.html')){
      endRace();
      setURL(url);watch(url.searchParams.has('standings')?'title':'pick');
      dispatchEvent(new Event('rush:menu'));
      if(url.searchParams.has('standings'))tours.open('cup');
      return;
    }
    busy=true;cancelAnimationFrame(ticket);
    const dive=!direct&&state==='map';
    const query=url.searchParams;
    if(!ids.includes(query.get('world')))query.set('world',region);
    region=query.get('world');id=loadSelectedRacerId(url);online=query.get('online')==='1';
    ctx.compact=query.get('view')==='tour'||(!query.has('view')&&load().settings.tour);
    endRace();mode('loading');setURL(url);selectMode(query);
    document.documentElement.dataset.scene='race';delete document.body.dataset.menuStatus;
    canvas.style.opacity=1;notice(online?'Finding an open room…':'Preparing '+project[region].recipe.name+'…');
    cover.hidden=false;cover.classList.toggle('soft',dive);
    if(preview){preview.dispose();preview=null}
    scene.fog=null;camera.clearViewOffset();
    const controller=new AbortController();
    race={...ctx,controller,signal:controller.signal,host,notice,navigate,settings:()=>tours.open('guide'),
      async reveal(view,field,room){
        const seated=field.human.profile.id;
        id=seated;selectedBefore=id;
        document.body.dataset.selectedRacer=id;
        if(pack.get(id).object.parent!==scene)throw Error('Racer attachment failed');
        if(dive&&!room){
          const s=field.human.state;
          cover.hidden=true;
          await flight(T,ctx,region,false,new T.Vector3(s.x,s.y+1.25,s.z));
        }
      }};
    try{
      const {launchRace}=await import('../game-runtime-semantic-v2.js');
      await launchRace(race);
      mode('race');cover.hidden=true;
    }catch(e){
      console.error(e);race.room?.disconnect();endRace();notice(e.message);
      const retry=document.createElement('button');retry.textContent='Return to menu';cover.append(retry);
      retry.onclick=()=>{retry.remove();setURL(pageFor('menu'));watch()};
    }finally{busy=false;cover.classList.remove('soft')}
  }
  function back(){
    if(busy||dialog.open)return;
    if(state==='create'){paint(T,pack.get(id),preset(id));mode('pick');$('#customize').focus()}
    else if(state==='pick'){id=selectedBefore;hover=null;preview.reset(id);mode('title');$('#start-run').focus()}
    else if(state==='map'){
      if(chart.detail){course(region,false);return}
      chart.reset();
      if(atlas.active===region){
        const sky=scene.getObjectByName('Daylight and clouds');if(sky)sky.visible=true;
        scene.fog=preview.localFog;camera.far=Math.min(project.terrain.horizon,(scene.fog?.far??project.terrain.horizon)+80);camera.near=.14;camera.fov=42;camera.updateProjectionMatrix();
      }
      watch('pick');
    }
  }
  $('#start-run').onclick=()=>choose(false);
  $('#race-online').onclick=()=>choose(true);
  $('#settings').onclick=()=>tours.open('guide');
  $('#back').onclick=back;
  $('#confirm').onclick=chooseMap;
  $('#customize').onclick=edit;
  $('#restore').onclick=()=>{draft={skin:0,belly:0,accent:0,motif:0,feature:1};repaint()};
  $('#apply').onclick=()=>{
    if(!saveLook(id,draft)){$('#design-feedback').textContent='Storage unavailable. Preview only.';return}
    lock();mode('pick');$('#customize').focus();
  };
  $('#options').onclick=e=>{
    const el=e.target.closest('[data-field]');if(!el)return;
    draft[el.dataset.field]=Number(el.dataset.value);repaint();
  };
  for(const el of $('#rail').children){
    el.onclick=()=>select(el.dataset.racerId);
    el.onpointermove=e=>{if(e.pointerType==='mouse'&&hover!==el.dataset.racerId){hover=el.dataset.racerId;detail(hover)}};
    el.onpointerleave=()=>{hover=null;detail(id)};
  }
  for(const b of menu.querySelectorAll('[data-route],[data-pin]'))b.onclick=()=>{if(!busy)course(b.dataset.route||b.dataset.pin,true)};
  $('#scale-toggle').onclick=()=>{if(!busy)course(region,!chart.detail)};
  $('#grid').onclick=async()=>{
    if(busy||state!=='map')return;
    busy=true;
    await course(region,true);
    busy=false;
    lock();const query=new URLSearchParams({world:region,racer:id,view:load().settings.tour?'tour':'full'});
    if(online)query.set('online','1');
    navigate(pageFor('race')+'?'+query);
  };
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(state==='race'&&a&&a.pathname.endsWith('/menu.html')){
      e.preventDefault();e.stopPropagation();navigate(a.href);
    }
  },true);
  addEventListener('keydown',e=>{
    if(state==='race'||dialog.open||busy||e.repeat)return;
    if(e.key==='Escape'){e.preventDefault();back();return}
    if(state==='map'&&e.key.startsWith('Arrow')){
      const i=ids.indexOf(region),step=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      course(ids[(i+step+ids.length)%ids.length],true);
      $('#circuits [aria-pressed=true]').focus({preventScroll:true});e.preventDefault();
    }else if(state==='pick'&&e.key.startsWith('Arrow')){
      const i=racers.findIndex(r=>r.id===id);
      select(racers[(i+(['ArrowUp','ArrowLeft'].includes(e.key)?11:1))%12].id,true);
      $('#rail [aria-pressed=true]').focus({preventScroll:true});e.preventDefault();
    }else if(e.key==='Enter'&&!e.target.closest('button,a,input')){
      e.preventDefault();if(state==='title')choose(false);else if(state==='pick')chooseMap();else if(state==='map')$('#grid').click();
    }
  });
  addEventListener('resize',()=>{
    if(state==='race')return;
    preview?.reset();camera.clearViewOffset();
    renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    if(state==='map')course(region,chart.detail,false);
  });
  reduced.addEventListener('change',prefs);
  prefs();
  if(entry==='race')await navigate(location.href,true);
  else{watch();if(entry==='creator'){choose(false);edit()}}
}
