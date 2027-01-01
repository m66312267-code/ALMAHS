// Live lectures: home banner, dashboard tab and the room screen
const liveName=id=>db.subjects.find(s=>s.id===id)?.ar||"";
async function openLives(){
  // A live that was never ended disappears after six hours
  return ok(sb.from("lives").select("*").is("ended_at",null).gt("started_at",new Date(Date.now()-216e5).toISOString()));
}
async function liveCall(body){
  const {data,error}=await sb.functions.invoke("livekit-token",{body});
  if(error)throw new Error((await error.context?.json?.().catch(()=>null))?.error||error.message);
  return data;
}

function livesTab(){
  const box=el("div"),f=el("form",null,"card settings"),s=el("select"),k=el("select"),go=el("button","ابدأ لايف","primary"),list=el("div");
  db.subjects.filter(x=>!mySubjects||mySubjects.includes(x.id)).forEach(x=>{const o=el("option",x.ar);o.value=x.id;add(s,o)});
  ["محاضرة","سكشن"].forEach(x=>add(k,el("option",x)));
  s.setAttribute("aria-label","المادة");k.setAttribute("aria-label","النوع");
  add(f,el("h2","لايف جديد"),s,k,go);add(box,f,list);
  const draw=async()=>{
    const rows=(await openLives()).filter(l=>!mySubjects||mySubjects.includes(l.subject_id));
    list.replaceChildren(...rows.map(l=>{
      const enter=el("button","ادخل اللايف "+liveName(l.subject_id)+" · "+l.kind,"primary");
      enter.onclick=()=>enterLive(l,"الدكتور");return enter;
    }));
  };
  f.onsubmit=async e=>{
    e.preventDefault();go.disabled=true;
    try{
      const [row]=await ok(sb.from("lives").insert({subject_id:+s.value,kind:k.value}).select());
      await draw();await enterLive(row,"الدكتور");
    }catch(err){failed(err)}
    go.disabled=false;
  };
  draw().catch(failed);return box;
}

async function enterLive(live,name){
  if(document.querySelector(".room"))return;
  const screen=el("div",null,"room"),head=el("div",null,"room-head"),status=el("span","جاري الدخول...","room-count"),
    body=el("div",null,"room-body"),stage=el("div",null,"stage"),empty=el("p","في انتظار شير الدكتور…","stage-empty"),
    side=el("aside",null,"room-side"),bar=el("div",null,"room-bar");
  const panel=title=>{const box=el("section",null,"room-panel"),h=el("h3",title),list=el("ul");add(box,h,list);return{box,list,title:n=>h.textContent=title+" ("+n+")"}};
  const handsPanel=panel("✋ رافعين إيدهم"),people=panel("👥 الحاضرين");
  const button=(parent,text,run,cls)=>{const b=el("button",text,cls);b.type="button";b.onclick=async()=>{b.disabled=true;try{await run(b)}catch(e){failed(e)}b.disabled=false};add(parent,b);return b};
  const hands=new Map();
  let room,host=false,token,beat,ears;
  // Closing or reloading the host page ends the live
  const warn=e=>{e.preventDefault();e.returnValue=""};
  const closing=()=>{if(token)fetch(sb.supabaseUrl+"/functions/v1/livekit-token",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json",apikey:sb.supabaseKey,Authorization:"Bearer "+token},body:JSON.stringify({action:"end",live:live.id})})};
  const cleanup=()=>{clearInterval(beat);clearInterval(ears);removeEventListener("beforeunload",warn);removeEventListener("pagehide",closing);screen.remove()};
  const leave=()=>{cleanup();room?.disconnect()};
  const exit=button(head,"خروج",leave,"room-exit");
  add(head,el("span","● مباشر","room-badge"),el("h2",liveName(live.subject_id)+" · "+live.kind),status);
  add(stage,empty);add(body,stage);add(screen,head,body,bar);
  document.body.append(screen);
  try{
    if(!window.LivekitClient)await new Promise((done,fail)=>{
      const t=el("script");t.src="https://cdn.jsdelivr.net/npm/livekit-client@2.5.7/dist/livekit-client.umd.min.js";t.onload=done;t.onerror=()=>{t.remove();fail(new Error("مكتبة اللايف متحملتش"))};document.head.append(t);
    });
    const res=await liveCall({live:live.id,name});host=res.host;
    const {Room,RoomEvent}=LivekitClient;
    room=new Room({adaptiveStream:true});
    const me=()=>room.localParticipant;
    const grant=async(p,allow)=>{await liveCall({action:"grant",live:live.id,identity:p.identity,allow});hands.delete(p.identity);draw()};
    const row=(list,p,label)=>{const li=el("li"),actions=el("div",null,"room-actions");add(li,el("span",label),actions);add(list,li);return actions};
    const draw=()=>{
      const all=[...room.remoteParticipants.values()];
      people.title(all.length+1);status.textContent="المتصلين: "+(all.length+1);
      people.list.replaceChildren();row(people.list,me(),"أنت");
      all.forEach(p=>{
        const doctor=p.identity.startsWith("host-"),can=!!p.permissions?.canPublish;
        const actions=row(people.list,p,(doctor?"👨‍⚕️ ":p.isMicrophoneEnabled?"🎙️ ":"")+(p.name||"طالب"));
        if(host&&!doctor)button(actions,can?"اسحب المايك":"اديله المايك",()=>grant(p,!can),can?"danger":"");
      });
      handsPanel.title(hands.size);
      handsPanel.list.replaceChildren();
      hands.forEach(p=>{
        const actions=row(handsPanel.list,p,p.name||"طالب");
        button(actions,"اسمح",()=>grant(p,true),"primary");
        button(actions,"نزّل",()=>{hands.delete(p.identity);draw()});
      });
      if(!hands.size)add(handsPanel.list,el("li","محدش رافع إيده","muted"));
    };
    const syncs=[],sync=()=>syncs.forEach(f=>f());
    const control=(on,off,prop,method)=>{
      const b=button(bar,on,async()=>{await me()[method](!me()[prop]);sync()});
      const f=()=>{b.textContent=me()[prop]?off:on;b.classList.toggle("active",me()[prop])};
      syncs.push(f);return{b,f};
    };
    let mic,raise;
    room.on(RoomEvent.TrackSubscribed,track=>{add(track.kind==="video"?stage:screen,track.attach());empty.hidden=!!stage.querySelector("video");draw()})
      .on(RoomEvent.TrackUnsubscribed,track=>{track.detach().forEach(x=>x.remove());empty.hidden=!!stage.querySelector("video");draw()})
      .on(RoomEvent.TrackMuted,()=>{draw();sync()}).on(RoomEvent.TrackUnmuted,()=>{draw();sync()})
      .on(RoomEvent.LocalTrackPublished,pub=>{if(pub.track.kind==="video"){add(stage,pub.track.attach());empty.hidden=true}sync()})
      // Also fires when sharing is stopped from the browser's own bar
      .on(RoomEvent.LocalTrackUnpublished,pub=>{pub.track?.detach().forEach(x=>x.remove());empty.hidden=!!stage.querySelector("video");sync()})
      .on(RoomEvent.ParticipantConnected,draw)
      .on(RoomEvent.ParticipantDisconnected,p=>{hands.delete(p.identity);draw()})
      .on(RoomEvent.Disconnected,()=>{if(screen.isConnected){cleanup();toast("اللايف انتهى أو الاتصال فصل")}})
      .on(RoomEvent.DataReceived,(_,p)=>{if(host&&p){hands.set(p.identity,p);draw()}})
      .on(RoomEvent.ParticipantPermissionsChanged,(_,p)=>{
        draw();
        if(host||p!==me())return;
        const can=!!p.permissions?.canPublish;
        if(can&&!mic){mic=control("🎙️ افتح المايك","🔇 اقفل المايك","isMicrophoneEnabled","setMicrophoneEnabled");toast("الدكتور سمحلك تتكلم")}
        if(!can&&mic){mic.b.remove();syncs.splice(syncs.indexOf(mic.f),1);mic=null}
        raise.disabled=can;
      });
    // Keep every remote voice subscribed, attached and playing
    const hear=()=>{
      room.remoteParticipants.forEach(p=>p.audioTrackPublications.forEach(pub=>{
        if(!pub.isSubscribed)pub.setSubscribed(true);
        else if(pub.track&&!pub.track.attachedElements.length)add(screen,pub.track.attach());
      }));
      screen.querySelectorAll("audio").forEach(a=>{if(a.paused)a.play().catch(()=>{})});
    };
    // A browser that blocks sound lifts the block on the next tap anywhere in the room
    const unlock=()=>{room.startAudio().catch(()=>{});hear()};
    screen.addEventListener("click",unlock);
    room.on(RoomEvent.AudioPlaybackStatusChanged,()=>{if(!room.canPlaybackAudio)toast("دوس في أي مكان عشان الصوت يشتغل")});
    await room.connect(res.url,res.token);
    if(!screen.isConnected)return room.disconnect();
    unlock();ears=setInterval(hear,2000);
    if(host){
      add(side,handsPanel.box,people.box);add(body,side);
      control("🎙️ افتح المايك","🔇 اقفل المايك","isMicrophoneEnabled","setMicrophoneEnabled");
      if(navigator.mediaDevices?.getDisplayMedia)control("🖥️ شير سكرين","⏹️ وقّف الشير","isScreenShareEnabled","setScreenShareEnabled");
      else empty.textContent="الشير سكرين محتاج كمبيوتر";
      button(bar,"🔕 اقفل كل المايكات",async()=>{for(const p of room.remoteParticipants.values())if(!p.identity.startsWith("host-")&&p.permissions?.canPublish)await grant(p,false)});
      const end=async()=>{
        if(!confirm("تنهي اللايف للكل؟"))return;
        const stillOpen=async()=>(await openLives()).some(l=>l.id===live.id);
        let error;
        try{await liveCall({action:"end",live:live.id})}catch(e){error=e}
        if(await stillOpen()){
          // The function did not close the row, so try directly
          await sb.from("lives").update({ended_at:new Date().toISOString()}).eq("id",live.id);
          if(await stillOpen())throw error||new Error("اللايف متقفلش، راجع دالة livekit-token");
        }
        leave();render();
      };
      button(bar,"إنهاء اللايف",end,"danger");
      // The top button ends the live too, so it cannot be left running by mistake
      exit.textContent="إنهاء اللايف";exit.classList.add("danger");exit.onclick=()=>end().catch(failed);
      const refresh=async()=>token=(await sb.auth.getSession()).data.session?.access_token;
      await refresh();beat=setInterval(refresh,60000);
      addEventListener("beforeunload",warn);addEventListener("pagehide",closing);
    }else{
      body.classList.add("solo");
      // Students leave as soon as the live is marked as ended
      beat=setInterval(()=>openLives().then(r=>{if(screen.isConnected&&!r.some(l=>l.id===live.id)){leave();toast("اللايف انتهى")}}).catch(()=>{}),5000);
      raise=button(bar,"✋ ارفع إيدك",async()=>{
        const to=[...room.remoteParticipants.keys()].filter(id=>id.startsWith("host-"));
        if(!to.length)return toast("الدكتور لسه مدخلش");
        await me().publishData(new Uint8Array([1]),{reliable:true,destinationIdentities:to});
        toast("طلبك وصل للدكتور");
      });
    }
    draw();
  }catch(e){failed(e);status.textContent="مقدرناش ندخل: "+e.message}
}

if(!ADMIN){
  const banner=el("div",null,"live-banner");view.before(banner);
  let lives=[],shown="";
  const draw=()=>{
    banner.hidden=page!=="home"||document.body.classList.contains("maint");
    const key=lives.map(l=>l.id).join()+db.subjects.length;
    if(key===shown)return;shown=key;
    banner.replaceChildren(...lives.map(l=>{
      const b=el("button","🔴 لايف دلوقتي · "+liveName(l.subject_id)+" · "+l.kind,"card");
      b.onclick=()=>{const name=prompt("اكتب اسمك عشان تدخل")?.trim();if(name)enterLive(l,name)};
      return b;
    }));
  };
  const check=()=>{if(!document.hidden)openLives().then(r=>{lives=r;draw()}).catch(()=>{})};
  check();setInterval(check,15000);setInterval(draw,500);document.addEventListener("visibilitychange",check);
}
