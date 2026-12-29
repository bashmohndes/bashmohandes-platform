import { configured, signIn, signUp, resetPassword } from "./services/auth.js";
import { examsConfigured, getExamQuestions, submitExam } from "./services/exams.js";
import { paymentsConfigured, PRICE_SDG, mySubscription, submitReceipt,
  adminStudents, adminPayments, decidePayment, adminContent, setCourseStatus,
  setCourseFree, adminExams, setExamStatus, getSettings, setPrice, addWisdom }
  from "./services/payments.js";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const themeBtn=$("#theme");
function setTheme(d){document.documentElement.dataset.theme=d?"dark":"";themeBtn.textContent=d?"الوضع النهاري":"الوضع الليلي";localStorage.setItem("theme",d?"dark":"light")}
setTheme(localStorage.getItem("theme")==="dark");
themeBtn.onclick=()=>setTheme(document.documentElement.dataset.theme!=="dark");
$("#dbstate").textContent=configured()
 ? "قاعدة البيانات مربوطة. الحسابات تعمل عبر Supabase."
 : "قاعدة البيانات: غير مربوطة بعد — بانتظار إنشاء مشروع Supabase من المالك ووضع مفاتيحه في متغيرات بيئة الاستضافة. نماذج الحساب جاهزة ولن تدّعي نجاحاً قبل الربط.";
function go(name){
 $$(".screen").forEach(s=>s.classList.toggle("active",s.id==="screen-"+name));
 $$("nav.bottom button").forEach(b=>b.toggleAttribute("aria-current",b.dataset.go===name));
 if(name==="home")$("nav.bottom button[data-go=home]").setAttribute("aria-current","page");
 window.scrollTo(0,0);
}
$$("[data-go]").forEach(b=>b.onclick=()=>go(b.dataset.go));
go("home");
let STRUCTURE=[],WISDOMS=[],CATALOG=null;
function collegeCards(el,filter="",lock=false){
 el.innerHTML="";let shown=0;
 STRUCTURE.forEach(cat=>{
  const cols=cat.colleges.filter(c=>!filter||c.name.includes(filter)||c.departments.some(x=>x.includes(filter)));
  if(!cols.length)return;
  const h=document.createElement("h3");h.textContent=cat.category;el.appendChild(h);
  cols.forEach(c=>{shown++;const s=document.createElement("section");s.className="card";
   const t=document.createElement("h3");t.textContent=c.name+(lock?" 🔒":"");s.appendChild(t);
   const p=document.createElement("p");p.className="muted";
   p.textContent=c.departments.length?("الأقسام: "+c.departments.join("، ")):"هيكل الكلية جاهز — المصطلحات بانتظار دورها، كلية واحدة في كل مرة، وبعد اعتماد المدير.";
   s.appendChild(p);el.appendChild(s);});
 });
 if(!shown)el.textContent="لا نتائج مطابقة.";
}

function renderContentOverview(){
 const el=$("#contentOverview"); if(!el||!CATALOG)return; el.innerHTML="";
 const intro=document.createElement("p"); intro.className="notice";
 intro.textContent=CATALOG.status_note+" أول كلية ممتلئة بالمصطلحات: "+CATALOG.filled_college.name+" ("+CATALOG.filled_college.terms_count+" مصطلحاً، مسودة). باقي الكليات هيكل بانتظار دورها.";
 el.appendChild(intro);
 const h=document.createElement("h3"); h.textContent="الإنجليزي الأساسي"; el.appendChild(h);
 CATALOG.basic_english.forEach(level=>{
  const card=document.createElement("section"); card.className="card";
  const t=document.createElement("h3"); t.textContent=level.code+" — "+level.title_ar+" ";
  const b=document.createElement("span"); b.className="badge"; b.textContent="مسودة"; t.appendChild(b); card.appendChild(t);
  const p=document.createElement("p"); p.className="muted";
  p.textContent=level.lessons.length+" درساً: "+level.lessons.map(l=>l.title_ar).join("، ");
  card.appendChild(p); el.appendChild(card);
 });
 const uh=document.createElement("h3"); uh.textContent="الإنجليزي الجامعي"; el.appendChild(uh);
 const up=document.createElement("p"); up.className="muted";
 up.textContent=CATALOG.colleges_total+" كلية و"+CATALOG.departments_total+" قسماً في الهيكل أدناه (كلية ← قسم ← فروع ← دروس ← مصطلحات). المصطلحات لا تظهر للطلاب قبل اعتماد المدير.";
 el.appendChild(up);
}
async function load(){
 STRUCTURE=await (await fetch("src/structure.json")).json();
 WISDOMS=await (await fetch("src/wisdoms.json")).json();
 CATALOG=await (await fetch("src/content-catalog.json")).json();
 renderContentOverview();
 const day=Math.floor(Date.now()/86400000)%WISDOMS.length;
 $("#wisdomEn").textContent=WISDOMS[day].en;$("#wisdomAr").textContent=WISDOMS[day].ar;
 const paid=$("#tab-paid"),free=$("#tab-free"),wis=$("#tab-wisdom");
 paid.innerHTML='<p class="notice">الكورسات المدفوعة (90%) تُفتح باشتراك 35,000 جنيه شهرياً بعد قبول المدير، والمنع من الخادم. المحتوى مسودة بانتظار اعتماد المدير. هيكل الكليات:</p>';
 const paidList=document.createElement("div");paid.appendChild(paidList);collegeCards(paidList,"",true);
 free.innerHTML='<p class="notice">الكورسات المجانية (10% من المحتوى) — المحتوى مسودة بانتظار اعتماد المدير. هيكل الكليات:</p>';
 const freeList=document.createElement("div");free.appendChild(freeList);collegeCards(freeList);
 WISDOMS.forEach(w=>{const s=document.createElement("section");s.className="card";
  const en=document.createElement("p");en.lang="en";en.textContent=w.en;
  const ar=document.createElement("p");ar.textContent=w.ar;s.append(en,ar);wis.appendChild(s);});
 const cs=$("#collegeSelect");
 STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{const o=document.createElement("option");o.value=c.name;o.textContent=c.name;cs.appendChild(o);}));
 fillDepartments();collegeCards($("#searchResults"));
}
function fillDepartments(){
 const name=$("#collegeSelect").value,ds=$("#departmentSelect");ds.innerHTML="";
 let deps=[];STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{if(c.name===name)deps=c.departments;}));
 if(!deps.length){const o=document.createElement("option");o.value="";o.textContent="لا أقسام مسجلة بعد";ds.appendChild(o);return;}
 deps.forEach(d=>{const o=document.createElement("option");o.value=d;o.textContent=d;ds.appendChild(o);});
}
$("#collegeSelect").onchange=fillDepartments;
$("#q").oninput=e=>collegeCards($("#searchResults"),e.target.value.trim());
$$("[data-tab]").forEach(b=>b.onclick=()=>{
 $$("[data-tab]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
 ["paid","free","wisdom"].forEach(t=>$("#tab-"+t).hidden=t!==b.dataset.tab);
});
$$("[data-auth]").forEach(b=>b.onclick=()=>{
 $$("[data-auth]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
 ["login","register","reset"].forEach(t=>$("#form-"+t).hidden=t!==b.dataset.auth);
});
function handle(formId,fn,okText){
 $(formId).onsubmit=async e=>{e.preventDefault();
  const msg=e.target.querySelector(".msg"),fd=new FormData(e.target);
  if(!configured()){msg.className="msg error";msg.textContent="قاعدة البيانات غير مربوطة بعد، فلم يتم أي إجراء فعلي. اربط Supabase أولاً من متغيرات بيئة الاستضافة.";return;}
  msg.className="msg";msg.textContent="جارٍ التنفيذ…";
  try{const r=await fn(fd);msg.className="msg ok";msg.textContent=okText;
   if(r&&r.access_token){localStorage.setItem("session",JSON.stringify(r));$("#profileState").textContent="مسجل الدخول: "+(r.user?.email||"");$("#welcome").textContent="مرحباً بك";}
  }catch(err){msg.className="msg error";msg.textContent="تعذر التنفيذ: "+err.message;}
 };
}
handle("#form-login",fd=>signIn(fd.get("email"),fd.get("password")),"تم تسجيل الدخول.");
handle("#form-register",fd=>signUp(fd.get("email"),fd.get("password"),{name:fd.get("name"),phone:fd.get("phone"),college:fd.get("college"),department:fd.get("department")}),"تم إنشاء الحساب. تحقق من بريدك إن طلب Supabase التأكيد.");
handle("#form-reset",fd=>resetPassword(fd.get("email")),"أُرسل رابط الاستعادة إلى بريدك.");
$("#logout").onclick=()=>{localStorage.removeItem("session");$("#profileState").textContent="غير مسجل الدخول.";$("#accountMsg").textContent="تم تسجيل الخروج من هذا الجهاز.";};
$("#deleteAccount").onclick=()=>{
 $("#accountMsg").className="error";
 $("#accountMsg").textContent=configured()
  ? "حذف الحساب النهائي يتم من الخادم بعد تأكيد الهوية، ولم يُنفذ الآن."
  : "لا حساب فعلي بعد لأن قاعدة البيانات غير مربوطة، فلا شيء ليُحذف.";
};
try{const s=JSON.parse(localStorage.getItem("session")||"null");if(s?.user?.email)$("#profileState").textContent="مسجل الدخول: "+s.user.email;}catch{}
load().catch(()=>{$("#searchResults").textContent="تعذر تحميل هيكل الكليات.";});
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js");

// Phase 4: exams — locked until all published level lessons complete; graded on server.
async function renderExams(){
  const el=$("#examList"); if(!el) return;
  const cat=await (await fetch("src/exam-catalog.json")).json();
  el.innerHTML="";
  const note=document.createElement("p"); note.className="notice"; note.textContent=cat.note; el.appendChild(note);
  cat.exams.forEach(ex=>{
    const card=document.createElement("section"); card.className="card";
    const t=document.createElement("h3"); t.textContent="امتحان "+ex.level+" ";
    const b=document.createElement("span"); b.className="badge";
    b.textContent=ex.status==="published"?"منشور":"مسودة — بانتظار اعتماد المدير"; t.appendChild(b); card.appendChild(t);
    const p=document.createElement("p"); p.className="muted";
    p.textContent=ex.questions_count+" أسئلة · النجاح "+cat.pass_mark+"% يفتح المستوى التالي · يظهر بعد إكمال كل دروس المستوى";
    card.appendChild(p);
    const btn=document.createElement("button"); btn.className="btn"; btn.type="button"; btn.textContent="بدء الامتحان";
    btn.onclick=()=>startExam(ex);
    card.appendChild(btn); el.appendChild(card);
  });
}
async function startExam(ex){
  const area=$("#examArea"); area.innerHTML="";
  const msg=document.createElement("p"); msg.className="notice"; area.appendChild(msg);
  if(!examsConfigured()){msg.textContent="قاعدة البيانات غير مربوطة بعد، فلا امتحان فعلي الآن. اربط Supabase أولاً من متغيرات بيئة الاستضافة.";return;}
  if(ex.status!=="published"){msg.textContent="هذا الامتحان مسودة ولم يعتمده المدير بعد.";return;}
  msg.textContent="جارٍ جلب الأسئلة من الخادم…";
  try{
    const questions=await getExamQuestions(ex.id);
    msg.remove();
    const form=document.createElement("form"); form.className="card";
    questions.forEach((q,i)=>{
      const fs=document.createElement("fieldset");
      const lg=document.createElement("legend"); lg.lang="en"; lg.textContent=(i+1)+". "+q.q; fs.appendChild(lg);
      q.options.forEach((opt,j)=>{
        const lab=document.createElement("label"); lab.lang="en";
        const input=document.createElement("input"); input.type="radio"; input.name=q.id; input.value=j; input.required=true;
        input.style.width="auto"; input.style.minHeight="auto";
        lab.append(input,document.createTextNode(" "+opt)); fs.appendChild(lab);
      });
      form.appendChild(fs);
    });
    const submit=document.createElement("button"); submit.className="btn"; submit.type="submit";
    submit.textContent="تسليم وتصحيح على الخادم"; form.appendChild(submit);
    const out=document.createElement("p"); out.setAttribute("aria-live","polite"); form.appendChild(out);
    form.onsubmit=async e=>{
      e.preventDefault();
      const answers={}; questions.forEach(q=>{answers[q.id]=Number(new FormData(form).get(q.id));});
      out.textContent="جارٍ التصحيح على الخادم…";
      try{
        const r=await submitExam(ex.id,answers);
        out.textContent="درجتك "+r.score+"% ("+r.correct+"/"+r.total+") — "+
          (r.passed?("ناجح ✅"+(r.next_level?" فُتح لك مستوى "+r.next_level:"")):"لم تنجح بعد، راجع الدروس وحاول مجدداً.");
      }catch(err){out.className="error";out.textContent="تعذر التصحيح: "+err.message;}
    };
    area.appendChild(form);
  }catch(err){
    msg.className="notice error";
    msg.textContent=err.message.includes("locked")
      ? "الامتحان مقفل: أكمل كل دروس المستوى المنشورة أولاً."
      : "تعذر بدء الامتحان: "+err.message;
  }
}
renderExams().catch(()=>{});


// Phase 5: subscription + admin. Server enforces everything; honest pre-link.
const NOT_LINKED="قاعدة البيانات غير مربوطة بعد، فلم يتم أي إجراء فعلي. اربط Supabase أولاً من متغيرات بيئة الاستضافة.";
async function renderSubscription(){
  const el=$("#subState"); if(!el) return;
  if(!paymentsConfigured()){el.textContent="حالة الاشتراك: "+NOT_LINKED;return;}
  try{
    const s=await mySubscription();
    const names={none:"لا اشتراك بعد",pending:"طلبك قيد مراجعة المدير",
      approved:"اشتراك نشط ✅",rejected:"رُفض آخر طلب — راجع الإشعار وحاول مجدداً",
      expired:"انتهى اشتراكك — جدّد لفتح المدفوع"};
    el.textContent=(names[s.status]||s.status)+
      (s.expires_at?" · ينتهي في "+new Date(s.expires_at).toLocaleDateString("ar-SD"):"")+
      (s.days_left!=null?" · باقي "+s.days_left+" يوماً":"")+
      (s.expiring_soon?" · ⚠️ اشتراكك ينتهي خلال 3 أيام":"");
  }catch(err){el.textContent="سجّل دخولك أولاً لعرض حالة الاشتراك.";}
}
$("#form-subscribe").onsubmit=async e=>{
  e.preventDefault();
  const msg=e.target.querySelector(".msg"),fd=new FormData(e.target);
  if(!paymentsConfigured()){msg.className="msg error";msg.textContent=NOT_LINKED;return;}
  msg.className="msg";msg.textContent="جارٍ رفع الإشعار…";
  try{
    await submitReceipt({amount:PRICE_SDG,method:fd.get("method"),
      reference:fd.get("reference"),file:fd.get("receipt")});
    msg.className="msg ok";msg.textContent="وصل طلبك ✅ قيد مراجعة المدير، ويبدأ شهرك من لحظة القبول.";
    renderSubscription();
  }catch(err){msg.className="msg error";
    msg.textContent=err.message==="NOT_LOGGED_IN"?"سجّل دخولك أولاً.":"تعذر الرفع: "+err.message;}
};
renderSubscription();

function adminMsg(text,err=false){
  const el=$("#adminArea");el.innerHTML="";
  const p=document.createElement("p");p.className=err?"notice error":"notice";
  p.textContent=text;el.appendChild(p);return el;
}
function adminCard(title,lines,buttons=[]){
  const s=document.createElement("section");s.className="card";
  const t=document.createElement("h3");t.textContent=title;s.appendChild(t);
  lines.forEach(x=>{const p=document.createElement("p");p.className="muted";p.textContent=x;s.appendChild(p);});
  buttons.forEach(([label,fn])=>{
    const b=document.createElement("button");b.className="btn small";b.type="button";
    b.textContent=label;b.style.margin="4px";
    b.onclick=async()=>{b.disabled=true;
      try{await fn();adminMsg("تم ✅ حدّث التبويب لعرض الحالة الجديدة.");}
      catch(err){adminMsg("تعذر التنفيذ: "+err.message,true);}};
    s.appendChild(b);});
  return s;
}
async function renderAdmin(tab){
  if(!paymentsConfigured()){adminMsg(NOT_LINKED);return;}
  const el=adminMsg("جارٍ التحميل من الخادم…");
  try{
    if(tab==="students"){
      const rows=await adminStudents();el.innerHTML="";
      if(!rows.length)adminMsg("لا طلاب مسجلين بعد.");
      rows.forEach(r=>el.appendChild(adminCard(r.name||r.id,
        ["الدور: "+r.role+" · المستوى: "+(r.level||"—"),
         [r.college,r.department].filter(Boolean).join(" / ")||"بلا كلية"])));
    }else if(tab==="payments"){
      const rows=await adminPayments();el.innerHTML="";
      if(!rows.length)adminMsg("لا طلبات دفع بعد.");
      rows.forEach(r=>el.appendChild(adminCard("دفعة #"+r.id+" — "+r.status,
        ["المبلغ: "+r.amount+" جنيه · الطريقة: "+(r.payment_method||"—")+
         " · المرجع: "+(r.reference||"—"),
         "الإشعار: "+(r.receipt_url||"—"),
         r.expires_at?"ينتهي: "+new Date(r.expires_at).toLocaleDateString("ar-SD"):""],
        r.status==="pending"
          ?[["قبول وتفعيل شهر",()=>decidePayment(r.id,true)],
            ["رفض",()=>decidePayment(r.id,false)]]:[])));
    }else if(tab==="content"){
      const rows=await adminContent();el.innerHTML="";
      if(!rows.length)adminMsg("لا كورسات في قاعدة البيانات بعد — ازرع المحتوى واعتمده من هنا.");
      rows.forEach(r=>el.appendChild(adminCard(r.title,
        [[r.college,r.department,r.level].filter(Boolean).join(" / "),
         "الحالة: "+r.status+" · "+(r.is_free?"مجاني (ضمن 10%)":"مدفوع (ضمن 90%)")],
        [[r.status==="published"?"إرجاع مسودة":"اعتماد ونشر",
          ()=>setCourseStatus(r.id,r.status==="published"?"draft":"published")],
         [r.is_free?"جعله مدفوعاً":"جعله مجانياً",()=>setCourseFree(r.id,!r.is_free)]])));
    }else if(tab==="exams"){
      const rows=await adminExams();el.innerHTML="";
      if(!rows.length)adminMsg("لا امتحانات في قاعدة البيانات بعد.");
      rows.forEach(r=>el.appendChild(adminCard("امتحان "+r.level,
        ["الحالة: "+r.status+" · النجاح "+r.pass_mark+"%"],
        [[r.status==="published"?"إرجاع مسودة":"اعتماد ونشر",
          ()=>setExamStatus(r.id,r.status==="published"?"draft":"published")]])));
    }else if(tab==="price"){
      const rows=await getSettings();el.innerHTML="";
      const cur=rows[0]?.value?.monthly_price??PRICE_SDG;
      const form=document.createElement("form");form.className="card";
      form.innerHTML="<h3>سعر الاشتراك الشهري</h3>";
      const lab=document.createElement("label");lab.textContent="السعر بالجنيه السوداني";
      const input=document.createElement("input");input.type="number";input.min="1";
      input.value=cur;input.required=true;lab.appendChild(input);form.appendChild(lab);
      const b=document.createElement("button");b.className="btn";b.type="submit";
      b.textContent="حفظ السعر";form.appendChild(b);
      form.onsubmit=async e=>{e.preventDefault();
        try{await setPrice(Number(input.value));adminMsg("حُفظ السعر الجديد ✅");}
        catch(err){adminMsg("تعذر الحفظ: "+err.message,true);}};
      el.appendChild(form);
      const wf=document.createElement("form");wf.className="card";
      wf.innerHTML="<h3>إضافة حكمة</h3>";
      const en=document.createElement("input");en.placeholder="Wisdom in English";en.lang="en";en.required=true;
      const ar=document.createElement("input");ar.placeholder="ترجمتها بالعربية";ar.required=true;
      const wb=document.createElement("button");wb.className="btn";wb.type="submit";
      wb.textContent="إضافة الحكمة";wf.append(en,ar,wb);
      wf.onsubmit=async e=>{e.preventDefault();
        try{await addWisdom(en.value,ar.value);adminMsg("أُضيفت الحكمة ✅");}
        catch(err){adminMsg("تعذر الإضافة: "+err.message,true);}};
      el.appendChild(wf);
    }
  }catch(err){
    adminMsg(err.message.includes("admin")||err.message.includes("permission")
      ?"هذا القسم للمدير فقط، وحسابك الحالي ليس مديراً."
      :"تعذر التحميل: "+err.message,true);
  }
}
$$("[data-admin]").forEach(b=>b.onclick=()=>{
  $$("[data-admin]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
  renderAdmin(b.dataset.admin);
});
document.querySelector('nav.bottom button[data-go="admin"]')
  .addEventListener("click",()=>renderAdmin("students"));
