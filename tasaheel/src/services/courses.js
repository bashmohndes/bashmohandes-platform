// courses: كتالوج المحتوى العام (عناوين وحالات فقط، بلا مصطلحات ولا إجابات).
// المصطلحات والدروس الكاملة في ملف بيانات الخادم على الخادم فقط،
// ولا تصل للطالب إلا من قاعدة البيانات بعد اعتماد المدير (status=published).
export async function loadContentCatalog(){
  const r=await fetch("src/content-catalog.json");
  if(!r.ok) throw new Error("تعذر تحميل كتالوج المحتوى");
  return r.json();
}
export const contentStates=["draft","published"];
