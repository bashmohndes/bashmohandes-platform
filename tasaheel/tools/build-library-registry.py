#!/usr/bin/env python3
"""يبني src/library/registry.json: محتوى أصلي موثق + ملفات تجريبية محملة.
العدّ منفصل بصدق: original_content لا يُحسب ملفات محملة نحو هدف 650."""
import json, os
root = os.path.join(os.path.dirname(__file__), "..")
cls = json.load(open(os.path.join(root, "src/library/classification.json")))
records = []
for c in cls["colleges"]:
    if c["content_items"] > 0:
        records.append({
            "id": f"orig-{c['id']}", "kind": "original_content",
            "title": f"محتوى علومك الأصلي — {c['name']}",
            "college": c["name"], "department": c["departments"][0]["name"] if c["departments"] else c["name"],
            "specialty": c["name"], "classification": c["category"],
            "content_type": "terminology_reference",
            "source_name": "علومك OLOUMAK — تأليف أصلي",
            "author_publisher": "أكاديمية تساهيل التعليمية",
            "source_url": "https://bashmohndes.github.io/bashmohandes-platform/",
            "published_date": "2026-12-30", "acquired_date": "2026-12-30",
            "license_type": "Original work — all rights reserved to OLOUMAK",
            "license_url": "https://bashmohndes.github.io/bashmohandes-platform/",
            "attribution": "© علومك OLOUMAK",
            "commercial_allowed": True, "redistribution_allowed": True,
            "derivatives_allowed": True,
            "verification_status": "Approved for Commercial Use",
            "last_reviewed": "2026-12-31",
            "item_count": c["content_items"], "file_path": None, "sha256": None})
# دروس النموذج
records.append({
    "id": "orig-bme-lessons", "kind": "original_content",
    "title": "منهج الهندسة الطبية الحيوية النموذجي — 12 درساً متكاملاً",
    "college": "الهندسة الطبية الحيوية", "department": "الأجهزة الطبية",
    "specialty": "Biomedical Engineering", "classification": "الكليات الهندسية",
    "content_type": "integrated_lessons",
    "source_name": "علومك OLOUMAK — تأليف أصلي",
    "author_publisher": "أكاديمية تساهيل التعليمية",
    "source_url": "https://bashmohndes.github.io/bashmohandes-platform/",
    "published_date": "2026-12-31", "acquired_date": "2026-12-31",
    "license_type": "Original work — all rights reserved to OLOUMAK",
    "license_url": "https://bashmohndes.github.io/bashmohandes-platform/",
    "attribution": "© علومك OLOUMAK",
    "commercial_allowed": True, "redistribution_allowed": True,
    "derivatives_allowed": True,
    "verification_status": "Approved for Commercial Use",
    "last_reviewed": "2026-12-31", "item_count": 12,
    "file_path": None, "sha256": None})
pilot_path = os.path.join(root, "library/biomedical/pilot-registry.json")
pilot = []
if os.path.exists(pilot_path):
    data = json.load(open(pilot_path))
    pilot = data if isinstance(data, list) else data.get("items", data.get("records", []))
    for r in pilot:
        r.setdefault("kind", "downloaded_file")
        if r.get("department") == "الإحصاء والبحث العلمي":
            r["department"] = "الأجهزة الطبية"  # قسم موجود فعلياً في الكلية
    records.extend(pilot)
out = {"generated": "2026-12-31", "target_per_college": 650,
       "note": "original_content = عناصر أصلية لا تُحسب ملفات محملة؛ downloaded_file = ملفات محملة مرخصة تُحسب نحو 650",
       "records": records}
json.dump(out, open(os.path.join(root, "src/library/registry.json"), "w"),
          ensure_ascii=False, indent=1)
print("records", len(records), "pilot", len(pilot),
      "original_items", sum(r.get("item_count", 0) for r in records))
