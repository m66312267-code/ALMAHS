// Study assistant: students ask, admin prepares the PDFs
const aiCall=async body=>{
  const {data,error}=await sb.functions.invoke("ask",{body});
  if(error)throw new Error((await error.context?.json?.().catch(()=>null))?.error||error.message);
  return data;
};
const aiFab=el("button",ADMIN?"🧠 جهّز الملازم":"🤖 اسأل","ai-fab");aiFab.type="button";document.body.append(aiFab);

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
  let device;
  try{device=localStorage.getItem("aiDevice")||crypto.randomUUID();localStorage.setItem("aiDevice",device)}catch(e){device=crypto.randomUUID()}
  const box=el("div",null,"ai-box"),log=el("div",null,"ai-log"),form=el("form"),input=el("input"),send=el("button","ابعت"),close=el("button","✕");
  box.hidden=true;close.type="button";input.required=true;input.maxLength=500;input.placeholder="اسأل من ملازمك…";input.setAttribute("aria-label","سؤالك");
  add(form,input,send);add(box,add(el("header"),el("strong","🤖 مساعد الملازم"),close),el("p","ممكن يغلط، راجع الصفحة المذكورة.","muted"),log,form);document.body.append(box);
  aiFab.onclick=()=>{box.hidden=false;input.focus()};close.onclick=()=>box.hidden=true;
  form.onsubmit=async e=>{
    e.preventDefault();const question=input.value.trim();if(!question)return;
    const bubble=el("div","بدوّر في الملازم…","ai-msg");add(log,el("div",question,"ai-msg mine"),bubble);input.value="";send.disabled=true;
    try{
      const r=await aiCall({question,device});
      bubble.textContent=r.answer;
      // Show only the sources the answer actually cites
      r.sources.filter(s=>r.answer.includes("["+s.n+"]")||r.answer.includes("("+s.n+")")).forEach(s=>{
        const a=el("a","["+s.n+"] "+s.title+" · ص "+s.page);a.href=sb.storage.from("files").getPublicUrl(s.path).data.publicUrl+"#page="+s.page;a.target="_blank";a.rel="noopener";add(bubble,a);
      });
    }catch(err){bubble.textContent=err.message}
    send.disabled=false;log.scrollTop=log.scrollHeight;
  };
}
