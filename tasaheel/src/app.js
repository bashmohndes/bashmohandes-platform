import { configured, signIn, signUp, resetPassword, refreshSession, getUser } from "./services/auth.js";
import { examsConfigured, getExamQuestions, submitExam } from "./services/exams.js";
import { paymentsConfigured, PRICE_SDG, mySubscription, mySubscriptionDirect,
  ensureProfile, submitReceipt,
  adminStudents, adminPayments, adminProfileNames, receiptSignedUrl,
  decidePayment, adminContent, setCourseStatus,
  setCourseFree, adminExams, setExamStatus, getSettings, setPrice, addWisdom,
  startPaymentChat, ensureMyConversation, listConversations, conversationMessages,
  sendChatMessage, chatUnreadCount, collegeCourses, courseLessons, getLesson, updateMyCollege }
  from "./services/payments.js";
import {initEncyclopedia,renderEncAdmin,renderDepartmentRefs,renderCollegeSearch,contentCounts} from "./encyclopedia.js";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const BANKAK_ACCOUNT="9843209", OWNER_PHONE="0115366414", OWNER_WA="249115366414";
let profile=null, subscription=null, currentPrice=PRICE_SDG;
let hasChatAccess=false, chatAccessChecked=false, paymentJustSubmitted=false;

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
  document.addEventListener(ev,e=>{ if(!inField(e)&&!e.target.closest(".enc-allow-copy"))e.preventDefault(); }));

/* ===== رسائل عربية هادئة — لا أخطاء خام للطالب ===== */
function friendly(err){
  const m=String(err?.message||err||"");
  if(m==="NETWORK")return "تعذّر الوصول إلى الخادم الآن. تحقق من اتصالك وحاول مجدداً بعد قليل.";
  if(m==="NOT_CONFIGURED")return "الخدمة غير مفعّلة بعد. حاول لاحقاً أو تواصل مع الدعم.";
  if(m==="NOT_LOGGED_IN")return "سجّل دخولك أولاً.";
  if(/invalid_credentials|Invalid login/i.test(m))return "البريد أو كلمة المرور غير صحيحة.";
  if(/email_not_confirmed|Email not confirmed/i.test(m))
    return "حسابك بانتظار تأكيد البريد. افتح بريدك وادوس رابط التأكيد، ثم سجّل دخولك.";
  if(/user_already_exists|already registered/i.test(m))
    return "هذا البريد مسجل من قبل. سجّل دخولك مباشرة.";
  if(/over_email_send_rate_limit|rate limit|only request this after/i.test(m))
    return "وصلنا حد إرسال رسائل التأكيد مؤقتاً. إن كنت أنشأت حسابك قبل قليل فحسابك موجود — سجّل دخولك مباشرة، أو انتظر بضع دقائق ثم حاول مجدداً. لا تكرر إنشاء الحساب حتى لا يتجدد الحد.";
  if(/weak_password|Password should/i.test(m))return "كلمة المرور ضعيفة. اختر 8 أحرف على الأقل مع أرقام.";
  if(/invalid.*email|Unable to validate email/i.test(m))return "اكتب بريداً إلكترونياً صحيحاً.";
  if(/pending/i.test(m))return "عندك طلب دفع قيد مراجعة المدير بالفعل.";
  if(/amount/i.test(m))return "المبلغ المحوَّل ناقص أو غير مطابق لسعر الاشتراك — التحويلة الناقصة غير مقبولة والمنصة غير مسؤولة عنها.";
  if(/PGRST202|PGRST205|Could not find/i.test(m))
    return "تعذّر إتمام الطلب الآن. أرسل الإشعار واتساب وسنفعّل حسابك بعد المراجعة.";
  if(/admin only/i.test(m))return "حسابك الحالي ليس مديراً. سجّل دخولك بحساب المدير ثم حاول مجدداً.";
  if(/already decided/i.test(m))return "هذا الطلب تم البت فيه من قبل. حدّث القائمة لعرض حالته.";
  if(/payment not found/i.test(m))return "طلب الدفع غير موجود. حدّث القائمة وحاول مجدداً.";
  if(/JWT|jwt expired|PGRST301|invalid.*token/i.test(m))
    return "انتهت جلسة الدخول. سجّل خروجك ودخولك مجدداً ثم حاول.";
  if(err?.status===401)return "انتهت جلسة الدخول. سجّل خروجك ودخولك مجدداً ثم حاول.";
  if(err?.status===403)return "لا صلاحية لتنفيذ هذا الإجراء بحسابك الحالي.";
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
  progress:"progress",account:"account",payment:"account",admin:"account",chat:"account",
  encyclopedia:"home","enc-specialties":"home","enc-terms":"home","enc-term":"home","enc-quiz":"home"};
function go(name){
  // لوحة المدير لا تظهر إلا للمدير (دور مؤكد من الخادم)
  if(name==="admin"&&profile?.role!=="admin")name="account";
  // المشترك المعتمد أو صاحب الطلب المعلّق لا يرى نموذج دفع جديداً.
  if(name==="payment"&&getSession()?.access_token&&
     ["approved","pending"].includes(normalizedSubscription(subscription)?.status)){
    name="account";
  }
  // محادثة المدير تظهر فقط بعد إرسال إشعار تحويل أو وجود محادثة سابقة.
  if(name==="chat"&&profile?.role!=="admin"&&!hasChatAccess)name="account";
  if(name!=="payment")paymentJustSubmitted=false;
  $$(".screen").forEach(s=>s.classList.toggle("active",s.id==="screen-"+name));
  $$("nav.bottom button").forEach(b=>{
    if(b.dataset.go===NAV_SCREENS[name])b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
  window.scrollTo(0,0);
  if(name!=="chat")stopChatPolling();
  if(name==="academy"&&STRUCTURE.length){renderAcademyTab("paid");if(selectedTab!=="paid")renderAcademyTab(selectedTab);}
  if(name==="payment")renderSubscription();
  if(name==="admin")renderAdmin(currentAdminTab);
  if(name==="chat")renderChat();
}
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));

/* ===== الجلسة ===== */
function getSession(){try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null}}
function saveSession(r){if(r?.access_token)localStorage.setItem("session",JSON.stringify(r));}
// رابط تأكيد البريد: دخول مباشر بلا نموذج إضافي — نجلب بيانات المستخدم
// برمز الدخول، ثم نوجّه لصفحة الدفع إن لم يوجد اشتراك نشط، وإلا للرئيسية.
let hashEntry=false;
async function enterWithSession(session,okText){
  if(session?.access_token&&!session.user){
    try{ session={...session,user:await getUser(session.access_token)}; }catch{/* يُستكمل لاحقاً */}
  }
  saveSession(session);
  if(okText)toast(okText);
  await refreshUserState();
  const sub=normalizedSubscription(await renderSubscription());
  // المدير والمشترك النشط وصاحب الطلب المعلّق يدخلون مباشرة دون صفحة دفع.
  if(profile?.role==="admin"||["approved","pending"].includes(sub?.status))go("home");
  else go("payment");
}
(function captureHashSession(){
  if(!location.hash.includes("access_token="))return;
  const p=new URLSearchParams(location.hash.slice(1));
  const access_token=p.get("access_token");
  if(!access_token)return;
  hashEntry=true;
  const prev=getSession()||{};
  const session={...prev,access_token,
    refresh_token:p.get("refresh_token")||prev.refresh_token,
    expires_at:Math.floor(Date.now()/1000)+Number(p.get("expires_in")||3600)};
  history.replaceState(null,"",location.pathname+location.search);
  saveSession(session);
  enterWithSession(session,"تم تأكيد بريدك ✅ دخلت مباشرة").catch(()=>go("account"));
})();
async function restoreSession(){
  const s=getSession();
  if(!s?.access_token)return null;
  if(s.expires_at && s.expires_at*1000<Date.now() && s.refresh_token && configured()){
    try{const r=await refreshSession(s.refresh_token);saveSession(r);return r;}
    catch{localStorage.removeItem("session");return null;}
  }
  if(s.access_token&&!s.user&&configured()){
    try{const user=await getUser(s.access_token);
      const full={...s,user};saveSession(full);return full;}
    catch{/* تبقى الجلسة، وتُستكمل البيانات عند أول طلب ناجح */}
  }
  return s;
}
function normalizedSubscription(raw){
  if(!raw)return null;
  const sub={...raw};
  const expiry=sub.expires_at?new Date(sub.expires_at):null;
  const validExpiry=expiry&&!Number.isNaN(expiry.getTime());
  if(sub.status==="approved"&&validExpiry&&expiry.getTime()<=Date.now()){
    sub.status="expired";sub.days_left=0;sub.expiring_soon=false;
  }else if(sub.status==="approved"&&validExpiry){
    sub.days_left=Math.max(0,Math.ceil((expiry.getTime()-Date.now())/86400000));
    sub.expiring_soon=expiry.getTime()<=Date.now()+3*86400000;
  }
  return sub;
}
function formatKhartoumDate(iso){
  if(!iso)return "";
  const d=new Date(iso);
  if(Number.isNaN(d.getTime()))return "";
  return d.toLocaleDateString("ar-SD",{timeZone:"Africa/Khartoum",
    year:"numeric",month:"long",day:"numeric"});
}
function parseAmount(v){
  const digits=String(v??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[^0-9]/g,"");
  return digits?Number(digits):NaN;
}
function syncAmountWithPrice(){
  const input=$('#form-subscribe [name="amount"]');
  if(!input)return;
  // القيمة الافتراضية قيمة حقيقية قابلة للإرسال، لا placeholder.
  // لا نستبدل مبلغاً عدّله الطالب بنفسه إذا تغيّر السعر من الخادم.
  if(!input.value.trim()||input.dataset.autofilled==="true"){
    input.value=currentPrice.toLocaleString("en-US");
    input.dataset.autofilled="true";
  }
}
function updateChatVisibility(){
  const show=Boolean(getSession()?.access_token)&&profile?.role!=="admin"&&hasChatAccess;
  const btn=$("#myChatBtn"),sp=$("#myChatSpace");
  if(btn)btn.hidden=!show;
  if(sp)sp.hidden=!show;
  if(!show&&profile?.role!=="admin"&&$("#screen-chat").classList.contains("active"))
    go("account");
}
async function refreshChatAccess(){
  if(!getSession()?.access_token||profile?.role==="admin"){
    hasChatAccess=false;chatAccessChecked=true;updateChatVisibility();return false;
  }
  const sub=normalizedSubscription(subscription);
  const submittedPayment=Boolean(sub&&sub.status&&sub.status!=="none");
  let hasConversation=false;
  try{
    const convs=await listConversations();
    hasConversation=Array.isArray(convs)&&convs.length>0;
    if(hasConversation&&!myConversationId)myConversationId=convs[0].id;
  }catch{/* طلب دفع سابق يكفي لإظهار الزر حتى لو تعذّر جلب المحادثات */}
  hasChatAccess=submittedPayment||hasConversation;
  chatAccessChecked=true;
  updateChatVisibility();
  return hasChatAccess;
}
function updateAdminVisibility(){
  const isAdmin=profile?.role==="admin";
  const btn=$("#adminBtn"),sp=$("#adminBtnSpace");
  if(btn)btn.hidden=!isAdmin;
  if(sp)sp.hidden=!isAdmin;
  if(!isAdmin&&$("#screen-admin").classList.contains("active"))go("account");
  updateChatVisibility();
}
async function refreshUserState(){
  const s=getSession();
  const loggedIn=Boolean(s?.access_token);
  $("#authBox").hidden=loggedIn;
  $("#profileBox").hidden=!loggedIn;
  if(!loggedIn){
    profile=null;subscription=null;hasChatAccess=false;chatAccessChecked=false;
    myConversationId=null;updateAdminVisibility();updateSubChip();updateAccountActions();return;
  }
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
  updateAdminVisibility();
  await renderSubscription();
  await refreshChatAccess();
  refreshChatBadge();
  if(STRUCTURE.length){renderAcademyTab("paid");if(selectedTab!=="paid")renderAcademyTab(selectedTab);}
}
function subStatusText(raw){
  const s=normalizedSubscription(raw);
  if(!s)return "حالة الاشتراك تظهر بعد تسجيل الدخول.";
  const names={none:"لا اشتراك بعد — حوّل وارفع الإشعار للتفعيل",
    pending:"⏳ طلبك قيد مراجعة المدير — يبدأ شهرك من لحظة القبول",
    approved:"✅ اشتراكك نشط",rejected:"رُفض آخر طلب — راجع الإشعار وحاول مجدداً",
    expired:"انتهى اشتراكك — جدّد لفتح المحتوى المدفوع"};
  const expiry=formatKhartoumDate(s.expires_at);
  return (names[s.status]||"حالة الاشتراك غير معروفة")+
    (expiry?" · ينتهي في "+expiry:"")+
    (s.days_left!=null&&s.status==="approved"?" · باقي "+s.days_left+" يوماً":"")+
    (s.expiring_soon?" · ⚠️ ينتهي خلال 3 أيام":"");
}
function updatePaymentAccess(){
  const sub=normalizedSubscription(subscription);
  const restricted=["approved","pending"].includes(sub?.status);
  $$("[data-payment-flow]").forEach(el=>{el.hidden=restricted;});
  const card=$("#paymentStatusCard");
  if(card){
    card.hidden=!restricted||paymentJustSubmitted;
    if(restricted){
      $("#paymentStatusTitle").textContent=sub.status==="approved"
        ?"✅ اشتراكك نشط":"⏳ طلبك قيد مراجعة المدير";
      $("#paymentStatusText").textContent=sub.status==="approved"
        ?"ينتهي في "+formatKhartoumDate(sub.expires_at)+
          (sub.days_left!=null?" · باقي "+sub.days_left+" يوماً":"")+
          (sub.expiring_soon?" · ⚠️ ينتهي خلال 3 أيام":"")
        :"يبدأ شهرك من لحظة قبول المدير. لا حاجة لرفع إشعار جديد الآن.";
    }
  }
  // بطاقة نجاح الإرسال تبقى ظاهرة مرة واحدة بعد رفع الإشعار مباشرة.
  if(!paymentJustSubmitted){
    const success=$("#paySuccess");
    if(success)success.hidden=true;
  }
  if(restricted&&$("#screen-payment").classList.contains("active")&&!paymentJustSubmitted)
    go("account");
}
function updateAccountActions(){
  const sub=normalizedSubscription(subscription);
  const loggedIn=Boolean(getSession()?.access_token);
  const restricted=loggedIn&&["approved","pending"].includes(sub?.status);
  const payBtn=$("#accountPayBtn"),paySpace=$("#accountPaySpace");
  if(payBtn)payBtn.hidden=restricted;
  if(paySpace)paySpace.hidden=restricted;
  const card=$("#accountSubCard");
  if(card){
    const show=loggedIn&&sub&&sub.status&&sub.status!=="none";
    card.hidden=!show;
    if(show){
      $("#accountSubTitle").textContent=sub.status==="approved"
        ?"✅ اشتراكك نشط"
        :sub.status==="pending"?"⏳ طلبك قيد مراجعة المدير"
        :sub.status==="expired"?"انتهى اشتراكك":"حالة اشتراكك";
      $("#accountSubText").textContent=sub.status==="approved"
        ?"ينتهي في "+formatKhartoumDate(sub.expires_at)+
          (sub.days_left!=null?" · باقي "+sub.days_left+" يوماً":"")+
          (sub.expiring_soon?" · ⚠️ ينتهي خلال 3 أيام":"")
        :sub.status==="pending"
          ?"يبدأ شهرك من لحظة قبول المدير. لا حاجة لرفع إشعار جديد الآن."
          :subStatusText(sub);
    }
  }
  updateChatVisibility();
  updatePaymentAccess();
}
function updateSubChip(){
  const chip=$("#subChip"),btn=$("#heroPayBtn");
  const sub=normalizedSubscription(subscription);
  if(sub?.status==="approved"){
    chip.textContent="✅ اشتراكك نشط"+(sub.days_left!=null?" · باقي "+sub.days_left+" يوماً":"");
    btn.textContent="اشتراكي";btn.dataset.go="account";
  }else if(sub?.status==="pending"){
    chip.textContent="⏳ طلب التفعيل قيد المراجعة";btn.textContent="حالة طلبي";
    btn.dataset.go="account";
  }else{
    chip.textContent="اشتراك شهري "+currentPrice.toLocaleString("en-US")+" جنيه";
    btn.textContent="فعّل اشتراكك";btn.dataset.go="payment";
  }
  updateWaLink();
}
async function renderSubscription(){
  const el=$("#subState");
  if(!getSession()?.access_token){
    subscription=null;
    if(el)el.textContent="سجّل دخولك أو أنشئ حسابك أولاً، ثم حوّل وارفع الإشعار.";
    updateSubChip();updateAccountActions();syncAmountWithPrice();return null;
  }
  try{ subscription=normalizedSubscription(await mySubscription()); }
  catch{
    try{ subscription=normalizedSubscription(await mySubscriptionDirect()); }
    catch{ subscription=null; }
  }
  const price=Number(subscription?.price)||
    Number((await getSettings().catch(()=>[]))[0]?.value?.monthly_price)||PRICE_SDG;
  if(price>0){currentPrice=price;
    $$(".price-val").forEach(e=>e.textContent=price.toLocaleString("en-US")+" جنيه");}
  syncAmountWithPrice();
  if(el)el.textContent=subStatusText(subscription);
  updateSubChip();
  updateAccountActions();
  // إرسال إشعار سابق يفتح زر الرسائل حتى قبل إنشاء محادثة ناجحة.
  if(subscription?.status&&subscription.status!=="none"&&profile?.role!=="admin"){
    hasChatAccess=true;chatAccessChecked=true;updateChatVisibility();
  }
  return subscription;
}
function updateWaLink(){
  const s=getSession(),meta=s?.user?.user_metadata||{};
  const ref=$('#form-subscribe [name="reference"]')?.value?.trim();
  const amt=$('#form-subscribe [name="amount"]')?.value?.trim();
  const lines=["السلام عليكم، أنا "+(meta.name||profile?.name||"طالب في علومك"),
    "حوّلت اشتراك علومك "+(amt||currentPrice.toLocaleString("en-US"))+" جنيه إلى حساب بنكك "+BANKAK_ACCOUNT,
    s?.user?.email?"بريدي: "+s.user.email:null,
    ref?"رقم العملية: "+ref:null,
    "سأرفق صورة إشعار التحويل هنا للتفعيل."].filter(Boolean);
  $("#waBtn").href="https://wa.me/"+OWNER_WA+"?text="+encodeURIComponent(lines.join("\n"));
}
$('#form-subscribe [name="reference"]').addEventListener("input",updateWaLink);
$('#form-subscribe [name="amount"]').addEventListener("input",e=>{
  e.target.dataset.autofilled=
    parseAmount(e.target.value)===currentPrice?"true":"false";
  updateWaLink();
});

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
let STRUCTURE=[],WISDOMS=[],CATALOG=null,currentTab="paid",selectedTab="paid",lastCategory=null;
const CAT_ICONS={"الكليات الطبية":"🩺","الكليات الهندسية":"⚙️","الكليات الأدبية":"📚","كليات علمية أخرى":"🔬"};
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;
  if(text!=null)e.textContent=text;return e;}
function isApprovedSub(){
  return profile?.role==="admin"||normalizedSubscription(subscription)?.status==="approved";
}
function myCollegeName(){
  return profile?.college||getSession()?.user?.user_metadata?.college||"";
}
// الكلية المختارة عند التسجيل تفتح كل أقسامها تلقائياً بعد اعتماد الاشتراك،
// وبقية الكليات المدفوعة تبقى مقفلة (والمنع الفعلي من الخادم RLS/get_lesson).
function collegeLocked(c,tab){
  if(tab!=="paid")return false;
  if(profile?.role==="admin")return false;
  return !(isApprovedSub()&&c.name===myCollegeName());
}
function collegeUnlocked(c){return profile?.role==="admin"||(isApprovedSub()&&c.name===myCollegeName())}
function collegeButton(c,tab){
  const lock=collegeLocked(c,tab);
  const mine=c.name===myCollegeName()&&tab==="paid";
  const b=el("button","college-card glass");b.type="button";
  const left=el("span");left.append(el("b",null,(c.icon||"🎓")+" "+c.name+(lock?" 🔒":mine?" ✅":"")),
    el("div","muted",c.desc||""),
    el("div","muted",mine&&!lock
      ?"مشترك — كل أقسامها ومراجعها مفتوحة لك ("+c.departments.length+" قسماً)"
      :c.departments.length?c.departments.length+" قسماً · معاينة مجانية، والشرح الكامل باشتراك الكلية":"هيكل جاهز — المحتوى بانتظار دوره"),
    el("span","chip small",lock?"اشترك لفتح الكلية":"ادخل الكلية"));
  b.append(left,el("span","muted","‹"));
  b.onclick=()=>openCollege(c,tab);
  return b;
}
function openCategory(cat,tab){
  lastCategory={cat,tab};
  $("#collegesTitle").textContent=(CAT_ICONS[cat.category]||"🎓")+" "+cat.category;
  const list=$("#collegesList");list.innerHTML="";
  if(tab==="paid"&&!isApprovedSub())
    list.append(el("p","notice","أقسام كليتك التي اخترتها عند التسجيل تفتح كلها تلقائياً بعد الدفع وقبول المدير اشتراكك."));
  cat.colleges.forEach(c=>list.append(collegeButton(c,tab)));
  go("colleges");
}
function lessonBodyNodes(body){
  const nodes=[];
  if(!body)return nodes;
  if(typeof body==="string"){nodes.push(el("p",null,body));return nodes;}
  if(body.intro)nodes.push(el("p",null,body.intro));
  if(Array.isArray(body.points)){
    const ul=el("ul","trust-list");
    body.points.forEach(p=>ul.append(el("li",null,String(p))));
    nodes.push(ul);
  }
  if(body.example_en){const p=el("p",null,body.example_en);p.lang="en";nodes.push(p);}
  if(body.example_ar)nodes.push(el("p","muted",body.example_ar));
  return nodes;
}
async function openDepartment(c,dept,tab){
  const box=$("#collegeDetail");box.innerHTML="";
  const card=el("div","card glass");
  const back=el("button","back","→ رجوع إلى "+c.name);back.type="button";
  back.onclick=()=>openCollege(c,tab);
  card.append(back,el("h2","screen-title","📚 "+dept),
    el("p","muted",c.name+(collegeUnlocked(c)?" · كل دروس ومراجع هذا القسم مفتوحة لك":" · معاينة مجانية — الشرح الكامل باشتراك الكلية")));
  const refs=el("div");card.append(refs);
  renderDepartmentRefs(refs,c.name,dept,collegeUnlocked(c)).catch(()=>{});
  const area=el("div");area.append(el("h3",null,"🎓 دروس القسم"),el("p","notice","جارٍ تحميل دروس القسم…"));
  card.append(area);box.append(card);go("college");
  try{
    const courses=await collegeCourses(c.name);
    const mine=courses.filter(x=>(x.department||"")===dept);
    area.innerHTML="";
    if(!mine.length){
      area.append(el("p","notice","دروس هذا القسم تُجهَّز الآن وتظهر هنا تلقائياً عند نشرها. اشتراكك يفتح القسم كاملاً دون دفع إضافي."));
      return;
    }
    for(const course of mine){
      area.append(el("h3",null,course.title+(course.is_free?" · مجاني":"")));
      const lessons=await courseLessons(course.id).catch(()=>[]);
      if(!lessons.length){area.append(el("p","muted","لا دروس منشورة في هذا الكورس بعد."));continue;}
      lessons.forEach(lesson=>{
        const b=el("button","college-card glass");b.type="button";
        const left=el("span");left.append(el("b",null,lesson.title),
          el("div","muted","ادوس لفتح الدرس"));
        b.append(left,el("span","muted","‹"));
        b.onclick=async()=>{
          b.disabled=true;
          try{
            const full=await getLesson(lesson.id);
            const view=el("div","card glass");
            const bb=el("button","back","→ رجوع إلى "+dept);bb.type="button";
            bb.onclick=()=>openDepartment(c,dept,tab);
            view.append(bb,el("h2","screen-title",full.title));
            lessonBodyNodes(full.body).forEach(n=>view.append(n));
            box.innerHTML="";box.append(view);window.scrollTo(0,0);
          }catch(err){toast(friendly(err));b.disabled=false;}
        };
        area.append(b);
      });
    }
  }catch(err){
    area.innerHTML="";
    area.append(el("p","notice","تعذّر تحميل دروس القسم الآن. حاول بعد قليل."));
  }
}
function openCollege(c,tab){
  const lock=collegeLocked(c,tab);
  const mine=c.name===myCollegeName();
  const box=$("#collegeDetail");box.innerHTML="";
  const card=el("div","card glass");
  card.append(el("h2","screen-title",c.name+(lock?" 🔒":mine&&tab==="paid"?" ✅":"")));
  if(mine&&tab==="paid"&&!lock)
    card.append(el("p","notice ok","✅ اشتراكك معتمد — كل أقسام كليتك مفتوحة لك تلقائياً. ادوس أي قسم لبدء دروسه."));
  else if(mine&&tab==="paid")
    card.append(el("p","notice","هذه كليتك التي اخترتها عند التسجيل. كل أقسامها تفتح تلقائياً بعد الدفع وقبول المدير اشتراكك."));
  if(CATALOG&&c.name===CATALOG.filled_college.name)
    card.append(el("span","badge","أول كلية ممتلئة بالمصطلحات: "+CATALOG.filled_college.terms_count+" مصطلحاً"));
  const searchBox=el("div","card glass");card.append(searchBox);
  renderCollegeSearch(searchBox,c.name,collegeUnlocked(c)).catch(()=>{});
  card.append(el("h3",null,"الأقسام والتخصصات"+(lock?" — معاينة مجانية 🔒":" — مفتوحة كلها ✅")));
  if(c.departments.length){
    const wrap=el("div","dept-grid");
    c.departments.forEach(d=>{
      const chip=el("button","dept-chip dept-open",d+(lock?" 🔒":" 📖"));chip.type="button";
      chip.onclick=()=>openDepartment(c,d,tab);
      wrap.append(chip);
    });
    card.append(wrap);
  }else card.append(el("p","muted","هيكل الكلية جاهز — أقسامها تظهر هنا عند إضافتها."));
  if(lock){
    const sub=normalizedSubscription(subscription);
    if(sub?.status==="pending"){
      card.append(el("p","notice","⏳ طلبك قيد مراجعة المدير — تفتح أقسام كليتك كلها فور القبول."));
    }else{
      const btn=el("button","btn grad",mine
        ?"فعّل اشتراكك لفتح كل أقسام كليتك":"المحتوى المدفوع يفتح باشتراك معتمد");
      btn.type="button";btn.onclick=()=>go("payment");card.append(btn);
    }
  }
  box.append(card);go("college");
}
$("#collegeBack").onclick=()=>lastCategory?openCategory(lastCategory.cat,lastCategory.tab):go("academy");
function renderAcademyTab(tab){
  currentTab=selectedTab;
  const box=$("#tab-"+tab);if(!box||tab==="wisdom")return;
  box.innerHTML="";
  const approved=isApprovedSub(),mine=myCollegeName();
  const loggedIn=Boolean(getSession()?.access_token);
  if(tab==="paid"){
    if(approved&&mine)
      box.append(el("p","notice ok","✅ اشتراكك معتمد — كل أقسام كليتك «"+mine+"» مفتوحة لك تلقائياً."));
    else if(loggedIn&&mine)
      box.append(el("p","notice","كليتك «"+mine+"» — كل أقسامها تفتح تلقائياً بعد الدفع وقبول المدير اشتراكك."));
    else
      box.append(el("p","notice","اختر كليتك عند التسجيل، وكل أقسامها تفتح تلقائياً بعد الدفع وقبول المدير اشتراكك (35,000 جنيه شهرياً)."));
    // طالب مسجل بلا كلية في ملفه: يختارها هنا وتُحفظ
    if(loggedIn&&!mine&&profile?.role!=="admin"){
      const pick=el("div","card glass");
      pick.append(el("h3",null,"🏫 اختر كليتك"),
        el("p","muted","اختر الكلية التي تدرس فيها، وستفتح كل أقسامها بعد اعتماد اشتراكك."));
      const sel=el("select");sel.setAttribute("aria-label","اختر كليتك");
      STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{
        const o=el("option",null,c.name);o.value=c.name;sel.append(o);
      }));
      const save=el("button","btn grad","حفظ كليتي");save.type="button";
      save.onclick=async()=>{
        save.disabled=true;save.textContent="جارٍ الحفظ…";
        try{
          await updateMyCollege(sel.value,"");
          if(profile)profile.college=sel.value;
          toast("حُفظت كليتك ✅ "+sel.value);
          renderAcademyTab("paid");
        }catch(err){toast(friendly(err));save.disabled=false;save.textContent="حفظ كليتي";}
      };
      pick.append(sel,save);box.append(pick);
    }
    // بطاقة كليتي المفتوحة في الأعلى
    if(mine){
      let myCollege=null;
      STRUCTURE.forEach(cat=>cat.colleges.forEach(c=>{if(c.name===mine)myCollege=c;}));
      if(myCollege){
        box.append(el("h3",null,approved?"🏫 كليتي — مفتوحة":"🏫 كليتي"));
        box.append(collegeButton(myCollege,"paid"));
      }
    }
  }else{
    box.append(el("p","notice","الكورسات المجانية (10% من المحتوى) مفتوحة للجميع."));
  }
  if(CATALOG){
    box.append(el("h3",null,"الإنجليزي الأساسي"));
    const row=el("div","level-row");
    CATALOG.basic_english.forEach(level=>{
      const chip=el("div","level-chip glass");
      chip.append(el("b",null,level.code),el("span",null,level.title_ar),
        el("div","muted small",level.lessons.length+" درساً"+(approved?" · مفتوح لك":"")));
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
      el("span",null,cat.colleges.length+" كلية"+(tab==="paid"&&!approved?" 🔒":"")));
    card.onclick=()=>openCategory(cat,tab);
    grid.append(card);
  });
  box.append(grid);
}
$$("[data-tab]").forEach(b=>b.onclick=()=>{
  selectedTab=b.dataset.tab;currentTab=selectedTab;
  $$("[data-tab]").forEach(x=>x.setAttribute("aria-selected",x===b?"true":"false"));
  ["paid","free","wisdom"].forEach(t=>$("#tab-"+t).hidden=t!==b.dataset.tab);
  renderAcademyTab(b.dataset.tab);
});
async function load(){
  STRUCTURE=await (await fetch("src/structure.json")).json();
  {const nc=STRUCTURE.reduce((a,c)=>a+c.colleges.length,0);
   const nd=STRUCTURE.reduce((a,c)=>a+c.colleges.reduce((x,y)=>x+y.departments.length,0),0);
   const sc=$("#statColleges"),sd=$("#statDepts");
   if(sc)sc.textContent=nc;if(sd)sd.textContent=nd;
   const home=$("#homeColleges");
   if(home){home.innerHTML="";STRUCTURE.forEach(cat=>{
     const b=el("button","cat-card glass");b.type="button";
     b.append(el("span","cat-ico",CAT_ICONS[cat.category]||"🎓"),el("b",null,cat.category),
       el("span",null,cat.colleges.length+" كلية — مراجعها داخل أقسامها"));
     b.onclick=()=>{go("academy");openCategory(cat,"paid")};
     home.append(b);});}}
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
  // حالة الاشتراك قد تصل قبل الهيكل أو بعده — نعيد الرسم بعد اكتمالهما
  // حتى لا يرى المشترك المعتمد كليته مقفلة لحظة الدخول.
  if(getSession()?.access_token)
    refreshUserState().then(()=>{renderAcademyTab("paid");if(selectedTab!=="paid")renderAcademyTab(selectedTab);}).catch(()=>{});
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
      box.append(collegeButton(c,"paid"));shown++;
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
  form.querySelector(".auth-help")?.remove();
}
function showAuthTab(name,email){
  $$("[data-auth]").forEach(x=>x.setAttribute("aria-selected",x.dataset.auth===name?"true":"false"));
  ["login","register","reset"].forEach(t=>$("#form-"+t).hidden=t!==name);
  const form=$("#form-"+name);
  if(email&&form.querySelector('[name="email"]'))
    form.querySelector('[name="email"]').value=email;
  form.scrollIntoView({behavior:"smooth",block:"center"});
}
// اختصارات أسفل رسالة الخطأ: دخول مباشر أو استعادة، بدل إعادة إنشاء الحساب
// وحرق حد إرسال البريد.
function setAuthHelp(form,email){
  form.querySelector(".auth-help")?.remove();
  const help=el("div","auth-help");
  const login=el("button","btn grad","تسجيل الدخول مباشرة");login.type="button";
  login.onclick=()=>showAuthTab("login",email);
  const reset=el("button","btn ghost","نسيت كلمة المرور؟");reset.type="button";
  reset.onclick=()=>showAuthTab("reset",email);
  help.append(login,reset);
  form.querySelector(".msg").after(help);
}
function setLoading(form,on,label){
  const btn=form.querySelector('button[type="submit"]');
  if(!btn)return;
  if(on){btn.dataset.label=btn.textContent;btn.textContent=label;btn.disabled=true;btn.classList.add("loading");}
  else{btn.textContent=btn.dataset.label||btn.textContent;btn.disabled=false;btn.classList.remove("loading");}
}
function fieldError(input,text){
  const field=input.closest(".field")||input.parentElement;
  field.classList.add("invalid");
  let err=field.querySelector(".field-err");
  if(!err){err=el("small","field-err");field.append(err);}
  err.textContent=text;input.focus();
  return false;
}
function clearFieldErrors(form){
  form.querySelectorAll(".field.invalid").forEach(f=>f.classList.remove("invalid"));
}
$$(".auth-form input,.auth-form select").forEach(inp=>
  inp.addEventListener("input",()=>inp.closest(".field")?.classList.remove("invalid")));
$$(".pw-toggle").forEach(b=>b.onclick=()=>{
  const input=b.parentElement.querySelector("input");
  const show=input.type==="password";
  input.type=show?"text":"password";
  b.textContent=show?"🙈":"👁️";
  b.setAttribute("aria-label",show?"إخفاء كلمة المرور":"إظهار كلمة المرور");
});
$('#form-register [name="password"]').addEventListener("input",e=>{
  const v=e.target.value;let score=0;
  if(v.length>=8)score++;if(v.length>=12)score++;
  if(/[0-9]/.test(v))score++;if(/[^A-Za-z0-9]/.test(v))score++;
  const bar=$("#pwMeterBar"),text=$("#pwMeterText");
  bar.style.width=(score*25)+"%";
  bar.style.background=["var(--danger)","var(--danger)","var(--gold)","var(--cyan)","var(--green)"][score];
  text.textContent=v?["كلمة مرور ضعيفة جداً","ضعيفة — أضف أرقاماً","متوسطة — زد الطول",
    "قوية 👍","ممتازة ✅"][score]
    :"اختر كلمة مرور قوية لا تستخدمها في مكان آخر.";
});
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function validateAuth(form,{register=false}={}){
  clearFieldErrors(form);
  const email=form.querySelector('[name="email"]');
  if(register){
    const name=form.querySelector('[name="name"]');
    if(!name.value.trim())return fieldError(name,"اكتب اسمك الكامل.");
  }
  if(!EMAIL_RE.test(email.value.trim()))return fieldError(email,"اكتب بريداً إلكترونياً صحيحاً.");
  const pw=form.querySelector('[name="password"]');
  if(pw){
    if(!pw.value)return fieldError(pw,"اكتب كلمة المرور.");
    if(register&&pw.value.length<8)
      return fieldError(pw,"كلمة المرور 8 أحرف على الأقل، ويفضل مع أرقام.");
  }
  if(register&&!form.querySelector('[name="terms"]').checked){
    setMsg(form,"وافق على الشروط والأحكام أولاً.",false);return false;
  }
  return true;
}
async function afterAuth(session,form,okText){
  setMsg(form,okText,true);
  await enterWithSession(session,null);
}
$("#form-login").onsubmit=async e=>{
  e.preventDefault();const form=e.target,fd=new FormData(form);
  if(!validateAuth(form))return;
  setLoading(form,true,"جارٍ تسجيل الدخول…");setMsg(form,"",true);
  try{
    const r=await signIn(fd.get("email").trim(),fd.get("password"));
    await afterAuth(r,form,"تم تسجيل الدخول ✅");
  }catch(err){setMsg(form,friendly(err),false);}
  finally{setLoading(form,false);}
};
$("#form-register").onsubmit=async e=>{
  e.preventDefault();const form=e.target,fd=new FormData(form);
  if(!validateAuth(form,{register:true}))return;
  setLoading(form,true,"جارٍ إنشاء حسابك…");setMsg(form,"",true);
  try{
    const r=await signUp(fd.get("email").trim(),fd.get("password"),
      {name:fd.get("name").trim(),phone:fd.get("phone"),college:fd.get("college"),
       department:fd.get("department")});
    if(r?.access_token){
      await afterAuth(r,form,"تم إنشاء الحساب ✅ أكمل تفعيل اشتراكك");
    }else if(r?.user&&Array.isArray(r.user.identities)&&r.user.identities.length===0){
      setMsg(form,"هذا البريد مسجل من قبل، فلا حاجة لإنشاء حساب جديد. سجّل دخولك مباشرة، أو استعد كلمة المرور إن نسيتها.",false);
      setAuthHelp(form,fd.get("email").trim());
    }else{
      setMsg(form,"تم إنشاء حسابك ✅ افتح بريدك وادوس رابط التأكيد — وستدخل مباشرة إلى صفحة تفعيل الاشتراك دون تسجيل دخول إضافي.",true);
      toast("تحقق من بريدك وادوس رابط التأكيد 📧");
    }
  }catch(err){
    setMsg(form,friendly(err),false);
    const m=String(err?.message||err||"");
    if(/over_email_send_rate_limit|rate limit|only request this after|already/i.test(m))
      setAuthHelp(form,fd.get("email").trim());
  }
  finally{setLoading(form,false);}
};
$("#form-reset").onsubmit=async e=>{
  e.preventDefault();const form=e.target,fd=new FormData(form);
  if(!validateAuth(form))return;
  setLoading(form,true,"جارٍ الإرسال…");setMsg(form,"",true);
  try{
    await resetPassword(fd.get("email").trim());
    setMsg(form,"إن كان البريد مسجلاً، سيصلك رابط الاستعادة. تحقق من بريدك.",true);
  }catch(err){setMsg(form,friendly(err),false);}
  finally{setLoading(form,false);}
};
$("#logout").onclick=async()=>{
  localStorage.removeItem("session");profile=null;subscription=null;
  hasChatAccess=false;chatAccessChecked=false;paymentJustSubmitted=false;
  myConversationId=null;updateAdminVisibility();updateAccountActions();
  $("#welcome").textContent="أهلاً بك في علومك ✨";$("#statLevel").textContent="—";
  await refreshUserState();go("account");toast("تم تسجيل الخروج");
};
$("#deleteAccount").onclick=()=>{
  $("#accountMsg").className="error";
  $("#accountMsg").textContent="حذف الحساب النهائي يتم بعد تأكيد الهوية عبر الدعم، ولم يُنفذ الآن.";
};

/* ===== الدفع: فحص أولي للإشعار + رفع + واتساب ===== */
let receiptHash=null;
function setPayStep(n){
  $$("#paySteps .step").forEach(li=>{
    const k=Number(li.dataset.step);
    li.classList.toggle("done",k<n);
    li.classList.toggle("current",k===n);
  });
}
async function checkReceiptFile(file){
  const note=$("#receiptCheck"),img=$("#receiptPreview");
  receiptHash=null;$("#receiptPreviewBox").hidden=true;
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
  img.src=URL.createObjectURL(file);$("#receiptPreviewBox").hidden=false;setPayStep(2);
  if(receiptHash&&seen.includes(receiptHash)){
    note.className="error";
    note.textContent="⚠️ هذه الصورة رُفعت من قبل. ارفع إشعار التحويل الجديد.";
    return false;
  }
  note.className="ok";
  note.textContent="✅ صورة الإشعار مقبولة للفحص الأولي ("+Math.round(file.size/1024)+" كيلوبايت).";
  return true;
}
const receiptInput=$('#form-subscribe [name="receipt"]');
receiptInput.addEventListener("change",e=>checkReceiptFile(e.target.files[0]));
$("#receiptChange").onclick=()=>receiptInput.click();
$("#receiptRemove").onclick=()=>{
  receiptInput.value="";receiptHash=null;
  $("#receiptPreviewBox").hidden=true;$("#receiptCheck").textContent="";setPayStep(1);
};
$('#form-subscribe [name="amount"]').addEventListener("blur",e=>{
  const v=parseAmount(e.target.value);
  if(Number.isFinite(v)&&v>0)e.target.value=v.toLocaleString("en-US");
});
$("#form-subscribe").onsubmit=async e=>{
  e.preventDefault();const fd=new FormData(e.target),file=fd.get("receipt");
  const amount=parseAmount(fd.get("amount"));
  if(!Number.isFinite(amount)||amount<=0){
    setMsg(e.target,"اكتب المبلغ المحوَّل بالجنيه أولاً.",false);
    e.target.querySelector('[name="amount"]').focus();return;
  }
  if(amount<currentPrice){
    setMsg(e.target,"⚠️ المبلغ المحوَّل ("+amount.toLocaleString("en-US")+
      " جنيه) ناقص عن سعر الاشتراك ("+currentPrice.toLocaleString("en-US")+
      " جنيه). التحويلة الناقصة غير مقبولة ولا تُفعِّل الاشتراك، والمنصة غير مسؤولة عن أي مبلغ يُحوَّل ناقصاً.",false);
    e.target.querySelector('[name="amount"]').focus();return;
  }
  if(amount>currentPrice){
    setMsg(e.target,"المبلغ أكبر من سعر الاشتراك ("+currentPrice.toLocaleString("en-US")+
      " جنيه). حوّل السعر بالضبط ثم ارفع الإشعار.",false);
    e.target.querySelector('[name="amount"]').focus();return;
  }
  if(!String(fd.get("reference")||"").trim()){
    setMsg(e.target,"اكتب رقم العملية من إشعار بنكك.",false);
    e.target.querySelector('[name="reference"]').focus();return;
  }
  if(!getSession()?.access_token){
    setMsg(e.target,"أنشئ حسابك أو سجّل دخولك أولاً، ثم ارفع الإشعار.",false);
    go("account");return;
  }
  if(!(await checkReceiptFile(file)))return;
  setLoading(e.target,true,"جارٍ رفع الإشعار…");setMsg(e.target,"",true);
  try{
    await ensureProfile().catch(()=>null);
    const reference=fd.get("reference").trim();
    const result=await submitReceipt({amount,method:"بنكك",reference,file});
    if(receiptHash){
      const seen=JSON.parse(localStorage.getItem("receiptHashes")||"[]");
      seen.push(receiptHash);localStorage.setItem("receiptHashes",JSON.stringify(seen.slice(-20)));
    }
    // الإشعار يصل المدير رسالة محادثة داخل البرنامج. إن لم تُفعَّل المحادثة
    // بعد في قاعدة البيانات، يبقى طلب الدفع محفوظاً ولا يضيع.
    const studentName=profile?.name||getSession()?.user?.user_metadata?.name||"طالب علومك";
    const chatBody="🧾 إشعار تحويل اشتراك علومك\n"+
      "الاسم : "+studentName+"\n"+
      "التاريخ : "+new Date().toLocaleString("ar-SD",{dateStyle:"medium",timeStyle:"short"})+"\n"+
      "المبلغ المحول : "+amount.toLocaleString("en-US")+" جنيه\n"+
      "رقم العملية : "+reference;
    let chatReady=false;
    try{
      const chat=await startPaymentChat(result.id,chatBody,result.receipt_path);
      myConversationId=chat.conversation_id;chatReady=true;
    }catch{/* المحادثة تُفعَّل بعد تشغيل ملف الإصلاح ٣ */}
    paymentJustSubmitted=true;
    hasChatAccess=true;chatAccessChecked=true;updateChatVisibility();
    setPayStep(3);
    $("#paySuccess").hidden=false;
    $("#paySuccessText").textContent=chatReady
      ?"وصل إشعارك إلى المدير في محادثتك داخل البرنامج. سيصلك الرد هناك، ويبدأ شهرك من لحظة القبول."
      :"وصل إشعارك وقيد مراجعة المدير، ويبدأ شهرك من لحظة القبول. محادثة البرنامج تُفعَّل قريباً، ويمكنك المتابعة واتساب عند الحاجة.";
    $("#openChatBtn").hidden=!chatReady;
    setMsg(e.target,"وصل إشعارك ✅ قيد مراجعة المدير، ويبدأ شهرك من لحظة القبول.",true);
    toast("وصل طلبك ✅ قيد مراجعة المدير");
    $("#paySuccess").scrollIntoView({behavior:"smooth",block:"center"});
    await renderSubscription();refreshChatBadge();
  }catch(err){
    setMsg(e.target,friendly(err)+" يمكنك إرسال الإشعار واتساب من الزر أسفل الصفحة.",false);
    updateWaLink();
  }finally{setLoading(e.target,false);}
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
  if(!getSession()?.access_token||profile?.role!=="admin"){
    // الطالب لا يرى اللوحة أصلاً — رجوع صامت لحسابه
    if($("#screen-admin").classList.contains("active"))go("account");
    return;
  }
  const box=adminMsg("جارٍ التحميل من الخادم…");
  try{
    if(tab==="encyclopedia"){
      await renderEncAdmin(box);
    }else if(tab==="chats"){
      await renderAdminChats(box);
    }else if(tab==="students"){
      const rows=await adminStudents();box.innerHTML="";
      if(!rows.length)adminMsg("لا طلاب مسجلين بعد.");
      rows.forEach(r=>box.append(adminCard(r.name||"طالب",
        ["الدور: "+(r.role==="admin"?"مدير":"طالب")+" · المستوى: "+(r.level||"—"),
         [r.college,r.department].filter(Boolean).join(" / ")||"بلا كلية"])));
    }else if(tab==="payments"){
      const rows=await adminPayments();box.innerHTML="";
      const names={};
      try{(await adminProfileNames()).forEach(r=>names[r.id]=r.name);}catch{/* الاسم يُعرض غير مسجل */}
      const statusAr={pending:"⏳ قيد المراجعة",approved:"✅ مقبولة",
        rejected:"مرفوضة",expired:"منتهية"};
      const pendingCount=rows.filter(r=>r.status==="pending").length;
      const summary=el("div","card glass pay-summary");
      summary.append(el("h3",null,"💳 قبول اشتراكات الطلاب"),
        el("p","muted",pendingCount
          ?"عندك "+pendingCount+" طلب بانتظار قرارك. راجع الإشعار ثم اقبل أو ارفض، وسيصل الطالب ردك في محادثته."
          :"لا طلبات بانتظار المراجعة الآن ✅"));
      box.append(summary);
      if(!rows.length){box.append(el("p","notice","لا طلبات دفع بعد."));return;}
      for(const r of rows){
        const card=el("section","card glass approve-card");
        const head=el("div","row");
        head.append(el("h3",null,"طلب اشتراك #"+r.id),
          el("span","status-chip "+r.status,statusAr[r.status]||r.status));
        card.append(head);
        const lines=el("div","pay-lines");
        const line=(label,value)=>{
          const p=el("p");p.append(el("b",null,label+" : "),document.createTextNode(value));
          lines.append(p);
        };
        line("الاسم",names[r.user_id]||"غير مسجل");
        line("التاريخ",r.created_at
          ?new Date(r.created_at).toLocaleString("ar-SD",
             {dateStyle:"medium",timeStyle:"short"})
          :"غير مسجل");
        line("المبلغ المحول",r.amount?Number(r.amount).toLocaleString("en-US")+" جنيه":"غير مسجل");
        line("رقم العملية",r.reference||"غير مسجل");
        if(r.status==="approved"&&r.expires_at)
          line("ينتهي الاشتراك",new Date(r.expires_at).toLocaleDateString("ar-SD"));
        card.append(lines);
        if(r.receipt_url){
          const img=el("img","admin-receipt");img.alt="صورة إشعار التحويل";img.hidden=true;
          const link=el("a","btn small ghost","🧾 عرض صورة الإشعار كاملة");
          link.target="_blank";link.rel="noopener";link.hidden=true;
          card.append(img,link);
          receiptSignedUrl(r.receipt_url).then(url=>{
            if(!url)return;
            img.src=url;img.hidden=false;link.href=url;link.hidden=false;
          }).catch(()=>{/* يبقى الطلب قابلاً للمراجعة من بياناته */});
        }
        if(r.status==="pending"){
          const actions=el("div","thread-actions");
          [["✅ قبول وتفعيل شهر",true],["رفض الطلب",false]].forEach(([label,approve])=>{
            const b=el("button","btn "+(approve?"grad":"danger"),label);b.type="button";
            b.onclick=async()=>{
              actions.querySelectorAll("button").forEach(x=>x.disabled=true);
              b.textContent=approve?"جارٍ القبول والتفعيل…":"جارٍ الرفض…";
              try{
                const res=await decidePayment(r.id,approve);
                // إشعار الطالب في محادثته إن كانت المحادثة مفعّلة
                try{
                  const convs=await listConversations();
                  const conv=convs.find(c=>c.student_id===r.user_id);
                  if(conv)await sendChatMessage(conv.id,approve
                    ?"✅ تم قبول إشعارك وتفعيل اشتراكك شهراً كاملاً"+
                      (res?.expires_at?" حتى "+new Date(res.expires_at).toLocaleDateString("ar-SD"):"")+
                      ". أهلاً بك في علومك!"
                    :"نعتذر، لم يُقبل الإشعار. راجع بيانات التحويل وأرسل إشعاراً صحيحاً من صفحة الدفع.");
                }catch{/* القرار تم، والمحادثة تُفعَّل بملف الإصلاح ٣ */}
                toast(approve?"تم قبول الاشتراك وتفعيله شهراً ✅":"تم رفض الطلب");
                renderAdmin("payments");refreshChatBadge();
              }catch(err){
                actions.querySelectorAll("button").forEach(x=>x.disabled=false);
                b.textContent=label;
                const note=el("p","error",friendly(err));card.append(note);
              }};
            actions.append(b);
          });
          card.append(actions);
        }
        box.append(card);
      }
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


/* ===== المحادثة داخل البرنامج: الإشعار يصل المدير رسالةً ===== */
let myConversationId=null, chatPollTimer=null, adminThreadId=null;
function stopChatPolling(){if(chatPollTimer){clearInterval(chatPollTimer);chatPollTimer=null;}}
async function refreshChatBadge(){
  if(!getSession()?.access_token)return;
  try{
    const {unread}=await chatUnreadCount();
    const isAdmin=profile?.role==="admin";
    const badge=isAdmin?$("#adminChatBadge"):$("#chatBadge");
    if(badge){badge.hidden=!unread;badge.textContent=unread>99?"99+":String(unread||"");}
    const other=isAdmin?$("#chatBadge"):$("#adminChatBadge");
    if(other)other.hidden=true;
  }catch{/* المحادثة لم تُفعَّل بعد في قاعدة البيانات */}
}
function chatTime(iso){
  if(!iso)return "";
  return new Date(iso).toLocaleString("ar-SD",{dateStyle:"medium",timeStyle:"short"});
}
function bubbleFor(m,viewerIsAdmin){
  const mine=viewerIsAdmin?m.sender_role==="admin":m.sender_role==="student";
  const b=el("div","bubble "+(mine?"mine":"theirs"));
  if(m.body)b.append(document.createTextNode(m.body));
  if(m.receipt_path){
    const img=el("img");img.alt="صورة إشعار التحويل";img.hidden=true;
    const link=el("a",null,"🧾 عرض صورة الإشعار كاملة");
    link.target="_blank";link.rel="noopener";link.hidden=true;
    b.append(img,link);
    receiptSignedUrl(m.receipt_path).then(url=>{
      if(!url)return;img.src=url;img.hidden=false;link.href=url;link.hidden=false;
    }).catch(()=>{});
  }
  b.append(el("span","bubble-meta",
    (m.sender_role==="admin"?"إدارة علومك":"الطالب")+" · "+chatTime(m.created_at)));
  return b;
}
function renderThreadInto(box,messages,viewerIsAdmin){
  box.innerHTML="";
  if(!messages.length){
    const empty=el("div","card glass chat-empty");
    empty.append(el("p",null,"💬 لا رسائل بعد."),
      el("p","muted","بعد رفع إشعار التحويل سيظهر هنا مع رد المدير."));
    box.append(empty);return;
  }
  messages.forEach(m=>box.append(bubbleFor(m,viewerIsAdmin)));
  box.lastElementChild?.scrollIntoView({block:"end"});
}
async function renderChat(silent=false){
  const box=$("#chatThread"),msg=$("#chatMsg");
  if(!getSession()?.access_token){go("account");return;}
  if(profile?.role==="admin"){go("admin");return;}
  $("#chatSubState").textContent=subStatusText(subscription);
  if(!silent&&!box.children.length)box.append(el("p","notice","جارٍ تحميل محادثتك…"));
  try{
    if(!myConversationId){
      const convs=await listConversations();
      if(convs.length)myConversationId=convs[0].id;
      else myConversationId=(await ensureMyConversation()).conversation_id;
    }
    const messages=await conversationMessages(myConversationId);
    renderThreadInto(box,messages,false);
    msg.textContent="";refreshChatBadge();
  }catch(err){
    if(!silent){
      box.innerHTML="";
      const card=el("div","card glass chat-empty");
      card.append(el("p",null,"💬 المحادثة تُفعَّل قريباً."),
        el("p","muted","طلبات الدفع محفوظة كالمعتاد، ويمكنك إرسال الإشعار واتساب من صفحة الدفع."));
      box.append(card);
    }
  }
  stopChatPolling();
  chatPollTimer=setInterval(()=>{
    if($("#screen-chat").classList.contains("active"))renderChat(true);
    else stopChatPolling();
  },8000);
}
$("#form-chat").onsubmit=async e=>{
  e.preventDefault();
  const body=e.target.body.value.trim(),msg=$("#chatMsg");
  if(!body)return;
  const btn=e.target.querySelector('button[type="submit"]');
  btn.disabled=true;btn.textContent="جارٍ الإرسال…";
  try{
    if(!myConversationId)myConversationId=(await ensureMyConversation()).conversation_id;
    await sendChatMessage(myConversationId,body);
    e.target.body.value="";msg.textContent="";
    await renderChat(true);
  }catch(err){msg.className="msg error";msg.textContent=friendly(err);}
  finally{btn.disabled=false;btn.textContent="إرسال";}
};
$("#openChatBtn").onclick=()=>go("chat");

/* ===== محادثات المدير: صندوق وارد + خيط + رد + قبول/رفض ===== */
async function renderAdminChats(box){
  const convs=await listConversations();box.innerHTML="";
  if(!convs.length){adminMsg("لا محادثات بعد — تظهر هنا محادثة كل طالب رفع إشعاراً.");return;}
  convs.forEach(c=>{
    const card=el("button","conv-card glass");card.type="button";
    const top=el("div","conv-top");
    const nameWrap=el("span");
    nameWrap.append(el("b",null,c.student_name||"طالب علومك"));
    if(c.admin_unread>0){
      const badge=el("span","unread-badge",String(c.admin_unread));
      nameWrap.append(document.createTextNode(" "),badge);
    }
    top.append(nameWrap,el("span","conv-date",chatTime(c.last_message_at)));
    const statusAr={pending:"⏳ بانتظار المراجعة",approved:"✅ اشتراك نشط",
      rejected:"مرفوض",expired:"منتهي"};
    card.append(top,
      el("div","muted small",[c.college,c.department].filter(Boolean).join(" / ")||
        "بلا كلية مسجلة"),
      el("div","conv-last",(c.last_sender_role==="admin"?"أنت: ":"")+
        (c.last_body||"🧾 إشعار تحويل")),
      el("div","muted small",c.subscription_id
        ?"طلب #"+c.subscription_id+" · "+(statusAr[c.subscription_status]||"")+
          (c.amount?" · "+Number(c.amount).toLocaleString("en-US")+" جنيه":"")+
          (c.reference?" · رقم العملية "+c.reference:"")
        :"بلا طلب اشتراك بعد"));
    card.onclick=()=>renderAdminThread(c);
    box.append(card);
  });
  refreshChatBadge();
}
async function renderAdminThread(conv){
  adminThreadId=conv.id;
  const box=$("#adminArea");box.innerHTML="";
  const back=el("button","back","→ كل المحادثات");back.type="button";
  back.onclick=()=>renderAdmin("chats");
  box.append(back);
  const head=el("div","card glass chat-head");
  const avatar=el("div","avatar chat-avatar",(conv.student_name||"ط").trim().charAt(0));
  const headText=el("div");
  headText.append(el("h3",null,conv.student_name||"طالب علومك"),
    el("p","muted",[conv.college,conv.department].filter(Boolean).join(" / ")||""));
  head.append(avatar,headText);box.append(head);
  if(conv.subscription_id){
    const pay=el("div","card glass");
    pay.append(el("h3",null,"طلب الاشتراك #"+conv.subscription_id));
    const lines=el("div","pay-lines");
    const line=(label,value)=>{
      const p=el("p");p.append(el("b",null,label+" : "),document.createTextNode(value));
      lines.append(p);
    };
    line("الاسم",conv.student_name||"غير مسجل");
    line("التاريخ",chatTime(conv.last_message_at)||"غير مسجل");
    line("المبلغ المحول",conv.amount?Number(conv.amount).toLocaleString("en-US")+" جنيه":"غير مسجل");
    line("رقم العملية",conv.reference||"غير مسجل");
    pay.append(lines);
    if(conv.subscription_status==="pending"){
      const actions=el("div","thread-actions");
      [["قبول وتفعيل شهر",true],["رفض",false]].forEach(([label,approve])=>{
        const b=el("button","btn grad",label);b.type="button";
        b.onclick=async()=>{b.disabled=true;
          try{
            await decidePayment(conv.subscription_id,approve);
            await sendChatMessage(conv.id,approve
              ?"✅ تم قبول إشعارك وتفعيل اشتراكك شهراً كاملاً. أهلاً بك في علومك!"
              :"نعتذر، لم يُقبل الإشعار. راجع بيانات التحويل وأرسل إشعاراً صحيحاً من صفحة الدفع.").catch(()=>{});
            toast(approve?"تم القبول والتفعيل ✅":"تم الرفض");
            renderAdmin("chats");
          }catch(err){adminMsg(friendly(err),true);}};
        actions.append(b);
      });
      pay.append(actions);
    }
    box.append(pay);
  }
  const thread=el("div","chat-thread");thread.id="adminThread";
  thread.append(el("p","notice","جارٍ تحميل الرسائل…"));
  box.append(thread);
  const form=el("form","chat-compose glass");
  const ta=el("textarea");ta.rows=2;ta.placeholder="ردّك على الطالب…";
  ta.setAttribute("aria-label","رد المدير");
  const send=el("button","btn grad chat-send","إرسال الرد");send.type="submit";
  form.append(ta,send);box.append(form);
  const msg=el("p","msg");box.append(msg);
  const loadThread=async()=>{
    const messages=await conversationMessages(conv.id);
    renderThreadInto(thread,messages,true);refreshChatBadge();
  };
  try{await loadThread();}
  catch(err){thread.innerHTML="";thread.append(el("p","notice error",friendly(err)));}
  form.onsubmit=async e=>{
    e.preventDefault();const body=ta.value.trim();if(!body)return;
    send.disabled=true;send.textContent="جارٍ الإرسال…";
    try{await sendChatMessage(conv.id,body);ta.value="";msg.textContent="";await loadThread();}
    catch(err){msg.className="msg error";msg.textContent=friendly(err);}
    finally{send.disabled=false;send.textContent="إرسال الرد";}
  };
}

initEncyclopedia({go,toast,friendly,isAdmin:()=>profile?.role==="admin",isUnlocked:()=>isApprovedSub(),myCollege:()=>myCollegeName(),goPayment:()=>go("payment")});
/* ===== بدء التشغيل ===== */
go("home");
load().catch(()=>{$("#searchResults").append(el("p","muted","تعذر تحميل هيكل الكليات."));});
renderExams().catch(()=>{});
restoreSession().then(()=>refreshUserState()).catch(()=>{});
syncAmountWithPrice();
updateWaLink();
// PWA service worker only on the website. In the native app the inline
// script in index.html unregisters any SW and clears caches so the UI
// always matches the installed APK version.
if(!window.__OLOUMAK_NATIVE__&&"serviceWorker" in navigator){
  navigator.serviceWorker.register("sw.js").then(reg=>reg.update()).catch(()=>{});
}
