import { configured, signIn, signUp, resetPassword, refreshSession } from "./services/auth.js";
import { examsConfigured, getExamQuestions, submitExam } from "./services/exams.js";
import { paymentsConfigured, PRICE_SDG, mySubscription, mySubscriptionDirect,
  ensureProfile, submitReceipt,
  adminStudents, adminPayments, decidePayment, adminContent, setCourseStatus,
  setCourseFree, adminExams, setExamStatus, getSettings, setPrice, addWisdom }
  from "./services/payments.js";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const BANKAK_ACCOUNT="9843209", OWNER_PHONE="0115366414", OWNER_WA="249115366414";

/* ===== منع التكبير والنسخ (رادع واجهة، الحقول مستثناة) ===== */
["gesturestart","gesturechange","gestureend"].forEach(ev=>
  document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
document.addEventListener("touchmove",e=>{
  if(e.touches.length>1)e.preventDefault();
},{passive:false});
let lastTouchEnd=0;
document.addEventListener("touchend",e=>{
  const now=Date.now();
  if(now-lastTouchEnd<=300 && !e.target.closest("input,select,textarea"))e.preventDefault();
  lastTouchEnd=now;
},{passive:false});
document.addEventListener("dblclick",e=>{
  if(!e.target.closest("input,select,textarea"))e.preventDefault();
});
document.addEventListener("wheel",e=>{
  if(e.ctrlKey)e.preventDefault();
},{passive:false});
document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&["+","-","=","0"].includes(e.key))e.preventDefault();
});
const inField=e=>e.target.closest("input,textarea,select");
["contextmenu","copy","cut","selectstart","dragstart"].forEach(ev=>
  document.addEventListener(ev,e=>{ if(!inField(e))e.preventDefault(); }));

/* ===== رسائل عربية هادئة — لا أخطاء خام للطالب ===== */
function friendly(err){
  const m=String(err?.message||err||"");
  if(m==="NETWORK")return "تعذّر الاتصال بالإنترنت. تحقق من شبكتك وحاول مجدداً.";
  if(m==="NOT_CONFIGURED")return "الخدمة غير مفعّلة بعد. حاول لاحقاً أو تواصل مع الدعم.";
  if(m==="NOT_LOGGED_IN")return "سجّل دخولك أولاً.";
  if(/invalid_credentials|Invalid login/i.test(m))return "البريد أو كلمة المرور غير صحيحة.";
  if(/email_not_confirmed|Email not confirmed/i.test(m))
    return "حسابك بانتظار تأكيد البريد. افتح بريدك وادوس رابط التأكيد، ثم سجّل دخولك.";
  if(/user_already_exists|already registered/i.test(m))
    return "هذا البريد مسجل من قبل. سجّل دخولك مباشرة.";
  if(/over_email_send_rate_limit|rate limit|only request this after/i.test(m))
    return "حاولت بسرعة. انتظر دقيقة ثم حاول مجدداً.";
  if(/weak_password|Password should/i.test(m))return "كلمة المرور ضعيفة. اختر 8 أحرف على الأقل مع أرقام.";
  if(/invalid.*email|Unable to validate email/i.test(m))return "اكتب بريداً إلكترونياً صحيحاً.";
  if(/pending/i.test(m))return "عندك طلب دفع قيد مراجعة المدير بالفعل.";
  if(/amount/i.test(m))return "المبلغ يجب أن يكون 35,000 جنيه بالضبط.";
  if(/PGRST202|PGRST205|Could not find/i.test(m))
    return "تعذّر إتمام الطلب الآن. أرسل الإشعار واتساب وسنفعّل حسابك بعد المراجعة.";
  if(/admin|permission|42501/i.test(m))return "هذا القسم للمدير فقط.";
  if(/locked/i.test(m))return "الامتحان مقفل: أكمل كل دروس المستوى المنشورة أولاً.";
  return "تعذّر إتمام الطلب الآن. حاول بعد قليل أو تواصل مع الدعم.";
}
let toastTimer;
function toast(text){
  const t=$("#toast");t.textContent=text;t.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2600);
}

/* ===== المظهر ===== */
const themeBtn=$("#theme");
function setTheme(light){
  document.documentElement.dataset.theme=light?"light":"";
  themeBtn.textContent=light?"🌙":"☀️";
  localStorage.setItem("theme",light?"light":"dark");
}
setTheme(localStorage.getItem("theme")==="light");
themeBtn.onclick=()=>setTheme(document.documentElement.dataset.theme!=="light");

/* ===== التنقل بين الصفحات ===== */
const NAV_SCREENS={home:"home",academy:"academy",colleges:"academy",college:"academy",
  progress:"progress",account:"account",payment:"account",admin:"account"};
function go(name){
  $$(".screen").forEach(s=>s.classList.toggle("active",s.id==="screen-"+name));
  $$("nav.bottom button").forEach(b=>{
    if(b.dataset.go===NAV_SCREENS[name])b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
  window.scrollTo(0,0);
  if(name==="payment")renderSubscription();
  if(name==="admin")renderAdmin(currentAdminTab);
}
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));

/* ===== الجلسة ===== */
function getSession(){try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null}}
function saveSession(r){if(r?.access_token)localStorage.setItem("session",JSON.stringify(r));}
// رابط تأكيد البريد يرجع بالجلسة في العنوان
(function captureHashSession(){
  if(!location.hash.includes("access_token="))return;
  const p=new URLSearchParams(location.hash.slice(1));
  const access_token=p.get("access_token");
  if(access_token){
    const prev=getSession()||{};
    saveSession({...prev,access_token,refresh_token:p.get("refresh_token")||prev.refresh_token,
      expires_at:Math.floor(Date.now()/1000)+Number(p.get("expires_in")||3600)});
    history.replaceState(null,"",location.pathname+location.search);
    toast("تم تأكيد بريدك ✅ أكمل تفعيل اشتراكك");
    setTimeout(()=>go("payment"),600);
  }
})();
async function restoreSession(){
  const s=getSession();
  if(!s?.access_token)return null;
  if(s.expires_at && s.expires_at*1000<Date.now() && s.refresh_token && configured()){
    try{const r=await refreshSession(s.refresh_token);saveSession(r);return r;}
    catch{localStorage.removeItem("session");return null;}
  }
  return s;
}
let profile=null, subscription=null;
async function refreshUserState(){
  const s=getSession();
  const loggedIn=Boolean(s?.access_token);
  $("#authBox").hidden=loggedIn;
  $("#profileBox").hidden=!loggedIn;
  if(!loggedIn){profile=null;subscription=null;updateSubChip();return;}
  const meta=s.user?.user_metadata||{};
  const name=meta.name||profile?.name||"طالب علومك";
  $("#profileName").textContent=name;
  $("#avatar").textContent=(name||"ع").trim().charAt(0)||"ع";
  $("#profileState").textContent=s.user?.email||"";
  $("#welcome").textContent="أهلاً "+(name.split(" ")[0]||"بك")+" 👋";
  try{
    profile=await ensureProfile();
    if(profile){
      if(profile.name)$("#profileName").textContent=profile.name;
      $("#profileCollege").textContent=[profile.college,profile.department].filter(Boolean).join(" · ");
      $("#statLevel").textContent=profile.level||"A1";
    }
  }catch{/* الملف يُستكمل لاحقاً، لا رسالة خام */}
  await renderSubscription();
}
function subStatusText(s){
  if(!s)return "حالة الاشتراك تظهر بعد تسجيل الدخول.";
  const names={none:"لا اشتراك بعد — حوّل وارفع الإشعار للتفعيل",
    pending:"⏳ طلبك قيد مراجعة المدير — يبدأ شهرك من لحظة القبول",
    approved:"✅ اشتراكك نشط",rejected:"رُفض آخر طلب — راجع الإشعار وحاول مجدداً",
    expired:"انتهى اشتراكك — جدّد لفتح المحتوى المدفوع"};
  return (names[s.status]||"حالة الاشتراك غير معروفة")+
    (s.expires_at?" · ينتهي في "+new Date(s.expires_at).toLocaleDateString("ar-SD"):"")+
    (s.days_left!=null&&s.status==="approved"?" · باقي "+s.days_left+" يوماً":"")+
    (s.expiring_soon?" · ⚠️ ينتهي خلال 3 أيام":"");
}
function updateSubChip(){
  const chip=$("#subChip"),btn=$("#heroPayBtn");
  if(subscription?.status==="approved"){
    chip.textContent="✅ اشتراكك نشط"+(subscription.days_left!=null?" · باقي "+subscription.days_left+" يوماً":"");
    btn.textContent="اشتراكي";
  }else if(subscription?.status==="pending"){
    chip.textContent="⏳ طلب التفعيل قيد المراجعة";btn.textContent="حالة طلبي";
  }else{
    chip.textContent="اشتراك شهري 35,000 جنيه";btn.textContent="فعّل اشتراكك";
  }
  updateWaLink();
}
async function renderSubscription(){
  const el=$("#subState");
  if(!getSession()?.access_token){
    subscription=null;
    if(el)el.textContent="سجّل دخولك أو أنشئ حسابك أولاً، ثم حوّل وارفع الإشعار.";
    updateSubChip();return null;
  }
  try{ subscription=await mySubscription(); }
  catch{ try{ subscription=await mySubscriptionDirect(); }catch{ subscription=null; } }
  if(el)el.textContent=subStatusText(subscription);
  updateSubChip();
  return subscription;
}
function updateWaLink(){
  const s=getSession(),meta=s?.user?.user_metadata||{};
  const ref=$('#form-subscribe [name="reference"]')?.value?.trim();
  const lines=["السلام عليكم، أنا "+(meta.name||profile?.name||"طالب في علومك"),
    "حوّلت اشتراك علومك 35,000 جنيه إلى حساب بنكك "+BANKAK_ACCOUNT,
    s?.user?.email?"بريدي: "+s.user.email:null,
    ref?"رقم العملية: "+ref:null,
    "سأرفق صورة إشعار التحويل هنا للتفعيل."].filter(Boolean);
  $("#waBtn").href="https://wa.me/"+OWNER_WA+"?text="+encodeURIComponent(lines.join("\n"));
}
$('#form-subscribe [name="reference"]').addEventListener("input",updateWaLink);

/* ===== نسخ رقم الحساب والهاتف فقط ===== */
$$("[data-copy]").forEach(b=>b.addEventListener("click",async()=>{
  const val=b.dataset.copy;
  try{await navigator.clipboard.writeText(val);}
  catch{
    const ta=document.createElement("textarea");ta.value=val;
    ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);
    ta.select();document.execCommand("copy");ta.remove();
  }
  toast("تم نسخ الرقم ✅ "+val);
}));

/* ===== المحتوى: كليات وأقسام ومستويات ===== */
let STRUCTURE=[],WISDOMS=[],CATALOG=null,currentTab="paid",lastCategory=null;
const CAT_ICONS={"الكليات الطبية":"🩺","الكليات الهندسية":"⚙️","الكليات الأدبية":"📚","كليات علمية أخرى":"🔬"};
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;
  if(text!=null)e.textContent=text;return e;}
function collegeButton(c,lock){
  const b=el("button","college-card glass");b.type="button";
  const left=el("span");left.append(el("b",null,c.name+(lock?" 🔒":"")),
    el("div","muted",c.departments.length?c.departments.length+" قسماً":"هيكل جاهز — المصطلحات بانتظار دورها"));
  b.append(left,el("span","muted","‹"));
  b.onclick=()=>openCollege(c,lock);
  return b;
}
function openCategory(cat,lock){
  lastCategory={cat,lock};
  $("#collegesTitle").textContent=(CAT_ICONS[cat.category]||"🎓")+" "+cat.category;
  const list=$("#collegesList");list.innerHTML="";
  if(lock)list.append(el("p","notice","الكورسات المدفوعة تُفتح بالاشتراك بعد قبول المدير، والمنع من الخادم."));
  cat.colleges.forEach(c=>list.append(collegeButton(c,lock)));
  go("colleges");
}
function openCollege(c,lock){
  const box=$("#collegeDetail");box.innerHTML="";
  const card=el("div","card glass");
  card.append(el("h2","screen-title",c.name+(lock?" 🔒":"")));
  if(CATALOG&&c.name===CATALOG.filled_college.name)
    card.append(el("span","badge","أول كلية ممتلئة بالمصطلحات: "+CATALOG.filled_college.terms_count+" مصطلحاً"));
  card.append(el("h3",null,"الأقسام"));
  if(c.departments.length){
    const wrap=el("div");
    c.departments.forEach(d=>wrap.append(el("span","dept-chip",d)));
    card.append(wrap);
  }else card.append(el("p","muted","هيكل الكلية جاهز — المصطلحات بانتظار دورها، كلية واحدة في كل مرة، وبعد اعتماد المدير."));
  card.append(el("p","notice","المحتوى مسودة ولا يظهر للطلاب إلا بعد اعتماد المدير."));
  if(lock){
    const btn=el("button","btn grad","فعّل اشتراكك لفتح المحتوى المدفوع");btn.type="button";
    btn.onclick=()=>go("payment");card.append(btn);
  }
  box.append(card);go("college");
}
$("#collegeBack").onclick=()=>lastCategory?openCategory(lastCategory.cat,lastCategory.lock):go("academy");
function renderAcademyTab(tab){
  currentTab=tab;
  const box=$("#tab-"+tab);if(!box||tab==="wisdom")return;
  box.innerHTML="";
  const lock=tab==="paid";
  box.append(el("p","notice",lock
    ?"الكورسات المدفوعة (90%) تُفتح باشتراك 35,000 جنيه شهرياً بعد قبول المدير."
    :"الكورسات المجانية (10% من المحتوى) — تُنشر بعد اعتماد المدير."));
  if(CATALOG){
    box.append(el("h3",null,"الإنجليزي الأساسي"));
    const row=el("div","level-row");
    CATALOG.basic_english.forEach(level=>{
      const chip=el("div","level-chip glass");
      chip.append(el("b",null,level.code),el("span",null,level.title_ar),
        el("div","muted small",level.lessons.length+" درساً · مسودة"));
      row.append(chip);
    });
    box.append(row);
  }
  box.append(el("h3",null,"الإنجليزي الجامعي — اختر مجموعة الكليات"));
  const grid=el("div","cat-grid");
  STRUCTURE.forEach(cat=>{
    const card=el("button","cat-card glass");card.type="button";
    card.append(el("span","cat-ico",CAT_ICONS[cat.category]||"🎓"),
      el("b",null,cat.category),
      el("span",null,cat.colleges.length+" كلية"+(lock?" 🔒":"")));
    card.onclick=()=>openCategory(cat,lock);
    grid.append(card);
  });
  box.append(grid);
}
$$("[data-tab]").forEach(b=>b.onclick=()=>{
  $$("[data-tab]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
  ["paid","free","wisdom"].forEach(t=>$("#tab-"+t).hidden=t!==b.dataset.tab);
  renderAcademyTab(b.dataset.tab);
});
async function load(){
  STRUCTURE=await (await fetch("src/structure.json")).json();
  WISDOMS=await (await fetch("src/wisdoms.json")).json();
  CATALOG=await (await fetch("src/content-catalog.json")).json();
  const day=Math.floor(Date.now()/86400000)%WISDOMS.length;
  $("#wisdomEn").textContent=WISDOMS[day].en;$("#wisdomAr").textContent=WISDOMS[day].ar;
  const wis=$("#tab-wisdom");
  WISDOMS.forEach(w=>{
    const s=el("section","card glass wisdom");
    const en=el("p",null,w.en);en.lang="en";
    s.append(en,el("p","muted",w.ar));wis.append(s);
  });
  renderAcademyTab("paid");renderAcademyTab("free");
  const cs=$("#collegeSelect");
  STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{
    const o=el("option",null,c.name);o.value=c.name;cs.append(o);
  }));
  fillDepartments();
}
function fillDepartments(){
  const name=$("#collegeSelect").value,ds=$("#departmentSelect");ds.innerHTML="";
  let deps=[];STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{
    if(c.name===name)deps=c.departments;}));
  if(!deps.length){const o=el("option",null,"لا أقسام مسجلة بعد");o.value="";ds.append(o);return;}
  deps.forEach(d=>{const o=el("option",null,d);o.value=d;ds.append(o);});
}
$("#collegeSelect").onchange=fillDepartments;
$("#q").addEventListener("input",e=>{
  const q=e.target.value.trim(),box=$("#searchResults");box.innerHTML="";
  if(!q)return;
  let shown=0;
  STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{
    if(shown>=8)return;
    if(c.name.includes(q)||c.departments.some(d=>d.includes(q))){
      box.append(collegeButton(c,false));shown++;
    }
  }));
  if(!shown)box.append(el("p","muted","لا نتائج مطابقة."));
});

/* ===== الحساب: دخول / إنشاء / استعادة ===== */
$$("[data-auth]").forEach(b=>b.onclick=()=>{
  $$("[data-auth]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
  ["login","register","reset"].forEach(t=>$("#form-"+t).hidden=t!==b.dataset.auth);
});
function setMsg(form,text,ok){
  const msg=form.querySelector(".msg");
  msg.className="msg "+(ok?"ok":"error");msg.textContent=text;
}
async function afterAuth(session,form,okText){
  if(session?.access_token)saveSession(session);
  setMsg(form,okText,true);
  await refreshUserState();
  const sub=await renderSubscription();
  // صفحة الدفع مباشرة بعد إنشاء الحساب / الدخول بلا اشتراك نشط
  if(!sub||sub.status!=="approved")go("payment");else go("home");
}
$("#form-login").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target);
  setMsg(e.target,"جارٍ تسجيل الدخول…",true);
  try{
    const r=await signIn(fd.get("email").trim(),fd.get("password"));
    await afterAuth(r,e.target,"تم تسجيل الدخول ✅");
  }catch(err){setMsg(e.target,friendly(err),false);}
};
$("#form-register").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target);
  setMsg(e.target,"جارٍ إنشاء حسابك…",true);
  try{
    const r=await signUp(fd.get("email").trim(),fd.get("password"),
      {name:fd.get("name").trim(),phone:fd.get("phone"),college:fd.get("college"),
       department:fd.get("department")});
    if(r?.access_token){
      await afterAuth(r,e.target,"تم إنشاء الحساب ✅");
    }else{
      setMsg(e.target,"تم إنشاء حسابك ✅ افتح بريدك وادوس رابط التأكيد، ثم سجّل دخولك لتفعيل الاشتراك.",true);
      toast("تحقق من بريدك لتأكيد الحساب 📧");
      go("payment");
    }
  }catch(err){setMsg(e.target,friendly(err),false);}
};
$("#form-reset").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target);
  setMsg(e.target,"جارٍ الإرسال…",true);
  try{
    await resetPassword(fd.get("email").trim());
    setMsg(e.target,"إن كان البريد مسجلاً، سيصلك رابط الاستعادة. تحقق من بريدك.",true);
  }catch(err){setMsg(e.target,friendly(err),false);}
};
$("#logout").onclick=async()=>{
  localStorage.removeItem("session");profile=null;subscription=null;
  $("#welcome").textContent="أهلاً بك في علومك ✨";$("#statLevel").textContent="—";
  await refreshUserState();go("account");toast("تم تسجيل الخروج");
};
$("#deleteAccount").onclick=()=>{
  $("#accountMsg").className="error";
  $("#accountMsg").textContent="حذف الحساب النهائي يتم بعد تأكيد الهوية عبر الدعم، ولم يُنفذ الآن.";
};

/* ===== الدفع: فحص أولي للإشعار + رفع + واتساب ===== */
let receiptHash=null;
async function checkReceiptFile(file){
  const note=$("#receiptCheck"),img=$("#receiptPreview");
  receiptHash=null;img.hidden=true;
  if(!file){note.textContent="";return false;}
  if(!file.type.startsWith("image/")){
    note.className="error";note.textContent="الملف ليس صورة. ارفع صورة إشعار التحويل.";return false;}
  if(file.size>8*1024*1024){
    note.className="error";note.textContent="الصورة أكبر من 8 ميغابايت. صغّرها وحاول مجدداً.";return false;}
  if(file.size<8*1024){
    note.className="error";note.textContent="الصورة صغيرة جداً وقد لا تكون إشعاراً واضحاً. ارفع صورة أوضح.";return false;}
  try{
    const buf=await file.arrayBuffer();
    const digest=await crypto.subtle.digest("SHA-256",buf);
    receiptHash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
  }catch{receiptHash=null;}
  const seen=JSON.parse(localStorage.getItem("receiptHashes")||"[]");
  img.src=URL.createObjectURL(file);img.hidden=false;
  if(receiptHash&&seen.includes(receiptHash)){
    note.className="error";
    note.textContent="⚠️ هذه الصورة رُفعت من قبل. ارفع إشعار التحويل الجديد.";
    return false;
  }
  note.className="ok";
  note.textContent="✅ صورة الإشعار مقبولة للفحص الأولي ("+Math.round(file.size/1024)+" كيلوبايت).";
  return true;
}
$('#form-subscribe [name="receipt"]').addEventListener("change",e=>checkReceiptFile(e.target.files[0]));
$("#form-subscribe").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target),file=fd.get("receipt");
  if(!getSession()?.access_token){
    setMsg(e.target,"أنشئ حسابك أو سجّل دخولك أولاً، ثم ارفع الإشعار.",false);
    go("account");return;
  }
  if(!(await checkReceiptFile(file)))return;
  setMsg(e.target,"جارٍ رفع الإشعار…",true);
  try{
    await ensureProfile().catch(()=>null);
    await submitReceipt({amount:PRICE_SDG,method:"بنكك",
      reference:fd.get("reference").trim(),file});
    if(receiptHash){
      const seen=JSON.parse(localStorage.getItem("receiptHashes")||"[]");
      seen.push(receiptHash);localStorage.setItem("receiptHashes",JSON.stringify(seen.slice(-20)));
    }
    setMsg(e.target,"وصل إشعارك ✅ قيد مراجعة المدير، ويبدأ شهرك من لحظة القبول.",true);
    toast("وصل طلبك ✅ قيد مراجعة المدير");
    await renderSubscription();
  }catch(err){
    setMsg(e.target,friendly(err)+" يمكنك إرسال الإشعار واتساب من الزر أسفل الصفحة.",false);
    updateWaLink();
  }
};

/* ===== الامتحانات ===== */
async function renderExams(){
  const box=$("#examList");if(!box)return;
  const cat=await (await fetch("src/exam-catalog.json")).json();
  box.innerHTML="";
  cat.exams.forEach(ex=>{
    const card=el("section","card glass");
    const t=el("h3",null,"امتحان "+ex.level+" ");
    t.append(el("span","badge",ex.status==="published"?"منشور":"مسودة — بانتظار اعتماد المدير"));
    card.append(t,el("p","muted",ex.questions_count+" أسئلة · النجاح "+cat.pass_mark+
      "% يفتح المستوى التالي · يظهر بعد إكمال كل دروس المستوى"));
    const btn=el("button","btn grad","بدء الامتحان");btn.type="button";
    btn.onclick=()=>startExam(ex);card.append(btn);box.append(card);
  });
}
async function startExam(ex){
  const area=$("#examArea");area.innerHTML="";
  const msg=el("p","notice");area.append(msg);
  if(!getSession()?.access_token){msg.textContent="سجّل دخولك أولاً لبدء الامتحان.";return;}
  if(ex.status!=="published"){msg.textContent="هذا الامتحان مسودة ولم يعتمده المدير بعد.";return;}
  msg.textContent="جارٍ جلب الأسئلة من الخادم…";
  try{
    const questions=await getExamQuestions(ex.id);
    msg.remove();
    const form=el("form","card glass");
    questions.forEach((q,i)=>{
      const fs=el("fieldset"),lg=el("legend",null,(i+1)+". "+q.q);lg.lang="en";fs.append(lg);
      q.options.forEach((opt,j)=>{
        const lab=el("label","check");lab.lang="en";
        const input=el("input");input.type="radio";input.name=q.id;input.value=j;input.required=true;
        lab.append(input,document.createTextNode(opt));fs.append(lab);
      });
      form.append(fs);
    });
    const submit=el("button","btn grad","تسليم وتصحيح على الخادم");submit.type="submit";
    const out=el("p");out.setAttribute("aria-live","polite");
    form.append(submit,out);
    form.onsubmit=async e=>{
      e.preventDefault();
      const answers={};questions.forEach(q=>{answers[q.id]=Number(new FormData(form).get(q.id));});
      out.textContent="جارٍ التصحيح على الخادم…";
      try{
        const r=await submitExam(ex.id,answers);
        out.className=r.passed?"ok":"error";
        out.textContent="درجتك "+r.score+"% ("+r.correct+"/"+r.total+") — "+
          (r.passed?"ناجح ✅"+(r.next_level?" فُتح لك مستوى "+r.next_level:"")
                   :"لم تنجح بعد، راجع الدروس وحاول مجدداً.");
      }catch(err){out.className="error";out.textContent=friendly(err);}
    };
    area.append(form);
  }catch(err){msg.className="notice error";msg.textContent=friendly(err);}
}

/* ===== لوحة المدير ===== */
let currentAdminTab="students";
function adminMsg(text,err=false){
  const box=$("#adminArea");box.innerHTML="";
  const p=el("p","notice"+(err?" error":""),text);box.append(p);return box;
}
function adminCard(title,lines,buttons=[]){
  const s=el("section","card glass");
  s.append(el("h3",null,title));
  lines.filter(Boolean).forEach(x=>s.append(el("p","muted",x)));
  buttons.forEach(([label,fn])=>{
    const b=el("button","btn small grad",label);b.type="button";b.style.margin="4px";
    b.onclick=async()=>{b.disabled=true;
      try{await fn();adminMsg("تم ✅ حدّث التبويب لعرض الحالة الجديدة.");}
      catch(err){adminMsg(friendly(err),true);}};
    s.append(b);
  });
  return s;
}
async function renderAdmin(tab){
  currentAdminTab=tab;
  if(!getSession()?.access_token){adminMsg("سجّل دخولك بحساب المدير أولاً.");return;}
  const box=adminMsg("جارٍ التحميل من الخادم…");
  try{
    if(tab==="students"){
      const rows=await adminStudents();box.innerHTML="";
      if(!rows.length)adminMsg("لا طلاب مسجلين بعد.");
      rows.forEach(r=>box.append(adminCard(r.name||"طالب",
        ["الدور: "+(r.role==="admin"?"مدير":"طالب")+" · المستوى: "+(r.level||"—"),
         [r.college,r.department].filter(Boolean).join(" / ")||"بلا كلية"])));
    }else if(tab==="payments"){
      const rows=await adminPayments();box.innerHTML="";
      if(!rows.length)adminMsg("لا طلبات دفع بعد.");
      rows.forEach(r=>box.append(adminCard("دفعة #"+r.id+" — "+r.status,
        ["المبلغ: "+r.amount+" جنيه · الطريقة: "+(r.payment_method||"—")+
         " · المرجع: "+(r.reference||"—"),
         "الإشعار: "+(r.receipt_url||"—"),
         r.expires_at?"ينتهي: "+new Date(r.expires_at).toLocaleDateString("ar-SD"):""],
        r.status==="pending"
          ?[["قبول وتفعيل شهر",()=>decidePayment(r.id,true)],
            ["رفض",()=>decidePayment(r.id,false)]]:[])));
    }else if(tab==="content"){
      const rows=await adminContent();box.innerHTML="";
      if(!rows.length)adminMsg("لا كورسات في قاعدة البيانات بعد — ازرع المحتوى واعتمده من هنا.");
      rows.forEach(r=>box.append(adminCard(r.title,
        [[r.college,r.department,r.level].filter(Boolean).join(" / "),
         "الحالة: "+r.status+" · "+(r.is_free?"مجاني (ضمن 10%)":"مدفوع (ضمن 90%)")],
        [[r.status==="published"?"إرجاع مسودة":"اعتماد ونشر",
          ()=>setCourseStatus(r.id,r.status==="published"?"draft":"published")],
         [r.is_free?"جعله مدفوعاً":"جعله مجانياً",()=>setCourseFree(r.id,!r.is_free)]])));
    }else if(tab==="exams"){
      const rows=await adminExams();box.innerHTML="";
      if(!rows.length)adminMsg("لا امتحانات في قاعدة البيانات بعد.");
      rows.forEach(r=>box.append(adminCard("امتحان "+r.level,
        ["الحالة: "+r.status+" · النجاح "+r.pass_mark+"%"],
        [[r.status==="published"?"إرجاع مسودة":"اعتماد ونشر",
          ()=>setExamStatus(r.id,r.status==="published"?"draft":"published")]])));
    }else if(tab==="price"){
      const rows=await getSettings().catch(()=>[]);
      const cur=rows[0]?.value?.monthly_price??PRICE_SDG;
      box.innerHTML="";
      const form=el("form","card glass");form.append(el("h3",null,"سعر الاشتراك الشهري"));
      const lab=el("label",null,"السعر بالجنيه السوداني");
      const input=el("input");input.type="number";input.min="1";input.value=cur;input.required=true;
      lab.append(input);form.append(lab);
      const b=el("button","btn grad","حفظ السعر");b.type="submit";form.append(b);
      form.onsubmit=async e=>{e.preventDefault();
        try{await setPrice(Number(input.value));adminMsg("حُفظ السعر الجديد ✅");}
        catch(err){adminMsg(friendly(err),true);}};
      box.append(form);
      const wf=el("form","card glass");wf.append(el("h3",null,"إضافة حكمة"));
      const en=el("input");en.placeholder="Wisdom in English";en.lang="en";en.required=true;
      const ar=el("input");ar.placeholder="ترجمتها بالعربية";ar.required=true;
      const wb=el("button","btn grad","إضافة الحكمة");wb.type="submit";
      wf.append(en,ar,wb);
      wf.onsubmit=async e=>{e.preventDefault();
        try{await addWisdom(en.value,ar.value);adminMsg("أُضيفت الحكمة ✅");}
        catch(err){adminMsg(friendly(err),true);}};
      box.append(wf);
    }
  }catch(err){adminMsg(friendly(err),true);}
}
$$("[data-admin]").forEach(b=>b.onclick=()=>{
  $$("[data-admin]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
  renderAdmin(b.dataset.admin);
});

/* ===== بدء التشغيل ===== */
go("home");
load().catch(()=>{$("#searchResults").append(el("p","muted","تعذر تحميل هيكل الكليات."));});
renderExams().catch(()=>{});
restoreSession().then(()=>refreshUserState()).catch(()=>{});
updateWaLink();
// PWA service worker only on the website. In the native app the inline
// script in index.html unregisters any SW and clears caches so the UI
// always matches the installed APK version.
if(!window.__OLOUMAK_NATIVE__&&"serviceWorker" in navigator){
  navigator.serviceWorker.register("sw.js").then(reg=>reg.update()).catch(()=>{});
}
