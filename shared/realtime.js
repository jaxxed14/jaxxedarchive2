(() => {
  if(window.JXRealtime) return;
  const host='jaxxed-realtime.jaxxed4rea1-business.workers.dev/live/';
  function connect(path, receive, opened, lost) {
    let socket, stopped=false, retry, timer, delay=1000, last;
    function start(){
      if(stopped)return;
      let s;
      try{s=socket=new WebSocket('wss://'+host+path)}catch{return reconnect()}
      last=Date.now();
      timer=setInterval(()=>{
        if(Date.now()-last> (path==='site'?65000:6500))return disconnect();
        if(s.readyState===1)s.send('{"t":"ping"}');
      },path==='site'?25000:2000);
      function disconnect(){
        if(socket!==s)return;
        socket=null; clearInterval(timer);s.close();lost();reconnect();
      }
      s.onclose=disconnect;
      s.onopen=()=>{if(socket===s)opened(s)};
      s.onmessage=e=>{
        if(socket!==s)return;
        delay=1000;last=Date.now();receive(JSON.parse(e.data));
      };
    }
    function reconnect(){
      if(!stopped)retry=setTimeout(start,delay+Math.random()*500);
      delay=Math.min(delay*2,30000);
    }
    start();
    return {stop(){stopped=true;clearTimeout(retry);clearInterval(timer);socket?.close();socket=null},
      send(p){if(socket?.readyState!==1)return false;
        if(socket.bufferedAmount>32768){socket.close();return false}
        socket.send(JSON.stringify(p));return true}};
  }
  const listeners=new Map();
  let site;
  function watch(node,fn){
    listeners.set(node,fn);
    site ||= connect('site',p=>{if(p.t==='event')listeners.get(p.node)?.(p.value)},()=>{},()=>{});
  }
  async function publish(user,node,value,key,fallback){
    if(!user||!['message','glitchLoop','poll','boost','sound'].includes(node))return fallback();
    const token=await user.getIdToken();
    let r;
    try{
      r=await fetch('https://'+host+'publish',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({node,value,key}),signal:AbortSignal.timeout(5500)});
    }catch{return fallback()}
    if(r.status===401||r.status===403)throw Object.assign(Error('PERMISSION_DENIED'),{code:'PERMISSION_DENIED'});
    if(!r.ok)return fallback();
  }
  window.JXRealtime={connect,watch,publish};
})();
