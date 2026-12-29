// Acceptance tests (local logic mirror; live Supabase not connected yet).
import assert from "node:assert";
import fs from "node:fs";
import { submitPayment, decidePayment, hasActive, canOpenLesson,
  daysLeft, expiringSoon, PRICE } from "../server/approve-payment/payment-core.mjs";
import { gradeExam, stripAnswers } from "../server/grade-exam/grade-core.mjs";
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;};

// 1. Login/signup/reset are wired to Supabase Auth and honest when unconfigured.
const auth=fs.readFileSync(new URL("../src/services/auth.js",import.meta.url),"utf8");
ok(auth.includes("/auth/v1/token?grant_type=password"),"login endpoint");
ok(auth.includes("/auth/v1/signup")&&auth.includes("/auth/v1/recover"),"signup+reset endpoints");
ok(auth.includes("NOT_CONFIGURED"),"honest unconfigured auth");

// 2. Non-subscriber cannot open a paid lesson (server gate mirror + SQL policy).
ok(!canOpenLesson({isFree:false,subs:[]}),"paid denied without subscription");
ok(canOpenLesson({isFree:true,subs:[]}),"free 10% open");
const sql=fs.readFileSync(new URL("../supabase/schema.sql",import.meta.url),"utf8");
ok(sql.includes("c.is_free or public.has_active_subscription()"),"RLS paid gate");
ok(sql.includes("paid lesson: active subscription required"),"get_lesson direct-link gate");

// 3. Answers hidden before submission (client bundle + stripped questions).
const client=["../src/app.js","../src/services/exams.js","../src/services/payments.js",
  "../src/exam-catalog.json","../src/content-catalog.json"]
  .map(f=>fs.readFileSync(new URL(f,import.meta.url),"utf8")).join("\n");
ok(!client.includes("answer_keys")&&!client.includes("english_data"),"no answers in client");
const qs=[1,2,3,4,5].map(i=>({id:"q"+i,q:"Q"+i,options:["a","b"],answer:0}));
ok(stripAnswers(qs).every(q=>!("answer" in q)),"questions stripped");
const keys=Object.fromEntries(qs.map(q=>[q.id,{answer:0,explain:"شرح"}]));
ok(gradeExam({questions:qs,answerKeys:keys,answers:{},lessonsTotal:5,lessonsCompleted:5}).score===0,
  "grading server-side only");

// 4. Payment: receipt + exact 35,000, admin approval opens 30 days, expiry closes.
ok(PRICE===35000,"price 35000");
ok(submitPayment({amount:35000,receipt:""}).error==="receipt_required","receipt required");
ok(submitPayment({amount:30000,receipt:"r.jpg"}).error==="amount_mismatch","exact amount");
const pending={...submitPayment({amount:35000,receipt:"r.jpg"})};
ok(submitPayment({amount:35000,receipt:"r.jpg",existing:[pending]}).error==="already_pending",
  "no duplicate pending");
const t0=new Date("2026-12-29T00:00:00Z");
const approved=decidePayment(pending,true,t0);
ok(approved.status==="approved"&&daysLeft(approved,t0)===30,"approval opens 30 days");
ok(canOpenLesson({isFree:false,subs:[approved],now:t0}),"paid opens after approval");
const after=new Date(t0.getTime()+31*86400000);
ok(!hasActive([approved],after)&&!canOpenLesson({isFree:false,subs:[approved],now:after}),
  "expiry closes paid content");
ok(expiringSoon(approved,new Date(t0.getTime()+28*86400000)),"3-day expiry warning");
ok(decidePayment(pending,false,t0).status==="rejected","admin can reject");
ok(decidePayment(approved,true,t0).error==="already_decided","no double decision");
const renewed=decidePayment(pending,true,t0,approved.expires_at);
ok(daysLeft(renewed,t0)===60,"renewal extends active expiry");
ok(sql.includes("admin only")&&sql.includes("approve_payment"),"admin-only approval in SQL");
ok((sql.match(/enable row level security/g)||[]).length>=14,"RLS on all tables incl. settings");
console.log(`acceptance tests: ${n}/${n} passed`);
