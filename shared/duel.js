(() => {
  const protocol=/^cf[a-f0-9]{24}$/;
  const endpoint='https://jaxxed-realtime.jaxxed4rea1-business.workers.dev/live/duel';
  let secret;
  async function identify(me,game){
    try{
      const key='jx-duel-'+game;
      secret=sessionStorage.getItem(key);
      if(!secret){
        secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
        sessionStorage.setItem(key,secret);
      }
      const [hash,probe]=await Promise.all([
        crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)),
        fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(3000)})
      ]);
      if(probe.ok && await probe.text()==='duel-v1')
        me.id='cf'+Array.from(new Uint8Array(hash,0,12),b=>b.toString(16).padStart(2,'0')).join('');
    }catch{} // Old clients and unavailable Workers stay on the original match protocol.
  }

  function watch(game,mid,me,ref,callback,notify){
    let socket,live,record,ready=false,closed=false,pending,warning,seq=0;
    const render=()=>{
      if(closed||record===undefined)return;
      const value=record && {...record,...live};
      callback({val:()=>value});
    };
    function wait(){
      ready=false;
      clearTimeout(warning);
      warning=setTimeout(()=>notify('Reconnecting to the match…'),4000);
    }
    function update(snap){
      record=snap.val();
      if(record&&!socket){
        const ids=game==='wordle'?Object.keys(record.players):[record.white,record.black];
        if(ids.length===2&&ids.includes(me.id)&&ids.every(id=>protocol.test(id))){
          wait();
          socket=JXRealtime.connect('duel/'+game+'/'+mid,p=>{
            if(closed||p.t!=='sync')return;
            clearTimeout(warning);
            const first=!ready;
            ready=true;
            live=p.live;
            if(p.ack===pending?.seq)pending=null;
            if(first&&pending)socket.send(pending);
            render();
          },ws=>ws.send(JSON.stringify({t:'join',secret})),wait);
        }
      }
      render();
    }
    ref.on('value',update);
    return {
      send(p){
        if(!socket)return false;
        if(pending&&p.t!=='resign'){notify('Waiting for the server…');return true}
        pending={...p,seq:++seq};
        if(ready)socket.send(pending);
        return true;
      },
      stop(){
        closed=true;
        ref.off('value',update);
        socket?.stop();
        clearTimeout(warning);
      }
    };
  }
  window.JXDuel={identify,watch};
})();
