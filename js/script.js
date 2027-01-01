const TYPES=["نظري","عملي","ملخصات","ريكوردات"];
const OLD_TYPE="امتحانات سابقة"; // still listed while files of this type exist
const sb=supabase.createClient("https://tlselgtyuersdrcwuouw.supabase.co","sb_publishable_vLpGMpbnDeeEn33ZUnu0tw_fEBCUeYr");
const ADMIN=document.body.hasAttribute("data-admin");
let db={subjects:[],files:[],exams:[],news:[],site:{}},signedIn=false;

// Throws on a Supabase error so callers can show it
async function ok(request){const {data,error}=await request;if(error)throw error;return data}
async function load(){
  const [subjects,files,exams,news,site]=await Promise.all(["subjects","files","exams","news","site"].map(t=>ok(sb.from(t).select("*").order("id"))));
  const nameOf=id=>(subjects.find(x=>x.id===id)||{}).name;
  const named=x=>({...x,subject:nameOf(x.subject_id)});
  if(files.some(f=>f.type===OLD_TYPE)&&!TYPES.includes(OLD_TYPE))TYPES.push(OLD_TYPE);
  db={subjects,files:files.map(named),exams:exams.map(named),news,site:site[0]||{}};
}
async function refresh(message){await load();render();toast(message)}
const failed=e=>{console.error(e);toast("حصلت مشكلة: "+e.message)};
const idOf=n=>db.subjects.find(s=>s.name===n).id;
const insert=(table,row)=>ok(sb.from(table).insert(row));
// Row-level security can block a change without an error, so check that a row came back
const changed=async request=>{if(!(await ok(request.select())).length)throw new Error("متنفذش، راجع الصلاحيات")};
const update=(table,id,row)=>changed(sb.from(table).update(row).eq("id",id));
const removeRow=(table,id)=>changed(sb.from(table).delete().eq("id",id));
const removeFiles=paths=>paths.length?ok(sb.storage.from("files").remove(paths)):null;
const names=()=>db.subjects.map(s=>s.name);
const arName=n=>(db.subjects.find(s=>s.name===n)||{}).ar||n;

// Files are shown in the order the admin chose
const byOrder=(a,b)=>(a.position||0)-(b.position||0)||a.id-b.id;
const groupOf=(subject,type)=>db.files.filter(f=>f.subject===subject&&f.type===type).sort(byOrder);
let pick={}; // subject and section chosen in the files tab
async function move(items,from,to){
  const next=[...items];next.splice(to,0,...next.splice(from,1));
  try{
    for(let i=0;i<next.length;i++)if(next[i].position!==i+1)await update("files",next[i].id,{position:i+1});
    await refresh("الترتيب اتحفظ");
  }catch(e){failed(e)}
}

// Shrinks a subject image before saving it
async function shrink(file){
  const bmp=await createImageBitmap(file),c=el("canvas"),k=Math.min(1,480/bmp.width);
  c.width=bmp.width*k;c.height=bmp.height*k;c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return c.toDataURL("image/jpeg",.8);
}
function art(sub){
  const i=el("i",sub.img?"":config().icon);
  if(sub.img)i.style.backgroundImage='url("'+sub.img+'")';
  return i;
}
function confirmButton(label,action){
  const b=el("button",label);
  b.onclick=()=>{
    if(!b.dataset.sure){b.dataset.sure=1;b.textContent="تأكيد المسح";setTimeout(()=>{delete b.dataset.sure;b.textContent=label},3000);return}
    action();
  };
  return b;
}
let page=ADMIN?"admin":"home",subject=null,kind=null,tab="overview";
function toast(msg){const t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");clearTimeout(t.timer);t.timer=setTimeout(()=>t.classList.remove("show"),2500)}
const view=document.getElementById("view");
const root=document.documentElement;
const T=ar=>ar; // Arabic only

// Platform settings live in site.settings; anything missing falls back to these
const PEOPLE=[
  {show:true,name:"محمد فهمي المحص",role:"تصميم وبرمجة",wa:"https://wa.me/201063786533",label:"البروفايل",link:"https://my-portfolio-eight-nu-74.vercel.app/",img:""},
  {show:true,name:"علي نجم",role:"القائم بأعمال المنصة",wa:"https://wa.me/201015739263",label:"",link:"",img:""}];
const SECTIONS={stories:"دواير المواد",next:"الامتحان الجاي",news:"الإعلانات",files:"أحدث الملفات"};
function config(){
  const c=db.site.settings||{};
  return {logo:c.logo||"VET",icon:c.icon||"🐾",
    order:c.order||Object.keys(SECTIONS),hidden:c.hidden||[],
    pinned:c.pinned||null,msg:{on:false,title:"",text:"",until:"",...c.msg},maint:{on:false,text:"",...c.maint},
    tools:c.tools||TOOLS,
    people:PEOPLE.map((p,i)=>({...p,...(c.people||[])[i]}))};
}
const TOOLS=[
  {on:true,icon:"📚",name:"Merck Veterinary Manual",url:"https://www.merckvetmanual.com",text:"مرجع للأمراض البيطرية وتشخيصها وعلاجها."},
  {on:true,icon:"🔬",name:"Histology Guide",url:"https://histologyguide.com",text:"شرايح هستولوجي تكبّرها وتتنقل فيها كأنك على الميكروسكوب."},
  {on:true,icon:"🧠",name:"Anki",url:"https://apps.ankiweb.net",text:"كروت مراجعة بتفكرك بالمعلومة قبل ما تنساها."},
  {on:true,icon:"🔎",name:"PubMed",url:"https://pubmed.ncbi.nlm.nih.gov",text:"بحث في الأبحاث العلمية المنشورة."}];
const shownTools=()=>config().tools.filter(t=>t.on&&isUrl(t.url));
const isUrl=u=>/^https?:\/\//i.test(u||"");

// Builds elements with textContent, so typed text is never run as HTML
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function add(parent,...kids){parent.append(...kids);return parent}
const today=()=>new Date(new Date().toDateString());
const day=d=>new Date(d+"T00:00");
const locale=()=>T("ar-EG","en-GB");
const KINDS={"نظري":"Theory","عملي":"Practical","ملخصات":"Summaries","امتحانات سابقة":"Past exams"};
const kindName=k=>T(k,KINDS[k]||k);
const nice=d=>day(d).toLocaleDateString(locale(),{weekday:"long",day:"numeric",month:"long"});
const upcoming=()=>db.exams.filter(e=>day(e.date)>=today()).sort((a,b)=>a.date.localeCompare(b.date));
const empty=t=>el("p",t,"card muted");

function card(title,sub,list,item,url){
  const box=el("div",null,"card row"),info=el("div");
  const head=url?el("a",title):el("strong",title);
  if(url){head.href=url;head.target="_blank";head.rel="noopener"}
  add(info,head);
  if(sub)add(info,el("div",sub,"muted"));
  add(box,info);
  if(page==="admin"){
    const edit=el("button","تعديل");edit.onclick=()=>box.replaceWith(editForm(list,item));add(box,edit);
  }
  if(page==="admin")add(box,confirmButton("مسح",async()=>{
    try{
      if(item.path)await removeFiles([item.path]);
      await removeRow(list,item.id);await refresh("اتمسح");
    }catch(e){failed(e)}
  }));
  return box;
}
const examCard=e=>{
  const box=card(e.subject,arName(e.subject)+" · "+e.kind+" · "+nice(e.date),"exams",e);
  const d=el("div",null,"date");
  add(d,el("b",day(e.date).toLocaleDateString("ar-EG",{day:"numeric"})),el("span",day(e.date).toLocaleDateString("ar-EG",{month:"short"})));
  box.prepend(d);return box;
};
const newsCard=n=>card(n.text,"","news",n);
// Uploaded files get "open" and "download"; outside links only get "open"
const ICONS={open:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',down:'<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/>'};
function link(label,url,icon,cls){
  const a=el("a",null,cls);a.href=url;a.target="_blank";a.rel="noopener";a.title=label;a.setAttribute("aria-label",label);
  a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[icon]+'</svg>';
  return a;
}
// Audio player for lecture recordings; remembers where this device stopped
function player(f,src){
  const box=el("div",null,"player"),audio=el("audio"),bar=el("div",null,"order"),key="audio:"+f.id;
  audio.controls=true;audio.preload="none";audio.src=src;
  let speed=1;
  const button=(text,run)=>{const b=el("button",text);b.type="button";b.onclick=()=>run(b);add(bar,b)};
  button("رجّع 10 ث",()=>audio.currentTime=Math.max(0,audio.currentTime-10));
  button("قدّم 10 ث",()=>audio.currentTime+=10);
  button("السرعة 1x",b=>{speed=speed>=2?1:speed+.25;audio.playbackRate=audio.defaultPlaybackRate=speed;b.textContent="السرعة "+speed+"x"});
  audio.onloadedmetadata=()=>{try{const t=+localStorage.getItem(key);if(t<audio.duration-5)audio.currentTime=t}catch(e){}};
  audio.ontimeupdate=()=>{try{localStorage.setItem(key,audio.currentTime)}catch(e){}};
  // A link that is not a direct audio file cannot play here; the open button still works
  audio.onerror=()=>box.replaceChildren(el("div","التسجيل مش بيشتغل هنا، دوس فتح","muted"));
  add(box,audio,bar);return box;
}
// Only one recording plays at a time
document.addEventListener("play",e=>document.querySelectorAll("audio").forEach(a=>{if(a!==e.target)a.pause()}),true);
const fileCard=f=>{
  const open=f.path?sb.storage.from("files").getPublicUrl(f.path).data.publicUrl:f.url;
  const box=card(f.title,page==="subjects"?"":f.subject+" · "+kindName(f.type),"files",f,open);
  box.classList.add("file");
  const actions=el("div",null,"file-actions");
  add(actions,link(T("فتح","Open"),open,"open","file-btn"));
  if(f.path)add(actions,link(T("تنزيل","Download"),f.url,"down","file-btn main"));
  box.firstChild.after(actions);
  if(f.type==="ريكوردات")actions.before(player(f,open));
  // Each subject gets its own color so the eye catches it
  if(page!=="subjects"){
    const sub=el("div",null,"file-meta"),tag=el("span",f.subject,"subject-tag");
    tag.style.setProperty("--hue",(f.subject_id*67+190)%360);
    add(sub,tag,el("span",kindName(f.type),"muted"));
    box.firstChild.querySelector("div").replaceWith(sub);
  }
  if(page==="admin"){
    const pin=el("button",f.featured?"★ ظاهر في الرئيسية":"☆ اعرضه في الرئيسية",f.featured?"primary":"");
    pin.onclick=async()=>{
      try{
        const rows=await ok(sb.from("files").update({featured:!f.featured}).eq("id",f.id).select());
        if(!rows.length)return toast("متحفظش، راجع صلاحية التعديل على جدول files");
        await refresh("اتحفظ");
      }catch(e){failed(e)}
    };
    actions.after(pin);
  }
  return box;
};

function form(title,fields,onSubmit){
  const f=el("form",null,"card");
  add(f,el("h2",title));
  fields.forEach(([name,label,type,options])=>{
    const i=el(options?"select":"input");
    i.name=name;i.required=!["url","file","img","time"].includes(name);i.setAttribute("aria-label",label);
    if(options)options.forEach(o=>add(i,el("option",o)));
    else{i.type=type;i.placeholder=label;if(name==="img")i.accept="image/*"}
    if(type==="file")add(f,el("div",label,"muted"));
    if(type==="date"||type==="time")add(f,el("div",label,"muted"));
    add(f,i);
  });
  add(f,el("button","إضافة","primary"));
  f.onsubmit=async ev=>{
    ev.preventDefault();const button=f.querySelector("button");button.disabled=true;
    try{
      const error=await onSubmit(Object.fromEntries(new FormData(f)));
      if(error)toast(error);else await refresh("اتحفظ");
    }catch(e){failed(e)}
    button.disabled=false;
  };
  return f;
}

// Edits a file, exam or announcement in place
function editForm(table,item){
  const f=el("form",null,"card settings");
  const field=(label,value,type,options,required=true)=>{
    const i=el(options?"select":"input"),w=el("label",null,"field");
    if(options)options.forEach(o=>add(i,el("option",o)));else i.type=type;
    i.value=value||"";i.required=required;add(w,el("span",label,"muted"),i);add(f,w);return i;
  };
  let row;
  if(table==="news"){
    const text=field("نص الإعلان",item.text,"text");row=()=>({text:text.value.trim()});
  }else if(table==="exams"){
    const s=field("المادة",item.subject,null,names()),k=field("النوع",item.kind,null,["نظري","عملي"]),d=field("تاريخ الامتحان",item.date,"date"),t=field("ميعاد الامتحان",(item.time||"").slice(0,5),"time",null,false);
    row=()=>({subject_id:idOf(s.value),kind:k.value,date:d.value,time:t.value||null});
  }else{
    const s=field("المادة",item.subject,null,names()),k=field("القسم",item.type,null,TYPES),n=field("اسم الملف",item.title,"text"),u=item.path?null:field("اللينك",item.url,"url");
    row=()=>{
      const r={subject_id:idOf(s.value),type:k.value,title:n.value.trim()};
      // An uploaded file keeps its download link named after the new title
      r.url=u?u.value.trim():sb.storage.from("files").getPublicUrl(item.path,{download:r.title+(item.path.match(/\.[a-z0-9]+$/i)||[""])[0]}).data.publicUrl;
      return r;
    };
  }
  const save=el("button","حفظ التعديل","primary"),cancel=el("button","إلغاء");cancel.type="button";cancel.onclick=render;
  add(f,save,cancel);
  f.onsubmit=async ev=>{
    ev.preventDefault();save.disabled=true;
    try{await update(table,item.id,row());await refresh("اتعدّل")}catch(e){failed(e);save.disabled=false}
  };
  return f;
}

// Live countdown; stops itself once the box leaves the page
function countdown(target){
  const box=el("span",null,"timer"),units=[T("يوم","days"),T("ساعة","hrs"),T("دقيقة","min"),T("ثانية","sec")];
  const nums=units.map(u=>{const cell=el("span"),n=el("b");add(cell,n,el("small",u));add(box,cell);return n});
  const tick=()=>{
    const t=Math.max(0,Math.floor((target-Date.now())/1000));
    [t/86400,t%86400/3600,t%3600/60,t%60].forEach((v,i)=>nums[i].textContent=String(Math.floor(v)).padStart(2,"0"));
  };
  tick();
  const id=setInterval(()=>box.isConnected?tick():clearInterval(id),1000);
  return box;
}

const pages={
  tools(){
    const back=el("button","رجوع للرئيسية","tools-back"),grid=el("div",null,"tools-grid");
    back.onclick=()=>history.back();
    shownTools().forEach(t=>{
      const a=el("a",null,"tool");a.href=t.url;a.target="_blank";a.rel="noopener";
      add(a,el("span",t.icon||"✦","tool-icon"),el("strong",t.name),el("p",t.text),el("span","افتح الموقع","tool-go"));
      add(grid,a);
    });
    add(view,add(el("section",null,"tools"),back,el("h1","أدوات الدكتور"),el("p","مواقع مختارة تساعدك في المذاكرة","tools-sub"),grid.children.length?grid:el("p","مفيش أدوات دلوقتي.")));
  },
  home(){
    const c=config(),h=new Date().getHours();
    const hello=h>=5&&h<12?"صباح الخير يا دكتور":"مساء الخير يا دكتور";
    const date=new Date().toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"});
    add(view,add(el("div",null,"greet"),add(el("div"),el("h1",hello),el("p",date+" · "+(db.site.title1||"")+" "+(db.site.title2||""),"muted")),el("span",c.icon,"greet-paw")));
    const parts={
      stories(){
        const stories=el("div",null,"stories");
        db.subjects.forEach(x=>{
          const b=el("button",null,"story");add(b,art(x),el("span",x.ar));
          b.onclick=()=>{page="subjects";subject=x.name;kind=null;render()};add(stories,b);
        });
        add(view,stories);
      },
      next(){
        const next=upcoming()[0];
        if(!next)return add(view,empty("مفيش امتحانات متسجلة لسه."));
        const left=Math.round((day(next.date)-today())/864e5);
        const sub=db.subjects.find(x=>x.name===next.subject);
        const target=new Date(next.date+"T"+(next.time||"00:00"));
        const box=el("button",null,"card next-exam"+(left<=3?" soon":""));
        const when=next.kind+" · "+nice(next.date)+(next.time?" · "+target.toLocaleTimeString("ar-EG",{hour:"numeric",minute:"2-digit"}):"");
        add(box,art(sub),add(el("span"),el("span","الامتحان الجاي"),el("strong",sub.ar),el("span",when)),target>new Date()?countdown(target):el("b","النهارده، بالتوفيق"));
        box.onclick=()=>{page="subjects";subject=next.subject;kind=null;render()};
        add(view,box);
      },
      news(){
        const pin=db.news.find(n=>n.id===c.pinned);
        const list=[...(pin?[{...pin,text:"📌 "+pin.text}]:[]),...db.news.filter(n=>n!==pin).reverse()].slice(0,3);
        add(view,el("h2","آخر الإعلانات"),...(list.length?list.map(newsCard):[empty("مفيش إعلانات.")]));
      },
      files(){
        const picked=db.files.filter(f=>f.featured).reverse();
        if(picked.length)add(view,el("h2","أحدث الملفات"),...picked.map(fileCard));
      }
    };
    c.order.filter(k=>parts[k]&&!c.hidden.includes(k)).forEach(k=>parts[k]());
  },
  subjects(){
    if(!subject){
      const grid=el("div",null,"grid");
      db.subjects.forEach(sub=>{const b=el("button",null,"subject card");
        add(b,art(sub),el("strong",sub.ar),el("div",sub.name,"muted"),el("div","الملفات: "+db.files.filter(f=>f.subject===sub.name).length,"muted"));
        b.onclick=()=>{subject=sub.name;kind=null;render()};add(grid,b)});
      add(view,el("h1",T("المواد","Subjects")),grid);return;
    }
    const sub=db.subjects.find(x=>x.name===subject);
    const mine=db.files.filter(f=>f.subject===subject);
    const back=el("button",T("→ كل المواد","← All subjects"),"back");back.onclick=()=>{subject=null;render()};
    add(view,back,el("h1",root.lang==="ar"&&sub?sub.ar:subject,"subject-title"));
    // Start on the first section that has files
    if(!kind)kind=TYPES.find(t=>mine.some(f=>f.type===t))||TYPES[0];
    const en=["Theory","Practical","Summaries","Past exams"],bar=el("div",null,"kinds");
    TYPES.forEach((t,i)=>{
      const btn=el("button",T(t,en[i]));
      add(btn,el("small",String(mine.filter(f=>f.type===t).length)));
      btn.setAttribute("aria-pressed",t===kind);
      btn.onclick=()=>{kind=t;render()};add(bar,btn);
    });
    const list=mine.filter(f=>f.type===kind).sort(byOrder);
    add(view,bar,...(list.length?list.map(fileCard):[empty(T("لسه مفيش حاجة هنا.","Nothing here yet."))]));
  },
  exams(){
    add(view,el("h1",T("الجدول","Schedule")));
    const url=db.site.schedule;
    if(!url){add(view,empty(T("الجدول لسه منزلش.","No schedule yet.")));return}
    const zoom=el("a",null,"schedule"),img=el("img");
    img.src=url;img.alt=T("صورة الجدول","Schedule image");zoom.href=url;zoom.target="_blank";zoom.rel="noopener";
    add(zoom,img);
    add(view,zoom,link(T("تنزيل الجدول","Download schedule"),url+"?download=schedule"+url.slice(url.lastIndexOf(".")),"down","file-btn main schedule-down"));
  },
  admin(){
    if(!signedIn){
      const f=el("form",null,"card login"),email=el("input"),pass=el("input");
      email.type="email";email.placeholder="الإيميل";pass.type="password";pass.placeholder="الباسورد";
      email.required=pass.required=true;
      add(f,el("h2","دخول الأدمن"),email,pass,el("button","دخول","primary"));
      f.onsubmit=async ev=>{
        ev.preventDefault();
        const {error}=await sb.auth.signInWithPassword({email:email.value.trim(),password:pass.value});
        if(error)return toast("مقدرتش أدخلك: "+error.message);
        await checkAdmin();render();
      };
      add(view,f);return;
    }
    const out=el("button","تسجيل خروج");out.onclick=async()=>{await sb.auth.signOut();signedIn=false;unlocked=false;render()};
    add(view,el("h1",T("لوحة التحكم","Dashboard")),out);
    const bar=el("div",null,"tabs");
    [["overview","نظرة عامة"],["subjects","المواد"],["settings","الإعدادات"],["files","الملفات"],["exams","الجدول"],["news","الإعلانات"],["lives","اللايفات"]].filter(([id])=>!mySubjects||id==="lives").forEach(([id,name])=>{
      const b=el("button",name,id===tab?"primary":"");b.onclick=()=>{tab=id;unlocked=false;render()};add(bar,b);
    });
    add(view,bar);
    if(mySubjects)tab="lives";
    if(tab==="lives"){add(view,livesTab());return}
    if(tab==="overview"){
      const k=el("div",null,"grid");
      [[db.files.length,"ملفات"],[upcoming().length,"امتحانات جاية"],[db.news.length,"إعلانات"]].forEach(([n,t])=>add(k,add(el("div",null,"card"),el("b",String(n),"kpi"),el("div",t,"muted"))));
      add(view,k);return;
    }
    if(tab==="settings"){add(view,unlocked?settingsForm():lockForm());return}
    if(tab==="subjects"){
      const taken=n=>names().some(x=>x.toLowerCase()===n.toLowerCase());
      add(view,form("مادة جديدة",[["name","الاسم بالإنجليزي","text"],["ar","الاسم بالعربي","text"],["img","صورة المادة","file"]],async v=>{
        if(taken(v.name))return "المادة موجودة";
        await insert("subjects",{name:v.name,ar:v.ar,img:v.img.size?await shrink(v.img):""})}));
      db.subjects.forEach(sub=>{
        const row=el("div",null,"card subject-edit"),ar=el("input"),img=el("input");
        ar.value=sub.ar;ar.setAttribute("aria-label","الاسم بالعربي");
        ar.onchange=async()=>{try{await update("subjects",sub.id,{ar:ar.value.trim()||sub.ar});await refresh("اتحفظ")}catch(e){failed(e)}};
        img.type="file";img.accept="image/*";img.setAttribute("aria-label","صورة المادة");
        img.onchange=async()=>{if(!img.files[0])return;try{await update("subjects",sub.id,{img:await shrink(img.files[0])});await refresh("الصورة اتغيرت")}catch(e){failed(e)}};
        add(row,art(sub),el("strong",sub.name),ar,img,confirmButton("مسح المادة وملفاتها",async()=>{
          try{
            await removeFiles(db.files.filter(f=>f.subject===sub.name&&f.path).map(f=>f.path));
            await removeRow("subjects",sub.id);await refresh("اتمسحت");
          }catch(e){failed(e)}
        }));
        add(view,row);
      });
      return;
    }
    const forms={
      files:()=>form("ملف أو ملخص",[["subject","المادة",null,names()],["type","القسم",null,TYPES],["title","اسم الملف","text"],["file","ارفع ملف من جهازك","file"],["url","أو حط لينك","url"]],async v=>{
        const item={subject_id:idOf(v.subject),type:v.type,title:v.title};
        if(v.file.size>50*1024*1024)return "الملف أكبر من 50 ميجا، اضغطه الأول";
        if(v.file.size){
          const ext=(v.file.name.match(/\.[a-z0-9]+$/i)||[""])[0];
          item.path=Date.now()+ext;
          await ok(sb.storage.from("files").upload(item.path,v.file));
          item.url=sb.storage.from("files").getPublicUrl(item.path,{download:v.title+ext}).data.publicUrl;
        }else if(/^https?:\/\//i.test(v.url))item.url=v.url;
        else return "ارفع ملف أو حط لينك";
        if(db.files.some(f=>"position" in f))item.position=1+Math.max(0,...groupOf(v.subject,v.type).map(f=>f.position||0));
        await insert("files",item)}),
      exams:()=>form("امتحان",[["subject","المادة",null,names()],["kind","النوع",null,["نظري","عملي"]],["date","تاريخ الامتحان","date"],["time","ميعاد الامتحان","time"]],async v=>{await insert("exams",{subject_id:idOf(v.subject),kind:v.kind,date:v.date,...(v.time&&{time:v.time})})}),
      news:()=>form("إعلان جديد",[["text","نص الإعلان","text"]],async v=>{await insert("news",{text:v.text})})
    };
    const make={files:fileCard,exams:examCard,news:newsCard}[tab];
    const list=el("div");add(list,...(db[tab].length?db[tab].map(make):[empty("مفيش حاجة مضافة لسه.")]));
    const search=el("input");search.type="search";search.placeholder="ابحث...";search.setAttribute("aria-label","بحث");
    search.oninput=()=>{const q=search.value.toLowerCase();[...list.children].forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(q))};
    if(tab==="exams")add(view,scheduleBox(),el("h2","مواعيد العداد"));
    const adding=forms[tab]();
    add(view,adding,search,list);
    if(tab!=="files")return;
    const s=adding.elements.subject,t=adding.elements.type;
    if(names().includes(pick.subject))s.value=pick.subject;
    if(pick.type)t.value=pick.type;
    const draw=()=>{
      pick={subject:s.value,type:t.value};search.value="";
      const items=groupOf(s.value,t.value);
      list.replaceChildren(el("h2",t.value+" · "+arName(s.value)+" ("+items.length+")"),...(items.length?items.map((item,i)=>{
        const card=fileCard(item),bar=el("div",null,"order");
        [["▲ لفوق",i-1],["▼ لتحت",i+1]].forEach(([text,to])=>{
          const b=el("button",text);b.disabled=to<0||to>=items.length;
          b.onclick=()=>{bar.querySelectorAll("button").forEach(x=>x.disabled=true);move(items,i,to)};add(bar,b);
        });
        add(card,bar);return card;
      }):[empty("مفيش ملفات في القسم ده لسه.")]));
    };
    s.onchange=t.onchange=draw;draw();
  }
};

// Settings ask for their own password every time the tab is opened; Supabase checks it
let unlocked=false;
function lockForm(){
  const f=el("form",null,"card login"),pass=el("input"),button=el("button","فتح الإعدادات","primary");
  pass.type="password";pass.required=true;pass.placeholder="باسورد الإعدادات";pass.autocomplete="off";pass.setAttribute("aria-label",pass.placeholder);
  add(f,el("h2","الإعدادات مقفولة"),pass,button);
  f.onsubmit=async ev=>{
    ev.preventDefault();button.disabled=true;
    try{
      if(await ok(sb.rpc("check_settings_password",{p:pass.value}))===true){unlocked=true;return render()}
      toast("الباسورد غلط");pass.value="";
    }catch(e){failed(e)}
    button.disabled=false;
  };
  return f;
}
function settingsForm(){
  const c=config(),f=el("form",null,"card settings");
  const field=(label,value,type="text")=>{
    const i=el(type==="area"?"textarea":"input"),w=el("label",null,type==="checkbox"?"check":"field");
    if(type!=="area")i.type=type;
    if(type==="checkbox")i.checked=value;else if(type!=="file")i.value=value;
    if(type==="file")i.accept="image/*";
    add(w,...(type==="checkbox"?[i,el("span",label)]:[el("span",label,"muted"),i]));
    add(f,w);return i;
  };
  const head=t=>add(f,el("h2",t));
  if(db.site.id&&!("settings" in db.site))add(f,el("p","لازم تشغّل أمر SQL الأول، وإلا الحفظ مش هيشتغل.","muted"));
  head("الهوية");
  const logo=field("اسم المنصة",c.logo),icon=field("الأيقونة (إيموجي)",c.icon);
  const t1=field("السطر الأول",db.site.title1||""),t2=field("السطر التاني",db.site.title2||"");
  const color=field("لون الموقع",db.site.color||"#6c8cff","color");
  head("الرئيسية");
  const rows=[...c.order,...Object.keys(SECTIONS).filter(k=>!c.order.includes(k))].map((k,n)=>({k,
    on:field("إظهار "+SECTIONS[k],!c.hidden.includes(k),"checkbox"),pos:field("ترتيب "+SECTIONS[k],n+1,"number")}));
  head("رسالة مهمة");
  const msgOn=field("تشغيل الرسالة",c.msg.on,"checkbox"),msgTitle=field("عنوان الرسالة",c.msg.title),msgText=field("نص الرسالة",c.msg.text,"area");
  const msgUntil=field("تختفي بعد (سيبها فاضية لو مفيش ميعاد)",c.msg.until,"datetime-local");
  head("تثبيت إعلان");
  const pinned=el("select"),pinBox=el("label",null,"field");pinned.setAttribute("aria-label","الإعلان المثبت");
  [{id:"",text:"من غير تثبيت"},...db.news].forEach(n=>{const o=el("option",n.text);o.value=n.id;add(pinned,o)});
  pinned.value=c.pinned||"";add(pinBox,el("span","الإعلان المثبت","muted"),pinned);add(f,pinBox);
  const people=c.people.map((p,n)=>{
    head("كارت "+(n+1));
    return {old:p,show:field("إظهار الكارت",p.show,"checkbox"),name:field("الاسم",p.name),role:field("الوظيفة",p.role),
      wa:field("لينك الواتساب",p.wa,"url"),label:field("اسم اللينك التاني",p.label),link:field("اللينك التاني",p.link,"url"),file:field("تغيير الصورة","","file")};
  });
  head("الأدوات");
  const toolList=el("div",null,"tool-rows"),more=el("button","إضافة موقع");more.type="button";
  const toolRow=t=>{
    const box=el("details",null,"tool-row"),title=el("summary",t.name||"موقع جديد"),inputs={};
    add(box,title);box.open=!t.name;
    [["name","اسم الموقع","text"],["url","اللينك","url"],["text","شرح صغير","text"],["icon","الأيقونة (إيموجي)","text"],["on","إظهار","checkbox"]].forEach(([k,label,type])=>{
      const i=el("input"),w=el("label",null,type==="checkbox"?"check":"field");i.type=type;
      if(type==="checkbox")i.checked=t.on;else i.value=t[k]||"";
      i.required=k==="name"||k==="url";inputs[k]=i;
      add(w,...(type==="checkbox"?[i,el("span",label)]:[el("span",label,"muted"),i]));add(box,w);
    });
    const bar=el("div",null,"order"),button=(text,run)=>{const b=el("button",text);b.type="button";b.onclick=run;add(bar,b)};
    button("▲ لفوق",()=>box.previousElementSibling?.before(box));
    button("▼ لتحت",()=>box.nextElementSibling?.after(box));
    button("مسح",()=>box.remove());
    box.read=()=>({on:inputs.on.checked,name:inputs.name.value.trim(),url:inputs.url.value.trim(),text:inputs.text.value.trim(),icon:inputs.icon.value.trim()});
    add(box,bar);add(toolList,box);
    inputs.name.oninput=()=>title.textContent=inputs.name.value||"موقع جديد";
  };
  c.tools.forEach(toolRow);more.onclick=()=>toolRow({on:true});
  const group=el("details",null,"tool-group");add(group,el("summary","مواقع الأدوات"),toolList,more);add(f,group);
  // A required field inside a closed panel must be opened, or saving fails silently
  f.addEventListener("invalid",e=>{for(let d=e.target.closest("details");d;d=d.parentElement.closest("details"))d.open=true},true);
  head("وضع الصيانة");
  const mOn=field("قفل المنصة للصيانة",c.maint.on,"checkbox"),mText=field("رسالة الصيانة",c.maint.text,"area");
  const button=el("button","حفظ","primary"),look=el("button","معاينة المنصة");look.type="button";add(f,look,button);
  const collect=async()=>{
      const list=[];
      for(const p of people)list.push({show:p.show.checked,name:p.name.value.trim()||p.old.name,role:p.role.value.trim(),wa:p.wa.value.trim(),
        label:p.label.value.trim(),link:p.link.value.trim(),img:p.file.files[0]?await shrink(p.file.files[0]):p.old.img});
      const settings={logo:logo.value.trim(),icon:icon.value.trim(),
        order:[...rows].sort((a,b)=>a.pos.value-b.pos.value).map(r=>r.k),hidden:rows.filter(r=>!r.on.checked).map(r=>r.k),
        pinned:db.news.find(n=>String(n.id)===pinned.value)?.id??null,
        msg:{on:msgOn.checked,title:msgTitle.value.trim(),text:msgText.value.trim(),until:msgUntil.value},maint:{on:mOn.checked,text:mText.value.trim()},people:list,tools:[...toolList.children].map(b=>b.read())};
      return {id:1,title1:t1.value.trim(),title2:t2.value.trim(),color:color.value,settings};
  };
  look.onclick=async()=>{try{preview(await collect())}catch(e){failed(e)}};
  f.onsubmit=async ev=>{
    ev.preventDefault();button.disabled=true;
    try{
      await changed(sb.from("site").upsert(await collect()));
      await refresh("اتحفظ");
    }catch(e){failed(e);button.disabled=false}
  };
  return f;
}
// Shows the platform with the unsaved settings, in this browser only
function preview(site){
  sessionStorage.setItem("preview",JSON.stringify(site));
  const box=el("div",null,"preview"),close=el("button","إغلاق المعاينة","primary"),frame=el("iframe");
  frame.src="index.html?preview";frame.title="معاينة المنصة";
  close.onclick=()=>{box.remove();sessionStorage.removeItem("preview")};
  add(box,close,frame);document.body.append(box);
}
// Logo and footer cards, taken from the settings
function brand(c){
  document.querySelector(".logo").replaceChildren(c.logo,el("span",".","dot"));
  document.querySelectorAll(".dev-person").forEach((box,i)=>{
    const p=c.people[i];box.hidden=!p.show;
    const img=box.querySelector("img");if(p.img)img.src=p.img;img.alt=p.name;
    box.querySelector("strong").textContent=p.name;box.querySelector("small").textContent=p.role;
    box.querySelector(".dev-links").replaceChildren(...[["واتساب",p.wa],[p.label,p.link]].filter(([t,u])=>t&&isUrl(u)).map(([t,u])=>{
      const a=el("a",t);a.href=u;a.target="_blank";a.rel="noopener";return a;
    }));
  });
}
// Floating glass message, shown once each time a student opens the platform
let msgShown=false;
function popup({on,title,text,until}){
  if(msgShown||!on||(until&&new Date(until)<new Date())||!(title||text))return;
  msgShown=true;
  const box=el("div",null,"glass-msg"),close=el("button","تمام","primary");
  box.setAttribute("role","dialog");box.setAttribute("aria-label",title||"رسالة مهمة");
  close.onclick=()=>box.remove();
  add(box,el("strong",title||"رسالة مهمة"),el("p",text),close);
  document.body.append(box);
}

// The schedule image lives in storage; its link is saved in site.schedule
async function saveSchedule(url){
  const old=db.site.schedule;
  const rows=await ok(sb.from("site").update({schedule:url}).eq("id",1).select());
  if(!rows.length)await insert("site",{id:1,schedule:url});
  if(old)await removeFiles([old.split("/").pop()]);
}
function scheduleBox(){
  const box=el("div",null,"card"),input=el("input");
  input.type="file";input.accept="image/*";input.setAttribute("aria-label","صورة الجدول");
  add(box,el("h2","صورة الجدول"),input);
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    input.disabled=true;
    try{
      const path="schedule-"+Date.now()+(file.name.match(/\.[a-z0-9]+$/i)||[".jpg"])[0];
      await ok(sb.storage.from("files").upload(path,file));
      await saveSchedule(sb.storage.from("files").getPublicUrl(path).data.publicUrl);
      await refresh("الجدول اترفع");
    }catch(e){failed(e);input.disabled=false}
  };
  if(db.site.schedule){
    const img=el("img");img.src=db.site.schedule;img.alt="الجدول الحالي";img.className="schedule-preview";
    add(box,img,confirmButton("مسح صورة الجدول",async()=>{try{await saveSchedule(null);await refresh("اتمسح")}catch(e){failed(e)}}));
  }
  return box;
}
const fab=el("button",null,"tools-fab");fab.type="button";fab.hidden=true;
add(fab,el("span","✦"),el("b","الأدوات"));document.body.append(fab);
fab.onclick=()=>{history.pushState({tools:1},"");page="tools";render();scrollTo(0,0)};
addEventListener("popstate",()=>{if(page==="tools"){page="home";render()}});
function render(){
  view.querySelectorAll("audio").forEach(a=>a.pause());
  view.replaceChildren();
  const c=config(),closed=!ADMIN&&c.maint.on;
  brand(c);
  document.body.classList.toggle("maint",closed);
  fab.hidden=ADMIN||closed||page!=="home"||!shownTools().length;
  if(closed)add(view,add(el("div",null,"card maint-card"),el("h1","راجعين قريب"),el("p",c.maint.text||"المنصة في صيانة دلوقتي.","muted")));
  else{pages[page]();if(!ADMIN)popup(c.msg)}
  if(db.site.color)root.style.setProperty("--accent",db.site.color);
  document.querySelectorAll("#nav button").forEach(b=>{b.removeAttribute("aria-current");(b.querySelector("span")||b).textContent=b.dataset[root.lang]});
  view.querySelectorAll(".card,.hero-visual").forEach((c,i)=>{
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)c.animate([{opacity:0,translate:"0 24px"},{opacity:1,translate:"0 0"}],{duration:500,delay:i*50,easing:"ease-out",fill:"backwards"});
  });
  view.querySelectorAll(".subject").forEach(c=>{
    c.onmousemove=e=>{const r=c.getBoundingClientRect();c.style.transform=`perspective(700px) rotateX(${(.5-(e.clientY-r.top)/r.height)*10}deg) rotateY(${((e.clientX-r.left)/r.width-.5)*10}deg)`};
    c.onmouseleave=()=>c.style.transform="";
  });
  document.querySelector('[data-go="'+page+'"]')?.setAttribute("aria-current","page");
}
document.querySelectorAll("#nav button").forEach(b=>b.onclick=()=>{page=b.dataset.go;subject=null;render();scrollTo(0,0)});
const menu=document.getElementById("menuToggle"),links=document.getElementById("nav");
menu.onclick=()=>{links.classList.toggle("open");menu.classList.toggle("open")};
links.onclick=()=>{links.classList.remove("open");menu.classList.remove("open")};
const theme=document.getElementById("themeToggle");
// Remember theme and language between visits; storage can be blocked, so failures are ignored
const save=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const saved=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
theme.checked=saved("theme")==="light";
root.dataset.theme=theme.checked?"light":"dark";
theme.onchange=()=>{root.dataset.theme=theme.checked?"light":"dark";save("theme",root.dataset.theme)};
let mySubjects=null; // null means an admin: every subject
async function checkAdmin(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session)return;
  signedIn=(await sb.rpc("is_admin")).data===true;
  mySubjects=null;
  if(!signedIn){
    const {data}=await sb.from("doctors").select("subject_id");
    if(data?.length){mySubjects=data.map(d=>d.subject_id);signedIn=true;tab="lives"}
    else{await sb.auth.signOut();toast("الحساب ده مش أدمن ولا دكتور")}
  }
}
(async()=>{
  view.append(el("p","جاري التحميل...","card muted"));
  try{
    await load();
    // live.js comes after this file, so wait until it has run
    if(document.readyState==="loading")await new Promise(r=>document.addEventListener("DOMContentLoaded",r));
    if(!ADMIN&&location.search==="?preview")Object.assign(db.site,JSON.parse(sessionStorage.getItem("preview")||"{}"));
    if(ADMIN)await checkAdmin();render();
  }
  catch(e){failed(e);view.replaceChildren(el("p","مقدرناش نوصل للبيانات. حدّث الصفحة.","card muted"))}
  // Shown only after loading, so the cards do not flash as a second splash screen
  document.querySelector("footer.dev")?.removeAttribute("hidden");
})();
