// Study assistant "AI بيطري": students ask, admin prepares the PDFs
const aiCall=async body=>{
  const {data,error}=await sb.functions.invoke("ask",{body});
  if(error)throw new Error((await error.context?.json?.().catch(()=>null))?.error||error.message);
  return data;
};
const aiFab=el("button",ADMIN?"🧠 جهّز الملازم":null,ADMIN?"ai-fab":"");aiFab.type="button";
if(ADMIN)document.body.append(aiFab);

if(ADMIN){
  aiFab.onclick=async()=>{
    aiFab.disabled=true;
    try{
      if(!window.pdfjsLib)await new Promise((done,fail)=>{const t=el("script");t.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";t.onload=done;t.onerror=fail;document.head.append(t)});
      pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const files=db.files.filter(f=>f.path&&/\.pdf$/i.test(f.path)),empty=[],bad=[];
      for(const [n,f] of files.entries()){
        aiFab.textContent="بجهّز "+(n+1)+" / "+files.length;
        try{
        const pdf=await pdfjsLib.getDocument({url:sb.storage.from("files").getPublicUrl(f.path).data.publicUrl,isEvalSupported:false}).promise,parts=[];
        for(let page=1;page<=pdf.numPages;page++){
          const text=(await(await pdf.getPage(page)).getTextContent()).items.map(x=>x.str).join(" ").replace(/\s+/g," ").trim();
          for(let i=0;i<text.length&&text.length>40;i+=1300)parts.push({page,content:text.slice(i,i+1500)});
        }
        if(!parts.length){empty.push(f.title);continue}
        // Continue after what is already saved, so a second press costs nothing extra
        const {count}=await aiCall({action:"count",file:f.id});
        for(let i=count;i<parts.length;i+=20)await aiCall({action:"index",file:f.id,first:i===0,parts:parts.slice(i,i+20)});
        }catch(e){console.error(f.title,e);bad.push(f.title)}
      }
      toast(bad.length?"متجهزوش: "+bad.join("، ")+". دوس تاني بعد شوية":empty.length?"خلصت. ملفات صور من غير نص: "+empty.join("، "):"الملازم جاهزة");
    }catch(e){failed(e)}
    aiFab.disabled=false;aiFab.textContent="🧠 جهّز الملازم";
  };
}else{
  // The button sits in the bottom bar, between subjects and exams
  aiFab.dataset.ar="AI بيطري";
  aiFab.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2h2v3h5a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h5V2Zm-2.5 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM9 16v2h6v-2H9Z"/></svg><span>AI بيطري</span>';
  const nav=document.getElementById("nav");nav.insertBefore(aiFab,nav.lastElementChild);
  let device;
  try{device=localStorage.getItem("aiDevice")||crypto.randomUUID();localStorage.setItem("aiDevice",device)}catch(e){device=crypto.randomUUID()}
  const WELCOME="أهلًا يا دكتور 👋\nأنا مساعدك في المذاكرة، اسألني في أي حاجة من ملازمك.\nوقبل ما نبدأ، تحية كبيرة للدكتور محمد فهمي المحص 👑، هو اللي صمم المنصة دي عشان مذاكرتك تبقى أسهل.\nادعيله دعوة حلوة، ويلا بينا نذاكر 📚";
  const box=el("div",null,"ai-box"),log=el("div",null,"ai-log"),form=el("form"),input=el("input"),send=el("button","ابعت"),close=el("button","✕"),wipe=el("button","مسح المحادثة");
  box.hidden=true;close.type=wipe.type="button";input.required=true;input.maxLength=500;input.placeholder="اسأل من ملازمك…";input.setAttribute("aria-label","سؤالك");
  add(form,input,send);add(box,add(el("header"),el("strong","🤖 AI بيطري"),wipe,close),el("p","ممكن يغلط، راجع الصفحة المذكورة.","muted"),log,form);document.body.append(box);

  // The conversation stays on this device until the student clears it
  let chat=[];
  try{chat=JSON.parse(localStorage.getItem("aiChat"))||[]}catch(e){}
  const keep=()=>{try{localStorage.setItem("aiChat",JSON.stringify(chat.slice(-50)))}catch(e){}};
  const answerInto=(bubble,m)=>{
    bubble.textContent=m.a;
    m.sources.forEach(s=>{const a=el("a",s.label);a.href=s.url;a.target="_blank";a.rel="noopener";add(bubble,a)});
  };
  const show=()=>{
    log.replaceChildren(el("div",WELCOME,"ai-msg"));
    chat.forEach(m=>{const bubble=el("div",null,"ai-msg");answerInto(bubble,m);add(log,el("div",m.q,"ai-msg mine"),bubble)});
  };
  show();
  wipe.onclick=()=>{if(send.disabled)return;chat=[];keep();show()};
  aiFab.onclick=()=>{box.hidden=false;log.scrollTop=log.scrollHeight;input.focus()};close.onclick=()=>box.hidden=true;
  form.onsubmit=async e=>{
    e.preventDefault();const question=input.value.trim();if(!question||send.disabled)return;
    const bubble=el("div","بدوّر في الملازم…","ai-msg");add(log,el("div",question,"ai-msg mine"),bubble);input.value="";send.disabled=true;
    try{
      const r=await aiCall({question,device});
      // Show only the sources the answer actually cites
      const m={q:question,a:r.answer,sources:r.sources.filter(s=>r.answer.includes("["+s.n+"]")||r.answer.includes("("+s.n+")")).map(s=>({
        label:"["+s.n+"] "+s.title+" · ص "+s.page,url:sb.storage.from("files").getPublicUrl(s.path).data.publicUrl+"#page="+s.page}))};
      answerInto(bubble,m);chat.push(m);keep();
    }catch(err){bubble.textContent=err.message}
    send.disabled=false;log.scrollTop=log.scrollHeight;
  };
}
