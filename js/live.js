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
  const asked=panel("❓ الأسئلة"),people=panel("👥 الحاضرين");
  const button=(parent,text,run,cls)=>{const b=el("button",text,cls);b.type="button";b.onclick=async()=>{b.disabled=true;try{await run(b)}catch(e){failed(e)}b.disabled=false};add(parent,b);return b};
  const questions=new Map(),lastAsk=new Map(),voted=new Set();
  let shown=[],asking=true,poll=null,askBox=null;
  const attended=new Map(),pollPanel=panel("📊 التصويت");pollPanel.box.hidden=true;
  const note=p=>{const n=p.name||"طالب";if(!p.identity.startsWith("host-")&&!attended.has(n))attended.set(n,new Date().toLocaleTimeString("ar-EG"))};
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
    const isDoctor=p=>!!p?.identity.startsWith("host-");
    const row=(list,label)=>{const li=el("li"),actions=el("div",null,"room-actions");add(li,el("span",label),actions);add(list,li);return actions};
    const send=(msg,to)=>me().publishData(new TextEncoder().encode(JSON.stringify(msg)),{reliable:true,...(to&&{destinationIdentities:to})});
    const doctors=()=>[...room.remoteParticipants.values()].filter(isDoctor).map(p=>p.identity);
    const draw=()=>{
      const all=[...room.remoteParticipants.values()];
      status.textContent="المتصلين: "+(all.length+1);
      if(host){
        people.title(all.length+1);people.list.replaceChildren();row(people.list,"أنت");
        all.forEach(p=>row(people.list,(isDoctor(p)?"👨‍⚕️ ":"")+(p.name||"طالب")));
      }
      const qs=host?[...questions.values()].sort((a,b)=>b.voters.size-a.voters.size):shown;
      asked.title(qs.length);asked.list.replaceChildren();
      qs.forEach(q=>{
        const votes=host?q.voters.size:q.votes;
        const actions=row(asked.list,(host?q.name+": ":"")+q.text+(votes?"  👍 "+votes:""));
        if(host){
          if(!q.shown)button(actions,"اعرضه للكل",()=>{q.shown=true;return publish()},"primary");
          button(actions,"اتجاوب",()=>{questions.delete(q.id);return publish()});
        }else{
          button(actions,"عندي نفس السؤال 👍",async()=>{await send({t:"vote",id:q.id},doctors());voted.add(q.id);draw()}).disabled=voted.has(q.id);
        }
      });
      if(!qs.length)add(asked.list,el("li",host?"مفيش أسئلة لسه":"الأسئلة اللي الدكتور يعرضها هتظهر هنا","muted"));
    };
    const drawPoll=()=>{
      pollPanel.box.hidden=!poll;if(!poll)return;
      pollPanel.list.replaceChildren();
      const votes=host?[...poll.answers.values()]:[],total=votes.length;
      row(pollPanel.list,poll.q+(host?" · ردّوا "+total:""));
      poll.opts.forEach((o,i)=>{
        const pct=host?(total?Math.round(votes.filter(v=>v===i).length*100/total):0):poll.result?.[i];
        const actions=row(pollPanel.list,o+(pct===undefined?"":" — "+pct+"%"));
        if(!host&&!poll.done)button(actions,poll.mine===i?"✓ اختيارك":"اختار",async()=>{await send({t:"ans",id:poll.id,i},doctors());poll.mine=i;drawPoll()}).disabled=poll.mine!==undefined;
      });
      if(host&&poll.done)button(row(pollPanel.list,""),"🗑️ مسح",clearPoll,"danger");
      if(host&&!poll.done)button(row(pollPanel.list,""),"إنهاء التصويت",()=>{
        poll.done=true;const n=poll.answers.size,all=[...poll.answers.values()];
        if(!poll.secret)poll.result=poll.opts.map((_,i)=>n?Math.round(all.filter(v=>v===i).length*100/n):0);
        drawPoll();return sendPoll();
      },"primary");
    };
    // Once the poll is over the doctor may remove it from every screen
    const clearPoll=()=>{poll=null;drawPoll();return send({t:"pollClear"}).catch(failed)};
    const sendPoll=to=>poll&&send({t:"poll",id:poll.id,q:poll.q,opts:poll.opts,done:poll.done,result:poll.result},to).catch(failed);
    const startPoll=(q,opts,secret)=>{poll={id:String(Date.now()),q,opts,secret,done:false,answers:new Map()};drawPoll();return sendPoll()};
    // Handout: everyone renders the same PDF page, so only the address and page number travel
    let doc=null,pdf=null,pdfUrl="",turn=0,pageLabel=null;
    const sendDoc=to=>send({t:"doc",url:doc?.url,page:doc?.page},to).catch(failed);
    const drawDoc=async()=>{
      const mine=++turn;
      stage.classList.toggle("has-doc",!!doc);
      if(!doc){stage.querySelector(".doc")?.remove();placeholder();return}
      if(!window.pdfjsLib)await new Promise((done,fail)=>{
        const t=el("script");t.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";t.onload=done;t.onerror=()=>{t.remove();fail(new Error("عارض الملزمة متحملش"))};document.head.append(t);
      });
      pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      if(pdfUrl!==doc?.url){const url=doc?.url;const next=await pdfjsLib.getDocument({url,isEvalSupported:false}).promise;if(mine!==turn)return;pdf=next;pdfUrl=url}
      const number=Math.min(Math.max(doc.page,1),pdf.numPages),sheet=await pdf.getPage(number);
      const viewport=sheet.getViewport({scale:1600/sheet.getViewport({scale:1}).width}),canvas=el("canvas",null,"doc");
      canvas.width=viewport.width;canvas.height=viewport.height;
      await sheet.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
      if(mine!==turn)return;
      stage.querySelector(".doc")?.remove();stage.prepend(canvas);placeholder();
      if(host){doc.page=number;if(pageLabel)pageLabel.textContent=number+" / "+pdf.numPages}
    };
    const present=(url,page)=>{doc=url?{url,page}:null;drawDoc().catch(failed);return sendDoc()};
    // The doctor's screen holds the questions and sends students only the shown ones
    const publish=(to)=>{draw();return send({t:"list",open:asking,qs:[...questions.values()].filter(q=>q.shown).map(q=>({id:q.id,text:q.text,votes:q.voters.size}))},to).catch(failed)};
    const receive=(data,p)=>{
      let m;try{m=JSON.parse(new TextDecoder().decode(data))}catch(e){return}
      if(!p)return;
      if(host){
        if(isDoctor(p))return;
        if(m.t==="ans"){if(poll&&!poll.done&&m.id===poll.id&&poll.opts[m.i]!==undefined&&!poll.answers.has(p.identity)){poll.answers.set(p.identity,m.i);drawPoll()}return}
        if(!asking&&m.t==="ask")return;
        if(m.t==="vote"){const q=questions.get(m.id);if(q?.shown){q.voters.add(p.identity);publish()}return}
        const text=String(m.text||"").trim().slice(0,200);
        if(m.t!=="ask"||!text||Date.now()-(lastAsk.get(p.identity)||0)<29000)return;
        lastAsk.set(p.identity,Date.now());
        const id=p.identity+"-"+Date.now();
        questions.set(id,{id,text,name:p.name||"طالب",voters:new Set(),shown:false});
        draw();toast("سؤال جديد");send({t:"got"},[p.identity]).catch(()=>{});
      }else if(isDoctor(p)){
        if(m.t==="list"){
          shown=m.qs;draw();
          if(askBox){askBox.input.disabled=askBox.submit.disabled=!m.open;askBox.input.placeholder=m.open?"اكتب سؤالك…":"الدكتور قافل الأسئلة دلوقتي"}
        }
        if(m.t==="doc"){
          // Only files from the platform's own storage are opened
          doc=typeof m.url==="string"&&m.url.startsWith(sb.supabaseUrl+"/storage/v1/object/public/files/")?{url:m.url,page:+m.page||1}:null;
          drawDoc().catch(failed);
        }
        if(m.t==="pollClear"){poll=null;drawPoll()}
        if(m.t==="poll"){poll={...m,mine:poll?.id===m.id?poll.mine:undefined};drawPoll()}
        if(m.t==="got")toast("سؤالك وصل للدكتور");
      }
    };
    const syncs=[],sync=()=>syncs.forEach(f=>f());
    const control=(on,off,prop,method)=>{
      const b=button(bar,on,async()=>{
        try{await me()[method](!me()[prop])}
        catch(e){
          if(e.name!=="NotReadableError")throw e;
          toast("الكاميرا أو المايك مشغولين في برنامج تاني، اقفله وجرّب تاني");
        }
        sync();
      });
      const f=()=>{b.textContent=me()[prop]?off:on;b.classList.toggle("active",me()[prop])};
      syncs.push(f);return{b,f};
    };
    // A camera that is switched off stays published but muted, so hide its picture
    const placeholder=()=>empty.hidden=!!stage.querySelector("video:not([hidden]),.doc");
    const show=(track,muted)=>{
      const m=track.attach();
      if(track.kind!=="video")return add(screen,m);
      if(track.source==="camera")m.classList.add("cam");
      m.hidden=muted;add(stage,m);placeholder();
    };
    const muting=pub=>{if(pub.kind==="video")pub.track?.attachedElements.forEach(v=>v.hidden=pub.isMuted);placeholder();sync()};
    const drop=track=>{track?.detach().forEach(x=>x.remove());placeholder()};
    room.on(RoomEvent.TrackSubscribed,(track,pub)=>show(track,pub.isMuted))
      .on(RoomEvent.TrackUnsubscribed,drop)
      .on(RoomEvent.TrackMuted,muting).on(RoomEvent.TrackUnmuted,muting)
      .on(RoomEvent.LocalTrackPublished,pub=>{if(pub.track.kind==="video")show(pub.track,false);sync()})
      // Also fires when sharing is stopped from the browser's own bar
      .on(RoomEvent.LocalTrackUnpublished,pub=>{drop(pub.track);sync()})
      // A newcomer gets the questions and the poll already on screen
      .on(RoomEvent.ParticipantConnected,p=>{note(p);draw();if(host)setTimeout(()=>{publish([p.identity]);sendPoll([p.identity]);if(doc)sendDoc([p.identity])},1500)})
      .on(RoomEvent.ParticipantDisconnected,draw)
      .on(RoomEvent.Disconnected,()=>{if(screen.isConnected){cleanup();toast("اللايف انتهى أو الاتصال فصل")}})
      .on(RoomEvent.DataReceived,receive);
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
      add(side,asked.box,people.box);add(body,side);
      control("🎙️ افتح المايك","🔇 اقفل المايك","isMicrophoneEnabled","setMicrophoneEnabled");
      if(navigator.mediaDevices?.getDisplayMedia)control("🖥️ شير سكرين","⏹️ وقّف الشير","isScreenShareEnabled","setScreenShareEnabled");
      else empty.textContent="الشير سكرين محتاج كمبيوتر";
      control("📷 افتح الكاميرا","📷 اقفل الكاميرا","isCameraEnabled","setCameraEnabled");
      const tools=panel("🧰 أدوات القاعة"),form=el("form",null,"poll-form"),fields=["السؤال","اختيار ١","اختيار ٢","اختيار ٣ (اختياري)","اختيار ٤ (اختياري)"].map((label,i)=>{
        const x=el("input");x.placeholder=label;x.maxLength=120;x.required=i<3;x.setAttribute("aria-label",label);add(form,x);return x;
      });
      add(form,el("button","ابعت السؤال","primary"));
      form.onsubmit=e=>{e.preventDefault();const [q,...opts]=fields.map(x=>x.value.trim());if(!q||opts.filter(Boolean).length<2)return toast("اكتب السؤال واختيارين على الأقل");startPoll(q,opts.filter(Boolean));form.reset()};
      tools.box.replaceChildren(el("h3","⚡ سؤال سريع"),form);side.prepend(pollPanel.box,tools.box);
      button(bar,"🤔 فاهمين؟",()=>startPoll("فاهمين؟",["✅ فاهم","❌ مش فاهم"],true));
      const lock=button(bar,"🔒 اقفل الأسئلة",()=>{asking=!asking;lock.textContent=asking?"🔒 اقفل الأسئلة":"🔓 افتح الأسئلة";return publish()});
      const download=()=>{
        // A leading = + - @ would run as a formula in Excel
        const cell=v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
        const rows=[["الاسم","وقت الدخول"],...attended].map(r=>r.map(cell).join(",")).join("\r\n");
        const a=el("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+rows],{type:"text/csv"}));a.download="حضور-"+liveName(live.subject_id)+"-"+new Date().toISOString().slice(0,10)+".csv";a.click();
      };
      button(bar,"📋 كشف الحضور",download);
      const viewer=panel("📄 عرض الملزمة"),pick=el("select"),nav=el("div",null,"doc-nav"),subjectName=db.subjects.find(x=>x.id===live.subject_id)?.name;
      const pdfs=db.files.filter(f=>f.subject===subjectName&&f.path&&/\.pdf$/i.test(f.path));
      pick.setAttribute("aria-label","الملزمة");
      [{title:pdfs.length?"اختار ملزمة…":"مفيش ملفات PDF للمادة دي"},...pdfs].forEach(f=>{const o=el("option",f.title);o.value=f.path?sb.storage.from("files").getPublicUrl(f.path).data.publicUrl:"";add(pick,o)});
      pick.onchange=()=>present(pick.value,1);
      const flip=step=>()=>doc&&present(doc.url,doc.page+step);
      button(nav,"السابق",flip(-1));pageLabel=el("span","—");add(nav,pageLabel);button(nav,"التالي",flip(1));
      button(nav,"اقفل",()=>{pick.value="";pageLabel.textContent="—";return present("")});
      viewer.box.replaceChildren(el("h3","📄 عرض الملزمة"),pick,nav);side.prepend(viewer.box);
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
        if(attended.size)download();
        leave();render();
      };
      button(bar,"إنهاء اللايف",end,"danger");
      // The top button ends the live too, so it cannot be left running by mistake
      exit.textContent="إنهاء اللايف";exit.classList.add("danger");exit.onclick=()=>end().catch(failed);
      const refresh=async()=>token=(await sb.auth.getSession()).data.session?.access_token;
      await refresh();beat=setInterval(refresh,60000);
      addEventListener("beforeunload",warn);addEventListener("pagehide",closing);
    }else{
      const zoom=el("button","⛶ ملء الشاشة","stage-zoom");zoom.type="button";add(stage,zoom);
      const setFull=on=>{stage.classList.toggle("full",on);zoom.textContent=on?"✕ تصغير":"⛶ ملء الشاشة"};
      zoom.onclick=async()=>{
        const on=!stage.classList.contains("full");setFull(on);
        // iPhone has no element full screen, so the CSS class alone covers the page there
        try{
          if(on){await stage.requestFullscreen?.();await window.screen.orientation?.lock?.("landscape")}
          else if(document.fullscreenElement)await document.exitFullscreen();
        }catch(e){}
      };
      stage.onfullscreenchange=()=>{if(!document.fullscreenElement)setFull(false)};
      // Students leave as soon as the live is marked as ended
      beat=setInterval(()=>openLives().then(r=>{if(screen.isConnected&&!r.some(l=>l.id===live.id)){leave();toast("اللايف انتهى")}}).catch(()=>{}),5000);
      const form=el("form",null,"ask"),input=el("input"),submit=el("button","اسأل","primary");
      input.maxLength=200;input.required=true;input.placeholder="اكتب سؤالك…";input.setAttribute("aria-label","سؤالك");
      add(form,input,submit);add(bar,form);add(side,pollPanel.box,asked.box);add(body,side);askBox={input,submit};
      let next=0;
      form.onsubmit=async e=>{
        e.preventDefault();
        const text=input.value.trim(),wait=Math.ceil((next-Date.now())/1000);
        if(!text)return;
        if(wait>0)return toast("استنى "+wait+" ثانية قبل السؤال اللي بعده");
        if(!doctors().length)return toast("الدكتور لسه مدخلش");
        try{await send({t:"ask",text},doctors());next=Date.now()+30000;input.value=""}catch(err){failed(err)}
      };
    }
    room.remoteParticipants.forEach(note);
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
