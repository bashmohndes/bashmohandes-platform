// Payments + admin client. Real Supabase REST/RPC/Storage when configured;
// honest NOT_CONFIGURED otherwise. Paid-content denial is enforced server-side
// (RLS + get_lesson), never by hiding buttons here.
const cfg = () => window.BASHMOHANDIS_CONFIG || {};
export const paymentsConfigured = () => Boolean(cfg().supabaseUrl && cfg().supabaseAnonKey);
export const PRICE_SDG = 35000, SUB_DAYS = 30;
function session(){ try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null} }
function headers(extra={}){
  const s=session();
  return {apikey:cfg().supabaseAnonKey,
    ...(s?.access_token?{Authorization:"Bearer "+s.access_token}:{}), ...extra};
}
async function call(path,{method="POST",body,raw=false,extraHeaders={}}={}){
  if(!paymentsConfigured()) throw new Error("NOT_CONFIGURED");
  let r;
  try{ r=await fetch(cfg().supabaseUrl.replace(/\/$/,"")+path,
    {method,
     headers:headers({...extraHeaders,...(raw?{}:{"Content-Type":"application/json"})}),
     body:raw?body:(body===undefined?undefined:JSON.stringify(body))});
  }catch{ throw new Error("NETWORK"); }
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(data.code||data.message||data.error||"PAYMENT_ERROR");
    e.status=r.status;e.detail=data.message||data.error||"";throw e;}
  return data;
}
const rpc=(fn,body)=>call("/rest/v1/rpc/"+fn,{body});
const table=(t,q="")=>call("/rest/v1/"+t+q,{method:"GET"});
export const mySubscription=()=>rpc("my_subscription",{});
// سجل اشتراكاتي ومدفوعاتي — صفوف الطالب نفسه فقط (RLS في الخادم).
export async function myPayments(){
  const s=session(); if(!s?.user?.id) return [];
  return table("subscriptions",
    "?select=id,status,amount,reference,created_at,expires_at&user_id=eq."+s.user.id+"&order=id.desc&limit=20");
}
export async function submitReceipt({amount,method,reference,file}){
  const s=session(); if(!s?.user?.id) throw new Error("NOT_LOGGED_IN");
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase();
  const path=s.user.id+"/"+Date.now()+"."+ext;
  await call("/storage/v1/object/receipts/"+path,{body:file,raw:true});
  const r=await rpc("submit_subscription",
    {p_amount:amount,p_receipt_url:path,p_method:method||null,p_reference:reference||null});
  return {...r,receipt_path:path};
}
// محادثة داخل البرنامج: الإشعار يصل المدير رسالةً، والرد من نفس المحادثة.
// تتطلب تشغيل supabase/fix-oloumak-3.sql مرة واحدة من المالك.
export const startPaymentChat=(subscriptionId,body,receiptPath)=>
  rpc("start_payment_chat",{p_subscription_id:subscriptionId,p_body:body,p_receipt_path:receiptPath});
export const ensureMyConversation=()=>rpc("ensure_my_conversation",{});
export const listConversations=()=>rpc("list_conversations",{});
export const conversationMessages=id=>rpc("get_conversation_messages",{p_conversation_id:id});
export const sendChatMessage=(conversationId,body)=>
  rpc("send_chat_message",{p_conversation_id:conversationId,p_body:body});
export const chatUnreadCount=()=>rpc("chat_unread_count",{});
export const getLesson=id=>rpc("get_lesson",{p_lesson_id:id});
export const contentShare=()=>rpc("content_share",{});
export const adminStudents=()=>table("profiles","?select=id,name,role,college,department,level,created_at&order=created_at.desc");
export async function adminPayments(){
  try{ return await table("subscriptions","?select=*&order=created_at.desc"); }
  catch{ return table("subscriptions","?select=*&order=id.desc"); }
}
export const adminProfileNames=()=>table("profiles","?select=id,name");
export async function receiptSignedUrl(path){
  if(!path) return null;
  const d=await call("/storage/v1/object/sign/receipts/"+path,{body:{expiresIn:3600}});
  const rel=d.signedURL||d.signedUrl;
  return rel?cfg().supabaseUrl.replace(/\/$/,"")+"/storage/v1"+rel:null;
}
// القبول/الرفض عبر دالة قاعدة البيانات مباشرة (is_admin تُفرض في SQL).
// كانت عبر Edge Function مقيدة CORS بنطاق الموقع فقط، فحُظر طلب تطبيق
// الأندرويد (أصله https://localhost) وظهر كأنه عطل إنترنت.
export const decidePayment=(id,approve,note)=>
  rpc("approve_payment",{p_id:id,p_approve:approve,p_note:note||null});
export const adminContent=()=>table("courses","?select=id,college,department,title,level,is_free,status&order=id");
export const setCourseStatus=(id,status)=>call("/rest/v1/courses?id=eq."+id,{method:"PATCH",body:{status}});
export const setCourseFree=(id,is_free)=>call("/rest/v1/courses?id=eq."+id,{method:"PATCH",body:{is_free}});
export const adminExams=()=>table("exams","?select=id,level,pass_mark,status,next_level&order=id");
export const setExamStatus=(id,status)=>call("/rest/v1/exams?id=eq."+encodeURIComponent(id),{method:"PATCH",body:{status}});
export const getSettings=()=>table("settings","?key=eq.subscription&select=value");
export const setPrice=price=>call("/rest/v1/settings?key=eq.subscription",
  {method:"PATCH",body:{value:{academy:"تساهيل",monthly_price:price,currency:"SDG",paid_share:0.9,days:SUB_DAYS,pass_mark:70}}});
export const addWisdom=(en,ar)=>call("/rest/v1/wisdoms",{body:{en,ar}});

// الملف الشخصي: يُنشأ تلقائياً عند أول دخول إن لم يوجد (سياسة RLS تسمح بصاحبه فقط).
export async function myProfile(){
  const s=session(); if(!s?.user?.id) return null;
  const rows=await table("profiles","?select=id,name,role,college,department,level&id=eq."+s.user.id);
  return rows[0]||null;
}
export async function ensureProfile(){
  const s=session(); if(!s?.user?.id) return null;
  const existing=await myProfile().catch(()=>null);
  if(existing) return existing;
  const meta=s.user.user_metadata||{};
  const rows=await call("/rest/v1/profiles",{method:"POST",
    extraHeaders:{Prefer:"return=representation"},
    body:{id:s.user.id,name:meta.name||null,college:meta.college||null,
          department:meta.department||null,role:"student"}});
  return Array.isArray(rows)?rows[0]:rows;
}
// احتياطي صادق إن غابت دالة my_subscription من قاعدة البيانات: قراءة اشتراكي مباشرة (RLS).
export async function mySubscriptionDirect(){
  const s=session(); if(!s?.user?.id) throw new Error("NOT_LOGGED_IN");
  const rows=await table("subscriptions",
    "?select=status,amount,expires_at&user_id=eq."+s.user.id+"&order=id.desc&limit=1");
  if(!rows.length) return {status:"none",price:PRICE_SDG};
  const r=rows[0];
  const expired=r.status==="approved"&&r.expires_at&&new Date(r.expires_at)<=new Date();
  return {status:expired?"expired":r.status,amount:r.amount,expires_at:r.expires_at,
    days_left:r.expires_at?Math.max(0,Math.ceil((new Date(r.expires_at)-Date.now())/86400000)):null,
    price:PRICE_SDG};
}

// محتوى الكلية: الخادم (RLS) يفتح للمشترك المعتمد كل أقسام كليته المختارة
// تلقائياً، ويقفل بقية الكليات المدفوعة.
export const collegeCourses=college=>table("courses",
  "?select=id,college,department,title,level,is_free,status&status=eq.published&college=eq."+
  encodeURIComponent(college)+"&order=id");
export const courseLessons=courseId=>table("lessons",
  "?select=id,title,position,status&status=eq.published&course_id=eq."+courseId+
  "&order=position,id");
export async function updateMyCollege(college,department){
  const s=session(); if(!s?.user?.id) throw new Error("NOT_LOGGED_IN");
  const rows=await call("/rest/v1/profiles?id=eq."+s.user.id,
    {method:"PATCH",extraHeaders:{Prefer:"return=representation"},
     body:{college:college||null,department:department||null}});
  return Array.isArray(rows)?rows[0]:rows;
}

// سجل محاولات دخول المالك (fix-oloumak-7): تسجيل أفضل جهد، لا يعطّل الدخول
// إن لم يُشغَّل الملف بعد. القراءة للمدير فقط (RLS).
export const logOwnerAttempt=(result,method)=>
  rpc("log_owner_attempt",{p_result:result,p_method:method||null});
export const ownerAccessLog=()=>table("owner_access_log",
  "?select=id,user_id,email,result,method,created_at&order=created_at.desc&limit=30");
