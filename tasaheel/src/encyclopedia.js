// الموسوعات العلمية المجانية — علومك (المرحلة 1)
// محتوى أصلي مدمج (حزم JSON كسولة التحميل) + مصطلحات الخادم من لوحة المالك.
// مجانية لكل حساب مسجل دون اشتراك. النسخ/المشاركة مسموحان هنا فقط.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfg=()=>window.BASHMOHANDIS_CONFIG||{};
const session=()=>{try{return JSON.parse(localStorage.getItem("session")||"null")}catch{return null}};
export const ENCS={
 medical:{name:"الموسوعة الطبية",en:"Medical Encyclopedia",ico:"🩺",file:"src/encyclopedia-medical.json",
  note:"مرجع تعليمي للمصطلحات الطبية — ليس بديلاً عن الطبيب أو التشخيص، ولا يقدم جرعات أو توصيات علاجية شخصية."},
 engineering:{name:"الموسوعة الهندسية",en:"Engineering Encyclopedia",ico:"⚙️",file:"src/encyclopedia-engineering.json",
  note:"قوانين ومعادلات تعليمية مع الرموز والوحدات وشروط التطبيق — التصميمات الحساسة تحتاج مراجعة مهندس مختص قبل التنفيذ."},
 humanities:{name:"الموسوعة الأدبية والإدارية والاقتصادية",en:"Humanities, Law, Business & Social Sciences",ico:"⚖️",file:"src/encyclopedia-humanities.json",
  note:"معلومات تعليمية؛ القوانين تختلف بين الدول والاختصاصات القضائية، فتحقق دائماً من قانون بلدك وتاريخ آخر مراجعة."}};
let packs={},serverTerms=null,sourcesData=null,currentEnc=null,currentSpec=null,currentTerm=null,letterFilter="";
let ctx={go:()=>{},toast:()=>{},friendly:e=>String(e),isAdmin:()=>false};
export function initEncyclopedia(c){ctx={...ctx,...c};bind();}
const store=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(d))}catch{return d}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const termKey=t=>t.encyclopedia+"|"+t.en.toLowerCase();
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
export async function renderEncHome(){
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
    <span class="chip">${ENCS[t.encyclopedia].name}</span>
    <span class="chip" lang="en" dir="ltr">${esc(t.specialty)}</span>
    ${t.subfield?`<span class="chip" lang="en" dir="ltr">${esc(t.subfield)}</span>`:""}
    ${t.abbr?`<span class="chip" lang="en" dir="ltr">${esc(t.abbr)}</span>`:""}
    <span class="chip">${{basic:"أساسي",intermediate:"متوسط",advanced:"متقدم"}[t.level]||esc(t.level||"")}</span>
   </div>
   ${row("النطق IPA",t.ipa,true)}${row("النطق المبسط",t.pron,true)}
   ${row("التعريف العلمي",t.def_en,true)}${row("الشرح بالعربية",t.exp_ar)}
   ${t.formula?`<div class="enc-row"><span class="muted">القانون / المعادلة</span>
     <p class="enc-formula" lang="en" dir="ltr">${esc(t.formula)}</p></div>`:""}
   ${row("مثال تطبيقي",t.ex_en,true)}${row("ترجمة المثال",t.ex_ar)}
   ${listRow("مرادفات Synonyms",t.syn)}${listRow("مضادات Antonyms",t.ant)}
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
 $("#encFavBtn").onclick=()=>{
  let f=store("enc-favs",[]);
  f=f.includes(key)?f.filter(x=>x!==key):[...f,key];save("enc-favs",f);
  $("#encFavBtn").textContent=f.includes(key)?"⭐":"☆";
  ctx.toast(f.includes(key)?"أُضيف إلى المفضلة ⭐":"أُزيل من المفضلة");};
 const text=`${t.en} — ${t.ar}\n${t.def_en||""}\n${t.exp_ar||""}\n— موسوعات علومك المجانية`;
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
   if(i>=qs.length){box.innerHTML=`<div class="card glass"><h3>🏁 نتيجتك: ${score} / ${qs.length}</h3>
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
/* ===== لوحة المالك: الموسوعات ===== */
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
 box.innerHTML=`<p class="muted">جارٍ تحميل إدارة الموسوعات…</p>`;
 let counts={},total=0;
 for(const e of Object.keys(ENCS)){try{counts[e]=(await allTerms(e)).length;total+=counts[e]}catch{counts[e]=0}}
 let serverAll=[],changelog=[];
 try{serverAll=await api("/rest/v1/encyclopedia_terms?select=*&order=created_at.desc");
  changelog=await api("/rest/v1/encyclopedia_changelog?select=*&order=id.desc&limit=10");
 }catch{/* fix-5 not run yet */}
 if(!sourcesData){try{sourcesData=await (await fetch("src/encyclopedia-sources.json")).json()}catch{sourcesData={sources:[]}}}
 const pending=serverAll.filter(t=>t.status==="pending");
 box.innerHTML=`
  <div class="card glass"><h3>📚 الموسوعات المجانية — إحصاءات</h3>
   <p>الإجمالي المنشور: <b>${total.toLocaleString("ar")}</b> مصطلحاً
   (طبية ${counts.medical||0} · هندسية ${counts.engineering||0} · أدبية/إدارية ${counts.humanities||0})</p>
   <p class="muted">مصطلحات الخادم: ${serverAll.length} · بانتظار الاعتماد: ${pending.length}</p>
   <p class="muted small">إن ظهرت أصفار للخادم، شغّل ملف fix-oloumak-5.sql في Supabase مرة واحدة.</p></div>
  <form id="encAdminForm" class="card glass">
   <h3>➕ إضافة / تعديل مصطلح (ينشر بعد اعتمادك)</h3>
   <input type="hidden" name="id">
   <label>الموسوعة<select name="encyclopedia">
    ${Object.entries(ENCS).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join("")}</select></label>
   <label>التخصص (English)<input name="specialty" required dir="ltr"></label>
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
 const msg=(t,ok)=>{const m=$("#encAdminForm .msg");m.textContent=t;m.className="msg "+(ok?"ok":"err")};
 $("#encAdminForm").addEventListener("submit",async e=>{
  e.preventDefault();const fd=new FormData(e.target);
  const body={encyclopedia:fd.get("encyclopedia"),specialty:fd.get("specialty"),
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
