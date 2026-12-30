// مراجع الكليات والأقسام — علومك (إعادة هيكلة 2.7)
// المحتوى موزع داخل الكليات والأقسام؛ اشتراك الكلية يفتح كل أقسامها ومراجعها.
// المعاينة المجانية: عناوين المصطلحات وترجمتها؛ الشرح الكامل للمشترك في الكلية.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfg=()=>window.BASHMOHANDIS_CONFIG||{};
const session=()=>{try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null}};
export const ENCS={
 medical:{name:"مراجع الكليات الطبية والصحية",en:"Medical & Health Colleges References",ico:"🩺",file:"src/encyclopedia-medical.json",
  note:"مرجع تعليمي للمصطلحات الطبية — ليس بديلاً عن الطبيب أو التشخيص، ولا يقدم جرعات أو توصيات علاجية شخصية."},
 engineering:{name:"مراجع الكليات الهندسية",en:"Engineering Colleges References",ico:"⚙️",file:"src/encyclopedia-engineering.json",
  note:"قوانين ومعادلات تعليمية مع الرموز والوحدات وشروط التطبيق — التصميمات الحساسة تحتاج مراجعة مهندس مختص قبل التنفيذ."},
 humanities:{name:"مراجع الكليات الأدبية والإدارية",en:"Humanities, Law & Business References",ico:"⚖️",file:"src/encyclopedia-humanities.json",
  note:"معلومات تعليمية؛ القوانين تختلف بين الدول والاختصاصات القضائية، فتحقق دائماً من قانون بلدك وتاريخ آخر مراجعة."}};
let packs={},serverTerms=null,sourcesData=null,currentEnc=null,currentSpec=null,currentTerm=null,letterFilter="";
let ctx={go:()=>{},toast:()=>{},friendly:e=>String(e),isAdmin:()=>false,isUnlocked:()=>false,myCollege:()=>"",goPayment:()=>{}};
let refCtx={college:"",department:"",unlocked:false};
export function setRefContext(c){refCtx={...refCtx,...c}}
export function termUnlocked(t){return ctx.isAdmin()||refCtx.unlocked||(ctx.isUnlocked()&&t.college===ctx.myCollege())}
export function initEncyclopedia(c){ctx={...ctx,...c};bind();}
// بيانات الطالب (مفضلة/ملاحظات/قوائم/سجل) مفصولة لكل حساب — لا اختلاط بين الطلاب.
const uid=()=>session()?.user?.id||session()?.user?.email||"guest";
const userKey=k=>k.startsWith("enc-pack-")||k==="enc-server-terms"?k:k+":"+uid();
const store=(k,d)=>{try{
 const uk=userKey(k);let v=localStorage.getItem(uk);
 if(v==null&&uk!==k){const legacy=localStorage.getItem(k);
  if(legacy!=null&&uid()!=="guest"){localStorage.setItem(uk,legacy);localStorage.removeItem(k);v=legacy;}}
 return JSON.parse(v??JSON.stringify(d))}catch{return d}};
const save=(k,v)=>localStorage.setItem(userKey(k),JSON.stringify(v));
const termKey=t=>t.encyclopedia+"|"+(t.department||t.specialty||"")+"|"+t.en.toLowerCase();
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadPack(enc){
 if(packs[enc])return packs[enc];
 try{const r=await fetch(ENCS[enc].file);const d=await r.json();
  d.terms.forEach(t=>{t.encyclopedia=enc;t.source=t.source||"محتوى أصلي — علومك";
   t.license=t.license||"Original content © OLOUMAK";t.verification=t.verification||"reviewed";
   t.added=t.added||d.updated;t.reviewed=t.reviewed||d.updated;});
  packs[enc]=d;save("enc-pack-"+enc,d);return d;
 }catch{const d=store("enc-pack-"+enc,null);if(d){packs[enc]=d;return d}throw new Error("NETWORK")}
}
async function loadServerTerms(){
 if(serverTerms)return serverTerms;
 serverTerms=[];
 if(!cfg().supabaseUrl)return serverTerms;
 try{const s=session();
  const r=await fetch(cfg().supabaseUrl.replace(/\/$/,"")+
   "/rest/v1/encyclopedia_terms?select=*&status=eq.published&order=en.asc",
   {headers:{apikey:cfg().supabaseAnonKey,...(s?.access_token?{Authorization:"Bearer "+s.access_token}:{})}});
  if(r.ok){serverTerms=await r.json();save("enc-server-terms",serverTerms);}
  else serverTerms=store("enc-server-terms",[]);
 }catch{serverTerms=store("enc-server-terms",[])}
 return serverTerms;
}
async function allTerms(enc){
 const [pack,srv]=await Promise.all([loadPack(enc),loadServerTerms()]);
 const map=new Map();
 pack.terms.forEach(t=>map.set(termKey(t),t));
 srv.filter(t=>t.encyclopedia===enc).forEach(t=>map.set(termKey(t),normalizeServer(t)));
 return [...map.values()].sort((a,b)=>a.en.localeCompare(b.en));
}
function normalizeServer(t){return{...t,syn:t.syn||[],ant:t.ant||[],related:t.related||[],
 added:(t.created_at||"").slice(0,10),reviewed:(t.reviewed_at||t.updated_at||"").slice(0,10)}}
async function everyTerm(){
 const out=[];for(const e of Object.keys(ENCS))out.push(...await allTerms(e));return out;
}
function matches(t,q){
 q=q.trim().toLowerCase();if(!q)return true;
 return t.en.toLowerCase().includes(q)||t.ar.includes(q)||
  (t.abbr&&t.abbr.toLowerCase()===q)||(t.abbr&&t.abbr.toLowerCase().includes(q))||
  (t.syn||[]).some(s=>s.toLowerCase().includes(q));
}
function termCard(t){
 const favs=store("enc-favs",[]);const fav=favs.includes(termKey(t));
 return `<button type="button" class="enc-term glass" data-enc-term="${esc(termKey(t))}">
  <span class="enc-term-main"><b lang="en" dir="ltr">${esc(t.en)}</b>
  ${t.abbr?`<span class="chip small">${esc(t.abbr)}</span>`:""}
  <span class="enc-term-ar">${esc(t.ar)}</span></span>
  <span class="enc-fav-ico">${fav?"⭐":"☆"}</span></button>`;
}
async function findTerm(key){
 for(const e of Object.keys(ENCS)){const t=(await allTerms(e)).find(x=>termKey(x)===key);if(t)return t}
 return null;
}
/* ===== الشاشة الرئيسية للموسوعات ===== */
export async function renderEncHome(){ctx.go("academy");return;/* أُلغيت الموسوعات المستقلة 2.7 — المراجع داخل الكليات */
 const box=$("#encHome");if(!box)return;
 // الموسوعات مجانية لكل حساب مسجل — الضيف يسجل دخوله أولاً (بلا اشتراك).
 if(!session()?.access_token){
  box.innerHTML=`<div class="card glass enc-login"><span class="enc-ico">📚</span>
   <h3>الموسوعات مجانية لكل حساب مسجل</h3>
   <p class="muted">سجل دخولك أو أنشئ حساباً مجانياً لفتح الموسوعات الطبية والهندسية
   والأدبية والإدارية — دون أي اشتراك إضافي.</p>
   <button class="btn grad" type="button" id="encLoginBtn">تسجيل الدخول / إنشاء حساب</button></div>`;
  $("#encLoginBtn").onclick=()=>ctx.go("account");
  return;
 }
 box.innerHTML=`<p class="muted">جارٍ تحميل الموسوعات…</p>`;
 let counts={},updated="";
 for(const e of Object.keys(ENCS)){try{const ts=await allTerms(e);counts[e]=ts.length;
  updated=packs[e]?.updated||updated}catch{counts[e]=0}}
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 const all=await everyTerm().catch(()=>[]);
 const day=Math.floor(Date.now()/86400000);
 const daily=all.length?all[day%all.length]:null;
 const hist=store("enc-history",[]);
 box.innerHTML=`
  <p class="muted">ثلاثة مراجع علمية <b>مجانية لكل حساب مسجل</b> دون اشتراك إضافي —
  ${total.toLocaleString("ar")} مصطلحاً موثقاً بصياغة أصلية. آخر تحديث: ${esc(updated||"—")}</p>
  <label class="search-label">ابحث في كل الموسوعات (إنجليزي / عربي / اختصار)
   <input id="encQ" type="search" placeholder="مثال: heart أو قلب أو ECG…" autocomplete="off"></label>
  <div id="encSearchResults" aria-live="polite"></div>
  ${daily?`<div class="card glass"><span class="badge">🌟 مصطلح اليوم</span>
   <div class="enc-daily">${termCard(daily)}</div></div>`:""}
  <div class="enc-grid">${Object.entries(ENCS).map(([k,v])=>`
   <button type="button" class="enc-card glass" data-enc-open="${k}">
    <span class="enc-ico">${v.ico}</span><b>${v.name}</b>
    <span class="muted" lang="en" dir="ltr">${v.en}</span>
    <span class="chip">${(counts[k]||0).toLocaleString("ar")} مصطلحاً · مجاناً</span>
   </button>`).join("")}</div>
  <div class="enc-actions">
   <button class="btn secondary" type="button" id="encFavsBtn">⭐ المفضلة (${store("enc-favs",[]).length})</button>
   <button class="btn secondary" type="button" id="encListsBtn">📋 قوائم المراجعة</button>
   <button class="btn grad" type="button" id="encQuizBtn">📝 اختبار قصير</button>
  </div>
  ${hist.length?`<div class="card glass"><h3>🕘 بحثت عنه مؤخراً</h3>
   <div class="chip-row">${hist.slice(0,8).map(h=>`<button type="button" class="chip" data-enc-hist="${esc(h)}">${esc(h)}</button>`).join("")}</div></div>`:""}
  <p class="muted small">المحتوى مكتوب أصلاً داخل علومك بصياغة مستقلة، دون نسخ من قواميس أو كتب أو مواقع.
  المصادر والتراخيص موثقة في سجل خاص بلوحة المدير.</p>`;
 $("#encQ").addEventListener("input",async e=>{
  const q=e.target.value.trim();const out=$("#encSearchResults");
  if(q.length<2){out.innerHTML="";return}
  const res=all.filter(t=>matches(t,q)).slice(0,30);
  out.innerHTML=res.length?res.map(termCard).join(""):`<p class="muted">لا نتائج لـ «${esc(q)}»</p>`;
  bindTermCards(out);
 });
 $("#encQ").addEventListener("change",e=>{
  const q=e.target.value.trim();if(q.length<2)return;
  const h=store("enc-history",[]).filter(x=>x!==q);h.unshift(q);save("enc-history",h.slice(0,20));
 });
 $$("#encHome [data-enc-open]").forEach(b=>b.onclick=()=>openEnc(b.dataset.encOpen));
 $$("#encHome [data-enc-hist]").forEach(b=>b.onclick=()=>{
  const inp=$("#encQ");inp.value=b.dataset.encHist;inp.dispatchEvent(new Event("input"));});
 $("#encFavsBtn").onclick=()=>renderTermListCustom("⭐ مصطلحاتي المفضلة",
  all.filter(t=>store("enc-favs",[]).includes(termKey(t))));
 $("#encListsBtn").onclick=()=>renderLists(all);
 $("#encQuizBtn").onclick=()=>renderQuiz(all);
 bindTermCards(box);
}
function bindTermCards(root){
 (root||document).querySelectorAll("[data-enc-term]").forEach(b=>
  b.onclick=async()=>{const t=await findTerm(b.dataset.encTerm);if(t)openTerm(t)});
}
async function openEnc(enc){
 currentEnc=enc;currentSpec=null;
 ctx.go("enc-specialties");
 const box=$("#encSpecs");box.innerHTML=`<p class="muted">جارٍ التحميل…</p>`;
 $("#encSpecsTitle").textContent=ENCS[enc].ico+" "+ENCS[enc].name;
 let terms=[];try{terms=await allTerms(enc)}catch{box.innerHTML=`<p class="msg err">تعذّر تحميل الموسوعة. تحقق من اتصالك وحاول مجدداً.</p>`;return}
 const bySpec={};terms.forEach(t=>{(bySpec[t.specialty]=bySpec[t.specialty]||[]).push(t)});
 const specs=Object.keys(bySpec).sort();
 box.innerHTML=`<p class="muted">${ENCS[enc].note}</p>
  <p class="muted">${terms.length.toLocaleString("ar")} مصطلحاً في ${specs.length} تخصصاً — مجاناً لكل حساب مسجل.</p>
  <label class="search-label">ابحث داخل ${ENCS[enc].name}
   <input id="encSpecQ" type="search" placeholder="مصطلح أو اختصار أو ترجمة…" autocomplete="off"></label>
  <div id="encSpecResults"></div>
  <div class="enc-grid">${specs.map(s=>`
   <button type="button" class="enc-card glass" data-enc-spec="${esc(s)}">
    <b lang="en" dir="ltr">${esc(s)}</b>
    <span class="chip">${bySpec[s].length} مصطلحاً</span></button>`).join("")}</div>`;
 $$("#encSpecs [data-enc-spec]").forEach(b=>b.onclick=()=>openSpec(b.dataset.encSpec));
 $("#encSpecQ").addEventListener("input",e=>{
  const q=e.target.value.trim();const out=$("#encSpecResults");
  if(q.length<2){out.innerHTML="";return}
  const res=terms.filter(t=>matches(t,q)).slice(0,30);
  out.innerHTML=res.length?res.map(termCard).join(""):`<p class="muted">لا نتائج</p>`;
  bindTermCards(out);
 });
}
async function openSpec(spec){
 currentSpec=spec;letterFilter="";
 ctx.go("enc-terms");
 const terms=(await allTerms(currentEnc)).filter(t=>t.specialty===spec);
 renderTermsInto($("#encTerms"),terms,`${spec}`,ENCS[currentEnc].name);
}
function renderTermsInto(box,terms,title,sub){
 const letters=[...new Set(terms.map(t=>t.en[0].toUpperCase()))].sort();
 const shown=letterFilter?terms.filter(t=>t.en.toUpperCase().startsWith(letterFilter)):terms;
 box.innerHTML=`<h2 class="screen-title" lang="en" dir="ltr">${esc(title)}</h2>
  <p class="muted">${esc(sub||"")} · ${terms.length} مصطلحاً مرتبة أبجدياً</p>
  <div class="chip-row" dir="ltr"><button type="button" class="chip ${!letterFilter?"on":""}" data-letter="">All</button>
  ${letters.map(l=>`<button type="button" class="chip ${letterFilter===l?"on":""}" data-letter="${l}">${l}</button>`).join("")}</div>
  <div class="enc-term-list">${shown.map(termCard).join("")||`<p class="muted">لا مصطلحات هنا بعد.</p>`}</div>`;
 box.querySelectorAll("[data-letter]").forEach(b=>b.onclick=()=>{
  letterFilter=b.dataset.letter;renderTermsInto(box,terms,title,sub)});
 bindTermCards(box);
}
async function renderTermListCustom(title,terms){
 ctx.go("enc-terms");letterFilter="";
 renderTermsInto($("#encTerms"),terms,title,"الموسوعات المجانية");
}
async function openTerm(t){
 currentTerm=t;currentEnc=t.encyclopedia;
 save("oloumak-last-activity",{kind:"term",key:termKey(t),title:t.en+" — "+t.ar,
  sub:(t.college||"")+(t.department?" · "+t.department:""),at:Date.now()});
 ctx.go("enc-term");
 const key=termKey(t);const favs=store("enc-favs",[]);
 const notes=store("enc-notes",{});const lists=store("enc-lists",[]);
 const all=await allTerms(t.encyclopedia).catch(()=>[]);
 const related=(t.related||[]).map(r=>all.find(x=>x.en.toLowerCase()===String(r).toLowerCase())).filter(Boolean);
 const row=(label,val,dir)=>val?`<div class="enc-row"><span class="muted">${label}</span>
  <p ${dir?`lang="en" dir="ltr"`:""}>${esc(val)}</p></div>`:"";
 const listRow=(label,arr)=>arr?.length?`<div class="enc-row"><span class="muted">${label}</span>
  <p lang="en" dir="ltr">${arr.map(esc).join(" · ")}</p></div>`:"";
 $("#encTerm").innerHTML=`
  <div class="card glass enc-allow-copy">
   <div class="row"><h2 lang="en" dir="ltr">${esc(t.en)}</h2>
    <button type="button" class="icon-btn" id="encFavBtn" aria-label="المفضلة">${favs.includes(key)?"⭐":"☆"}</button></div>
   <p class="enc-ar-big">${esc(t.ar)}</p>
   <div class="chip-row">
    <span class="chip">${esc(t.college||ENCS[t.encyclopedia].name)}</span>${t.department?`<span class="chip">${esc(t.department)}</span>`:""}
    <span class="chip" lang="en" dir="ltr">${esc(t.specialty)}</span>
    ${t.subfield?`<span class="chip" lang="en" dir="ltr">${esc(t.subfield)}</span>`:""}
    ${t.abbr?`<span class="chip" lang="en" dir="ltr">${esc(t.abbr)}</span>`:""}
    <span class="chip">${{basic:"أساسي",intermediate:"متوسط",advanced:"متقدم"}[t.level]||esc(t.level||"")}</span>
   </div>
   ${termUnlocked(t)?`${row("النطق IPA",t.ipa,true)}${row("النطق المبسط",t.pron,true)}`:""}
   ${termUnlocked(t)?row("التعريف العلمي",t.def_en,true)+row("الشرح بالعربية",t.exp_ar)
     :`<div class="notice">🔒 هذه معاينة مجانية (العنوان والترجمة). الشرح الكامل والأمثلة والقوانين تفتح باشتراكك في <b>${esc(t.college||"كليتك")}</b> — اشتراك واحد يفتح كل أقسام الكلية ومراجعها دون رسوم إضافية.
       <br><button class="btn grad" type="button" id="encUnlockBtn">فعّل اشتراك الكلية</button></div>`}
   ${termUnlocked(t)&&t.formula?`<div class="enc-row"><span class="muted">القانون / المعادلة</span>
     <p class="enc-formula" lang="en" dir="ltr">${esc(t.formula)}</p></div>`:""}
   ${termUnlocked(t)?row("مثال تطبيقي",t.ex_en,true)+row("ترجمة المثال",t.ex_ar)+listRow("مرادفات Synonyms",t.syn)+listRow("مضادات Antonyms",t.ant):""}
   <div class="enc-actions">
    <button class="btn small grad" type="button" id="encCopyBtn">📋 نسخ المصطلح وتعريفه</button>
    <button class="btn small secondary" type="button" id="encShareBtn">🔗 مشاركة</button>
    <button class="btn small ghost" type="button" id="encCompareBtn">⚖️ قارن مع مشابه</button>
   </div>
   <label>📝 ملاحظتي الشخصية
    <textarea id="encNote" rows="2" placeholder="اكتب ملاحظتك عن هذا المصطلح…">${esc(notes[key]||"")}</textarea></label>
   <div class="enc-actions">
    <select id="encListSelect" aria-label="قائمة مراجعة">
     <option value="">أضف إلى قائمة مراجعة…</option>
     ${lists.map((l,i)=>`<option value="${i}">${esc(l.name)}</option>`).join("")}
     <option value="new">＋ قائمة جديدة</option></select>
    <button class="btn small secondary" type="button" id="encListAdd">إضافة</button>
   </div>
   <p class="muted small">المصدر: ${esc(t.source||"محتوى أصلي — علومك")} · الترخيص: ${esc(t.license||"Original content © OLOUMAK")}
   · أُضيف: ${esc(t.added||"—")} · آخر مراجعة: ${esc(t.reviewed||"—")}
   · حالة التحقق: ${t.verification==="reviewed"?"تمت مراجعته ✅":"بانتظار المراجعة"}</p>
   <p class="muted small">${ENCS[t.encyclopedia].note}</p>
  </div>
  ${related.length?`<div class="card glass"><h3>🔗 مصطلحات مرتبطة</h3>
   <div class="enc-term-list">${related.map(termCard).join("")}</div></div>`:""}
  <div id="encCompare"></div>`;
 bindTermCards($("#encTerm"));
 const ub=$("#encUnlockBtn");if(ub)ub.onclick=()=>ctx.goPayment();
 $("#encFavBtn").onclick=()=>{
  let f=store("enc-favs",[]);
  f=f.includes(key)?f.filter(x=>x!==key):[...f,key];save("enc-favs",f);
  $("#encFavBtn").textContent=f.includes(key)?"⭐":"☆";
  ctx.toast(f.includes(key)?"أُضيف إلى المفضلة ⭐":"أُزيل من المفضلة");};
 const text=termUnlocked(t)?`${t.en} — ${t.ar}\n${t.def_en||""}\n${t.exp_ar||""}\n— مراجع علومك`:`${t.en} — ${t.ar}\n— علومك`;
 $("#encCopyBtn").onclick=async()=>{
  try{await navigator.clipboard.writeText(text);ctx.toast("تم النسخ 📋")}
  catch{ctx.toast("تعذّر النسخ في هذا المتصفح")}};
 $("#encShareBtn").onclick=async()=>{
  if(navigator.share){try{await navigator.share({title:t.en+" — علومك",text})}catch{}}
  else{try{await navigator.clipboard.writeText(text);ctx.toast("تم نسخ المصطلح للمشاركة 🔗")}catch{}}};
 $("#encNote").addEventListener("change",e=>{
  const n=store("enc-notes",{});n[key]=e.target.value;save("enc-notes",n);ctx.toast("حُفظت ملاحظتك 📝")});
 $("#encListAdd").onclick=()=>{
  const sel=$("#encListSelect");let ls=store("enc-lists",[]);
  if(sel.value==="new"){const name=prompt("اسم قائمة المراجعة:");if(!name)return;
   ls.push({name,terms:[]});sel.value=String(ls.length-1);}
  if(sel.value==="")return ctx.toast("اختر قائمة أولاً");
  const l=ls[Number(sel.value)];if(!l.terms.includes(key))l.terms.push(key);
  save("enc-lists",ls);ctx.toast("أُضيف إلى «"+l.name+"» 📋");};
 $("#encCompareBtn").onclick=()=>{
  const box=$("#encCompare");
  if(!related.length){box.innerHTML=`<div class="card glass"><p class="muted">لا مصطلحات مشابهة مرتبطة بهذا المصطلح بعد.</p></div>`;return}
  const o=related[0];
  box.innerHTML=`<div class="card glass enc-allow-copy"><h3>⚖️ الفرق بين المصطلحين</h3>
   <div class="enc-compare">
    <div><b lang="en" dir="ltr">${esc(t.en)}</b><p>${esc(t.ar)}</p><p class="muted">${esc(t.exp_ar||t.def_en||"")}</p></div>
    <div><b lang="en" dir="ltr">${esc(o.en)}</b><p>${esc(o.ar)}</p><p class="muted">${esc(o.exp_ar||o.def_en||"")}</p></div>
   </div></div>`;
  box.scrollIntoView({behavior:"smooth"});};
}
async function renderLists(all){
 ctx.go("enc-terms");
 const lists=store("enc-lists",[]);
 const box=$("#encTerms");
 box.innerHTML=`<h2 class="screen-title">📋 قوائم المراجعة</h2>
  ${lists.length?lists.map((l,i)=>`<div class="card glass"><div class="row">
    <h3>${esc(l.name)}</h3><span class="chip">${l.terms.length} مصطلحاً</span></div>
    <div class="enc-actions">
     <button class="btn small grad" type="button" data-list-open="${i}">فتح القائمة</button>
     <button class="btn small ghost" type="button" data-list-quiz="${i}">اختبار القائمة</button>
     <button class="btn small danger" type="button" data-list-del="${i}">حذف</button></div></div>`).join("")
  :`<p class="muted">لا قوائم بعد — افتح أي مصطلح وأضفه إلى قائمة مراجعة.</p>`}`;
 box.querySelectorAll("[data-list-open]").forEach(b=>b.onclick=()=>{
  const l=lists[Number(b.dataset.listOpen)];
  renderTermListCustom("📋 "+l.name,all.filter(t=>l.terms.includes(termKey(t))));});
 box.querySelectorAll("[data-list-quiz]").forEach(b=>b.onclick=()=>{
  const l=lists[Number(b.dataset.listQuiz)];
  renderQuiz(all.filter(t=>l.terms.includes(termKey(t))));});
 box.querySelectorAll("[data-list-del]").forEach(b=>b.onclick=()=>{
  const ls=store("enc-lists",[]);ls.splice(Number(b.dataset.listDel),1);
  save("enc-lists",ls);renderLists(all);});
}
function renderQuiz(pool){
 ctx.go("enc-quiz");
 const box=$("#encQuiz");
 const favs=store("enc-favs",[]);
 let source=pool&&pool.length>=4?pool:null;
 if(!source)source=null;
 const start=async()=>{
  let all=source||await everyTerm();
  const favTerms=all.filter(t=>favs.includes(termKey(t)));
  if(favTerms.length>=4)all=favTerms;
  if(all.length<4){box.innerHTML=`<p class="muted">أضف مصطلحات إلى المفضلة أولاً لبدء الاختبار.</p>`;return}
  const qs=[...all].sort(()=>Math.random()-.5).slice(0,Math.min(10,all.length));
  let i=0,score=0;
  const draw=()=>{
   if(i>=qs.length){const hist=store("oloumak-quiz-results",[]);
     hist.unshift({score,total:qs.length,at:Date.now()});save("oloumak-quiz-results",hist.slice(0,20));
     box.innerHTML=`<div class="card glass"><h3>🏁 نتيجتك: ${score} / ${qs.length}</h3>
     <button class="btn grad" type="button" id="encQuizAgain">اختبار جديد</button></div>`;
    $("#encQuizAgain").onclick=start;return}
   const t=qs[i];
   const wrong=all.filter(x=>x.en!==t.en).sort(()=>Math.random()-.5).slice(0,3);
   const opts=[t,...wrong].sort(()=>Math.random()-.5);
   box.innerHTML=`<div class="card glass"><p class="muted">سؤال ${i+1} من ${qs.length} · نقاطك ${score}</p>
    <h3>ما ترجمة <b lang="en" dir="ltr">${esc(t.en)}</b>؟</h3>
    <div class="enc-quiz-opts">${opts.map(o=>
     `<button type="button" class="btn secondary" data-opt="${esc(o.en)}">${esc(o.ar)}</button>`).join("")}</div>
    <p class="msg" id="encQuizMsg" aria-live="polite"></p></div>`;
   box.querySelectorAll("[data-opt]").forEach(b=>b.onclick=()=>{
    const ok=b.dataset.opt===t.en;if(ok)score++;
    $("#encQuizMsg").textContent=ok?"✅ إجابة صحيحة":"❌ الصحيحة: "+t.ar;
    box.querySelectorAll("[data-opt]").forEach(x=>x.disabled=true);
    setTimeout(()=>{i++;draw()},1100);});
  };
  draw();
 };
 box.innerHTML=`<div class="card glass"><h3>📝 اختبار مصطلحات قصير</h3>
  <p class="muted">أسئلة اختيار من متعدد من مصطلحات المفضلة أو الموسوعات.</p>
  <button class="btn grad" type="button" id="encQuizStart">ابدأ الاختبار</button></div>`;
 $("#encQuizStart").onclick=start;
}
/* ===== لوحة المالك: مراجع الكليات ===== */
async function api(path,opts={}){
 const s=session();
 const r=await fetch(cfg().supabaseUrl.replace(/\/$/,"")+path,{method:opts.method||"GET",
  headers:{apikey:cfg().supabaseAnonKey,"Content-Type":"application/json",
   ...(s?.access_token?{Authorization:"Bearer "+s.access_token}:{}),...(opts.headers||{})},
  body:opts.body?JSON.stringify(opts.body):undefined});
 const d=await r.json().catch(()=>({}));
 if(!r.ok){const e=new Error(d.message||d.code||"ENC_ERROR");e.status=r.status;throw e}
 return d;
}
export async function renderEncAdmin(box){
 if(!ctx.isAdmin()){box.innerHTML=`<p class="muted">هذا القسم للمدير فقط.</p>`;return}
 box.innerHTML=`<p class="muted">جارٍ تحميل إدارة مراجع الكليات…</p>`;
 let counts={},total=0;
 for(const e of Object.keys(ENCS)){try{counts[e]=(await allTerms(e)).length;total+=counts[e]}catch{counts[e]=0}}
 let serverAll=[],changelog=[];
 try{serverAll=await api("/rest/v1/encyclopedia_terms?select=*&order=created_at.desc");
  changelog=await api("/rest/v1/encyclopedia_changelog?select=*&order=id.desc&limit=10");
 }catch{/* fix-5 not run yet */}
 if(!sourcesData){try{sourcesData=await (await fetch("src/encyclopedia-sources.json")).json()}catch{sourcesData={sources:[]}}}
 const pending=serverAll.filter(t=>t.status==="pending");
 box.innerHTML=`
  <div class="card glass"><h3>📚 مراجع الكليات والأقسام — إحصاءات</h3>
   <p>الإجمالي المنشور: <b>${total.toLocaleString("ar")}</b> مصطلحاً
   (طبية ${counts.medical||0} · هندسية ${counts.engineering||0} · أدبية/إدارية ${counts.humanities||0}) — موزعة داخل الكليات والأقسام</p>
   <p class="muted">مصطلحات الخادم: ${serverAll.length} · بانتظار الاعتماد: ${pending.length}</p>
   <p class="muted small">إن ظهرت أصفار للخادم، شغّل ملف fix-oloumak-5.sql في Supabase مرة واحدة.</p></div>
  <div id="encDashboard"></div>
  <div class="card glass"><h3>📥 استيراد جماعي للمحتوى (JSON)</h3>
   <p class="muted small">ملف عناصر منظمة (en, ar, college, department, def_en, exp_ar…). تُفحص التكرارات والتراخيص (تُرفض NC/ND) وتدخل بحالة «بانتظار الاعتماد» — لا نشر تلقائي.</p>
   <label class="btn small grad enc-import">اختيار ملف الاستيراد
    <input type="file" id="encBulk" accept="application/json" hidden></label>
   <p class="msg" id="encBulkMsg" aria-live="polite"></p></div>
  <form id="encAdminForm" class="card glass">
   <h3>➕ إضافة / تعديل مصطلح (ينشر بعد اعتمادك)</h3>
   <input type="hidden" name="id">
   <label>الموسوعة<select name="encyclopedia">
    ${Object.entries(ENCS).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join("")}</select></label>
   <label>الكلية<input name="college" required placeholder="مثال: الهندسة الطبية الحيوية"></label>
   <label>القسم<input name="department" required placeholder="مثال: الأجهزة الطبية"></label>
   <label>التخصص (English)<input name="specialty" dir="ltr"></label>
   <label>المصطلح English<input name="en" required dir="ltr"></label>
   <label>الترجمة العربية<input name="ar" required></label>
   <label>الاختصار<input name="abbr" dir="ltr"></label>
   <label>التعريف English<textarea name="def_en" rows="2" dir="ltr"></textarea></label>
   <label>الشرح بالعربية<textarea name="exp_ar" rows="2"></textarea></label>
   <label>مثال English<input name="ex_en" dir="ltr"></label>
   <label>ترجمة المثال<input name="ex_ar"></label>
   <label>الحالة<select name="status"><option value="published">منشور</option>
    <option value="pending">بانتظار الاعتماد</option></select></label>
   <button class="btn grad" type="submit">حفظ المصطلح</button>
   <p class="msg" aria-live="polite"></p></form>
  <div class="card glass"><h3>🗂️ مصطلحات الخادم (${serverAll.length})</h3>
   ${serverAll.length?serverAll.slice(0,50).map(t=>`<div class="enc-admin-row">
     <span><b lang="en" dir="ltr">${esc(t.en)}</b> — ${esc(t.ar)}
     <span class="chip small">${t.status==="published"?"منشور":t.status==="pending"?"معلّق":"مرفوض"}</span></span>
     <span class="enc-actions">
      ${t.status!=="published"?`<button class="btn small grad" type="button" data-enc-approve="${t.id}">اعتماد</button>`:""}
      ${t.status==="pending"?`<button class="btn small ghost" type="button" data-enc-reject="${t.id}">رفض</button>`:""}
      <button class="btn small danger" type="button" data-enc-del="${t.id}">حذف</button>
     </span></div>`).join(""):`<p class="muted">لا مصطلحات خادم بعد — المحتوى المدمج يعمل دون اتصال.</p>`}
  </div>
  <div class="card glass"><h3>⚖️ سجل المصادر والتراخيص</h3>
   <p class="muted small">${esc(sourcesData.policy_ar||"")}</p>
   ${sourcesData.sources.map(s=>`<div class="enc-admin-row"><span>
     <b>${esc(s.name)}</b> — ${esc(s.license)}
     <span class="chip small">${{approved:"معتمد",rejected:"مرفوض","needs-review":"يحتاج مراجعة"}[s.status]||s.status}</span>
     <br><span class="muted small">تجاري: ${s.commercial===true?"مسموح":s.commercial===false?"غير مسموح":"غير مؤكد"} ·
     تعديل/ترجمة: ${s.modify_translate===true?"مسموح":s.modify_translate===false?"غير مسموح":"غير مؤكد"} ·
     النسب: ${esc(s.attribution||"—")} · التحقق: ${esc(s.verified_date||"لم يتم بعد")}</span>
    </span></div>`).join("")}
  </div>
  <div class="card glass"><h3>💾 النسخ الاحتياطي والتحديثات</h3>
   <div class="enc-actions">
    <button class="btn small grad" type="button" id="encExport">تصدير نسخة احتياطية JSON</button>
    <label class="btn small secondary enc-import">استعادة نسخة
     <input type="file" id="encImport" accept="application/json" hidden></label>
   </div>
   <p class="msg" id="encBackupMsg" aria-live="polite"></p>
   ${changelog.length?`<h4>سجل التحديثات</h4>${changelog.map(c=>
     `<p class="muted small">${esc(c.version||"")} — ${esc(c.note||"")} (${esc((c.created_at||"").slice(0,10))})</p>`).join("")}`:""}
  </div>`;
 try{const st=await (await fetch("src/structure.json")).json();
  $("#encDashboard").innerHTML=await renderProgressDashboard(st);}catch{}
 const bulk=$("#encBulk");if(bulk)bulk.addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  $("#encBulkMsg").textContent="جارٍ الفحص والاستيراد…";
  try{const r=await bulkImportTerms(f);
   $("#encBulkMsg").textContent=`اكتمل: أُضيف ${r.ok} بانتظار الاعتماد · تكرار ${r.dup} · مرفوض/ناقص ${r.bad} من ${r.total}`;
   renderEncAdmin(box);
  }catch(err){$("#encBulkMsg").textContent=ctx.friendly(err)}});
 const msg=(t,ok)=>{const m=$("#encAdminForm .msg");m.textContent=t;m.className="msg "+(ok?"ok":"err")};
 $("#encAdminForm").addEventListener("submit",async e=>{
  e.preventDefault();const fd=new FormData(e.target);
  const body={encyclopedia:fd.get("encyclopedia"),specialty:fd.get("specialty")||fd.get("department"),college:fd.get("college"),department:fd.get("department"),
   en:fd.get("en"),ar:fd.get("ar"),abbr:fd.get("abbr")||null,def_en:fd.get("def_en")||null,
   exp_ar:fd.get("exp_ar")||null,ex_en:fd.get("ex_en")||null,ex_ar:fd.get("ex_ar")||null,
   status:fd.get("status"),verification:fd.get("status")==="published"?"reviewed":"pending",
   reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  try{
   if(fd.get("id"))await api("/rest/v1/encyclopedia_terms?id=eq."+fd.get("id"),{method:"PATCH",body});
   else await api("/rest/v1/encyclopedia_terms",{method:"POST",body});
   serverTerms=null;msg("تم الحفظ ✅",true);renderEncAdmin(box);
  }catch(err){msg(ctx.friendly(err),false)}
 });
 const act=async(id,body,method="PATCH")=>{
  try{await api("/rest/v1/encyclopedia_terms?id=eq."+id,{method,body});
   serverTerms=null;renderEncAdmin(box)}catch(err){ctx.toast(ctx.friendly(err))}};
 box.querySelectorAll("[data-enc-approve]").forEach(b=>b.onclick=()=>
  act(b.dataset.encApprove,{status:"published",verification:"reviewed",reviewed_at:new Date().toISOString()}));
 box.querySelectorAll("[data-enc-reject]").forEach(b=>b.onclick=()=>
  act(b.dataset.encReject,{status:"rejected",verification:"rejected"}));
 box.querySelectorAll("[data-enc-del]").forEach(b=>b.onclick=()=>{
  if(confirm("حذف هذا المصطلح نهائياً؟"))act(b.dataset.encDel,undefined,"DELETE")});
 $("#encExport").onclick=()=>{
  const data={exported:new Date().toISOString(),serverTerms:serverAll,
   favorites:store("enc-favs",[]),notes:store("enc-notes",{}),lists:store("enc-lists",[])};
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  a.download="oloumak-encyclopedia-backup.json";a.click();};
 $("#encImport").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  try{const d=JSON.parse(await f.text());
   if(d.favorites)save("enc-favs",d.favorites);
   if(d.notes)save("enc-notes",d.notes);
   if(d.lists)save("enc-lists",d.lists);
   let n=0;for(const t of d.serverTerms||[]){const{ id,created_at,...rest}=t;
    await api("/rest/v1/encyclopedia_terms",{method:"POST",body:rest});n++}
   serverTerms=null;$("#encBackupMsg").textContent="تمت الاستعادة ✅ ("+n+" مصطلح خادم)";
   renderEncAdmin(box);
  }catch(err){$("#encBackupMsg").textContent=ctx.friendly(err)}
 });
}
function bind(){
 $$("[data-go-enc]").forEach(b=>b.addEventListener("click",()=>{ctx.go("encyclopedia");renderEncHome()}));
 const back=$("#encSpecsBack");if(back)back.onclick=()=>{ctx.go("encyclopedia");renderEncHome()};
 const tb=$("#encTermsBack");if(tb)tb.onclick=()=>currentEnc?openEnc(currentEnc):(ctx.go("encyclopedia"),renderEncHome());
 const db=$("#encTermBack");if(db)db.onclick=()=>{
  if(currentSpec&&currentEnc)openSpec(currentSpec);
  else{ctx.go("encyclopedia");renderEncHome()}};
 const qb=$("#encQuizBack");if(qb)qb.onclick=()=>{ctx.go("encyclopedia");renderEncHome()};
}

/* ===== مراجع الكلية والقسم (2.7) ===== */
export async function collegeTerms(college){
 const all=await everyTerm();
 return all.filter(t=>t.college===college);
}
export async function contentCounts(){
 const all=await everyTerm();const perCollege={},perDept={};
 all.forEach(t=>{perCollege[t.college]=(perCollege[t.college]||0)+1;
  const k=t.college+"|"+t.department;perDept[k]=(perDept[k]||0)+1;});
 return{total:all.length,perCollege,perDept,
  reviewed:all.filter(t=>t.verification==="reviewed").length,
  pending:all.filter(t=>t.verification!=="reviewed").length};
}
const TYPE_AR={term:"المصطلحات",definition:"التعريفات",concept:"المفاهيم",law:"القوانين والمعادلات",
 application:"التطبيقات",comparison:"المقارنات",abbreviation:"الاختصارات"};
export async function renderDepartmentRefs(box,college,dept,unlocked){
 setRefContext({college,department:dept,unlocked});
 box.innerHTML=`<p class="muted">جارٍ تحميل مراجع القسم…</p>`;
 let terms=[];try{terms=(await collegeTerms(college)).filter(t=>t.department===dept)}
 catch{box.innerHTML=`<p class="msg err">تعذّر تحميل مراجع القسم الآن.</p>`;return}
 if(!terms.length){box.innerHTML=`<p class="notice">مراجع هذا القسم تُبنى الآن وتظهر هنا تلقائياً عند نشرها. الهدف 700 عنصر علمي لكل قسم.</p>`;return}
 const types=[...new Set(terms.map(t=>t.type||"term"))];
 let active="all",q="";
 const draw=()=>{
  const shown=terms.filter(t=>(active==="all"||(t.type||"term")===active)&&matches(t,q));
  box.innerHTML=`
   <div class="row"><h3>📖 مراجع ${esc(dept)}</h3><span class="chip">${terms.length} عنصراً · الهدف 700</span></div>
   ${unlocked?`<p class="notice ok">✅ كل مراجع كليتك مفتوحة باشتراكك — دون رسوم إضافية لأي قسم.</p>`
    :`<p class="notice">🔒 معاينة مجانية للعناوين والترجمة. الشرح الكامل يفتح باشتراكك في ${esc(college)}.</p>`}
   <label class="search-label">ابحث داخل القسم (عربي / إنجليزي / اختصار)
    <input type="search" class="ref-q" placeholder="مثال: ECG أو قلب…" autocomplete="off" value="${esc(q)}"></label>
   <div class="chip-row"><button type="button" class="chip ${active==="all"?"on":""}" data-ref-type="all">الكل (${terms.length})</button>
   ${types.map(ty=>`<button type="button" class="chip ${active===ty?"on":""}" data-ref-type="${ty}">${TYPE_AR[ty]||ty} (${terms.filter(t=>(t.type||"term")===ty).length})</button>`).join("")}</div>
   <div class="enc-term-list">${shown.slice(0,200).map(termCard).join("")||`<p class="muted">لا نتائج.</p>`}</div>
   ${shown.length>200?`<p class="muted small">عُرضت أول 200 نتيجة — ضيّق البحث.</p>`:""}
   <div class="enc-actions"><button class="btn small grad" type="button" data-ref-quiz>📝 اختبار القسم</button>
   <button class="btn small secondary" type="button" data-ref-favs>⭐ المفضلة</button></div>`;
  box.querySelector(".ref-q").addEventListener("input",e=>{q=e.target.value.trim();
   const pos=e.target.selectionStart;draw();const inp=box.querySelector(".ref-q");
   inp.focus();inp.setSelectionRange(pos,pos);});
  box.querySelectorAll("[data-ref-type]").forEach(b=>b.onclick=()=>{active=b.dataset.refType;draw()});
  box.querySelector("[data-ref-quiz]").onclick=()=>renderQuiz(terms);
  box.querySelector("[data-ref-favs]").onclick=async()=>{
   const all=await everyTerm();
   renderTermListCustom("⭐ مصطلحاتي المفضلة",all.filter(t=>store("enc-favs",[]).includes(termKey(t))));};
  bindTermCards(box);
 };
 draw();
}
export async function renderCollegeSearch(box,college,unlocked){
 setRefContext({college,department:"",unlocked});
 box.innerHTML=`<label class="search-label">🔎 ابحث في مراجع ${esc(college)} كلها
  <input type="search" class="ref-q" placeholder="مصطلح، قانون، اختصار، ترجمة…" autocomplete="off"></label>
  <div class="ref-results" aria-live="polite"><p class="muted small">النتائج تظهر مع قسمها وسياقها العلمي.</p></div>`;
 let terms=[];try{terms=await collegeTerms(college)}catch{}
 box.querySelector(".ref-q").addEventListener("input",e=>{
  const q=e.target.value.trim();const out=box.querySelector(".ref-results");
  if(q.length<2){out.innerHTML=`<p class="muted small">${terms.length} عنصراً علمياً في هذه الكلية · الهدف 700 لكل قسم.</p>`;return}
  const res=terms.filter(t=>matches(t,q)).slice(0,50);
  out.innerHTML=res.length?res.map(t=>termCard(t).replace("</button>",
   `<span class="chip small">${esc(t.department||"")}</span></button>`)).join("")
   :`<p class="muted">لا نتائج لـ «${esc(q)}» في هذه الكلية.</p>`;
  bindTermCards(out);
 });
}
/* لوحة متابعة الهدف 700 + استيراد جماعي — تُحقن في إدارة المراجع */
export async function renderProgressDashboard(structure){
 const counts=await contentCounts();const TARGET=700;
 let rows="";
 structure.forEach(cat=>cat.colleges.forEach(c=>{
  const n=counts.perCollege[c.name]||0;const pct=Math.min(100,Math.round(n/TARGET*100));
  rows+=`<div class="enc-admin-row"><span><b>${esc(c.name)}</b>
   <span class="chip small">${n} / ${TARGET} · ${pct}%</span>
   <span class="muted small">النقص ${Math.max(0,TARGET-n)}</span>
   <span class="progress"><i style="width:${pct}%"></i></span>
   <details><summary class="muted small">الأقسام (${c.departments.length})</summary>
   ${c.departments.map(d=>{const dn=counts.perDept[c.name+"|"+d]||0;
     return `<div class="muted small">${esc(d)}: ${dn} / ${TARGET} (${Math.min(100,Math.round(dn/TARGET*100))}%) · النقص ${Math.max(0,TARGET-dn)}</div>`}).join("")}
   </details></span></div>`;}));
 return `<div class="card glass"><h3>🎯 متابعة اكتمال المحتوى — الهدف 700 عنصر لكل كلية وقسم</h3>
  <p>الإجمالي الحالي: <b>${counts.total.toLocaleString("ar")}</b> عنصراً · تمت مراجعته ${counts.reviewed} · بانتظار المراجعة ${counts.pending}</p>
  <p class="muted small">الأرقام فعلية من قاعدة المحتوى المدمجة ومصطلحات الخادم المنشورة — لا تُعتبر كلية مكتملة قبل بلوغ الهدف ومراجعته.</p>
  ${rows}</div>`;
}
export async function bulkImportTerms(file){
 const data=JSON.parse(await file.text());
 const items=Array.isArray(data)?data:(data.terms||[]);
 const existing=new Set((await everyTerm()).map(t=>t.en.toLowerCase()+"|"+(t.department||"")));
 let ok=0,dup=0,bad=0;
 for(const t of items){
  if(!t.en||!t.ar||!t.college||!t.department){bad++;continue}
  if(existing.has(t.en.toLowerCase()+"|"+t.department)){dup++;continue}
  if(t.license&&/NC|ND|NonCommercial|NoDerivatives/i.test(t.license)){bad++;continue}
  await api("/rest/v1/encyclopedia_terms",{method:"POST",body:{
   encyclopedia:t.encyclopedia||"medical",specialty:t.department,en:t.en,ar:t.ar,
   abbr:t.abbr||null,def_en:t.def_en||null,exp_ar:t.exp_ar||null,ex_en:t.ex_en||null,
   ex_ar:t.ex_ar||null,college:t.college,department:t.department,type:t.type||"term",
   status:"pending",verification:"pending",source:t.source||"استيراد المالك",
   license:t.license||"Original content © OLOUMAK"}});
  ok++;
 }
 serverTerms=null;
 return{ok,dup,bad,total:items.length};
}

/* ===== بحث شامل ومفضلة (2.8) — نتائج حقيقية، المعاينة للمقفل ===== */
export async function searchTerms(q,limit=40){
 q=String(q||"").trim();if(q.length<2)return[];
 const all=await everyTerm();
 return all.filter(t=>matches(t,q)).slice(0,limit).map(t=>({
  key:termKey(t),en:t.en,ar:t.ar,abbr:t.abbr||"",type:t.type||"term",
  college:t.college||"",department:t.department||"",unlocked:termUnlocked(t)}));
}
export async function openTermByKey(key){
 const t=await findTerm(key);if(t)await openTerm(t);return Boolean(t);
}
export async function favoriteTerms(){
 const favs=store("enc-favs",[]);if(!favs.length)return[];
 const all=await everyTerm();
 return all.filter(t=>favs.includes(termKey(t))).map(t=>({
  key:termKey(t),en:t.en,ar:t.ar,type:t.type||"term",
  college:t.college||"",department:t.department||""}));
}
export function lastActivity(){return store("oloumak-last-activity",null)}
export function quizResults(){return store("oloumak-quiz-results",[])}
