const TYPES=["نظري","عملي","ملخصات","امتحانات سابقة"];
const DEFAULTS=[["Anatomy","التشريح"],["Biochemistry","الكيمياء الحيوية"],["Chemistry","الكيمياء"],["Physiology","وظائف الأعضاء"],["Biology","الأحياء"],["English","اللغة الإنجليزية"],["Histology","الأنسجة"]];
const KEY="vet-demo";
let db={news:[],exams:[],files:[]};
try{db=JSON.parse(localStorage.getItem(KEY))||db}catch(e){}
db.subjects=db.subjects||DEFAULTS.map(([name,ar])=>({name,ar,img:""}));
db.site=db.site||{title1:"دفعة أولى",title2:"طب بيطري",intro:"جداولك وملخصاتك وإعلانات الدفعة في مكان واحد.",color:""};
const names=()=>db.subjects.map(s=>s.name);
const arName=n=>(db.subjects.find(s=>s.name===n)||{}).ar||n;

// Uploaded files are kept in IndexedDB on this device
function store(mode,run){return new Promise((ok,no)=>{
  const open=indexedDB.open("vet-files",1);
  open.onupgradeneeded=()=>open.result.createObjectStore("f");
  open.onerror=()=>no(open.error);
  open.onsuccess=()=>{const tx=open.result.transaction("f",mode),r=run(tx.objectStore("f"));tx.oncomplete=()=>ok(r.result);tx.onerror=tx.onabort=()=>no(tx.error)};
})}
async function download(f){
  const file=await store("readonly",o=>o.get(f.fid));
  if(!file)return toast("الملف مش موجود على الجهاز ده");
  const a=el("a");a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
// Shrinks a subject image so it fits in browser storage
async function shrink(file){
  const bmp=await createImageBitmap(file),c=el("canvas"),k=Math.min(1,480/bmp.width);
  c.width=bmp.width*k;c.height=bmp.height*k;c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return c.toDataURL("image/jpeg",.8);
}
function art(sub){
  const i=el("i",sub.img?"":"🐾");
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
let page="home",subject=null,tab="overview";
function toast(msg){const t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");clearTimeout(t.timer);t.timer=setTimeout(()=>t.classList.remove("show"),2500)}
const view=document.getElementById("view");
const root=document.documentElement;
const T=(ar,en)=>root.lang==="ar"?ar:en;

// Builds elements with textContent, so typed text is never run as HTML
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function add(parent,...kids){parent.append(...kids);return parent}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){toast("المساحة خلصت، صغّر الصور")}render()}
const today=()=>new Date(new Date().toDateString());
const day=d=>new Date(d+"T00:00");
const nice=d=>day(d).toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"});
const upcoming=()=>db.exams.filter(e=>day(e.date)>=today()).sort((a,b)=>a.date.localeCompare(b.date));
const empty=t=>el("p",t,"card muted");

function card(title,sub,list,item,url){
  const box=el("div",null,"card row"),info=el("div");
  const head=url||item.fid?el("a",title):el("strong",title);
  if(item.fid){head.href="#";head.onclick=e=>{e.preventDefault();download(item)}}
  if(url){head.href=url;head.target="_blank";head.rel="noopener"}
  add(info,head);
  if(sub)add(info,el("div",sub,"muted"));
  add(box,info);
  if(page==="admin")add(box,confirmButton("مسح",()=>{
    db[list].splice(db[list].indexOf(item),1);
    if(item.fid)store("readwrite",o=>o.delete(item.fid));
    save();toast("اتمسح");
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
const fileCard=f=>card(f.title,f.subject+" · "+f.type,"files",f,f.url);

function form(title,fields,onSubmit){
  const f=el("form",null,"card");
  add(f,el("h2",title));
  fields.forEach(([name,label,type,options])=>{
    const i=el(options?"select":"input");
    i.name=name;i.required=!["url","file","img"].includes(name);i.setAttribute("aria-label",label);
    if(options)options.forEach(o=>add(i,el("option",o)));
    else{i.type=type;i.placeholder=label;if(name==="img")i.accept="image/*"}
    if(type==="file")add(f,el("div",label,"muted"));
    if(type==="date")add(f,el("div",label,"muted"));
    add(f,i);
  });
  add(f,el("button","إضافة","primary"));
  f.onsubmit=async ev=>{ev.preventDefault();const error=await onSubmit(Object.fromEntries(new FormData(f)));if(error)return toast(error);save();toast("اتضاف")};
  return f;
}

const pages={
  home(){
    const hero=el("section",null,"hero-row"),text=el("div"),title=el("h1");
    add(title,el("span",db.site.title1),el("br"),el("span",db.site.title2,"grad-text"));
    const go=el("button",T("تصفح المواد","Browse subjects"),"primary");go.onclick=()=>{page="subjects";render()};
    add(text,title,el("p",db.site.intro,"muted"),el("br"),go);
    const art_=el("div",null,"hero-visual");
    art_.innerHTML='<svg viewBox="0 0 320 320" role="img" aria-label="طب بيطري"><circle cx="160" cy="160" r="150" class="ring"/><g class="paw"><ellipse cx="92" cy="128" rx="24" ry="32"/><ellipse cx="135" cy="86" rx="24" ry="34"/><ellipse cx="190" cy="86" rx="24" ry="34"/><ellipse cx="232" cy="128" rx="24" ry="32"/><path d="M162 138c38 0 72 44 68 76-4 30-38 20-68 20s-64 10-68-20c-4-32 30-76 68-76z"/></g><path class="pulse" d="M22 190h82l14-30 22 62 22-80 18 48h118"/></svg>';
    add(view,add(hero,text,art_));
    const next=upcoming()[0];
    if(next){
      const left=Math.round((day(next.date)-today())/864e5);
      add(view,add(el("div",null,"card hero"),el("span","أقرب امتحان: "+next.subject),el("b",left?"باقي "+left+" يوم":"النهارده"),el("span",nice(next.date))));
    }else add(view,empty("مفيش امتحانات متسجلة لسه."));
    add(view,el("h2","آخر الإعلانات"),...(db.news.length?db.news.slice(-3).reverse().map(newsCard):[empty("مفيش إعلانات.")]),el("h2","أحدث الملفات"),...(db.files.length?db.files.slice(-3).reverse().map(fileCard):[empty("مفيش ملفات لسه.")]));
  },
  subjects(){
    if(!subject){
      const grid=el("div",null,"grid");
      db.subjects.forEach(sub=>{const b=el("button",null,"subject card");
        add(b,art(sub),el("strong",sub.ar),el("div",sub.name,"muted"),el("div","الملفات: "+db.files.filter(f=>f.subject===sub.name).length,"muted"));
        b.onclick=()=>{subject=sub.name;render()};add(grid,b)});
      add(view,el("h1",T("المواد","Subjects")),grid);return;
    }
    const back=el("button","رجوع للمواد");back.onclick=()=>{subject=null;render()};
    add(view,back,el("h1",subject));
    TYPES.forEach(t=>{
      const list=db.files.filter(f=>f.subject===subject&&f.type===t);
      add(view,el("h2",t),...(list.length?list.map(fileCard):[empty("لسه مفيش حاجة هنا.")]));
    });
  },
  exams(){
    const list=upcoming();
    add(view,el("h1",T("جدول الامتحانات","Exam schedule")),...(list.length?list.map(examCard):[empty("الجدول لسه منزلش.")]));
  },
  admin(){
    add(view,el("h1",T("لوحة التحكم","Dashboard")),el("p","نسخة تجريبية: من غير تسجيل دخول، واللي بتضيفه بيتحفظ على جهازك بس.","card muted"));
    const bar=el("div",null,"tabs");
    [["overview","نظرة عامة"],["subjects","المواد"],["settings","الإعدادات"],["files","الملفات"],["exams","الجدول"],["news","الإعلانات"]].forEach(([id,name])=>{
      const b=el("button",name,id===tab?"primary":"");b.onclick=()=>{tab=id;render()};add(bar,b);
    });
    add(view,bar);
    if(tab==="overview"){
      const k=el("div",null,"grid");
      [[db.files.length,"ملفات"],[upcoming().length,"امتحانات جاية"],[db.news.length,"إعلانات"]].forEach(([n,t])=>add(k,add(el("div",null,"card"),el("b",String(n),"kpi"),el("div",t,"muted"))));
      add(view,k);return;
    }
    if(tab==="settings"){
      const f=form("إعدادات الموقع",[["title1","السطر الأول","text"],["title2","السطر التاني","text"],["intro","الوصف","text"],["color","لون الموقع","color"]],v=>{db.site=v});
      f.querySelectorAll("input").forEach(i=>i.value=db.site[i.name]||"#6c8cff");
      f.querySelector("button").textContent="حفظ";add(view,f);return;
    }
    if(tab==="subjects"){
      const taken=n=>names().some(x=>x.toLowerCase()===n.toLowerCase());
      add(view,form("مادة جديدة",[["name","الاسم بالإنجليزي","text"],["ar","الاسم بالعربي","text"],["img","صورة المادة","file"]],async v=>{
        if(taken(v.name))return "المادة موجودة";
        db.subjects.push({name:v.name,ar:v.ar,img:v.img.size?await shrink(v.img):""})}));
      db.subjects.forEach(sub=>{
        const row=el("div",null,"card subject-edit"),ar=el("input"),img=el("input");
        ar.value=sub.ar;ar.setAttribute("aria-label","الاسم بالعربي");
        ar.onchange=()=>{sub.ar=ar.value.trim()||sub.ar;save();toast("اتحفظ")};
        img.type="file";img.accept="image/*";img.setAttribute("aria-label","صورة المادة");
        img.onchange=async()=>{if(img.files[0]){sub.img=await shrink(img.files[0]);save();toast("الصورة اتغيرت")}};
        add(row,art(sub),el("strong",sub.name),ar,img,confirmButton("مسح المادة وملفاتها",()=>{
          db.files.filter(f=>f.subject===sub.name&&f.fid).forEach(f=>store("readwrite",o=>o.delete(f.fid)));
          db.files=db.files.filter(f=>f.subject!==sub.name);db.exams=db.exams.filter(e=>e.subject!==sub.name);
          db.subjects.splice(db.subjects.indexOf(sub),1);save();toast("اتمسحت")}));
        add(view,row);
      });
      return;
    }
    const forms={
      files:()=>form("ملف أو ملخص",[["subject","المادة",null,names()],["type","القسم",null,TYPES],["title","اسم الملف","text"],["file","ارفع ملف من جهازك","file"],["url","أو حط لينك","url"]],async v=>{
        const item={subject:v.subject,type:v.type,title:v.title};
        if(v.file.size){
          item.fid=String(Date.now());
          try{await store("readwrite",o=>o.put(v.file,item.fid))}catch(e){return "الملف ماترفعش"}
        }else if(/^https?:\/\//i.test(v.url))item.url=v.url;
        else return "ارفع ملف أو حط لينك";
        db.files.push(item)}),
      exams:()=>form("امتحان",[["subject","المادة",null,names()],["kind","النوع",null,["نظري","عملي"]],["date","تاريخ الامتحان","date"]],v=>{db.exams.push(v)}),
      news:()=>form("إعلان جديد",[["text","نص الإعلان","text"]],v=>{db.news.push(v)})
    };
    const make={files:fileCard,exams:examCard,news:newsCard}[tab];
    const list=el("div");add(list,...(db[tab].length?db[tab].map(make):[empty("مفيش حاجة مضافة لسه.")]));
    const search=el("input");search.type="search";search.placeholder="ابحث...";search.setAttribute("aria-label","بحث");
    search.oninput=()=>{const q=search.value.toLowerCase();[...list.children].forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(q))};
    add(view,forms[tab](),search,list);
  }
};

function render(){
  view.replaceChildren();
  pages[page]();
  if(db.site.color)root.style.setProperty("--accent",db.site.color);
  document.querySelectorAll("#nav button").forEach(b=>{b.removeAttribute("aria-current");b.textContent=b.dataset[root.lang]});
  view.querySelectorAll(".card,.hero-visual").forEach((c,i)=>{
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)c.animate([{opacity:0,translate:"0 24px"},{opacity:1,translate:"0 0"}],{duration:500,delay:i*50,easing:"ease-out",fill:"backwards"});
  });
  view.querySelectorAll(".subject").forEach(c=>{
    c.onmousemove=e=>{const r=c.getBoundingClientRect();c.style.transform=`perspective(700px) rotateX(${(.5-(e.clientY-r.top)/r.height)*10}deg) rotateY(${((e.clientX-r.left)/r.width-.5)*10}deg)`};
    c.onmouseleave=()=>c.style.transform="";
  });
  document.querySelector('[data-go="'+page+'"]').setAttribute("aria-current","page");
}
document.querySelectorAll("#nav button").forEach(b=>b.onclick=()=>{page=b.dataset.go;subject=null;render();scrollTo(0,0)});
const menu=document.getElementById("menuToggle"),links=document.getElementById("nav");
menu.onclick=()=>{links.classList.toggle("open");menu.classList.toggle("open")};
links.onclick=()=>{links.classList.remove("open");menu.classList.remove("open")};
const theme=document.getElementById("themeToggle");
theme.onchange=()=>root.dataset.theme=theme.checked?"light":"dark";
const lang=document.getElementById("langToggle");lang.textContent="EN";
lang.onclick=()=>{root.lang=root.lang==="ar"?"en":"ar";root.dir=root.lang==="ar"?"rtl":"ltr";lang.textContent=T("EN","ع");render()};
render();
