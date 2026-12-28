// One short-lived directory connection for discovery. Every vote travels directly
// from its member over a separate, durable WebRTC data channel.
import * as M from "./monarch.js";

const idOK=id=>/^pr4-[a-f0-9]{24}$/.test(id);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function settings(){
  await import("../../vendor/peerjs-1.5.5/peerjs.min.js");
  if(["localhost","127.0.0.1","[::1]"].includes(location.hostname)){
    const r=await fetch("/valley-config.json",{cache:"no-store"});
    if(!r.ok)throw Error("Launch with python3 play.py to host rooms.");
    const service=await r.json();
    if(service.public)return {secure:true,debug:0};
    const {port,path,stun}=service;
    if(!port)throw Error("Start play.py with Node.js installed for local multiplayer.");
    return {host:location.hostname,port,path,secure:false,config:{iceServers:[{urls:"stun:127.0.0.1:"+stun}]},debug:0};
  }
  // Publish the static game on HTTPS to use the standard PeerJS broker.
  return {secure:true,debug:0};
}
function openPeer(id,config){
  return new Promise((resolve,reject)=>{
    const p=new window.Peer(id,config);
    let ready=false;
    const timer=setTimeout(()=>fail(Error("Room service timed out.")),10000);
    function fail(e) {
      if(ready)return;
      clearTimeout(timer);p.destroy();reject(e);
    }
    p.on("error",fail);
    p.once("open",()=>{ready=true;clearTimeout(timer);resolve(p);});
  });
}
function freshId(){
  return "pr4-"+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,"0")).join("");
}
const opts={reliable:true,serialization:"binary",label:"valley-4"};
export async function openDirectory(status,course) {
  const prefix="rush-tour-v5-"+course+"-";
  const config=await settings();
  const storageKey=prefix+"session";
  let saved=null;
  try{
    const prior=JSON.parse(sessionStorage.getItem(storageKey)||"null");
    if(idOK(prior?.id)&&Number.isInteger(prior.index)&&prior.index>=0)saved=prior;
  }catch{}
  let id=saved?.id||freshId(), member;
  try {member=await openPeer(id,config);}
  catch(e){if(e.type!=="unavailable-id")throw e;saved=null;id=freshId();member=await openPeer(id,config);}
  const links=new Map(), dialing=new Map(), pending=[];
  let directory=null, index=0, closed=false, onDirectory=()=>false, searching=false;
  function attach(link) {
    const who=link.peer;
    if(!idOK(who)||who===id){link.close();return;}
    const expire=setTimeout(()=>{if(!link.open){link.close();dialing.delete(who);}},8000);
    function opened(){
      clearTimeout(expire);dialing.delete(who);
      if(links.get(who)?.open){link.close();return;}
      links.set(who,link);
      pending.push([who,{type:"linked"}]);
    }
    function detached(){
      clearTimeout(expire);dialing.delete(who);
      if(links.get(who)===link){links.delete(who);pending.push([who,{type:"gone"}]);}
    }
    link.on("error",detached);link.on("close",detached);
    link.on("data",data=>{
      if(links.get(who)!==link || !data || typeof data.type!=="string" || pending.length>2048)return;
      pending.push([who,data]);
    });
    if(link.open)opened();else link.on("open",opened);
  }
  member.on("connection",attach);
  member.on("disconnected",()=>{if(!closed&&!member.destroyed)try{member.reconnect();}catch{}});
  function connect(who){
    if(closed||!idOK(who)||who===id||links.has(who)||dialing.has(who))return;
    const link=member.connect(who,opts);
    if(link){dialing.set(who,link);attach(link);}
  }
  function send(who,message){
    const link=links.get(who);
    if(link?.open){link.send(message);return true;}
    return false;
  }
  function drain(consume) {
    // Bound copy cost when a tab wakes up after several ticks.
    const incoming=pending.splice(0,256);
    for(const [peerId,payload] of incoming){
      let messages;
      try {
        const q=M.enqueueInbound(M.createInboundQueue(),{peerId,channel:payload.type==="input"?"realtime":"control",payload});
        messages=M.drainInbound(q).messages;
      } catch {continue;}
      for(const m of messages)consume(m.peerId,m.payload);
    }
  }
  async function publish(i) {
    if(closed||directory)return;
    const alias=await openPeer(prefix+i,config);
    if(closed){alias.destroy();return;}
    directory=alias;
    alias.on("connection",c=>{
      c.on("error",()=>{});
      c.on("open",()=>{
        c.send({leader:id,available:onDirectory(c.peer),index:i});
        setTimeout(()=>c.close(),700);
      });
    });
    alias.on("disconnected",()=>{if(!closed&&!alias.destroyed)try{alias.reconnect();}catch{}});
  }
  function unpublish(){directory?.destroy();directory=null;}
  async function lookup(i){
    return new Promise(resolve=>{
      const link=member.connect(prefix+i,opts);
      let done=false;
      const end=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);link?.close();};
      const timer=setTimeout(()=>end(null),7500);
      link?.on("data",end);link?.on("error",()=>end(null));link?.on("close",()=>end(null));
    });
  }
  async function find(start,admit,allowCreate=true) {
    if(searching||closed)return;
    searching=true;
    try {
      onDirectory=admit;
      for(let j=0;j<48&&!closed;j++) {
        index=(start+j)%48;
        status("Checking room "+(index+1)+"…");
        if(allowCreate)try {
          await publish(index);
          return id;
        }catch(e){if(e.type!=="unavailable-id")throw e;}
        let result=await lookup(index);
        if(!result&&!closed)result=await lookup(index);
        if(result?.available && idOK(result.leader)){
          connect(result.leader);return result.leader;
        }
        if(!allowCreate)break;
      }
      throw Error("No available rooms. Try again.");
    } finally {searching=false;}
  }
  function close(){
    if(closed)return;closed=true;unpublish();member.destroy();
  }
  window.addEventListener("pagehide",close,{once:true});
  return {id,get index(){return index;},get open(){return !closed;},links,connect,send,find,drain,close,publish,unpublish,
    saved,save(info){try{sessionStorage.setItem(storageKey,JSON.stringify({id,index,...info}));}catch{}},
    clear(){try{sessionStorage.removeItem(storageKey);}catch{}},
    async retryDirectory(){for(let i=0;i<12&&!closed&&!directory;i++){try{await publish(index);}catch{await wait(900);}}}
  };
}
