// مكتبة المصطلحات المهنية — قابلة للتوسع من لوحة الإدارة (custom_terms)
export interface Term { id: string; field: string; subfield: string; term: string; ar: string; ipa: string; definition: string; explanation: string; example: string; exampleAr: string; context: string; related: string; level: string }
export interface TermField { id: string; nameAr: string; nameEn: string; color: string; subfields: string[] }
export const TERM_FIELDS: TermField[] = [
  { id: "medical", nameAr: "المصطلحات الطبية", nameEn: "Medical Terminology", color: "#0e7490", subfields: ["Anatomy", "Physiology", "Medical Laboratory", "Biomedical Engineering", "Radiology", "Ultrasound", "Pharmacology", "Nursing", "Surgery", "Dentistry", "Emergency Medicine", "Medical Devices"] },
  { id: "legal", nameAr: "المصطلحات القانونية", nameEn: "Legal Terminology", color: "#7c2d12", subfields: ["Law", "Criminal Law", "Civil Law", "International Law", "Constitutional Law", "Contracts", "Human Rights", "Legal Procedures"] },
  { id: "economics", nameAr: "المصطلحات الاقتصادية", nameEn: "Economics Terminology", color: "#166534", subfields: ["Economics", "Microeconomics", "Macroeconomics", "Banking", "Finance", "Accounting", "Investment", "International Trade", "Financial Markets"] },
  { id: "business", nameAr: "إدارة الأعمال", nameEn: "Business Administration", color: "#1d4ed8", subfields: ["Management", "Marketing", "Human Resources", "Project Management", "Entrepreneurship", "Business Communication", "Strategic Management", "Operations Management", "Business Analytics"] },
  { id: "engineering", nameAr: "الهندسة", nameEn: "Engineering", color: "#b45309", subfields: ["Engineering"] },
  { id: "computing", nameAr: "الحاسوب والذكاء الاصطناعي", nameEn: "Computer Science & AI", color: "#6d28d9", subfields: ["Computer Science", "Artificial Intelligence", "Information Technology", "Data Analysis", "Cybersecurity"] },
  { id: "education", nameAr: "التعليم", nameEn: "Education", color: "#db2777", subfields: ["Education"] },
  { id: "agriculture", nameAr: "الزراعة", nameEn: "Agriculture", color: "#65a30d", subfields: ["Agriculture"] },
  { id: "media", nameAr: "الإعلام والصحافة", nameEn: "Media & Journalism", color: "#0369a1", subfields: ["Media and Journalism"] },
  { id: "aviation", nameAr: "الطيران", nameEn: "Aviation", color: "#0891b2", subfields: ["Aviation"] },
  { id: "logistics", nameAr: "الخدمات اللوجستية", nameEn: "Logistics", color: "#a16207", subfields: ["Logistics"] },
  { id: "architecture", nameAr: "العمارة", nameEn: "Architecture", color: "#9a3412", subfields: ["Architecture"] },
];
