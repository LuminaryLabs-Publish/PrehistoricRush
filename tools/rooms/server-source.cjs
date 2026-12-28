// Signaling only. Simulation, elections and consensus run inside the clients.
const {PeerServer}=require('peer');
const host=process.env.RUSH_BIND||'127.0.0.1';
PeerServer({host,port:Number(process.argv[2]||0),path:'/valley',allow_discovery:false},server=>{
  console.log('PeerServer '+server.address().port);
});
