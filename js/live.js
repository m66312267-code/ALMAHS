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
  const screen=el("div",null,"room"),status=el("p","جاري الدخول...","muted"),stage=el("div",null,"stage"),hands=el("div"),bar=el("div",null,"order");
  const button=(text,run)=>{const b=el("button",text);b.type="button";b.onclick=async()=>{try{await run(b)}catch(e){failed(e)}};add(bar,b);return b};
  let room;
  const leave=()=>{screen.remove();room?.disconnect()};
  add(screen,el("h2",liveName(live.subject_id)+" · "+live.kind),status,stage,hands,bar);
  document.body.append(screen);
  const exit=button("خروج",leave);
  try{
    if(!window.LivekitClient)await new Promise((done,fail)=>{
      const t=el("script");t.src="https://cdn.jsdelivr.net/npm/livekit-client@2.5.7/dist/livekit-client.umd.min.js";t.onload=done;t.onerror=()=>{t.remove();fail(new Error("مكتبة اللايف متحملتش"))};document.head.append(t);
    });
    const {url,token,host}=await liveCall({live:live.id,name});
    const {Room,RoomEvent}=LivekitClient;
    room=new Room({adaptiveStream:true});
    const count=()=>status.textContent="المتصلين: "+(room.remoteParticipants.size+1);
    const toggle=(b,on,off,method)=>async()=>{const next=!b.dataset.on;await room.localParticipant[method](next);b.dataset.on=next?"1":"";b.textContent=next?off:on};
    const control=(on,off,method)=>{const b=button(on,()=>{});b.onclick=()=>toggle(b,on,off,method)().catch(failed);return b};
    let mic,raise;
    room.on(RoomEvent.TrackSubscribed,track=>add(track.kind==="video"?stage:screen,track.attach()))
      .on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(x=>x.remove()))
      .on(RoomEvent.ParticipantConnected,count).on(RoomEvent.ParticipantDisconnected,count)
      .on(RoomEvent.Disconnected,()=>{if(screen.isConnected){screen.remove();toast("اللايف انتهى أو الاتصال فصل")}})
      .on(RoomEvent.DataReceived,(_,p)=>{
        // Only a raised hand is ever sent, and only to the host
        if(!host||!p||hands.querySelector('[data-id="'+p.identity+'"]'))return;
        const row=el("div",null,"order"),b=el("button","اسمح لـ "+p.name+" ✋");row.dataset.id=p.identity;
        let allowed=false;
        b.onclick=async()=>{
          try{
            await liveCall({action:"grant",live:live.id,identity:p.identity,allow:!allowed});
            allowed=!allowed;
            if(allowed)b.textContent="اقفل مايك "+p.name;else row.remove();
          }catch(e){failed(e)}
        };
        add(row,b);add(hands,row);
      })
      .on(RoomEvent.ParticipantPermissionsChanged,(_,p)=>{
        if(host||p!==room.localParticipant)return;
        const can=!!p.permissions?.canPublish;
        if(can&&!mic){mic=control("افتح المايك","اقفل المايك","setMicrophoneEnabled");toast("الدكتور سمحلك تتكلم")}
        if(!can&&mic){mic.remove();mic=null}
        raise.disabled=can;
      });
    await room.connect(url,token);
    if(!screen.isConnected)return room.disconnect();
    count();
    if(host){
      control("افتح المايك","اقفل المايك","setMicrophoneEnabled");
      if(navigator.mediaDevices?.getDisplayMedia)control("شير سكرين","وقّف الشير","setScreenShareEnabled");
      else add(screen,el("p","الشير سكرين محتاج كمبيوتر","muted"));
      room.on(RoomEvent.LocalTrackPublished,pub=>{if(pub.track.kind==="video")add(stage,pub.track.attach())})
        .on(RoomEvent.LocalTrackUnpublished,pub=>pub.track?.detach().forEach(x=>x.remove()));
      button("إنهاء اللايف",async()=>{await liveCall({action:"end",live:live.id});leave();render()});
      exit.textContent="خروج من غير إنهاء";
    }else{
      raise=button("ارفع إيدك ✋",async()=>{
        const to=[...room.remoteParticipants.keys()].filter(id=>id.startsWith("host-"));
        if(!to.length)return toast("الدكتور لسه مدخلش");
        await room.localParticipant.publishData(new Uint8Array([1]),{reliable:true,destinationIdentities:to});
        toast("طلبك وصل للدكتور");
      });
      // Browsers block sound until the person taps something
      button("شغّل الصوت 🔊",()=>room.startAudio());
    }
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
