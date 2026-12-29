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
async function call(path,{method="POST",body,raw=false}={}){
  if(!paymentsConfigured()) throw new Error("NOT_CONFIGURED");
  const r=await fetch(cfg().supabaseUrl.replace(/\/$/,"")+path,
    {method,headers:headers(raw?{}:{"Content-Type":"application/json"}),
     body:raw?body:(body===undefined?undefined:JSON.stringify(body))});
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.message||data.error||"PAYMENT_ERROR");
  return data;
}
const rpc=(fn,body)=>call("/rest/v1/rpc/"+fn,{body});
const table=(t,q="")=>call("/rest/v1/"+t+q,{method:"GET"});
export const mySubscription=()=>rpc("my_subscription",{});
export async function submitReceipt({amount,method,reference,file}){
  const s=session(); if(!s?.user?.id) throw new Error("NOT_LOGGED_IN");
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase();
  const path=s.user.id+"/"+Date.now()+"."+ext;
  await call("/storage/v1/object/receipts/"+path,{body:file,raw:true});
  return rpc("submit_subscription",
    {p_amount:amount,p_receipt_url:path,p_method:method||null,p_reference:reference||null});
}
export const getLesson=id=>rpc("get_lesson",{p_lesson_id:id});
export const contentShare=()=>rpc("content_share",{});
export const adminStudents=()=>table("profiles","?select=id,name,role,college,department,level,created_at&order=created_at.desc");
export const adminPayments=()=>table("subscriptions","?select=*&order=created_at.desc");
export const decidePayment=(id,approve,note)=>
  call("/functions/v1/approve-payment",{body:{payment_id:id,approve,note:note||null}});
export const adminContent=()=>table("courses","?select=id,college,department,title,level,is_free,status&order=id");
export const setCourseStatus=(id,status)=>call("/rest/v1/courses?id=eq."+id,{method:"PATCH",body:{status}});
export const setCourseFree=(id,is_free)=>call("/rest/v1/courses?id=eq."+id,{method:"PATCH",body:{is_free}});
export const adminExams=()=>table("exams","?select=id,level,pass_mark,status,next_level&order=id");
export const setExamStatus=(id,status)=>call("/rest/v1/exams?id=eq."+encodeURIComponent(id),{method:"PATCH",body:{status}});
export const getSettings=()=>table("settings","?key=eq.subscription&select=value");
export const setPrice=price=>call("/rest/v1/settings?key=eq.subscription",
  {method:"PATCH",body:{value:{academy:"تساهيل",monthly_price:price,currency:"SDG",paid_share:0.9,days:SUB_DAYS,pass_mark:70}}});
export const addWisdom=(en,ar)=>call("/rest/v1/wisdoms",{body:{en,ar}});
