import json, hashlib, collections, re
s=json.load(open('src/structure.json'))
counts=json.load(open('src/content-counts.json'))
per_college=counts['per_college']; per_dept=counts.get('per_department',{})
def slug(i): return f"c{i:02d}"
colleges=[]; total_depts=0
for cat in s:
  for col in cat['colleges']:
    idx=len(colleges)+1
    depts=[]
    for j,d in enumerate(col['departments'],1):
      key=f"{col['name']}|{d}"
      depts.append({"id":f"{slug(idx)}-d{j:02d}","name":d,"content_items":per_dept.get(key,0)})
    total_depts+=len(depts)
    colleges.append({"id":slug(idx),"name":col['name'],"category":cat['category'],
      "aliases":col.get('aliases',[]),"departments":depts,
      "content_items":per_college.get(col['name'],0),
      "target_files":650})
inv={"generated":"2026-12-31","owner_claimed_colleges":69,
 "actual_colleges":len(colleges),"actual_departments":total_depts,
 "total_content_items":counts['total'],
 "zero_content_colleges":[c['name'] for c in colleges if c['content_items']==0],
 "zero_content_departments":sum(1 for c in colleges for d in c['departments'] if d['content_items']==0),
 "colleges":colleges}
json.dump(inv,open('src/library/classification.json','w'),ensure_ascii=False,indent=1)
# inventory md
lines=["# جرد مكتبة علومك الأكاديمية — 2026-12-31","",
 f"- كليات ذكرها المالك: 69. **الجرد الفعلي من structure.json: {len(colleges)} كلية و{total_depts} قسماً.** الفرق موثق هنا بصدق؛ لم تُخترع كليات ولم يُحذف شيء، والهدف 650 ملفاً لكل كلية فعلية (المجموع الفعلي المستهدف حالياً "
 f"{len(colleges)*650:,} ملفاً، ويصل 44,850 عند اكتمال 69 كلية).",
 f"- عناصر المحتوى الأصلية الحالية: {counts['total']:,} عنصراً (مصطلحات/مراجع) + 12 درساً نموذجياً للهندسة الطبية الحيوية.",
 f"- كليات بلا محتوى بعد: {len(inv['zero_content_colleges'])} — "+", ".join(inv['zero_content_colleges']),
 f"- أقسام بلا محتوى: {inv['zero_content_departments']} من {total_depts}.",
 "- ملاحظة: بعض الكليات فيها أقسام مكررة/بديلة الأسماء (مثل تشريح/التشريح في الطب)؛ تُترك كما هي احتراماً لعدم الحذف وتُعالج بالتصنيف لا بالحذف.","",
 "| الكلية | الفئة | الأقسام | عناصر المحتوى | هدف الملفات |","|---|---|---|---|---|"]
for c in colleges:
  lines.append(f"| {c['name']} | {c['category']} | {len(c['departments'])} | {c['content_items']} | 650 |")
open('docs/LIBRARY-INVENTORY.md','w').write("\n".join(lines)+"\n")
print(len(colleges),total_depts,counts['total'],len(inv['zero_content_colleges']),inv['zero_content_departments'])
