// أكاديمية تساهيل العلمي — TASAHIL SCIENTIFIC ENGLISH
// كتالوج الكليات والتخصصات والفروع + منهج بداية حقيقي لكل تخصص يُولّد
// حتميًا من فروعه ومصطلحات كليته (وحدات ودروس ومصطلحات وتمارين)،
// وقابل للتوسع من لوحة الإدارة عبر جداول tasahil_items دون إعادة بناء.
// المحتوى على الخادم فقط ويُسلّم بعد التحقق من اشتراك TASAHIL المفعّل.

export interface TasahilTerm {
  word: string; ar: string; ipa: string; type: string;
  definitionEn: string; explanationAr: string;
  synonymsEn: string; synonymsAr: string; antonyms: string;
  exampleEn: string; exampleAr: string;
  related: string; academicUse: string; professionalUse: string;
  // حقول محرك المصطلحات الكاملة (تدقيق 2026-12-28): تُملأ للمصطلحات
  // المراجعة يدويًا، وتبقى فارغة بصراحة لغيرها بدل اختراع محتوى.
  definitionAr: string; abbreviation: string; wordFamily: string;
  confusables: string; commonMistakes: string;
}
export interface TasahilLesson {
  id: string; stage: string; facultyId: string; specId: string;
  unit: string; unitAr: string; titleEn: string; titleAr: string;
  minutes: number; objectives: string[]; introEn: string;
  explanationEn: string; facilitationAr: string;
  sentences: { en: string; ar: string }[];
  terms: TasahilTerm[];
  exercises: { type: string; q: string; options: string[]; answer: number; explain: string }[];
  writingPrompt: string; speakingPrompt: string; summaryAr: string;
}
export interface TasahilSpec { id: string; en: string; ar: string; subs: { en: string; ar: string }[] }
export interface TasahilFaculty { id: string; en: string; ar: string; icon: string; specs: TasahilSpec[] }

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
type SpecIn = [string, string, string, string]; // en, ar, subsEn(;), subsAr(;)
const spec = ([en, ar, subsEn, subsAr]: SpecIn): TasahilSpec => {
  const ens = subsEn.split(";").map((x) => x.trim()).filter(Boolean);
  const ars = subsAr.split(";").map((x) => x.trim());
  return { id: slug(en), en, ar, subs: ens.map((e, i) => ({ en: e, ar: ars[i] ?? e })) };
};
const fac = (id: string, en: string, ar: string, icon: string, specs: SpecIn[]): TasahilFaculty =>
  ({ id, en, ar, icon, specs: specs.map(spec) });

export const TASAHIL_FACULTIES: TasahilFaculty[] = [
  fac("engineering", "Engineering & Technology", "الهندسة والتكنولوجيا", "⚙️", [
    ["Biomedical Engineering", "الهندسة الطبية الحيوية",
      "Medical Instrumentation;Medical Imaging;Biomedical Electronics;Clinical Engineering;Medical Equipment Maintenance;Biomaterials;Biomechanics;Rehabilitation Engineering;Medical Physics;Healthcare Technology;Medical Device Design;Laboratory Equipment",
      "الأجهزة الطبية;التصوير الطبي;الإلكترونيات الطبية الحيوية;الهندسة السريرية;صيانة الأجهزة الطبية;المواد الحيوية;الميكانيكا الحيوية;هندسة التأهيل;الفيزياء الطبية;تقنية الرعاية الصحية;تصميم الأجهزة الطبية;أجهزة المختبرات"],
    ["Civil Engineering", "الهندسة المدنية",
      "Structural Engineering;Geotechnical Engineering;Transportation Engineering;Water Resources;Construction Management;Surveying;Hydraulics;Environmental Engineering;Bridge Engineering;Soil Mechanics",
      "الهندسة الإنشائية;الهندسة الجيوتقنية;هندسة النقل;الموارد المائية;إدارة الإنشاءات;المساحة;الهيدروليكا;الهندسة البيئية;هندسة الجسور;ميكانيكا التربة"],
    ["Electrical Engineering", "الهندسة الكهربائية",
      "Power Systems;Electric Machines;Control Systems;Power Electronics;Electrical Circuits;Renewable Energy;High Voltage Engineering;Protection Systems;Electric Drives;Signal Processing",
      "أنظمة القدرة;الآلات الكهربائية;أنظمة التحكم;إلكترونيات القدرة;الدوائر الكهربائية;الطاقة المتجددة;هندسة الجهد العالي;أنظمة الحماية;المحركات الكهربائية;معالجة الإشارات"],
    ["Architectural Engineering", "الهندسة المعمارية",
      "Architectural Design;Building Technology;Urban Planning;Interior Design;Sustainable Architecture;Structural Systems;Building Services;History of Architecture;Construction Drawings;Landscape Architecture",
      "التصميم المعماري;تقنية البناء;التخطيط الحضري;التصميم الداخلي;العمارة المستدامة;الأنظمة الإنشائية;خدمات المباني;تاريخ العمارة;رسومات الإنشاء;عمارة المناظر الطبيعية"],
    ["Electronic Engineering", "الهندسة الإلكترونية",
      "Analog Electronics;Digital Electronics;Microprocessors;Embedded Systems;Communication Systems;VLSI Design;Sensors and Actuators;Radio Frequency Engineering;Optoelectronics;Circuit Design",
      "الإلكترونيات التناظرية;الإلكترونيات الرقمية;المعالجات الدقيقة;الأنظمة المدمجة;أنظمة الاتصالات;تصميم الدوائر المتكاملة;الحساسات والمشغلات;هندسة الترددات الراديوية;الإلكترونيات الضوئية;تصميم الدوائر"],
    ["Software Engineering", "هندسة البرمجيات",
      "Requirements Engineering;Software Design;Software Testing;Software Architecture;Agile Development;Databases;Web Development;Mobile Applications;Software Quality;DevOps",
      "هندسة المتطلبات;تصميم البرمجيات;اختبار البرمجيات;معمارية البرمجيات;التطوير الرشيق;قواعد البيانات;تطوير الويب;تطبيقات الهاتف;جودة البرمجيات;عمليات التطوير والتشغيل"],
    ["Artificial Intelligence Engineering", "هندسة الذكاء الاصطناعي",
      "Machine Learning;Deep Learning;Natural Language Processing;Computer Vision;Neural Networks;Data Science;Robotics;Expert Systems;Reinforcement Learning;AI Ethics",
      "تعلم الآلة;التعلم العميق;معالجة اللغة الطبيعية;الرؤية الحاسوبية;الشبكات العصبية;علم البيانات;الروبوتات;الأنظمة الخبيرة;التعلم المعزز;أخلاقيات الذكاء الاصطناعي"],
    ["Mechatronics Engineering", "هندسة الميكاترونكس",
      "Robotics;Automation Systems;Control Engineering;Sensors and Instrumentation;Hydraulics and Pneumatics;Embedded Controllers;Mechanical Design;Industrial Automation;PLC Programming;Smart Manufacturing",
      "الروبوتات;أنظمة الأتمتة;هندسة التحكم;الحساسات والأجهزة;الهيدروليكا والنيوماتيك;المتحكمات المدمجة;التصميم الميكانيكي;الأتمتة الصناعية;برمجة PLC;التصنيع الذكي"],
    ["Information Engineering", "هندسة المعلومات",
      "Information Systems;Data Management;Network Engineering;Information Security;Systems Analysis;Cloud Computing;Big Data;Knowledge Management;Decision Support Systems;Information Retrieval",
      "نظم المعلومات;إدارة البيانات;هندسة الشبكات;أمن المعلومات;تحليل النظم;الحوسبة السحابية;البيانات الضخمة;إدارة المعرفة;نظم دعم القرار;استرجاع المعلومات"],
    ["Computer Engineering", "هندسة الحاسوب",
      "Computer Architecture;Operating Systems;Computer Networks;Digital Logic Design;Microcontrollers;Cybersecurity;Parallel Computing;Compiler Design;Data Structures;Algorithms",
      "معمارية الحاسوب;أنظمة التشغيل;شبكات الحاسوب;تصميم المنطق الرقمي;المتحكمات الدقيقة;الأمن السيبراني;الحوسبة المتوازية;تصميم المترجمات;هياكل البيانات;الخوارزميات"],
    ["Biological Engineering", "الهندسة البيولوجية",
      "Bioprocess Engineering;Genetic Engineering;Bioreactors;Environmental Biotechnology;Food Engineering;Bioinformatics;Tissue Engineering;Fermentation Technology;Biosensors;Waste Treatment",
      "هندسة العمليات الحيوية;الهندسة الوراثية;المفاعلات الحيوية;التقنية الحيوية البيئية;هندسة الأغذية;المعلوماتية الحيوية;هندسة الأنسجة;تقنية التخمير;الحساسات الحيوية;معالجة النفايات"],
    ["Information Technology", "تقنية المعلومات",
      "Network Administration;System Administration;IT Support;Cloud Services;Database Administration;Web Technologies;Cybersecurity Basics;IT Project Management;Virtualization;Help Desk Operations",
      "إدارة الشبكات;إدارة الأنظمة;الدعم التقني;الخدمات السحابية;إدارة قواعد البيانات;تقنيات الويب;أساسيات الأمن السيبراني;إدارة مشاريع تقنية المعلومات;المحاكاة الافتراضية;عمليات مكتب المساعدة"],
  ]),
  fac("medicine", "Medicine & Health Sciences", "الطب والعلوم الصحية", "🩺", [
    ["Medicine and Surgery", "الطب والجراحة", "Clinical Examination;Diagnosis;Internal Medicine Basics;Surgical Basics;Patient Communication;Medical Ethics;Emergency Care;Clinical Skills", "الفحص السريري;التشخيص;أساسيات الباطنية;أساسيات الجراحة;التواصل مع المريض;أخلاقيات الطب;رعاية الطوارئ;المهارات السريرية"],
    ["Human Medicine", "الطب البشري", "Human Anatomy;Physiology;Pathology;Pharmacology;Clinical Medicine;Preventive Medicine;Medical History Taking;Laboratory Medicine", "تشريح الإنسان;علم وظائف الأعضاء;علم الأمراض;علم الأدوية;الطب السريري;الطب الوقائي;أخذ التاريخ المرضي;طب المختبرات"],
    ["Internal Medicine", "الطب الباطني", "Cardiovascular Diseases;Respiratory Diseases;Gastrointestinal Diseases;Endocrine Disorders;Renal Diseases;Infectious Diseases;Hematology;Rheumatology", "أمراض القلب والأوعية;أمراض الجهاز التنفسي;أمراض الجهاز الهضمي;اضطرابات الغدد الصماء;أمراض الكلى;الأمراض المعدية;أمراض الدم;أمراض الروماتيزم"],
    ["General Surgery", "الجراحة العامة", "Preoperative Care;Operative Techniques;Postoperative Care;Trauma Surgery;Abdominal Surgery;Wound Management;Surgical Instruments;Anesthesia Basics", "الرعاية قبل العملية;تقنيات العمليات;الرعاية بعد العملية;جراحة الإصابات;جراحة البطن;تدبير الجروح;الأدوات الجراحية;أساسيات التخدير"],
    ["Pediatrics", "طب الأطفال", "Child Development;Neonatology;Childhood Infections;Immunization;Pediatric Nutrition;Congenital Disorders;Growth Assessment;Pediatric Emergencies", "نمو الطفل;طب حديثي الولادة;عدوى الطفولة;التطعيم;تغذية الأطفال;الاضطرابات الخلقية;تقييم النمو;طوارئ الأطفال"],
    ["Obstetrics and Gynecology", "النساء والتوليد", "Antenatal Care;Labour and Delivery;Gynecological Disorders;Reproductive Health;Family Planning;Obstetric Emergencies;Infertility;Women's Health Screening", "رعاية الحمل;الولادة;اضطرابات النساء;الصحة الإنجابية;تنظيم الأسرة;طوارئ الولادة;العقم;فحص صحة المرأة"],
    ["Cardiology", "طب القلب", "Electrocardiography;Heart Failure;Ischemic Heart Disease;Arrhythmias;Hypertension;Echocardiography;Cardiac Catheterization;Preventive Cardiology", "تخطيط القلب;فشل القلب;مرض القلب الإقفاري;اضطرابات النظم;ارتفاع ضغط الدم;تصوير القلب بالموجات;قسطرة القلب;طب القلب الوقائي"],
    ["Neurology", "طب الأعصاب", "Neurological Examination;Stroke;Epilepsy;Headache Disorders;Movement Disorders;Peripheral Neuropathy;Neuroimaging;Dementia", "الفحص العصبي;السكتة الدماغية;الصرع;اضطرابات الصداع;اضطرابات الحركة;اعتلال الأعصاب الطرفية;التصوير العصبي;الخرف"],
    ["Dermatology", "طب الجلد", "Skin Examination;Eczema and Dermatitis;Skin Infections;Acne;Psoriasis;Skin Tumours;Hair and Nail Disorders;Dermatological Procedures", "فحص الجلد;الأكزيما والتهاب الجلد;عدوى الجلد;حب الشباب;الصدفية;أورام الجلد;اضطرابات الشعر والأظافر;إجراءات الجلدية"],
    ["Ophthalmology", "طب العيون", "Eye Examination;Refractive Errors;Cataract;Glaucoma;Retinal Diseases;Eye Infections;Ocular Trauma;Vision Assessment", "فحص العين;أخطاء الانكسار;إعتام العدسة;الجلوكوما;أمراض الشبكية;عدوى العين;إصابات العين;تقييم الإبصار"],
    ["ENT", "الأنف والأذن والحنجرة", "Ear Disorders;Hearing Assessment;Nasal Disorders;Sinus Diseases;Throat Disorders;Voice Disorders;Head and Neck Examination;ENT Emergencies", "اضطرابات الأذن;تقييم السمع;اضطرابات الأنف;أمراض الجيوب الأنفية;اضطرابات الحلق;اضطرابات الصوت;فحص الرأس والرقبة;طوارئ الأنف والأذن والحنجرة"],
    ["Orthopedics", "جراحة العظام", "Fractures;Joint Disorders;Sports Injuries;Spine Disorders;Orthopedic Examination;Rehabilitation;Bone Infections;Arthritis", "الكسور;اضطرابات المفاصل;إصابات الرياضة;اضطرابات العمود الفقري;فحص العظام;التأهيل;عدوى العظام;التهاب المفاصل"],
    ["Emergency Medicine", "طب الطوارئ", "Triage;Resuscitation;Trauma Care;Acute Chest Pain;Poisoning;Shock Management;Emergency Procedures;Disaster Medicine", "فرز الحالات;الإنعاش;رعاية الإصابات;ألم الصدر الحاد;التسمم;تدبير الصدمة;إجراءات الطوارئ;طب الكوارث"],
    ["Anesthesiology", "التخدير", "Preoperative Assessment;General Anesthesia;Regional Anesthesia;Airway Management;Pain Management;Intensive Care Basics;Anesthetic Drugs;Patient Monitoring", "التقييم قبل العملية;التخدير العام;التخدير الناحي;تدبير مجرى الهواء;تدبير الألم;أساسيات العناية المركزة;أدوية التخدير;مراقبة المريض"],
    ["Radiology", "الأشعة والتصوير الطبي", "X-Ray Imaging;Computed Tomography;Magnetic Resonance Imaging;Ultrasound;Radiation Safety;Image Interpretation;Contrast Studies;Interventional Radiology", "التصوير بالأشعة السينية;الأشعة المقطعية;الرنين المغناطيسي;الموجات فوق الصوتية;السلامة الإشعاعية;تفسير الصور;دراسات الصبغة;الأشعة التداخلية"],
    ["Pathology", "علم الأمراض", "Cellular Pathology;Histopathology;Hematopathology;Microbiology;Chemical Pathology;Autopsy;Laboratory Diagnosis;Tumour Pathology", "علم أمراض الخلية;علم الأنسجة المرضي;أمراض الدم;علم الأحياء الدقيقة;الكيمياء المرضية;تشريح الجثة;التشخيص المخبري;علم أورام الأمراض"],
    ["Psychiatry", "الطب النفسي", "Mental State Examination;Depression;Anxiety Disorders;Schizophrenia;Substance Use Disorders;Child Psychiatry;Psychotherapy;Psychiatric Emergencies", "فحص الحالة العقلية;الاكتئاب;اضطرابات القلق;الفصام;اضطرابات تعاطي المواد;طب نفس الأطفال;العلاج النفسي;الطوارئ النفسية"],
    ["Oncology", "علم الأورام", "Cancer Biology;Tumour Staging;Chemotherapy;Radiotherapy;Surgical Oncology;Palliative Care;Cancer Screening;Immunotherapy", "بيولوجيا السرطان;تصنيف مراحل الورم;العلاج الكيميائي;العلاج الإشعاعي;جراحة الأورام;الرعاية التلطيفية;فحص السرطان;العلاج المناعي"],
    ["Urology", "المسالك البولية", "Urinary Tract Infections;Kidney Stones;Prostate Disorders;Bladder Disorders;Urological Examination;Endourology;Male Infertility;Urological Emergencies", "عدوى المسالك البولية;حصى الكلى;اضطرابات البروستاتا;اضطرابات المثانة;فحص المسالك;مناظير المسالك;عقم الرجال;طوارئ المسالك"],
    ["Nephrology", "طب الكلى", "Acute Kidney Injury;Chronic Kidney Disease;Dialysis;Electrolyte Disorders;Glomerular Diseases;Renal Transplantation;Hypertension and Kidney;Urinalysis", "إصابة الكلى الحادة;مرض الكلى المزمن;غسيل الكلى;اضطرابات الأملاح;أمراض الكبيبات;زراعة الكلى;ضغط الدم والكلى;تحليل البول"],
    ["Pulmonology", "طب الصدر", "Asthma;Chronic Obstructive Pulmonary Disease;Pneumonia;Tuberculosis;Pulmonary Function Tests;Respiratory Failure;Sleep Apnea;Bronchoscopy", "الربو;مرض الانسداد الرئوي المزمن;الالتهاب الرئوي;السل;اختبارات وظائف الرئة;الفشل التنفسي;انقطاع النفس أثناء النوم;منظار الشعب الهوائية"],
    ["Gastroenterology", "الجهاز الهضمي", "Peptic Ulcer Disease;Liver Diseases;Inflammatory Bowel Disease;Endoscopy;Gastrointestinal Bleeding;Pancreatic Diseases;Nutrition Disorders;Abdominal Pain Assessment", "قرحة المعدة والاثني عشر;أمراض الكبد;مرض الأمعاء الالتهابي;التنظير;نزيف الجهاز الهضمي;أمراض البنكرياس;اضطرابات التغذية;تقييم ألم البطن"],
    ["Dentistry", "طب الأسنان",
      "Dental Anatomy;Oral Biology;Oral Pathology;Periodontology;Endodontics;Orthodontics;Prosthodontics;Oral Surgery;Pediatric Dentistry;Dental Materials",
      "تشريح الأسنان;بيولوجيا الفم;أمراض الفم;طب اللثة;علاج الجذور;تقويم الأسنان;التركيبات السنية;جراحة الفم;طب أسنان الأطفال;مواد الأسنان"],
    ["Physiotherapy", "العلاج الطبيعي", "Musculoskeletal Rehabilitation;Neurological Rehabilitation;Cardiopulmonary Physiotherapy;Exercise Therapy;Manual Therapy;Electrotherapy;Gait Training;Pain Rehabilitation", "تأهيل العضلات والعظام;التأهيل العصبي;العلاج الطبيعي للقلب والصدر;العلاج بالتمارين;العلاج اليدوي;العلاج الكهربائي;تدريب المشي;تأهيل الألم"],
    ["Nursing", "التمريض", "Fundamentals of Nursing;Medical-Surgical Nursing;Community Health Nursing;Maternal Nursing;Pediatric Nursing;Mental Health Nursing;Nursing Ethics;Patient Safety", "أساسيات التمريض;التمريض الطبي الجراحي;تمريض صحة المجتمع;تمريض الأمومة;تمريض الأطفال;تمريض الصحة النفسية;أخلاقيات التمريض;سلامة المريض"],
    ["Pharmacy", "الصيدلة", "Pharmacology;Pharmaceutics;Clinical Pharmacy;Pharmacognosy;Medicinal Chemistry;Drug Interactions;Pharmacy Practice;Pharmaceutical Care", "علم الأدوية;الصيدلانيات;الصيدلة السريرية;العقاقير;الكيمياء الدوائية;تداخلات الأدوية;ممارسة الصيدلة;الرعاية الصيدلانية"],
    ["Medical Laboratory Sciences", "علوم المختبرات الطبية", "Clinical Chemistry;Hematology;Microbiology;Immunology;Blood Banking;Histopathology Techniques;Laboratory Quality Control;Molecular Diagnostics", "الكيمياء السريرية;علم الدم;علم الأحياء الدقيقة;علم المناعة;بنوك الدم;تقنيات الأنسجة;ضبط جودة المختبر;التشخيص الجزيئي"],
    ["Public Health", "الصحة العامة", "Epidemiology;Biostatistics;Health Promotion;Environmental Health;Occupational Health;Health Policy;Disease Surveillance;Community Health", "علم الأوبئة;الإحصاء الحيوي;تعزيز الصحة;صحة البيئة;الصحة المهنية;السياسة الصحية;ترصد الأمراض;صحة المجتمع"],
    ["Nutrition", "التغذية", "Human Nutrition;Clinical Nutrition;Diet Therapy;Food Science;Nutritional Assessment;Community Nutrition;Sports Nutrition;Food Safety", "تغذية الإنسان;التغذية السريرية;العلاج الغذائي;علم الأغذية;التقييم الغذائي;تغذية المجتمع;تغذية الرياضيين;سلامة الغذاء"],
    ["Veterinary Medicine", "الطب البيطري", "Animal Anatomy;Veterinary Pathology;Animal Diseases;Veterinary Surgery;Animal Nutrition;Public Health and Zoonoses;Herd Health;Veterinary Pharmacology", "تشريح الحيوان;أمراض الحيوان;أمراض الحيوانات;الجراحة البيطرية;تغذية الحيوان;الصحة العامة والأمراض المشتركة;صحة القطيع;أدوية بيطرية"],
  ]),
  fac("law", "Law & Legal Sciences", "القانون والعلوم القانونية", "⚖️", [
    ["Public Law", "القانون العام", "Introduction to Law;Constitutional Law;Administrative Law;Criminal Law;Criminal Procedure;Human Rights Law", "مقدمة القانون;القانون الدستوري;القانون الإداري;القانون الجنائي;الإجراءات الجنائية;قانون حقوق الإنسان"],
    ["Private Law", "القانون الخاص", "Civil Law;Contract Law;Family Law;Labor Law;Civil Procedure;Property Law", "القانون المدني;قانون العقود;قانون الأسرة;قانون العمل;الإجراءات المدنية;قانون الملكية"],
    ["International and Commercial Law", "القانون الدولي والتجاري", "International Law;International Humanitarian Law;Commercial Law;Corporate Law;Environmental Law;International Trade Law", "القانون الدولي;القانون الدولي الإنساني;القانون التجاري;قانون الشركات;القانون البيئي;قانون التجارة الدولية"],
    ["Legal Practice and Research", "الممارسة والبحث القانوني", "Legal Research;Legal Writing;Legal Terminology;Legal Interpretation;Legal Drafting;Court Advocacy", "البحث القانوني;الكتابة القانونية;المصطلحات القانونية;التفسير القانوني;الصياغة القانونية;المرافعة أمام المحكمة"],
  ]),
  fac("business", "Business Administration & Economics", "إدارة الأعمال والاقتصاد", "💼", [
    ["Business Administration", "إدارة الأعمال", "Management Principles;Organizational Behaviour;Operations Management;Business Communication;Corporate Governance", "مبادئ الإدارة;السلوك التنظيمي;إدارة العمليات;التواصل التجاري;حوكمة الشركات"],
    ["Economics", "الاقتصاد", "Microeconomics;Macroeconomics;Development Economics;International Trade;Econometrics", "الاقتصاد الجزئي;الاقتصاد الكلي;اقتصاديات التنمية;التجارة الدولية;الاقتصاد القياسي"],
    ["Accounting", "المحاسبة", "Financial Accounting;Cost Accounting;Managerial Accounting;Tax Accounting;Accounting Information Systems", "المحاسبة المالية;محاسبة التكاليف;المحاسبة الإدارية;المحاسبة الضريبية;نظم المعلومات المحاسبية"],
    ["Finance", "التمويل", "Corporate Finance;Financial Markets;Investment Analysis;Portfolio Management;Financial Planning", "تمويل الشركات;الأسواق المالية;تحليل الاستثمار;إدارة المحافظ;التخطيط المالي"],
    ["Banking", "المصارف", "Banking Operations;Credit Analysis;Islamic Banking;Risk in Banking;Digital Banking", "العمليات المصرفية;تحليل الائتمان;المصرفية الإسلامية;مخاطر المصارف;المصرفية الرقمية"],
    ["Marketing", "التسويق", "Marketing Principles;Consumer Behaviour;Market Research;Brand Management;Advertising", "مبادئ التسويق;سلوك المستهلك;بحوث السوق;إدارة العلامة التجارية;الإعلان"],
    ["Human Resources", "الموارد البشرية", "Recruitment and Selection;Training and Development;Performance Management;Compensation;Labour Relations", "التوظيف والاختيار;التدريب والتطوير;إدارة الأداء;التعويضات;علاقات العمل"],
    ["Project Management", "إدارة المشاريع", "Project Planning;Project Scheduling;Risk Management in Projects;Project Budgeting;Monitoring and Evaluation", "تخطيط المشاريع;جدولة المشاريع;إدارة مخاطر المشاريع;موازنة المشاريع;المتابعة والتقييم"],
    ["Entrepreneurship", "ريادة الأعمال", "Business Models;Startup Finance;Innovation Management;Small Business Management;Pitching Ideas", "نماذج الأعمال;تمويل الشركات الناشئة;إدارة الابتكار;إدارة الأعمال الصغيرة;عرض الأفكار"],
    ["International Business", "الأعمال الدولية", "Global Markets;Export and Import;Cross-Cultural Management;International Marketing;Foreign Investment", "الأسواق العالمية;التصدير والاستيراد;الإدارة عبر الثقافات;التسويق الدولي;الاستثمار الأجنبي"],
    ["Business Analytics", "تحليلات الأعمال", "Data Analysis for Business;Business Intelligence;Descriptive Analytics;Predictive Analytics;Data Visualisation", "تحليل البيانات للأعمال;ذكاء الأعمال;التحليلات الوصفية;التحليلات التنبؤية;تصوير البيانات"],
    ["Supply Chain Management", "إدارة سلاسل الإمداد", "Procurement;Inventory Management;Logistics;Warehouse Management;Distribution Networks", "المشتريات;إدارة المخزون;اللوجستيات;إدارة المستودعات;شبكات التوزيع"],
    ["Management Information Systems", "نظم المعلومات الإدارية", "Information Systems in Business;Enterprise Systems;E-Business;Systems Development;IT Governance", "نظم المعلومات في الأعمال;أنظمة المؤسسات;الأعمال الإلكترونية;تطوير النظم;حوكمة تقنية المعلومات"],
    ["Strategic Management", "الإدارة الاستراتيجية", "Strategic Analysis;Competitive Advantage;Strategy Formulation;Strategy Implementation;Change Management", "التحليل الاستراتيجي;الميزة التنافسية;صياغة الاستراتيجية;تنفيذ الاستراتيجية;إدارة التغيير"],
    ["Business Law", "قانون الأعمال", "Contract Law for Business;Company Law;Employment Law;Intellectual Property;Consumer Protection", "قانون العقود للأعمال;قانون الشركات;قانون التوظيف;الملكية الفكرية;حماية المستهلك"],
    ["Investment", "الاستثمار", "Investment Principles;Securities Analysis;Real Estate Investment;Portfolio Theory;Investment Risk", "مبادئ الاستثمار;تحليل الأوراق المالية;الاستثمار العقاري;نظرية المحفظة;مخاطر الاستثمار"],
    ["Auditing", "التدقيق والمراجعة", "Audit Principles;Internal Audit;External Audit;Audit Evidence;Professional Ethics in Auditing", "مبادئ التدقيق;التدقيق الداخلي;التدقيق الخارجي;أدلة التدقيق;أخلاقيات مهنة التدقيق"],
    ["Risk Management", "إدارة المخاطر", "Risk Identification;Risk Assessment;Financial Risk;Operational Risk;Insurance Principles", "تحديد المخاطر;تقييم المخاطر;المخاطر المالية;المخاطر التشغيلية;مبادئ التأمين"],
    ["Digital Marketing", "التسويق الرقمي", "Social Media Marketing;Search Engine Optimisation;Content Marketing;Email Marketing;Digital Advertising Analytics", "التسويق عبر التواصل الاجتماعي;تحسين محركات البحث;تسويق المحتوى;التسويق بالبريد;تحليلات الإعلان الرقمي"],
    ["Financial Management", "الإدارة المالية", "Working Capital Management;Capital Budgeting;Cost of Capital;Dividend Policy;Financial Statements Analysis", "إدارة رأس المال العامل;الموازنة الرأسمالية;تكلفة رأس المال;سياسة توزيع الأرباح;تحليل القوائم المالية"],
  ]),
  fac("sciences", "Basic Sciences", "العلوم الأساسية", "🔬", [
    ["Mathematics", "الرياضيات", "Algebra;Calculus;Geometry;Linear Algebra;Differential Equations;Number Theory", "الجبر;حساب التفاضل والتكامل;الهندسة;الجبر الخطي;المعادلات التفاضلية;نظرية الأعداد"],
    ["Physics", "الفيزياء", "Mechanics;Electromagnetism;Thermodynamics;Optics;Quantum Physics;Relativity", "الميكانيكا;الكهرومغناطيسية;الديناميكا الحرارية;البصريات;فيزياء الكم;النسبية"],
    ["Chemistry", "الكيمياء", "Organic Chemistry;Inorganic Chemistry;Analytical Chemistry;Physical Chemistry;Biochemistry;Environmental Chemistry", "الكيمياء العضوية;الكيمياء غير العضوية;الكيمياء التحليلية;الكيمياء الفيزيائية;الكيمياء الحيوية;الكيمياء البيئية"],
    ["Biology", "علم الأحياء", "Cell Biology;Genetics;Ecology;Microbiology;Botany;Zoology", "بيولوجيا الخلية;علم الوراثة;علم البيئة;علم الأحياء الدقيقة;علم النبات;علم الحيوان"],
    ["Statistics", "الإحصاء", "Descriptive Statistics;Probability;Statistical Inference;Regression Analysis;Experimental Design;Time Series", "الإحصاء الوصفي;الاحتمالات;الاستدلال الإحصائي;تحليل الانحدار;تصميم التجارب;السلاسل الزمنية"],
    ["Geology", "الجيولوجيا", "Mineralogy;Petrology;Structural Geology;Sedimentology;Hydrogeology;Geophysics", "علم المعادن;علم الصخور;الجيولوجيا البنائية;علم الرواسب;جيولوجيا المياه;الجيوفيزياء"],
    ["Environmental Science", "علوم البيئة", "Ecosystems;Pollution Control;Climate Science;Natural Resources;Environmental Impact Assessment;Sustainable Development", "النظم البيئية;مكافحة التلوث;علم المناخ;الموارد الطبيعية;تقييم الأثر البيئي;التنمية المستدامة"],
  ]),
  fac("humanities", "Humanities & Social Sciences", "العلوم الإنسانية والاجتماعية", "🌍", [
    ["Psychology", "علم النفس", "Cognitive Psychology;Developmental Psychology;Social Psychology;Clinical Psychology;Personality Psychology;Research Methods in Psychology", "علم النفس المعرفي;علم نفس النمو;علم النفس الاجتماعي;علم النفس السريري;علم نفس الشخصية;مناهج البحث في علم النفس"],
    ["Sociology", "علم الاجتماع", "Social Theory;Social Institutions;Family Sociology;Urban Sociology;Social Change;Sociological Research", "النظرية الاجتماعية;المؤسسات الاجتماعية;علم اجتماع الأسرة;علم الاجتماع الحضري;التغير الاجتماعي;البحث الاجتماعي"],
    ["Political Science", "العلوم السياسية", "Political Theory;Comparative Politics;International Relations;Public Policy;Political Systems;Diplomacy", "النظرية السياسية;السياسة المقارنة;العلاقات الدولية;السياسة العامة;النظم السياسية;الدبلوماسية"],
    ["History", "التاريخ", "Ancient History;Medieval History;Modern History;African History;Historical Research;Historiography", "التاريخ القديم;تاريخ العصور الوسطى;التاريخ الحديث;التاريخ الأفريقي;البحث التاريخي;كتابة التاريخ"],
    ["Geography", "الجغرافيا", "Physical Geography;Human Geography;Cartography;Geographic Information Systems;Urban Geography;Climate Geography", "الجغرافيا الطبيعية;الجغرافيا البشرية;رسم الخرائط;نظم المعلومات الجغرافية;جغرافيا المدن;جغرافيا المناخ"],
    ["Philosophy", "الفلسفة", "Ethics;Logic;Metaphysics;Epistemology;Philosophy of Science;Political Philosophy", "الأخلاق;المنطق;الميتافيزيقا;نظرية المعرفة;فلسفة العلم;الفلسفة السياسية"],
    ["Anthropology", "علم الإنسان", "Cultural Anthropology;Physical Anthropology;Archaeology;Linguistic Anthropology;Ethnography;Human Evolution", "الأنثروبولوجيا الثقافية;الأنثروبولوجيا الفيزيائية;علم الآثار;الأنثروبولوجيا اللغوية;الإثنوغرافيا;تطور الإنسان"],
  ]),
  fac("languages", "Languages, Literature & Media", "اللغات والآداب والإعلام", "📚", [
    ["English Literature", "الأدب الإنجليزي", "Poetry Analysis;Drama;The Novel;Literary Criticism;Shakespeare Studies;Modern Literature", "تحليل الشعر;المسرح;الرواية;النقد الأدبي;دراسات شكسبير;الأدب الحديث"],
    ["Linguistics", "علم اللغة", "Phonetics and Phonology;Morphology;Syntax;Semantics;Pragmatics;Sociolinguistics", "الصوتيات وعلم الأصوات;علم الصرف;علم النحو;علم الدلالة;التداولية;علم اللغة الاجتماعي"],
    ["Translation", "الترجمة", "Translation Theory;Legal Translation;Medical Translation;Technical Translation;Interpretation;Translation Technology", "نظرية الترجمة;الترجمة القانونية;الترجمة الطبية;الترجمة التقنية;الترجمة الفورية;تقنية الترجمة"],
    ["Journalism", "الصحافة", "News Writing;Investigative Journalism;Media Ethics;Broadcast Journalism;Digital Journalism;Interviewing", "كتابة الأخبار;الصحافة الاستقصائية;أخلاقيات الإعلام;صحافة البث;الصحافة الرقمية;إجراء المقابلات"],
    ["Media Studies", "دراسات الإعلام", "Media Theory;Film Studies;Television Studies;New Media;Media and Society;Audience Studies", "نظرية الإعلام;دراسات السينما;دراسات التلفزيون;الإعلام الجديد;الإعلام والمجتمع;دراسات الجمهور"],
    ["Communication", "الاتصال", "Communication Theory;Public Relations;Organizational Communication;Interpersonal Communication;Mass Communication;Media Production", "نظرية الاتصال;العلاقات العامة;الاتصال التنظيمي;الاتصال الشخصي;الاتصال الجماهيري;الإنتاج الإعلامي"],
    ["Arabic Language and Literature", "اللغة العربية وآدابها", "Arabic Grammar;Arabic Rhetoric;Classical Arabic Literature;Modern Arabic Literature;Arabic Poetry;Arabic Linguistics", "النحو العربي;البلاغة العربية;الأدب العربي القديم;الأدب العربي الحديث;الشعر العربي;علم اللغة العربية"],
  ]),
  fac("education", "Education", "التربية والتعليم", "🎓", [
    ["Education", "التربية والتعليم", "Foundations of Education;Teaching and Learning;Educational Administration;Assessment in Education;Educational Technology;Inclusive Education", "أسس التربية;التدريس والتعلم;الإدارة التعليمية;التقييم في التعليم;تقنية التعليم;التعليم الشامل"],
    ["Educational Psychology", "علم النفس التربوي", "Learning Theories;Student Motivation;Classroom Management;Child Development in Education;Educational Assessment;Learning Difficulties", "نظريات التعلم;دافعية الطالب;إدارة الصف;نمو الطفل في التعليم;التقييم التربوي;صعوبات التعلم"],
    ["Curriculum Development", "تطوير المناهج", "Curriculum Design;Learning Objectives;Curriculum Evaluation;Instructional Materials;Curriculum Implementation;Needs Analysis", "تصميم المنهج;أهداف التعلم;تقويم المنهج;المواد التعليمية;تنفيذ المنهج;تحليل الاحتياجات"],
    ["Teaching Methods", "طرق التدريس", "Lesson Planning;Active Learning;Questioning Techniques;Differentiated Instruction;Microteaching;Classroom Assessment", "تخطيط الدرس;التعلم النشط;تقنيات الأسئلة;التدريس المتمايز;التدريس المصغر;التقييم الصفي"],
    ["Special Education", "التربية الخاصة", "Learning Disabilities;Autism Spectrum;Hearing Impairment;Visual Impairment;Individualized Education Plans;Inclusive Practices", "صعوبات التعلم;طيف التوحد;الإعاقة السمعية;الإعاقة البصرية;خطط التعليم الفردية;ممارسات الدمج"],
  ]),
  fac("agriculture", "Agriculture & Environment", "الزراعة والبيئة", "🌱", [
    ["Agricultural Engineering", "الهندسة الزراعية", "Irrigation Engineering;Farm Machinery;Soil and Water Conservation;Agricultural Structures;Post-Harvest Technology;Precision Agriculture", "هندسة الري;الآلات الزراعية;حفظ التربة والمياه;المنشآت الزراعية;تقنية ما بعد الحصاد;الزراعة الدقيقة"],
    ["Agronomy", "علم المحاصيل", "Crop Production;Soil Fertility;Plant Breeding;Weed Management;Crop Physiology;Seed Technology", "إنتاج المحاصيل;خصوبة التربة;تربية النبات;مكافحة الحشائش;فسيولوجيا المحاصيل;تقنية البذور"],
    ["Animal Production", "الإنتاج الحيواني", "Animal Nutrition;Animal Breeding;Poultry Production;Dairy Production;Animal Health;Feed Management", "تغذية الحيوان;تربية الحيوان;إنتاج الدواجن;إنتاج الألبان;صحة الحيوان;إدارة الأعلاف"],
    ["Plant Sciences", "علوم النبات", "Plant Physiology;Plant Pathology;Horticulture;Plant Genetics;Plant Protection;Botany", "فسيولوجيا النبات;أمراض النبات;البستنة;وراثة النبات;وقاية النبات;علم النبات"],
    ["Food Science", "علوم الأغذية", "Food Chemistry;Food Microbiology;Food Processing;Food Safety;Food Quality Control;Food Packaging", "كيمياء الأغذية;أحياء الأغذية الدقيقة;تصنيع الأغذية;سلامة الغذاء;ضبط جودة الأغذية;تعبئة الأغذية"],
    ["Forestry", "الغابات", "Forest Ecology;Silviculture;Forest Management;Agroforestry;Forest Products;Wildlife Management", "بيئة الغابات;تربية الغابات;إدارة الغابات;الزراعة الحرجية;منتجات الغابات;إدارة الحياة البرية"],
  ]),
];

// مصطلحات أساسية موثقة لكل كلية: [word, ar, ipa, type, synonymsEn, antonyms]
const CORE_TERMS: Record<string, [string, string, string, string, string, string][]> = {
  engineering: [
    ["calibration", "المعايرة", "/ˌkælɪˈbreɪʃn/", "noun", "adjustment (contextual, not identical)", "—"],
    ["maintenance", "الصيانة", "/ˈmeɪntənəns/", "noun", "servicing, upkeep", "neglect"],
    ["circuit", "الدائرة الكهربائية", "/ˈsɜːrkɪt/", "noun", "loop, network", "—"],
    ["sensor", "الحساس / المستشعر", "/ˈsensər/", "noun", "detector (contextual)", "—"],
    ["measurement", "القياس", "/ˈmeʒərmənt/", "noun", "reading, quantification", "estimation"],
    ["safety", "السلامة", "/ˈseɪfti/", "noun", "protection, security", "danger"],
    ["design", "التصميم", "/dɪˈzaɪn/", "noun/verb", "plan, blueprint", "—"],
    ["analysis", "التحليل", "/əˈnæləsɪs/", "noun", "examination, evaluation", "synthesis"],
    ["system", "النظام", "/ˈsɪstəm/", "noun", "network, arrangement", "chaos"],
    ["device", "الجهاز", "/dɪˈvaɪs/", "noun", "equipment, apparatus", "—"],
    ["efficiency", "الكفاءة", "/ɪˈfɪʃnsi/", "noun", "effectiveness, performance", "inefficiency"],
    ["specification", "المواصفة", "/ˌspesɪfɪˈkeɪʃn/", "noun", "standard, requirement", "—"],
  ],
  medicine: [
    ["diagnosis", "التشخيص", "/ˌdaɪəɡˈnəʊsɪs/", "noun", "identification, assessment", "—"],
    ["symptom", "العَرَض", "/ˈsɪmptəm/", "noun", "indication (contextual)", "—"],
    ["treatment", "العلاج", "/ˈtriːtmənt/", "noun", "therapy, care", "neglect"],
    ["patient", "المريض", "/ˈpeɪʃnt/", "noun", "case, client", "—"],
    ["clinical", "سريري / إكلينيكي", "/ˈklɪnɪkl/", "adjective", "medical, practical", "theoretical"],
    ["therapy", "المعالجة", "/ˈθerəpi/", "noun", "treatment, rehabilitation", "—"],
    ["infection", "العدوى / الالتهاب المعدي", "/ɪnˈfekʃn/", "noun", "contamination", "—"],
    ["prevention", "الوقاية", "/prɪˈvenʃn/", "noun", "protection, prophylaxis", "—"],
    ["examination", "الفحص", "/ɪɡˌzæmɪˈneɪʃn/", "noun", "assessment, check-up", "—"],
    ["recovery", "التعافي", "/rɪˈkʌvəri/", "noun", "healing, improvement", "deterioration"],
  ],
  law: [
    ["contract", "العقد", "/ˈkɒntrækt/", "noun", "agreement, covenant", "—"],
    ["court", "المحكمة", "/kɔːrt/", "noun", "tribunal, judiciary", "—"],
    ["evidence", "الدليل / الأدلة", "/ˈevɪdəns/", "noun", "proof, testimony", "—"],
    ["liability", "المسؤولية القانونية", "/ˌlaɪəˈbɪləti/", "noun", "responsibility, obligation", "immunity"],
    ["jurisdiction", "الاختصاص القضائي", "/ˌdʒʊərɪsˈdɪkʃn/", "noun", "authority, competence", "—"],
    ["legislation", "التشريع", "/ˌledʒɪsˈleɪʃn/", "noun", "statute, law-making", "—"],
    ["plaintiff", "المدّعي", "/ˈpleɪntɪf/", "noun", "claimant, complainant", "defendant"],
    ["defendant", "المدّعى عليه", "/dɪˈfendənt/", "noun", "accused, respondent", "plaintiff"],
    ["rights", "الحقوق", "/raɪts/", "noun", "entitlements, freedoms", "duties"],
    ["obligation", "الالتزام", "/ˌɒblɪˈɡeɪʃn/", "noun", "duty, commitment", "right"],
  ],
  business: [
    ["revenue", "الإيرادات", "/ˈrevənjuː/", "noun", "income, earnings", "expense"],
    ["budget", "الموازنة", "/ˈbʌdʒɪt/", "noun", "financial plan, allocation", "—"],
    ["profit", "الربح", "/ˈprɒfɪt/", "noun", "gain, surplus", "loss"],
    ["market", "السوق", "/ˈmɑːrkɪt/", "noun", "trade, marketplace", "—"],
    ["investment", "الاستثمار", "/ɪnˈvestmənt/", "noun", "capital allocation", "divestment"],
    ["strategy", "الاستراتيجية", "/ˈstrætədʒi/", "noun", "plan, approach", "—"],
    ["customer", "العميل / الزبون", "/ˈkʌstəmər/", "noun", "client, buyer", "seller"],
    ["management", "الإدارة", "/ˈmænɪdʒmənt/", "noun", "administration, leadership", "—"],
    ["risk", "المخاطرة / الخطر", "/rɪsk/", "noun", "hazard, uncertainty", "safety"],
    ["growth", "النمو", "/ɡrəʊθ/", "noun", "expansion, development", "decline"],
  ],
  sciences: [
    ["experiment", "التجربة", "/ɪkˈsperɪmənt/", "noun", "test, trial", "theory"],
    ["hypothesis", "الفرضية", "/haɪˈpɒθəsɪs/", "noun", "assumption, proposition", "fact"],
    ["data", "البيانات", "/ˈdeɪtə/", "noun", "information, evidence", "—"],
    ["theory", "النظرية", "/ˈθɪəri/", "noun", "model, framework", "practice"],
    ["observation", "الملاحظة", "/ˌɒbzəˈveɪʃn/", "noun", "monitoring, watching", "—"],
    ["variable", "المتغير", "/ˈveəriəbl/", "noun", "factor, parameter", "constant"],
    ["evidence", "الدليل", "/ˈevɪdəns/", "noun", "proof, data", "—"],
    ["method", "المنهج / الطريقة", "/ˈmeθəd/", "noun", "procedure, technique", "—"],
  ],
  humanities: [
    ["society", "المجتمع", "/səˈsaɪəti/", "noun", "community, population", "individual"],
    ["culture", "الثقافة", "/ˈkʌltʃər/", "noun", "civilization, customs", "—"],
    ["behaviour", "السلوك", "/bɪˈheɪvjər/", "noun", "conduct, actions", "—"],
    ["identity", "الهوية", "/aɪˈdentəti/", "noun", "self, character", "—"],
    ["development", "التنمية / النمو", "/dɪˈveləpmənt/", "noun", "growth, progress", "decline"],
    ["research", "البحث", "/rɪˈsɜːrtʃ/", "noun", "study, investigation", "—"],
    ["policy", "السياسة (العامة)", "/ˈpɒləsi/", "noun", "strategy, programme", "—"],
    ["community", "المجتمع المحلي", "/kəˈmjuːnəti/", "noun", "society, group", "—"],
  ],
  languages: [
    ["vocabulary", "المفردات", "/vəˈkæbjələri/", "noun", "lexis, word stock", "—"],
    ["grammar", "القواعد", "/ˈɡræmər/", "noun", "syntax, structure", "—"],
    ["translation", "الترجمة", "/trænzˈleɪʃn/", "noun", "rendering, interpretation", "—"],
    ["context", "السياق", "/ˈkɒntekst/", "noun", "setting, background", "—"],
    ["meaning", "المعنى", "/ˈmiːnɪŋ/", "noun", "sense, significance", "—"],
    ["discourse", "الخطاب", "/ˈdɪskɔːrs/", "noun", "text, communication", "—"],
    ["audience", "الجمهور", "/ˈɔːdiəns/", "noun", "readers, viewers", "—"],
    ["interpretation", "التفسير / الترجمة الفورية", "/ɪnˌtɜːrprɪˈteɪʃn/", "noun", "explanation, rendering", "—"],
  ],
  education: [
    ["curriculum", "المنهج", "/kəˈrɪkjələm/", "noun", "syllabus, programme", "—"],
    ["assessment", "التقييم", "/əˈsesmənt/", "noun", "evaluation, testing", "—"],
    ["objective", "الهدف التعليمي", "/əbˈdʒektɪv/", "noun", "aim, goal", "—"],
    ["feedback", "التغذية الراجعة", "/ˈfiːdbæk/", "noun", "response, comments", "—"],
    ["learning", "التعلم", "/ˈlɜːrnɪŋ/", "noun", "study, acquisition", "teaching"],
    ["instruction", "التدريس / التعليمات", "/ɪnˈstrʌkʃn/", "noun", "teaching, guidance", "—"],
    ["motivation", "الدافعية", "/ˌməʊtɪˈveɪʃn/", "noun", "drive, incentive", "apathy"],
    ["achievement", "التحصيل / الإنجاز", "/əˈtʃiːvmənt/", "noun", "attainment, success", "failure"],
  ],
  agriculture: [
    ["crop", "المحصول", "/krɒp/", "noun", "harvest, yield", "—"],
    ["soil", "التربة", "/sɔɪl/", "noun", "earth, ground", "—"],
    ["irrigation", "الري", "/ˌɪrɪˈɡeɪʃn/", "noun", "watering, watering system", "drainage"],
    ["yield", "الإنتاجية / الغلة", "/jiːld/", "noun", "output, harvest", "loss"],
    ["fertilizer", "السماد", "/ˈfɜːrtəlaɪzər/", "noun", "nutrient, manure", "—"],
    ["livestock", "الثروة الحيوانية", "/ˈlaɪvstɒk/", "noun", "farm animals, cattle", "—"],
    ["harvest", "الحصاد", "/ˈhɑːrvɪst/", "noun/verb", "gathering, crop", "planting"],
    ["sustainability", "الاستدامة", "/səˌsteɪnəˈbɪləti/", "noun", "durability, continuity", "—"],
  ],
};

// مراحل الأكاديمية: تأسيس + جامعية + مهنية — موضوعات مؤلفة بمصطلحاتها
type TopicIn = [string, string, string, string]; // en, ar, focusEn, terms(word=ar;...)
const FOUNDATION: TopicIn[] = [
  ["English Alphabet", "الحروف الإنجليزية", "the 26 letters, their names, capital and small forms, and how letters combine into words", "letter=حرف;capital letter=حرف كبير;small letter=حرف صغير;vowel=حرف متحرك;consonant=حرف ساكن;alphabet=الأبجدية"],
  ["Pronunciation", "النطق", "how English sounds are produced and why spelling and pronunciation often differ", "sound=صوت;pronounce=ينطق;stress=النبر;accent=اللكنة;syllable=المقطع الصوتي;fluent=طليق"],
  ["Phonetics", "علم الأصوات", "the IPA symbols for vowels, consonants and diphthongs and how to read a dictionary transcription", "phoneme=الوحدة الصوتية;transcription=الكتابة الصوتية;vowel=صوت متحرك;diphthong=صوت مزدوج;symbol=رمز;dictionary=القاموس"],
  ["Vocabulary", "المفردات", "building word families, collocations and strategies for remembering new words in context", "word=كلمة;meaning=المعنى;synonym=مرادف;antonym=ضد;context=السياق;collocation=التلازم اللفظي"],
  ["Grammar", "القواعد", "how English sentences are built and how grammar carries meaning", "grammar=القواعد;rule=قاعدة;structure=التركيب;correct=صحيح;error=خطأ;form=الصيغة"],
  ["Parts of Speech", "أقسام الكلام", "nouns, verbs, adjectives, adverbs, pronouns, prepositions, conjunctions and interjections", "noun=اسم;verb=فعل;adjective=صفة;adverb=حال;pronoun=ضمير;preposition=حرف جر"],
  ["Sentence Structure", "تركيب الجملة", "subject, verb and object order, questions, negatives and complex sentences", "subject=الفاعل;object=المفعول به;sentence=جملة;question=سؤال;negative=النفي;clause=شبه الجملة"],
  ["Tenses", "الأزمنة", "present, past and future forms and when each tense is used in academic writing", "tense=الزمن;present=الحاضر;past=الماضي;future=المستقبل;continuous=المستمر;perfect=التام"],
  ["Reading", "القراءة", "skimming, scanning and reading for detail in textbooks and articles", "skim=يقرأ بسرعة للفكرة العامة;scan=يبحث عن معلومة محددة;paragraph=فقرة;main idea=الفكرة الرئيسية;detail=تفصيل;comprehension=الفهم"],
  ["Writing", "الكتابة", "paragraph structure, topic sentences, linking words and clear academic style", "paragraph=فقرة;topic sentence=الجملة الرئيسية;linking word=كلمة ربط;draft=مسودة;edit=يحرر;coherence=الترابط"],
  ["Listening", "الاستماع", "listening for gist and detail, predicting content and taking notes", "gist=الفكرة العامة;detail=تفصيل;predict=يتنبأ;note=ملاحظة;speaker=المتحدث;lecture=محاضرة"],
  ["Speaking", "المحادثة والتحدث", "fluency, accuracy, turn-taking and presenting ideas clearly", "fluency=الطلاقة;accuracy=الدقة;opinion=رأي;agree=يوافق;disagree=يخالف;present=يعرض"],
  ["Conversation", "المحادثة اليومية", "greetings, introductions, requests and polite everyday exchanges", "greeting=تحية;request=طلب;polite=مهذب;introduce=يعرّف بـ;thank=يشكر;apologize=يعتذر"],
  ["Spelling", "الإملاء", "common spelling patterns, silent letters and British versus American spelling", "spelling=الإملاء;silent letter=حرف صامت;pattern=نمط;double letter=حرف مكرر;mistake=خطأ;check=يراجع"],
  ["Punctuation", "علامات الترقيم", "full stops, commas, question marks, apostrophes and capitalisation rules", "full stop=النقطة;comma=الفاصلة;question mark=علامة الاستفهام;apostrophe=الفاصلة العليا;capital=حرف كبير;colon=النقطتان"],
];
const UNIVERSITY: TopicIn[] = [
  ["Academic Vocabulary", "المفردات الأكاديمية", "the high-frequency academic words used across university subjects", "analyse=يحلل;approach=منهج/مقاربة;concept=مفهوم;evidence=دليل;factor=عامل;significant=مهم/دال"],
  ["Academic Writing", "الكتابة الأكاديمية", "formal style, hedging, paragraphing and avoiding plagiarism", "formal=رسمي;hedging=التحوط في التعبير;plagiarism=الانتحال;argument=حجة;conclusion=خاتمة;reference=مرجع"],
  ["Academic Reading", "القراءة الأكاديمية", "reading journal articles, identifying claims and evaluating evidence", "article=مقال علمي;claim=ادعاء;evaluate=يقيّم;abstract=الملخص;methodology=المنهجية;finding=نتيجة"],
  ["Academic Listening", "الاستماع الأكاديمي", "following lectures, signposting language and note-taking strategies", "lecture=محاضرة;signpost=عبارة إرشادية;main point=النقطة الرئيسية;example=مثال;summary=ملخص;question=سؤال"],
  ["Academic Speaking", "التحدث الأكاديمي", "seminar discussion, presenting arguments and responding to questions", "seminar=حلقة نقاش;argue=يجادل بحجة;respond=يرد;clarify=يوضح;point of view=وجهة نظر;evidence=دليل"],
  ["University Lectures", "المحاضرات الجامعية", "lecture structure, key terms and how lecturers signal important points", "lecturer=المحاضر;topic=موضوع;definition=تعريف;emphasise=يؤكد;review=مراجعة;assignment=واجب/تكليف"],
  ["Understanding Textbooks", "فهم الكتب الجامعية", "using contents pages, headings, glossaries and chapter summaries", "chapter=فصل;heading=عنوان فرعي;glossary=مسرد المصطلحات;index=فهرس;diagram=رسم توضيحي;summary=ملخص"],
  ["Taking Notes", "تدوين الملاحظات", "abbreviations, symbols, Cornell notes and organising ideas", "abbreviation=اختصار;symbol=رمز;organise=ينظم;keyword=كلمة مفتاحية;review=يراجع;outline=مخطط"],
  ["Writing Assignments", "كتابة التكليفات", "understanding task words, planning, drafting and meeting word counts", "task=مهمة;plan=خطة;draft=مسودة;deadline=الموعد النهائي;criteria=معايير;criterion=معيار"],
  ["Writing Reports", "كتابة التقارير", "report structure: introduction, method, results, discussion and recommendations", "report=تقرير;method=الطريقة;result=نتيجة;discussion=مناقشة;recommendation=توصية;appendix=ملحق"],
  ["Writing Research Papers", "كتابة الأوراق البحثية", "research questions, literature review, methodology and academic argument", "research=بحث;literature review=مراجعة الأدبيات;hypothesis=فرضية;sample=عينة;data=بيانات;conclusion=خاتمة"],
  ["Presentations", "العروض التقديمية", "structuring a talk, slides, signposting and handling questions", "slide=شريحة;audience=الجمهور;introduce=يقدم;conclude=يختم;visual aid=وسيلة بصرية;question=سؤال"],
  ["Group Discussions", "المناقشات الجماعية", "agreeing, disagreeing politely, inviting opinions and summarising", "opinion=رأي;agree=يوافق;disagree=يخالف;summarise=يلخص;invite=يدعو;turn=دور في الكلام"],
  ["Academic Discussions", "المناقشات الأكاديمية", "critical thinking, evaluating sources and building academic arguments", "critical=نقدي;source=مصدر;evaluate=يقيّم;argument=حجة;counter-argument=حجة مضادة;evidence=دليل"],
  ["Scientific Research", "البحث العلمي", "the scientific method, variables, experiments and reporting findings", "variable=متغير;experiment=تجربة;observation=ملاحظة;hypothesis=فرضية;conclusion=استنتاج;peer review=تحكيم الأقران"],
  ["Referencing and Citations", "التوثيق والاستشهاد", "in-text citations, reference lists and common styles such as APA and Harvard", "citation=استشهاد;reference list=قائمة المراجع;author=المؤلف;year=السنة;publisher=الناشر;quote=اقتباس"],
  ["Understanding Exams", "فهم الامتحانات", "exam instruction words, time management and question types", "instruction=تعليمة;describe=يصف;explain=يشرح;compare=يقارن;discuss=يناقش;evaluate=يقيّم"],
  ["Answering Academic Questions", "الإجابة عن الأسئلة الأكاديمية", "planning answers, defining terms, giving examples and concluding", "define=يعرّف;example=مثال;reason=سبب;result=نتيجة;however=لكن/ومع ذلك;therefore=لذلك"],
  ["Scientific Communication", "التواصل العلمي", "explaining science to specialists and the public, posters and conferences", "conference=مؤتمر;poster=ملصق علمي;present=يعرض;specialist=متخصص;public=الجمهور;explain=يشرح"],
];
const PROFESSIONAL: TopicIn[] = [
  ["Writing a Professional CV", "كتابة السيرة الذاتية المهنية", "CV sections, action verbs and tailoring a CV to a job", "experience=الخبرة;qualification=المؤهل;skill=مهارة;achievement=إنجاز;reference=مرجع/مزكٍّ;profile=الملف المهني"],
  ["Job Applications", "طلبات التوظيف", "application forms, personal statements and matching skills to a job description", "application=طلب;vacancy=وظيفة شاغرة;candidate=مرشح;requirement=متطلب;deadline=الموعد النهائي;submit=يقدّم"],
  ["Cover Letters", "خطابات التقديم", "cover letter structure and professional tone", "dear=عزيزي (في الخطاب);position=الوظيفة;enclosed=مرفق;sincerely=مع خالص التحية;opportunity=فرصة;contribute=يساهم"],
  ["Job Interviews", "مقابلات العمل", "common interview questions, STAR answers and professional self-presentation", "interview=مقابلة;strength=نقطة قوة;weakness=نقطة ضعف;teamwork=العمل الجماعي;challenge=تحدٍّ;goal=هدف"],
  ["Professional Emails", "البريد المهني", "subject lines, formal greetings, clear requests and polite closings", "subject=الموضوع;attach=يرفق;regards=مع التحية;request=طلب;confirm=يؤكد;reply=يرد"],
  ["Workplace Communication", "التواصل في مكان العمل", "giving updates, asking for clarification and professional courtesy", "update=تحديث;clarify=يوضح;colleague=زميل;supervisor=المشرف;deadline=الموعد النهائي;priority=أولوية"],
  ["Meetings", "الاجتماعات", "agendas, chairing, minutes and action points", "agenda=جدول الأعمال;minutes=محضر الاجتماع;action point=نقطة تنفيذ;chair=رئيس الاجتماع;decision=قرار;follow up=يتابع"],
  ["Professional Presentations", "العروض المهنية", "presenting results to managers and clients with clear visuals", "result=نتيجة;chart=رسم بياني;recommend=يوصي;summary=ملخص;audience=الجمهور;question=سؤال"],
  ["Technical Reports", "التقارير الفنية", "technical report structure, findings, faults and recommendations", "fault=عطل;inspection=فحص;finding=نتيجة الفحص;recommendation=توصية;procedure=إجراء;equipment=معدات"],
  ["Professional Documentation", "التوثيق المهني", "records, manuals, logs and accurate professional documentation", "record=سجل;manual=دليل;log=سجل يومي;document=وثيقة;version=إصدار;archive=أرشيف"],
  ["Teamwork", "العمل الجماعي", "roles in a team, cooperation and resolving disagreement professionally", "team=فريق;cooperate=يتعاون;role=دور;support=يدعم;conflict=خلاف;resolve=يحل"],
  ["Leadership", "القيادة", "leading meetings, delegating tasks and motivating colleagues", "leader=قائد;delegate=يفوّض;motivate=يحفّز;responsibility=مسؤولية;vision=رؤية;decision=قرار"],
  ["Problem Solving", "حل المشكلات", "defining problems, analysing causes and proposing solutions", "problem=مشكلة;cause=سبب;solution=حل;analyse=يحلل;option=خيار;implement=ينفّذ"],
  ["Workplace Vocabulary", "مفردات مكان العمل", "common workplace words for offices, hospitals, sites and companies", "department=قسم;schedule=جدول;shift=وردية;policy=سياسة;safety=السلامة;training=تدريب"],
  ["Professional Ethics", "الأخلاقيات المهنية", "honesty, confidentiality, conflicts of interest and professional codes", "ethics=الأخلاقيات;confidentiality=السرية;honesty=الأمانة;conflict of interest=تضارب المصالح;code=مدونة/ميثاق;integrity=النزاهة"],
  ["Communication with Clients", "التواصل مع العملاء", "welcoming clients, explaining services and handling complaints", "client=عميل;service=خدمة;complaint=شكوى;apologise=يعتذر;solution=حل;satisfaction=الرضا"],
  ["Communication with Colleagues", "التواصل مع الزملاء", "polite requests, feedback and professional disagreement", "feedback=ملاحظات;request=طلب;appreciate=يقدّر;suggest=يقترح;agree=يوافق;support=يدعم"],
];


// بطاقات مصطلحات مراجعة يدويًا بجودة كاملة — نواة BAASHMOHANDIS
// SCIENTIFIC TERMINOLOGY ENGINE. تُستكمل تدريجيًا من الإدارة؛ ما ليس
// هنا يبقى بتعريفه العام معلنًا في لوحة الجاهزية كمحتوى جزئي.
interface RichTerm {
  definitionEn: string; definitionAr: string; explanationAr: string;
  synonymsEn: string; synonymsAr: string; antonyms: string;
  exampleEn: string; exampleAr: string; related: string;
  abbreviation: string; wordFamily: string; confusables: string;
  commonMistakes: string;
}
const RICH_TERMS: Record<string, RichTerm> = {
  calibration: {
    definitionEn: "The process of comparing a measuring instrument against a known reference standard to determine, and if needed correct, its accuracy.",
    definitionAr: "عملية مقارنة جهاز القياس بمرجع قياسي معروف لتحديد دقته وتصحيحها عند الحاجة.",
    explanationAr: "المعايرة ليست مجرد «ضبط»؛ هي مقارنة موثقة بمرجع معروف ثم قرار: الجهاز ضمن الحدود المقبولة أم يحتاج تصحيحًا أو إخراجًا من الخدمة.",
    synonymsEn: "adjustment (only when a correction is actually made; not an exact synonym)",
    synonymsAr: "الضبط المعايري (عند إجراء تصحيح فعلي فقط)",
    antonyms: "— (لا ضد حقيقي لهذا المصطلح)",
    exampleEn: "The ECG monitor failed calibration, so it was removed from service until it was adjusted and rechecked.",
    exampleAr: "فشل جهاز مراقبة تخطيط القلب في المعايرة، فأُخرج من الخدمة حتى ضُبط وأُعيد فحصه.",
    related: "Accuracy, Precision, Measurement, Reference Standard, Tolerance, Verification",
    abbreviation: "—", wordFamily: "calibrate (v.), calibrated (adj.), calibrator (n.)",
    confusables: "Calibration ≠ Verification: المعايرة مقارنة بمرجع وقد تشمل تصحيحًا؛ التحقق إثبات أن الجهاز يحقق متطلبات محددة. وCalibration ≠ Adjustment: الضبط جزء محتمل منها لا مرادف كامل.",
    commonMistakes: "قول «عايرت الجهاز» بمعنى شغّلته أو نظفته؛ المعايرة تتطلب مرجعًا معروفًا وتوثيقًا للنتيجة.",
  },
  accuracy: {
    definitionEn: "How close a measured value is to the true or accepted reference value.",
    definitionAr: "مدى قرب القيمة المقاسة من القيمة الحقيقية أو المرجعية المقبولة.",
    explanationAr: "الدقة (Accuracy) عن الصواب: هل القراءة قريبة من الحقيقة؟ جهاز قد يعطي قراءات متسقة لكنها كلها بعيدة عن الحقيقة، فهو مضبوط التكرار غير دقيق.",
    synonymsEn: "correctness, trueness (in metrology, trueness is the precise term)",
    synonymsAr: "الصواب، الصحة القياسية",
    antonyms: "inaccuracy, error",
    exampleEn: "The thermometer's accuracy was checked against a reference thermometer.",
    exampleAr: "فُحصت دقة مقياس الحرارة بمقارنته بمقياس حرارة مرجعي.",
    related: "Precision, Calibration, Measurement Error, Reference Standard",
    abbreviation: "—", wordFamily: "accurate (adj.), accurately (adv.), inaccuracy (n.)",
    confusables: "Accuracy ≠ Precision: الدقة قرب من الحقيقة، والإحكام (Precision) اتساق القراءات المتكررة. قراءات متقاربة حول قيمة خاطئة = Precision عالية وAccuracy منخفضة.",
    commonMistakes: "ترجمة Accuracy وPrecision كلتيهما «الدقة» دون تمييز؛ في العربية العلمية: Accuracy = الدقة/الصواب، Precision = الإحكام/الضبط التكراري.",
  },
  precision: {
    definitionEn: "How close repeated measurements of the same quantity are to each other, regardless of the true value.",
    definitionAr: "مدى تقارب القياسات المتكررة للكمية نفسها بعضها من بعض، بصرف النظر عن القيمة الحقيقية.",
    explanationAr: "الإحكام عن الاتساق: إذا أعطى الميزان 70.1 ثم 70.2 ثم 70.1 كغ فهو محكم التكرار، لكنه قد يكون مخطئًا إن كان الوزن الحقيقي 68 كغ.",
    synonymsEn: "repeatability, reproducibility (related but distinct: same conditions vs changed conditions)",
    synonymsAr: "قابلية التكرار، الاتساق القياسي",
    antonyms: "imprecision, variability",
    exampleEn: "The analyser showed high precision: five CBC results differed by less than one percent.",
    exampleAr: "أظهر المحلّل إحكامًا عاليًا: اختلفت خمس نتائج لصورة الدم الكاملة بأقل من واحد بالمئة.",
    related: "Accuracy, Repeatability, Reproducibility, Standard Deviation",
    abbreviation: "—", wordFamily: "precise (adj.), precisely (adv.), imprecise (adj.)",
    confusables: "Precision ≠ Accuracy (انظر بطاقة Accuracy). وRepeatability تكرار بنفس الظروف، وReproducibility تكرار بظروف مختلفة (مشغّل أو مختبر آخر).",
    commonMistakes: "وصف جهاز بأنه «دقيق» لمجرد ثبات قراءاته؛ الثبات إحكام، والدقة تحتاج مرجعًا.",
  },
  measurement: {
    definitionEn: "The process of obtaining the value of a quantity by comparison with a standard unit.",
    definitionAr: "عملية الحصول على قيمة كمية بمقارنتها بوحدة قياسية معروفة.",
    explanationAr: "كل قياس له قيمة ووحدة وعدم يقين: «37.0 °C» قياس، أما «37» وحدها فلا معنى قياسي لها.",
    synonymsEn: "reading (the observed value), quantification",
    synonymsAr: "القياس، القراءة (للقيمة المشاهدة)",
    antonyms: "estimation (تقدير لا قياس)",
    exampleEn: "Accurate blood-pressure measurement requires the correct cuff size.",
    exampleAr: "قياس ضغط الدم بدقة يتطلب مقاس كفة صحيحًا.",
    related: "Unit, Calibration, Accuracy, Precision, Uncertainty",
    abbreviation: "—", wordFamily: "measure (v.), measurable (adj.), measurand (n. الكمية المقاسة)",
    confusables: "Measurement ≠ Estimation: القياس مقارنة بأداة ووحدة، والتقدير تقريب بلا أداة. وReading هي القيمة التي تظهرها الأداة، وقد تختلف عن القيمة الحقيقية.",
    commonMistakes: "ذكر الرقم دون وحدة في التقارير الطبية والهندسية.",
  },
  sensor: {
    definitionEn: "A device that detects a physical or chemical quantity and converts it into a signal, usually electrical.",
    definitionAr: "جهاز يستشعر كمية فيزيائية أو كيميائية ويحوّلها إلى إشارة، غالبًا كهربائية.",
    explanationAr: "الحساس عين الجهاز: حساس حرارة، حساس ضغط، حساس أكسجين. جودته تحدد جودة كل ما بعده من معالجة وعرض.",
    synonymsEn: "detector (contextual; a detector often only signals presence)",
    synonymsAr: "المستشعر، الكاشف (بحسب السياق)",
    antonyms: "actuator (المشغّل: ينفذ فعلًا بدل الاستشعار)",
    exampleEn: "The SpO2 sensor clips onto the finger and estimates oxygen saturation from light absorption.",
    exampleAr: "يُثبَّت حساس تشبع الأكسجين على الإصبع ويقدّر التشبع من امتصاص الضوء.",
    related: "Transducer, Actuator, Signal, Calibration, Sensitivity",
    abbreviation: "—", wordFamily: "sense (v.), sensing (n.), sensory (adj.)",
    confusables: "Sensor ≠ Transducer تمامًا: المحوّل (Transducer) يحوّل صورة طاقة إلى أخرى، والحساس نوع منه يركز على الاستشعار والقياس؛ كل حساس محوّل وليس كل محوّل حساسًا (السماعة محوّل لا حساس).",
    commonMistakes: "ترجمة sensor دائمًا «حساس» حتى في سياق الكشف الأمني حيث «كاشف» أدق.",
  },
  transducer: {
    definitionEn: "A device that converts energy from one form to another, for example sound to electrical signal in an ultrasound probe.",
    definitionAr: "جهاز يحوّل الطاقة من صورة إلى أخرى، مثل تحويل الصوت إلى إشارة كهربائية في مجس الموجات فوق الصوتية.",
    explanationAr: "في الموجات فوق الصوتية يعمل المحوّل مرسلًا ومستقبلًا: يرسل نبضة صوتية ثم يستقبل صداها ويحوّله إشارة تُبنى منها الصورة.",
    synonymsEn: "converter (general; transducer is the technical term)",
    synonymsAr: "المحوّل (الطاقي/الإشاري)",
    antonyms: "— (لا ضد حقيقي)",
    exampleEn: "A damaged ultrasound transducer produces dark bands in the image.",
    exampleAr: "المحوّل التالف في جهاز الموجات فوق الصوتية ينتج أشرطة داكنة في الصورة.",
    related: "Sensor, Probe, Piezoelectric Effect, Signal",
    abbreviation: "—", wordFamily: "transduce (v.), transduction (n.)",
    confusables: "Transducer ≠ Transformer: المحوّل الكهربائي (Transformer) يغيّر جهد التيار المتردد، أما Transducer فيحوّل بين صور طاقة مختلفة.",
    commonMistakes: "الخلط بين transducer وtransformer لتشابه اللفظ.",
  },
  maintenance: {
    definitionEn: "All actions taken to keep equipment in, or restore it to, a state where it performs its required function safely.",
    definitionAr: "كل الإجراءات للحفاظ على الجهاز في حالة أداء وظيفته المطلوبة بأمان أو إعادته إليها.",
    explanationAr: "الصيانة وقائية مجدولة (Preventive) قبل العطل، وتصحيحية (Corrective) بعد العطل. في المستشفى الصيانة الوقائية سلامة مريض قبل أن تكون تكلفة.",
    synonymsEn: "servicing, upkeep (general); preventive maintenance is the scheduled type",
    synonymsAr: "الصيانة، الخدمة الفنية الدورية",
    antonyms: "neglect",
    exampleEn: "Preventive maintenance of the ventilator is scheduled every six months.",
    exampleAr: "الصيانة الوقائية لجهاز التنفس الصناعي مجدولة كل ستة أشهر.",
    related: "Preventive Maintenance, Corrective Maintenance, Calibration, Downtime, Spare Parts",
    abbreviation: "PM (Preventive Maintenance)", wordFamily: "maintain (v.), maintainable (adj.)",
    confusables: "Maintenance ≠ Repair: الصيانة منظومة وقاية وفحص ومعايرة، والإصلاح (Repair) معالجة عطل وقع فعلًا.",
    commonMistakes: "اعتبار الصيانة «تصليح عند التعطل» فقط وإهمال الجدولة الوقائية والتوثيق.",
  },
  diagnosis: {
    definitionEn: "The identification of a disease or condition from its signs, symptoms and test results.",
    definitionAr: "تحديد المرض أو الحالة من علاماتها وأعراضها ونتائج فحوصها.",
    explanationAr: "التشخيص حكم سريري مبني على أدلة، لا مجرد اسم مرض؛ وقد يكون مبدئيًا (Provisional) حتى تكتمل الفحوص.",
    synonymsEn: "identification (of a condition), clinical assessment (broader)",
    synonymsAr: "التشخيص، التحديد السريري",
    antonyms: "— (لا ضد حقيقي)",
    exampleEn: "The diagnosis of pneumonia was confirmed by a chest X-ray.",
    exampleAr: "تأكد تشخيص الالتهاب الرئوي بأشعة صدر سينية.",
    related: "Symptom, Sign, Prognosis, Differential Diagnosis, Investigation",
    abbreviation: "Dx (في الملاحظات السريرية)", wordFamily: "diagnose (v.), diagnostic (adj.), diagnostics (n.)",
    confusables: "Diagnosis ≠ Prognosis: التشخيص ما المرض الآن، والإنذار/المآل (Prognosis) ما المتوقع لاحقًا. وSymptom ما يشعر به المريض، وSign ما يلاحظه الفاحص أو يقيسه.",
    commonMistakes: "ترجمة diagnosis «تحليل»؛ التحليل فحص مخبري، والتشخيص الحكم المبني عليه وعلى غيره.",
  },
  symptom: {
    definitionEn: "A subjective experience reported by the patient, such as pain, nausea or dizziness.",
    definitionAr: "تجربة ذاتية يبلّغ عنها المريض، مثل الألم أو الغثيان أو الدوخة.",
    explanationAr: "العَرَض ما يقوله المريض ولا يُقاس مباشرة؛ أما العلامة (Sign) فما يراه الطبيب أو يقيسه كالحرارة والطفح.",
    synonymsEn: "complaint (in clinical notes: presenting complaint)",
    synonymsAr: "العَرَض، الشكوى",
    antonyms: "— (لا ضد حقيقي)",
    exampleEn: "Fever is a sign, but feeling cold is a symptom.",
    exampleAr: "الحمى علامة تُقاس، أما الشعور بالبرد فعَرَض يبلّغ عنه المريض.",
    related: "Sign, Diagnosis, History Taking, Presenting Complaint",
    abbreviation: "Sx (في الملاحظات السريرية)", wordFamily: "symptomatic (adj.), asymptomatic (adj. بلا أعراض)",
    confusables: "Symptom ≠ Sign: العَرَض ذاتي مبلغ عنه، والعلامة موضوعية ملاحظة أو مقاسة. الخلط بينهما خطأ شائع في الترجمة الطبية.",
    commonMistakes: "ترجمة symptoms «علامات»؛ الأدق «أعراض».",
  },
  safety: {
    definitionEn: "Freedom from unacceptable risk of harm to patients, staff and the environment.",
    definitionAr: "الخلو من خطر غير مقبول يهدد المرضى والعاملين والبيئة.",
    explanationAr: "السلامة ليست غياب الحوادث صدفة؛ هي نظام: معايير وفحص وتدريب وتوثيق وإبلاغ عن الحوادث الوشيكة.",
    synonymsEn: "protection (general); patient safety is the healthcare term",
    synonymsAr: "السلامة، الأمان (في سياق الحماية)",
    antonyms: "danger, hazard (الخطر مصدر الضرر المحتمل)",
    exampleEn: "Electrical safety testing is mandatory after every repair of a medical device.",
    exampleAr: "اختبار السلامة الكهربائية إلزامي بعد كل إصلاح لجهاز طبي.",
    related: "Hazard, Risk, Patient Safety, Standards, Incident Reporting",
    abbreviation: "—", wordFamily: "safe (adj.), safely (adv.), safeguard (n./v.)",
    confusables: "Safety ≠ Security: السلامة منع الضرر العرضي، والأمن (Security) منع الضرر المتعمد كالسرقة والاختراق. وHazard مصدر الخطر، وRisk احتمال الضرر وشدته.",
    commonMistakes: "ترجمة safety وsecurity كلتيهما «الأمان» دون تمييز السياق.",
  },
};
export let TASAHIL_RICH_TERMS = Object.keys(RICH_TERMS).length;

function termCard(word: string, ar: string, ctxEn: string, ctxAr: string,
  extra?: { ipa?: string; type?: string; syn?: string; ant?: string; related?: string }): TasahilTerm {
  const w = word;
  const cap = w.charAt(0).toUpperCase() + w.slice(1);
  const rich = RICH_TERMS[w.toLowerCase()];
  if (rich) {
    return {
      word: cap, ar, ipa: extra?.ipa ?? "", type: extra?.type ?? "noun",
      definitionEn: rich.definitionEn, explanationAr: rich.explanationAr,
      synonymsEn: rich.synonymsEn, synonymsAr: rich.synonymsAr, antonyms: rich.antonyms,
      exampleEn: rich.exampleEn, exampleAr: rich.exampleAr,
      related: rich.related,
      academicUse: `Use "${w}" precisely in textbooks, lectures and research about ${ctxEn}; note its confusables before using it in writing.`,
      professionalUse: `Use "${w}" in reports, maintenance records and professional communication related to ${ctxEn}.`,
      definitionAr: rich.definitionAr, abbreviation: rich.abbreviation,
      wordFamily: rich.wordFamily, confusables: rich.confusables,
      commonMistakes: rich.commonMistakes,
    };
  }
  return {
    word: cap, ar, ipa: extra?.ipa ?? "", type: extra?.type ?? (w.includes(" ") ? "noun phrase" : "noun"),
    definitionEn: extra?.ipa !== undefined || extra?.syn
      ? `A key term in ${ctxEn}: ${w} (${ar}). Study it in context, not as a literal translation.`
      : `${cap} is a key concept in ${ctxEn}. In this lesson it is studied through its definition, examples and academic use.`,
    explanationAr: `«${ar}» مصطلح أساسي في ${ctxAr}. افهمه من سياقه العلمي ومثاله، لا من ترجمة حرفية منفصلة.`,
    synonymsEn: extra?.syn ?? "—", synonymsAr: "—", antonyms: extra?.ant ?? "—",
    exampleEn: `In ${ctxEn}, ${w} plays an important role in both study and practice.`,
    exampleAr: `في ${ctxAr}، يلعب «${ar}» دورًا مهمًا في الدراسة والممارسة معًا.`,
    related: extra?.related ?? "—",
    academicUse: `Use "${w}" when reading textbooks, lectures and research papers about ${ctxEn}.`,
    professionalUse: `Use "${w}" in reports, meetings and professional communication related to ${ctxEn}.`,
    definitionAr: "", abbreviation: "", wordFamily: "", confusables: "", commonMistakes: "",
  };
}

function exercisesFor(terms: TasahilTerm[], titleEn: string, titleAr: string) {
  const fallback = termCard(titleEn, titleAr, titleEn, titleAr);
  const t = terms[0] ?? fallback; const t2 = terms[1] ?? t; const t3 = terms[2] ?? t;
  const opts = (correct: string, others: string[]) => {
    const all = [correct, ...others.filter((o) => o !== correct)].slice(0, 4);
    const rot = titleEn.length % all.length;
    const rotated = [...all.slice(rot), ...all.slice(0, rot)];
    return { options: rotated, answer: rotated.indexOf(correct) };
  };
  const mcq = opts(t.ar, terms.slice(1).map((x) => x.ar).concat(["لا شيء مما سبق"]));
  const fill = opts(t2.word, terms.filter((x) => x.word !== t2.word).map((x) => x.word).concat(["Something"]));
  const tr = opts(t3.exampleAr, terms.filter((x) => x.exampleAr !== t3.exampleAr).map((x) => x.exampleAr).concat(["ترجمة غير صحيحة"]));
  return [
    { type: "mcq", q: `ما المعنى الصحيح لمصطلح «${t.word}» في سياق هذا الدرس؟`, ...mcq, explain: `«${t.word}» تعني: ${t.ar}. ${t.explanationAr}` },
    { type: "true_false", q: `صح أم خطأ: مصطلح «${t.word}» يُستخدم في ${titleAr} دراسةً وممارسةً.`, options: ["صح", "خطأ"], answer: 0, explain: `صح: ${t.academicUse}` },
    { type: "fill_blank", q: `أكمل الفراغ: In this field, ______ plays an important role in both study and practice. (المصطلح الثاني في الدرس)`, ...fill, explain: `الإجابة: ${t2.word} — ${t2.ar}.` },
    { type: "translation", q: `اختر الترجمة العربية الصحيحة: "${t3.exampleEn}"`, ...tr, explain: t3.exampleAr },
  ];
}

function topicLesson(stage: string, topic: TopicIn, idx: number): TasahilLesson {
  const [en, ar, focus, termsStr] = topic;
  const terms = termsStr.split(";").map((p) => {
    const [w = "", a = ""] = p.split("=");
    return termCard(w.trim(), a.trim(), en, ar, { related: termsStr.split(";").map((x) => (x.split("=")[0] ?? "").trim()).filter((x) => x && x !== w.trim()).slice(0, 4).join(", ") });
  });
  const stageAr = stage === "foundation" ? "التأسيس العام" : stage === "university" ? "الإنجليزية الجامعية" : "الإنجليزية المهنية";
  return {
    id: `${stage}-${idx + 1}`, stage, facultyId: "", specId: "",
    unit: stage === "foundation" ? "General English Foundation" : stage === "university" ? "University English" : "Professional English",
    unitAr: stageAr, titleEn: en, titleAr: ar, minutes: 25,
    objectives: [`Understand ${focus}.`, `Use the key terms of ${en} correctly in sentences.`, `Apply ${en} in university study and daily academic life.`],
    introEn: `This lesson introduces ${en}: ${focus}. English is the main language of the lesson, with Arabic facilitation after each part.`,
    explanationEn: `${en} focuses on ${focus}. Work through the key terms first, listen to each term, read the academic sentences aloud, then complete the exercises and the short quiz. Progress from easy examples to full academic use.`,
    facilitationAr: `هذا الدرس من مرحلة «${stageAr}» ويركز على: ${ar}. ابدأ بالمصطلحات الأساسية واضغط أي مصطلح لعرض بطاقته الكاملة، ثم اقرأ الجمل الأكاديمية بصوت عالٍ، وبعدها حل التدريبات والاختبار القصير.`,
    sentences: terms.slice(0, 3).map((t) => ({ en: t.exampleEn, ar: t.exampleAr })),
    terms, exercises: exercisesFor(terms, en, ar),
    writingPrompt: `Write 5–8 sentences about ${en} in your university life. Use at least three key terms from this lesson.`,
    speakingPrompt: `Speak for one minute about ${en}: what it is, why it matters, and one example from your studies.`,
    summaryAr: `ملخص: تعلمت في درس «${ar}» أهم المصطلحات والجمل الأكاديمية، وتدربت عليها بأسئلة اختيار من متعدد وصح/خطأ وإكمال فراغ وترجمة وكتابة ومحادثة.`,
  };
}

export const TASAHIL_STAGES = [
  { id: "foundation", en: "General English Foundation", ar: "التأسيس العام للغة الإنجليزية", lessons: FOUNDATION.map((t, i) => topicLesson("foundation", t, i)) },
  { id: "university", en: "University English", ar: "الإنجليزية الجامعية", lessons: UNIVERSITY.map((t, i) => topicLesson("university", t, i)) },
  { id: "professional", en: "Professional English", ar: "الإنجليزية المهنية والحياة العملية", lessons: PROFESSIONAL.map((t, i) => topicLesson("professional", t, i)) },
];

const LAW_NOTE = " Note: legal systems differ between countries; no country's law is presented here as universal law. When a specific country's law is studied, its country, source text and last-update date must be stated.";
const LAW_NOTE_AR = " تنبيه: الأنظمة القانونية تختلف بين الدول، ولا يُقدَّم قانون دولة على أنه قانون عالمي؛ وعند دراسة قانون دولة محددة يُذكر اسم الدولة ومصدر النص وتاريخ آخر تحديث.";

function specLessons(faculty: TasahilFaculty, s: TasahilSpec): TasahilLesson[] {
  const core = (CORE_TERMS[faculty.id] ?? []).map(([w, a, ipa, type, syn, ant]) =>
    termCard(w, a, s.en, s.ar, { ipa, type, syn, ant, related: s.subs.slice(0, 3).map((x) => x.en).join(", ") }));
  const subTerms = s.subs.map((sub) => termCard(sub.en, sub.ar, s.en, s.ar,
    { related: s.subs.filter((x) => x.en !== sub.en).slice(0, 4).map((x) => x.en).join(", ") }));
  const lawEn = faculty.id === "law" ? LAW_NOTE : "";
  const lawAr = faculty.id === "law" ? LAW_NOTE_AR : "";
  const mk = (n: number, unit: string, unitAr: string, titleEn: string, titleAr: string,
    focusEn: string, focusAr: string, terms: TasahilTerm[]): TasahilLesson => ({
    id: `spec-${s.id}-${n}`, stage: "specialized", facultyId: faculty.id, specId: s.id,
    unit, unitAr, titleEn, titleAr, minutes: 30,
    objectives: [
      `Understand ${focusEn} in ${s.en}.`,
      `Use the key terminology of ${titleEn} accurately in academic sentences.`,
      `Read, write and speak about ${titleEn} with Arabic support when needed.`,
    ],
    introEn: `Welcome to ${titleEn}, part of the ${s.en} curriculum in Tasahil Scientific Academy. This lesson is in English first, with Arabic facilitation.${lawEn}`,
    explanationEn: `Start simply: ${titleEn} is about ${focusEn}. Step 1 — learn the key terms below and press any highlighted term to see its meaning, synonyms, antonyms, IPA and example. Step 2 — compare similar terms: notice which term fits the university context and which fits professional practice. Step 3 — read the academic sentences aloud and connect each one to a real situation in ${s.en} (a lecture, a textbook page, a report, or a workplace task). Step 4 — practise immediately: exercises, the short quiz, writing and speaking. Only then use the formal academic phrasing in your own paragraph.${lawEn}`,
    facilitationAr: `ابدأ ببساطة: هذا الدرس جزء من منهج «${s.ar}» ويركز على ${focusAr}. الخطوة ١: ادرس المصطلحات الأساسية واضغط أي مصطلح مظلل لبطاقته الكاملة (معنى ومرادفات وأضداد ونطق وIPA ومثال). الخطوة ٢: قارن بين المصطلحات المتشابهة ولاحظ ما يناسب الجامعة وما يناسب الممارسة المهنية. الخطوة ٣: اقرأ الجمل الأكاديمية بصوت عالٍ واربط كل جملة بموقف واقعي في تخصصك (محاضرة، مرجع، تقرير، مهمة عمل). الخطوة ٤: طبّق فورًا بالتدريبات والاختبار القصير والكتابة والمحادثة، ثم استخدم الصياغة الأكاديمية الرسمية في فقرتك.${lawAr}`,
    sentences: terms.slice(0, 3).map((t) => ({ en: t.exampleEn, ar: t.exampleAr })),
    terms, exercises: exercisesFor(terms, titleEn, titleAr),
    writingPrompt: `Write a short academic paragraph (5–8 sentences) about ${titleEn} in ${s.en}. Use at least three key terms from this lesson.`,
    speakingPrompt: `Speak for one minute introducing ${titleEn} to a colleague: define it, give one example, and explain why it matters in ${s.en}.`,
    summaryAr: `ملخص الدرس: «${titleAr}» ضمن تخصص ${s.ar} — مصطلحات أساسية ببطاقات كاملة، جمل أكاديمية، تدريبات عملية، اختبار قصير، وكتابة ومحادثة.`,
  });
  const lessons: TasahilLesson[] = [
    mk(1, "Unit 1: Foundations", "الوحدة الأولى: الأساسيات",
      `Introduction to English for ${s.en}`, `مقدمة إنجليزية ${s.ar}`,
      `the language you need to study ${s.en} at university`, `اللغة التي تحتاجها لدراسة ${s.ar} في الجامعة`,
      core.slice(0, 6)),
    mk(2, "Unit 1: Foundations", "الوحدة الأولى: الأساسيات",
      `Core Terminology of ${s.en}`, `المصطلحات الأساسية في ${s.ar}`,
      `the core terminology of ${s.en} and its main branches: ${s.subs.map((x) => x.en).join(", ")}`,
      `المصطلحات الأساسية وفروع ${s.ar} الرئيسية`,
      [...subTerms.slice(0, 6), ...core.slice(6, 8)]),
    mk(3, "Unit 1: Foundations", "الوحدة الأولى: الأساسيات",
      `Reading Academic Texts in ${s.en}`, `قراءة النصوص الأكاديمية في ${s.ar}`,
      `reading textbooks and references in ${s.en}: headings, definitions, diagrams and summaries`,
      `قراءة المراجع والكتب في ${s.ar}: العناوين والتعريفات والرسوم والملخصات`,
      [...core.slice(2, 8), ...subTerms.slice(0, 2)]),
  ];
  s.subs.forEach((sub, i) => {
    lessons.push(mk(4 + i, "Unit 2: Specialized Branches", "الوحدة الثانية: الفروع التخصصية",
      `${sub.en} — English for ${s.en}`, `${sub.ar} — إنجليزية ${s.ar}`,
      `${sub.en.toLowerCase()} as a branch of ${s.en}: its key concepts, terminology and academic texts`,
      `فرع «${sub.ar}» ضمن ${s.ar}: مفاهيمه ومصطلحاته ونصوصه الأكاديمية`,
      [subTerms[i] as TasahilTerm, ...subTerms.filter((_, j) => j !== i).slice(0, 3), ...core.slice(i % 4, (i % 4) + 3)]));
  });
  const base = 4 + s.subs.length;
  lessons.push(
    mk(base, "Unit 3: Research & Professional Practice", "الوحدة الثالثة: البحث والممارسة المهنية",
      `Research and References in ${s.en}`, `البحث والمراجع في ${s.ar}`,
      `scientific research in ${s.en}: research questions, literature, methods, results and referencing`,
      `البحث العلمي في ${s.ar}: أسئلة البحث والأدبيات والمنهج والنتائج والتوثيق`,
      [...core.slice(0, 4), ...subTerms.slice(0, 3)]),
    mk(base + 1, "Unit 3: Research & Professional Practice", "الوحدة الثالثة: البحث والممارسة المهنية",
      `Professional Communication in ${s.en}`, `التواصل المهني في ${s.ar}`,
      faculty.id === "engineering"
        ? `communicating with companies, hospitals, engineers and clients, and writing technical reports in ${s.en}`
        : faculty.id === "law"
          ? `legal memoranda, contracts and legal correspondence in ${s.en}`
          : faculty.id === "medicine"
            ? `medical communication, patient records and clinical reports in ${s.en}`
            : `professional communication, reports, meetings and client contact in ${s.en}`,
      `التواصل المهني والتقارير والاجتماعات في مجال ${s.ar}`,
      [...core.slice(4, 9), ...subTerms.slice(0, 2)]),
    mk(base + 2, "Unit 3: Research & Professional Practice", "الوحدة الثالثة: البحث والممارسة المهنية",
      `Writing Reports and Presentations in ${s.en}`, `كتابة التقارير والعروض في ${s.ar}`,
      `writing reports, assignments and presentations in ${s.en} with accurate terminology`,
      `كتابة التقارير والتكليفات والعروض في ${s.ar} بمصطلحات دقيقة`,
      [...core.slice(6, 11), ...subTerms.slice(0, 2)]),
    mk(base + 3, "Unit 4: Case Studies & Problem Solving", "الوحدة الرابعة: دراسات الحالة وحل المشكلات",
      `Case Studies and Practical Problems in ${s.en}`, `دراسات حالة ومشكلات عملية في ${s.ar}`,
      `analysing real cases and practical problems in ${s.en}: describing the problem, comparing options, and justifying a solution in academic English`,
      `تحليل حالات واقعية ومشكلات عملية في ${s.ar}: وصف المشكلة ومقارنة الخيارات وتبرير الحل بإنجليزية أكاديمية`,
      [...core.slice(0, 5), ...subTerms.slice(0, 3)]),
    mk(base + 4, "Unit 5: Revision & Comprehensive Assessment", "الوحدة الخامسة: المراجعة والتقييم الشامل",
      `Comprehensive Revision and Exam Preparation in ${s.en}`, `المراجعة الشاملة والاستعداد للاختبار في ${s.ar}`,
      `revising the whole ${s.en} curriculum: terminology, academic reading, writing, speaking and exam question language`,
      `مراجعة منهج ${s.ar} كاملًا: المصطلحات والقراءة الأكاديمية والكتابة والمحادثة ولغة أسئلة الامتحانات`,
      [...core.slice(3, 9), ...subTerms.slice(0, 2)]),
  );
  return lessons;
}


// ---- نموذج عمق تساهيل الأول: الهندسة الطبية الحيوية ----
// بطاقات مصطلحات كاملة إضافية مراجعة يدويًا + دروس مؤلفة فعليًا
// (لا مولدة من الهيكل) في أجهزة حقيقية وسلامة وصيانة وتوثيق.
const rich = (
  definitionEn: string, definitionAr: string, explanationAr: string,
  synonymsEn: string, antonyms: string, exampleEn: string, exampleAr: string,
  related: string, abbreviation: string, wordFamily: string,
  confusables: string, commonMistakes: string,
): RichTerm => ({
  definitionEn, definitionAr, explanationAr, synonymsEn,
  synonymsAr: "—", antonyms, exampleEn, exampleAr, related,
  abbreviation, wordFamily, confusables, commonMistakes,
});
Object.assign(RICH_TERMS, {
  electrocardiogram: rich(
    "A recording of the electrical activity of the heart over time, obtained from electrodes on the skin.",
    "تسجيل للنشاط الكهربائي للقلب عبر الزمن، يُلتقط بأقطاب على الجلد.",
    "تخطيط القلب يرسم إشارات القلب الكهربائية؛ جودة التخطيط تبدأ من تماس الأقطاب بالجلد وتنظيفه، فالضوضاء والانقطاع غالبًا مشكلة تماس لا قلب.",
    "ECG tracing; EKG (American spelling)", "—",
    "Poor electrode contact produced a noisy electrocardiogram with a wandering baseline.",
    "أنتج ضعف تماس الأقطاب تخطيط قلب مشوشًا بخط أساس متموّج.",
    "Electrode, Lead, Heart Rate, Arrhythmia, Monitor", "ECG / EKG",
    "electrocardiograph (الجهاز), electrocardiography (العملية)",
    "ECG التخطيط/التسجيل، وelectrocardiograph الجهاز نفسه؛ الخلط بينهما شائع.",
    "اعتبار كل تشوش في التخطيط اضطرابًا قلبيًا قبل فحص الأقطاب والكابلات."),
  "oxygen saturation": rich(
    "The percentage of haemoglobin binding sites occupied by oxygen, estimated non-invasively by pulse oximetry as SpO2.",
    "نسبة مواقع ارتباط الهيموغلوبين المشغولة بالأكسجين، وتُقدَّر دون تدخل جراحي بقياس التأكسج النبضي SpO2.",
    "يُقاس بامتصاص الضوء الأحمر وتحت الأحمر عبر الإصبع؛ الحركة وطلاء الأظافر وضعف التروية تخفض القراءة كذبًا، فطابق النبض المعروض مع نبض المريض.",
    "SpO2 (peripheral estimate); SaO2 (arterial, from blood gas)", "desaturation (انخفاض التشبع)",
    "The monitor showed an oxygen saturation of 94% with a strong plethysmographic waveform.",
    "أظهر الجهاز تشبع أكسجين 94% مع موجة نبضية قوية.",
    "Pulse Oximeter, Haemoglobin, Hypoxia, Perfusion", "SpO2",
    "saturate (v.), saturated (adj.), desaturation (n.)",
    "SpO2 تقدير طرفي بالحساس، وSaO2 قياس شرياني من غازات الدم؛ ليسا رقمًا واحدًا دائمًا.",
    "الاعتماد على الرقم وحده دون موجة نبضية جيدة ومطابقة معدل النبض."),
  "blood pressure": rich(
    "The pressure exerted by circulating blood on artery walls, reported as systolic over diastolic pressure in mmHg.",
    "الضغط الذي يمارسه الدم الجاري على جدران الشرايين، ويُذكر انقباضيًا على انبساطي بوحدة مم زئبق.",
    "القياس غير الجراحي بالكفة يعتمد على مقاس كفة صحيح وذراع مدعومة بمستوى القلب؛ كفة صغيرة ترفع القراءة كذبًا وكبيرة تخفضها.",
    "arterial pressure (invasive context)", "hypotension / hypertension (انخفاض/ارتفاع الضغط)",
    "An undersized cuff overestimated the patient's blood pressure.",
    "بالغت كفة أصغر من المقاس في تقدير ضغط دم المريض.",
    "Systolic, Diastolic, Cuff, Sphygmomanometer, Hypertension", "BP",
    "pressurise (v.), pressurised (adj.)",
    "Systolic الضغط عند انقباض القلب (الأعلى)، وDiastolic عند ارتخائه (الأدنى).",
    "قياس الضغط فوق الملابس السميكة أو بذراع متدلية ثم اعتماد الرقم."),
  ventilator: rich(
    "A machine that supports or replaces spontaneous breathing by delivering controlled breaths of air or oxygen-enriched gas to the lungs.",
    "جهاز يدعم التنفس التلقائي أو يحل محله بإيصال أنفاس مضبوطة من الهواء أو غاز غني بالأكسجين إلى الرئتين.",
    "المهندس السريري يفحص الإنذارات والتسريبات وحساسات التدفق والضغط، وأي عطل أثناء الاستخدام يبدأ بتأمين تهوية المريض يدويًا قبل إصلاح الجهاز.",
    "mechanical ventilator; respirator (older/general use)", "—",
    "A leak in the breathing circuit triggered the ventilator's low-pressure alarm.",
    "أطلق تسريب في دائرة التنفس إنذار انخفاض الضغط في جهاز التنفس الصناعي.",
    "Airway, Tidal Volume, PEEP, Alarm, Breathing Circuit", "—",
    "ventilate (v.), ventilation (n.)",
    "Ventilator جهاز التنفس الصناعي، وRespirator قد تعني قناع حماية تنفسية في سياق السلامة المهنية.",
    "إسكات الإنذار قبل فحص المريض والدائرة؛ الإنذار رسالة لا إزعاج."),
  "infusion pump": rich(
    "A device that delivers fluids or medication into a patient's body in controlled amounts over a set time.",
    "جهاز يوصل السوائل أو الدواء إلى جسم المريض بكميات مضبوطة عبر زمن محدد.",
    "دقة المضخة تُفحص بقياس الحجم المسلّم فعليًا مقابل المضبوط، وإنذارات الانسداد والهواء في الخط حمايات أساسية لا تُعطَّل.",
    "syringe pump (محقنة); volumetric pump (حجمية)", "—",
    "The infusion pump alarmed for occlusion because the line was kinked.",
    "أطلقت مضخة التسريب إنذار انسداد لأن الخط كان مثنيًا.",
    "Occlusion, Flow Rate, Syringe, Air-in-Line, Drug Library", "—",
    "infuse (v.), infusion (n.)",
    "Infusion تسريب وريدي مضبوط، وInjection حقن دفعة واحدة؛ الخلط يغيّر الجرعة والزمن.",
    "تجاوز مكتبة الأدوية وحدود الجرعة دون تحقق ثانٍ."),
  defibrillator: rich(
    "A device that delivers a controlled electric shock to the heart to terminate certain life-threatening arrhythmias such as ventricular fibrillation.",
    "جهاز يوصل صدمة كهربائية مضبوطة إلى القلب لإنهاء اضطرابات نظم مهددة للحياة كالرجفان البطيني.",
    "فحص الجهاز اليومي وطاقة الشحن والبطارية والأقطاب جزء من جاهزية الإنعاش؛ جهاز لا يُفحص قد يفشل لحظة الحاجة.",
    "AED (automated external defibrillator, النوع الآلي الخارجي)", "—",
    "The defibrillator passed its daily energy-output test at 200 joules.",
    "اجتاز مزيل الرجفان اختبار طاقة الخرج اليومي عند 200 جول.",
    "Arrhythmia, Ventricular Fibrillation, Joule, Paddles, AED", "AED (للنوع الآلي)",
    "defibrillate (v.), defibrillation (n.)",
    "Defibrillation صدمة لاضطراب بلا نبض، وCardioversion صدمة متزامنة لاضطراب مع نبض؛ ليستا مترادفتين.",
    "ترك الجهاز دون فحص يومي موثق أو ببطارية ضعيفة."),
  ultrasound: rich(
    "High-frequency sound waves above human hearing, used in medicine to image internal structures from reflected echoes.",
    "موجات صوتية عالية التردد فوق سمع الإنسان، تُستخدم طبيًا لتصوير البنى الداخلية من الأصداء المنعكسة.",
    "جودة الصورة تعتمد على المجس والجل والعمق والكسب؛ الأشرطة الداكنة غالبًا عناصر محوّل تالفة أو هواء بين المجس والجلد.",
    "ultrasonography (الفحص); sonography", "—",
    "Air between the probe and the skin degraded the ultrasound image.",
    "أفسد الهواء بين المجس والجلد صورة الموجات فوق الصوتية.",
    "Probe, Transducer, Echo, Gain, Doppler", "US",
    "ultrasonic (adj.), ultrasonographer (n.)",
    "Ultrasound الموجات/الفحص عمومًا، وDoppler قياس تدفق الدم بالموجات نفسها.",
    "تنظيف المجس بمطهر غير معتمد يتلف عدسته وغلافه."),
  sterilization: rich(
    "A validated process that eliminates all forms of microbial life, including bacterial spores, from an object or surface.",
    "عملية موثقة تقضي على كل صور الحياة الميكروبية بما فيها الأبواغ البكتيرية من جسم أو سطح.",
    "التعقيم أعلى من التطهير؛ أجهزة التعقيم بالبخار تُراقب بالحرارة والضغط والزمن ومؤشرات بيولوجية، وفشل دورة يعني إعادة المعالجة لا الاستخدام.",
    "sterilisation (British spelling)", "contamination (التلوث)",
    "The autoclave cycle failed sterilization indicators, so the load was reprocessed.",
    "فشلت دورة الأوتوكلاف في مؤشرات التعقيم، فأُعيدت معالجة الحمولة.",
    "Autoclave, Disinfection, Aseptic, Bioburden, Indicator", "—",
    "sterilise/sterilize (v.), sterile (adj.), sterility (n.)",
    "Sterilization قضاء كامل على الميكروبات والأبواغ، وDisinfection تطهير يقللها دون ضمان الأبواغ.",
    "تسمية أي تنظيف أو تطهير «تعقيمًا» في التقارير."),
  "electrical safety": rich(
    "The set of tests and practices ensuring medical equipment does not expose patients or staff to harmful electric currents or voltages.",
    "مجموعة الفحوص والممارسات التي تضمن ألا يعرّض الجهاز الطبي المرضى أو العاملين لتيارات أو جهود كهربائية ضارة.",
    "تشمل استمرارية الأرضي ومقاومة العزل وتيار التسرب، وتُجرى بعد كل إصلاح وقبل إعادة الجهاز للخدمة، وتُوثق النتائج بحدود قبول واضحة.",
    "electrical safety testing (الفحص)", "electrical hazard (الخطر الكهربائي)",
    "After repair, the monitor passed electrical safety tests for earth continuity and leakage current.",
    "بعد الإصلاح اجتاز جهاز المراقبة فحوص السلامة الكهربائية لاستمرارية الأرضي وتيار التسرب.",
    "Leakage Current, Earth Continuity, Insulation, Risk, Standards", "EST (فحص السلامة الكهربائية)",
    "electrically safe (adj.)",
    "Leakage current تيار تسرب صغير عبر العزل أو الأرضي، وShort circuit قصر دائرة بتيار كبير؛ مختلفان خطرًا وفحصًا.",
    "إعادة جهاز للخدمة بعد إصلاح دون فحص سلامة كهربائية موثق."),
  "preventive maintenance": rich(
    "Scheduled inspection, testing and servicing performed to prevent equipment failure and keep performance within specified limits.",
    "فحص واختبار وخدمة مجدولة لمنع تعطل الجهاز وإبقاء أدائه ضمن الحدود المحددة.",
    "الصيانة الوقائية ليست تنظيفًا فقط: فحص بصري واختبارات أداء ومعايرة واستبدال أجزاء مستهلكة وتوثيق، بجدول حسب خطورة الجهاز واستخدامه.",
    "planned maintenance; scheduled servicing", "corrective maintenance (الصيانة التصحيحية بعد العطل)",
    "Preventive maintenance found a cracked ventilator hose before it failed during use.",
    "اكتشفت الصيانة الوقائية خرطوم جهاز تنفس متشققًا قبل أن يفشل أثناء الاستخدام.",
    "Maintenance, Calibration, Downtime, Spare Parts, Checklist", "PM",
    "prevent (v.), prevention (n.)",
    "Preventive قبل العطل بجدول، وCorrective بعد العطل استجابة لبلاغ.",
    "تأجيل الصيانة الوقائية للأجهزة عالية الخطورة بحجة أنها «تعمل»."),
  troubleshooting: rich(
    "A systematic process of identifying the cause of a fault by checking likely causes in a logical order and testing each hypothesis.",
    "عملية منهجية لتحديد سبب العطل بفحص الأسباب المحتملة بترتيب منطقي واختبار كل فرضية.",
    "ابدأ بالأبسط والأكثر احتمالًا: طاقة وكابلات وإعدادات وملحقات، قبل فتح الجهاز؛ وغيّر متغيرًا واحدًا في كل مرة ووثّق ما وجدته.",
    "fault-finding; diagnostics (in some contexts)", "—",
    "Troubleshooting showed the fault was a damaged ECG cable, not the monitor itself.",
    "أظهر استكشاف الأعطال أن العطل في كابل تخطيط قلب تالف لا في جهاز المراقبة نفسه.",
    "Fault, Diagnosis, Repair, Root Cause, Service Manual", "—",
    "troubleshoot (v.), troubleshooter (n.)",
    "Troubleshooting تحديد سبب العطل، وRepair إصلاحه؛ قد ينجح الإصلاح صدفة دون فهم السبب فيعود العطل.",
    "استبدال قطع غالية عشوائيًا قبل فحص الطاقة والكابلات والإعدادات."),
  alarm: rich(
    "A signal, usually audible and visual, that warns staff of a patient condition or equipment state requiring attention.",
    "إشارة، غالبًا صوتية وبصرية، تنبه العاملين لحالة مريض أو وضع جهاز يتطلب انتباهًا.",
    "إرهاق الإنذارات من كثرة الإنذارات الكاذبة خطر سلامة؛ حدود إنذار مناسبة للمريض وصيانة الحساسات تقللان الضوضاء دون إسكات الخطر الحقيقي.",
    "alert (broader, often lower urgency)", "—",
    "Repeated false alarms were traced to a dried-out ECG electrode.",
    "تُتبعت الإنذارات الكاذبة المتكررة إلى قطب تخطيط قلب جاف.",
    "Alarm Fatigue, Threshold, Monitor, Patient Safety", "—",
    "alarmed (adj.), alarming (adj.)",
    "Alarm إنذار يتطلب فعلًا، وAlert تنبيه أعم قد يكون معلوماتيًا.",
    "إسكات الإنذارات أو توسيع حدودها لإنهاء الإزعاج دون تقييم المريض."),
});
TASAHIL_RICH_TERMS = Object.keys(RICH_TERMS).length;

interface BioIn {
  id: string; en: string; ar: string; unit: string; unitAr: string;
  intro: string; explain: string; facilitation: string;
  sentences: [string, string][]; terms: [string, string][];
  quiz: { q: string; options: string[]; answer: number; explain: string }[];
  writing: string; speaking: string; summary: string;
}
const BIO_LESSONS_IN: BioIn[] = [
  { id: "bio-ecg", en: "ECG Monitoring: Signals, Electrodes and Artefacts",
    ar: "مراقبة تخطيط القلب: الإشارات والأقطاب والتشوش",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "The electrocardiogram is a recording of the heart's electrical activity. In clinical engineering, most ECG problems at the bedside are contact problems, not heart problems.",
    explain: "Clean and dry the skin, place electrodes on flat areas away from bone and muscle movement, and check the cable before you suspect the monitor. A wandering baseline usually means poor contact or patient movement; a flat line with a talking patient means a lead is off. Always match the displayed heart rate with the patient's pulse, and document what you checked, in order: patient, electrodes, cable, settings, monitor.",
    facilitation: "تخطيط القلب تسجيل لنشاط القلب الكهربائي، وأغلب مشاكله عند السرير مشاكل تماس لا قلب. نظّف الجلد وجففه، ضع الأقطاب على مناطق مستوية بعيدة عن العظم وحركة العضلات، وافحص الكابل قبل اتهام الجهاز. الخط الأساسي المتموج يعني غالبًا ضعف تماس أو حركة مريض، والخط المستقيم مع مريض يتحدث يعني قطبًا منفصلًا. طابق معدل النبض المعروض مع نبض المريض ووثّق ترتيب فحصك.",
    sentences: [["Poor electrode contact produced a noisy tracing.", "أنتج ضعف تماس الأقطاب تخطيطًا مشوشًا."],
      ["Check the patient first, then the electrodes and cable.", "افحص المريض أولًا، ثم الأقطاب والكابل."],
      ["A wandering baseline often means movement artefact.", "الخط الأساسي المتموج يعني غالبًا تشوش حركة."]],
    terms: [["electrocardiogram", "تخطيط القلب الكهربائي"], ["alarm", "إنذار"], ["sensor", "حساس"], ["troubleshooting", "استكشاف الأعطال"]],
    quiz: [{ q: "A wandering ECG baseline most often means:", options: ["heart attack", "poor electrode contact or movement", "low battery only"], answer: 1, explain: "التماس والحركة أول ما يُفحص." },
      { q: "First step for a flat ECG line with a talking patient:", options: ["call a code immediately without checking", "check leads and electrodes", "replace the monitor"], answer: 1, explain: "مريض يتحدث وخط مستقيم = قطب منفصل غالبًا." }],
    writing: "Write a short fault report: complaint, checks in order, cause found, action taken, and test result.",
    speaking: "Explain to a nurse, in one minute, how to reduce ECG artefact at the bedside.",
    summary: "تعلمت أن جودة تخطيط القلب تبدأ من الجلد والقطب والكابل، وأن ترتيب الفحص الموثق يختصر زمن العطل." },
  { id: "bio-spo2", en: "Pulse Oximetry and Oxygen Saturation",
    ar: "قياس التأكسج النبضي وتشبع الأكسجين",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Pulse oximetry estimates oxygen saturation (SpO2) from light absorption through a finger, ear or toe. It is an estimate, and its quality depends on perfusion and a clean pulsatile signal.",
    explain: "Red and infrared light pass through tissue; the pulsatile part of absorption gives both saturation and pulse rate. Motion, nail polish, cold fingers and poor perfusion cause falsely low readings. A good plethysmographic waveform and a pulse rate matching the ECG are your quality checks. SpO2 is a peripheral estimate; SaO2 from arterial blood gas is the laboratory measurement.",
    facilitation: "يقدّر قياس التأكسج النبضي تشبع الأكسجين من امتصاص الضوء عبر الإصبع. الحركة وطلاء الأظافر وبرودة الأصابع وضعف التروية تخفض القراءة كذبًا. موجة نبضية جيدة ومعدل نبض مطابق لتخطيط القلب هما فحصا الجودة. SpO2 تقدير طرفي، وSaO2 قياس مخبري من غازات الدم الشرياني.",
    sentences: [["A strong waveform means a reliable reading.", "الموجة القوية تعني قراءة موثوقة."],
      ["Cold fingers can cause a falsely low SpO2.", "برودة الأصابع قد تخفض قراءة التشبع كذبًا."],
      ["Match the oximeter pulse with the ECG heart rate.", "طابق نبض مقياس التأكسج مع معدل قلب التخطيط."]],
    terms: [["oxygen saturation", "تشبع الأكسجين"], ["sensor", "حساس"], ["accuracy", "الدقة"], ["alarm", "إنذار"]],
    quiz: [{ q: "SpO2 differs from SaO2 because SpO2 is:", options: ["arterial laboratory value", "peripheral estimate by sensor", "always higher"], answer: 1, explain: "SpO2 تقدير طرفي بالحساس." },
      { q: "Best quality check for oximetry:", options: ["bright screen", "good waveform and matching pulse", "new battery"], answer: 1, explain: "الموجة ومطابقة النبض." }],
    writing: "Write instructions for nurses: five steps to obtain a reliable SpO2 reading.",
    speaking: "Explain why a cold, moving finger gives a low saturation reading.",
    summary: "تعلمت فيزياء قياس التأكسج وفحوص جودته والفرق بين SpO2 وSaO2." },
  { id: "bio-nibp", en: "Non-Invasive Blood Pressure Measurement",
    ar: "قياس ضغط الدم غير الجراحي",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Automated blood pressure monitors inflate a cuff and detect oscillations in cuff pressure as it deflates. Technique errors are the commonest cause of wrong readings.",
    explain: "Choose the correct cuff size: an undersized cuff overestimates pressure, an oversized cuff underestimates it. Support the arm at heart level, keep the patient still and silent, and place the cuff on bare skin. In calibration, compare the monitor against a reference manometer across several pressure points and record the error at each point, not only at one.",
    facilitation: "تنفخ أجهزة الضغط الآلية كفة وتكشف تذبذبات ضغطها أثناء التفريغ. أخطاء التقنية أشهر أسباب القراءات الخاطئة: كفة صغيرة تبالغ في التقدير وكبيرة تنقصه. ادعم الذراع بمستوى القلب وأبقِ المريض ساكنًا صامتًا وضع الكفة على جلد عارٍ. في المعايرة قارن الجهاز بمانومتر مرجعي عند نقاط ضغط عدة وسجّل الخطأ عند كل نقطة.",
    sentences: [["Cuff size directly affects accuracy.", "مقاس الكفة يؤثر مباشرة في الدقة."],
      ["Support the arm at heart level.", "ادعم الذراع بمستوى القلب."],
      ["Record calibration error at several pressure points.", "سجّل خطأ المعايرة عند نقاط ضغط عدة."]],
    terms: [["blood pressure", "ضغط الدم"], ["calibration", "المعايرة"], ["measurement", "القياس"], ["accuracy", "الدقة"]],
    quiz: [{ q: "An undersized cuff:", options: ["underestimates BP", "overestimates BP", "has no effect"], answer: 1, explain: "الكفة الصغيرة ترفع القراءة كذبًا." },
      { q: "Calibration should be checked:", options: ["at one point only", "at several pressure points", "by eye"], answer: 1, explain: "نقاط عدة تكشف الخطأ عبر المدى." }],
    writing: "Write a calibration record summary for a BP monitor tested at 0, 100 and 200 mmHg.",
    speaking: "Teach a colleague correct cuff selection and arm positioning in one minute.",
    summary: "تعلمت مبدأ القياس التذبذبي وأخطاء التقنية ومعايرة متعددة النقاط." },
  { id: "bio-ventilator", en: "Mechanical Ventilators: Alarms and Safety Checks",
    ar: "أجهزة التنفس الصناعي: الإنذارات وفحوص السلامة",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "A ventilator delivers controlled breaths and monitors pressure, flow and volume. Its alarms protect the patient; silencing an alarm without checking the patient is never acceptable.",
    explain: "Low-pressure alarms usually mean disconnection or a leak in the breathing circuit; high-pressure alarms suggest obstruction, kinked tubing or reduced lung compliance. If ventilation fails, ventilate manually with a resuscitation bag first, then troubleshoot. Routine checks cover circuit integrity, flow and pressure sensors, oxygen supply, battery, and alarm function — documented before the device returns to service.",
    facilitation: "يوصل جهاز التنفس أنفاسًا مضبوطة ويراقب الضغط والتدفق والحجم، وإنذاراته تحمي المريض؛ إسكات إنذار دون فحص المريض غير مقبول أبدًا. إنذار الضغط المنخفض يعني غالبًا انفصالًا أو تسريبًا، والمرتفع يعني انسدادًا أو أنبوبًا مثنيًا أو نقص مطاوعة رئة. عند فشل التهوية هوِّ يدويًا بكيس الإنعاش أولًا ثم استكشف العطل. الفحوص الروتينية تشمل سلامة الدائرة والحساسات وإمداد الأكسجين والبطارية ووظيفة الإنذار موثقة قبل عودة الجهاز للخدمة.",
    sentences: [["Ventilate manually first, then troubleshoot.", "هوِّ يدويًا أولًا، ثم استكشف العطل."],
      ["A low-pressure alarm suggests a leak or disconnection.", "إنذار الضغط المنخفض يشير إلى تسريب أو انفصال."],
      ["Never silence an alarm without checking the patient.", "لا تسكت إنذارًا دون فحص المريض أبدًا."]],
    terms: [["ventilator", "جهاز التنفس الصناعي"], ["alarm", "إنذار"], ["safety", "السلامة"], ["preventive maintenance", "الصيانة الوقائية"]],
    quiz: [{ q: "First action when ventilation fails:", options: ["open the ventilator", "manual ventilation with a bag", "silence alarms"], answer: 1, explain: "المريض أولًا: تهوية يدوية." },
      { q: "High-pressure alarm commonly means:", options: ["leak", "obstruction or kinked tubing", "low battery"], answer: 1, explain: "انسداد أو ثني في الأنبوب." }],
    writing: "Write a pre-use checklist for a ventilator in your ICU (8 items).",
    speaking: "Explain the difference between low- and high-pressure alarms to a new technician.",
    summary: "تعلمت منطق إنذارات جهاز التنفس وقاعدة المريض أولًا وفحوص ما قبل الاستخدام." },
  { id: "bio-infusion", en: "Infusion Pumps: Accuracy, Occlusion and Drug Safety",
    ar: "مضخات التسريب: الدقة والانسداد وسلامة الدواء",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Infusion pumps deliver medication at controlled rates. Small percentage errors matter when the drug is potent, so accuracy testing and drug-library limits are safety functions.",
    explain: "Test delivered volume against the set rate over a measured time, using the correct syringe or giving set, because wrong consumables change accuracy. Occlusion alarms detect blocked lines; air-in-line detectors stop air reaching the patient. Drug libraries with dose limits catch programming errors — overriding them requires a second check, never habit.",
    facilitation: "توصل مضخات التسريب الدواء بمعدلات مضبوطة، والأخطاء الصغيرة مهمة مع الأدوية القوية، فاختبار الدقة وحدود مكتبة الأدوية وظيفتا سلامة. اختبر الحجم المسلّم مقابل المعدل المضبوط عبر زمن مقاس وبالمحقنة أو طقم الإعطاء الصحيح، فالمستهلكات الخاطئة تغيّر الدقة. إنذارات الانسداد تكشف الخطوط المسدودة وكاشفات الهواء تمنع وصوله للمريض. تجاوز حدود مكتبة الأدوية يتطلب تحققًا ثانيًا لا عادة.",
    sentences: [["Wrong syringe size changes delivery accuracy.", "مقاس المحقنة الخاطئ يغيّر دقة التسليم."],
      ["Occlusion alarms detect blocked lines.", "إنذارات الانسداد تكشف الخطوط المسدودة."],
      ["Drug-library limits catch programming errors.", "حدود مكتبة الأدوية تصيد أخطاء البرمجة."]],
    terms: [["infusion pump", "مضخة التسريب"], ["accuracy", "الدقة"], ["alarm", "إنذار"], ["safety", "السلامة"]],
    quiz: [{ q: "Accuracy testing compares:", options: ["screen brightness", "delivered volume vs set rate", "pump colour"], answer: 1, explain: "الحجم المسلّم مقابل المضبوط." },
      { q: "Overriding drug-library limits requires:", options: ["habit", "a second check", "silencing alarms"], answer: 1, explain: "تحقق ثانٍ مستقل." }],
    writing: "Write an accuracy-test record: set rate, time, measured volume, error percentage, decision.",
    speaking: "Explain occlusion and air-in-line alarms to a nursing colleague.",
    summary: "تعلمت اختبار دقة المضخات وإنذاراتها ومكتبة الأدوية كمنظومة سلامة." },
  { id: "bio-defibrillator", en: "Defibrillators and AED Readiness",
    ar: "مزيلات الرجفان وجاهزية جهاز الصدمات الآلي",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "A defibrillator delivers a controlled shock to terminate ventricular fibrillation or pulseless ventricular tachycardia. Readiness is a daily discipline, not a hope.",
    explain: "Daily checks confirm the device powers on, charges, and delivers the set energy into a test load; paddles or pads, cables and battery are inspected and the result is logged. Energy is measured in joules. Defibrillation is for pulseless rhythms; synchronized cardioversion is for unstable rhythms with a pulse — the distinction matters clinically and technically.",
    facilitation: "يوصل مزيل الرجفان صدمة مضبوطة لإنهاء الرجفان البطيني أو تسرع القلب البطيني بلا نبض، والجاهزية انضباط يومي لا أمل. الفحص اليومي يؤكد التشغيل والشحن وتسليم الطاقة المضبوطة في حمل اختبار، وتُفحص الأقطاب والكابلات والبطارية ويُسجل الناتج. الطاقة بالجول. إزالة الرجفان لاضطرابات بلا نبض، وتقويم النظم المتزامن لاضطرابات غير مستقرة مع نبض.",
    sentences: [["Readiness is checked and logged daily.", "تُفحص الجاهزية وتُسجل يوميًا."],
      ["Delivered energy is measured in joules.", "تُقاس الطاقة المسلّمة بالجول."],
      ["Cardioversion is synchronized; defibrillation is not.", "تقويم النظم متزامن، وإزالة الرجفان ليست كذلك."]],
    terms: [["defibrillator", "مزيل الرجفان"], ["electrical safety", "السلامة الكهربائية"], ["maintenance", "الصيانة"], ["safety", "السلامة"]],
    quiz: [{ q: "Daily defibrillator check includes:", options: ["paint condition", "charge and energy delivery test", "screen wallpaper"], answer: 1, explain: "شحن وتسليم طاقة في حمل اختبار." },
      { q: "Defibrillation is used for:", options: ["stable rhythms", "pulseless VF/VT", "fever"], answer: 1, explain: "اضطرابات مهددة بلا نبض." }],
    writing: "Design a daily readiness log for a defibrillator with pass/fail criteria.",
    speaking: "Explain defibrillation vs cardioversion in one minute.",
    summary: "تعلمت فحص الجاهزية اليومي ووحدة الطاقة والفرق بين الصدمتين." },
  { id: "bio-ultrasound", en: "Ultrasound Imaging: Probes, Artefacts and Care",
    ar: "التصوير بالموجات فوق الصوتية: المجسات والتشوش والعناية",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Ultrasound images are built from echoes reflected at tissue boundaries. The probe (transducer) both sends pulses and receives echoes, so probe condition is image quality.",
    explain: "Coupling gel removes air between probe and skin; without it, almost no sound enters the body. Dark bands in the image often mean dead transducer elements from a dropped probe. Clean probes only with approved disinfectants, never soak connectors, and inspect the lens and cable strain relief during preventive maintenance.",
    facilitation: "تُبنى صور الموجات فوق الصوتية من أصداء تنعكس عند حدود الأنسجة، والمجس يرسل النبضات ويستقبل الأصداء فحالته هي جودة الصورة. جل التوصيل يزيل الهواء بين المجس والجلد وبدونه لا يدخل الصوت الجسم تقريبًا. الأشرطة الداكنة تعني غالبًا عناصر محوّل ميتة من سقوط المجس. نظّف المجسات بمطهرات معتمدة فقط ولا تغمر الموصلات وافحص العدسة ومخفف شد الكابل في الصيانة الوقائية.",
    sentences: [["Gel removes air between probe and skin.", "يزيل الجل الهواء بين المجس والجلد."],
      ["Dark bands suggest dead transducer elements.", "الأشرطة الداكنة تشير إلى عناصر محوّل ميتة."],
      ["Use only approved disinfectants on probes.", "استخدم مطهرات معتمدة فقط على المجسات."]],
    terms: [["ultrasound", "الموجات فوق الصوتية"], ["transducer", "المحوّل"], ["maintenance", "الصيانة"], ["sensor", "حساس"]],
    quiz: [{ q: "Coupling gel is needed to:", options: ["cool the probe", "remove air gap", "colour the image"], answer: 1, explain: "الهواء يمنع دخول الصوت." },
      { q: "Dark image bands often mean:", options: ["high gain", "damaged transducer elements", "full bladder"], answer: 1, explain: "عناصر ميتة من تلف المجس." }],
    writing: "Write probe-care instructions for an ultrasound department.",
    speaking: "Explain how an ultrasound image is formed, simply, in one minute.",
    summary: "تعلمت تكوين الصورة ودور الجل وتشخيص أعطال المجس والعناية به." },
  { id: "bio-radiation", en: "Radiation Safety in Medical Imaging",
    ar: "السلامة الإشعاعية في التصوير الطبي",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "X-ray imaging balances diagnostic benefit against radiation dose. The guiding principle is ALARA: as low as reasonably achievable.",
    explain: "Three protections work together: time (shorter exposure), distance (dose falls with the square of distance), and shielding (lead aprons, barriers). Collimation limits the beam to the area of interest, reducing dose and improving image quality. Engineers verify output, timer accuracy and shielding integrity, and staff wear personal dosimeters that are read regularly.",
    facilitation: "يوازن التصوير بالأشعة السينية بين الفائدة التشخيصية وجرعة الإشعاع، والمبدأ الموجه ALARA: أدنى ما يمكن تحقيقه بصورة معقولة. ثلاث حمايات تعمل معًا: الزمن الأقصر، والمسافة إذ تنخفض الجرعة بمربعها، والتدريع بمآزر رصاص وحواجز. تحديد حزمة الأشعة بمنطقة الاهتمام يقلل الجرعة ويحسّن الصورة. يتحقق المهندسون من الخرج ودقة المؤقت وسلامة التدريع ويرتدي العاملون مقاييس جرعة شخصية تُقرأ بانتظام.",
    sentences: [["ALARA means as low as reasonably achievable.", "ALARA تعني أدنى جرعة ممكنة بصورة معقولة."],
      ["Distance is powerful protection from radiation.", "المسافة حماية قوية من الإشعاع."],
      ["Collimation reduces dose and scatter.", "تحديد الحزمة يقلل الجرعة والتشتت."]],
    terms: [["safety", "السلامة"], ["measurement", "القياس"], ["calibration", "المعايرة"], ["maintenance", "الصيانة"]],
    quiz: [{ q: "ALARA stands for dose:", options: ["as large as possible", "as low as reasonably achievable", "always zero"], answer: 1, explain: "أدنى ما يمكن بصورة معقولة." },
      { q: "Doubling distance from source reduces dose to about:", options: ["half", "one quarter", "same"], answer: 1, explain: "قانون التربيع العكسي." }],
    writing: "Write radiation-safety rules for staff entering an X-ray room.",
    speaking: "Explain time, distance and shielding to a new radiographer.",
    summary: "تعلمت مبدأ ALARA والحمايات الثلاث ودور المهندس في التحقق." },
  { id: "bio-lab", en: "Laboratory Analysers: Quality Control and Calibration",
    ar: "محللات المختبر: ضبط الجودة والمعايرة",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Laboratory analysers measure blood and body-fluid analytes. Their results guide treatment, so quality control is run before patient samples, every day.",
    explain: "Calibration sets the relationship between signal and concentration using known standards; quality-control materials then verify that results stay within accepted limits. If QC fails, patient results are not released until the cause is found: reagent, temperature, optics, or sample handling. Precision is checked by repeating the same sample; accuracy by comparing with reference values.",
    facilitation: "تقيس محللات المختبر مواد الدم وسوائل الجسم ونتائجها توجه العلاج، فيُجرى ضبط الجودة قبل عينات المرضى كل يوم. المعايرة تضبط العلاقة بين الإشارة والتركيز بمعايير معروفة، ثم تتحقق مواد ضبط الجودة من بقاء النتائج ضمن حدود مقبولة. إذا فشل ضبط الجودة لا تُصدر نتائج المرضى حتى يُوجد السبب: كاشف أو حرارة أو بصريات أو مناولة عينة. الإحكام بتكرار العينة نفسها والدقة بالمقارنة بقيم مرجعية.",
    sentences: [["Quality control runs before patient samples.", "يُجرى ضبط الجودة قبل عينات المرضى."],
      ["Failed QC stops result release.", "فشل ضبط الجودة يوقف إصدار النتائج."],
      ["Precision is repeatability; accuracy is closeness to truth.", "الإحكام قابلية تكرار، والدقة قرب من الحقيقة."]],
    terms: [["calibration", "المعايرة"], ["accuracy", "الدقة"], ["precision", "الإحكام"], ["measurement", "القياس"]],
    quiz: [{ q: "If QC fails, the laboratory should:", options: ["release results anyway", "stop and find the cause", "repeat only patient samples"], answer: 1, explain: "لا نتائج مرضى حتى يُحل السبب." },
      { q: "Calibration uses:", options: ["unknown samples", "known standards", "water only"], answer: 1, explain: "معايير معروفة التركيز." }],
    writing: "Write a QC failure report: test, expected range, obtained value, cause, action.",
    speaking: "Explain calibration vs quality control in one minute.",
    summary: "تعلمت الفرق بين المعايرة وضبط الجودة وقاعدة إيقاف النتائج عند الفشل." },
  { id: "bio-sterilization", en: "Sterilization, Disinfection and the Autoclave",
    ar: "التعقيم والتطهير وجهاز الأوتوكلاف",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Sterilization destroys all microbial life including spores; disinfection reduces microbes but does not guarantee spore kill. The words are not interchangeable in reports.",
    explain: "Steam sterilizers (autoclaves) use saturated steam under pressure at validated temperature and time combinations. Chemical indicators show exposure; biological indicators prove spore kill. A failed cycle means the load is reprocessed, never released. Engineers check door seals, steam quality, temperature sensors and cycle recording during maintenance.",
    facilitation: "التعقيم يقضي على كل حياة ميكروبية بما فيها الأبواغ، والتطهير يقلل الميكروبات دون ضمان قتل الأبواغ، والكلمتان لا تتبادلان في التقارير. أجهزة التعقيم بالبخار تستخدم بخارًا مشبعًا تحت ضغط بتركيبات حرارة وزمن موثقة. المؤشرات الكيميائية تظهر التعرض والبيولوجية تثبت قتل الأبواغ. الدورة الفاشلة تعني إعادة معالجة الحمولة لا إصدارها. يفحص المهندسون جوانات الباب وجودة البخار وحساسات الحرارة وتسجيل الدورة.",
    sentences: [["Sterilization kills spores; disinfection may not.", "التعقيم يقتل الأبواغ، والتطهير قد لا يفعل."],
      ["A failed cycle means reprocessing the load.", "الدورة الفاشلة تعني إعادة معالجة الحمولة."],
      ["Biological indicators prove spore kill.", "المؤشرات البيولوجية تثبت قتل الأبواغ."]],
    terms: [["sterilization", "التعقيم"], ["safety", "السلامة"], ["sensor", "حساس"], ["maintenance", "الصيانة"]],
    quiz: [{ q: "Sterilization differs from disinfection by:", options: ["colour", "killing spores reliably", "speed only"], answer: 1, explain: "قتل الأبواغ هو الفارق." },
      { q: "Failed autoclave cycle: the load is:", options: ["released", "reprocessed", "labelled sterile"], answer: 1, explain: "إعادة معالجة لا إصدار." }],
    writing: "Write a failed-cycle incident note for the sterilization department.",
    speaking: "Explain sterilization vs disinfection to a new nurse.",
    summary: "تعلمت الفرق بين التعقيم والتطهير ومؤشرات الأوتوكلاف وقاعدة إعادة المعالجة." },
  { id: "bio-electrical-safety", en: "Electrical Safety Testing of Medical Devices",
    ar: "فحص السلامة الكهربائية للأجهزة الطبية",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Patients connected to devices are uniquely vulnerable to small electric currents. Electrical safety testing proves a repaired device is safe to return to service.",
    explain: "Core tests are protective earth continuity, insulation resistance, and earth and patient leakage currents, each with acceptance limits from the applicable standard. Testing follows every repair and is recorded with the device identity, tester, date and measured values — not only pass or fail. A device that fails is tagged out of service until it passes.",
    facilitation: "المرضى المتصلون بالأجهزة معرضون بصورة خاصة لتيارات كهربائية صغيرة، وفحص السلامة الكهربائية يثبت أن الجهاز المصلح آمن للعودة للخدمة. الفحوص الأساسية استمرارية الأرضي الوقائي ومقاومة العزل وتيارات تسرب الأرضي والمريض، لكل منها حدود قبول من المعيار المطبق. يُجرى الفحص بعد كل إصلاح ويُسجل بهوية الجهاز والفاحص والتاريخ والقيم المقاسة لا ناجح/فاشل فقط. الجهاز الفاشل يُوسم خارج الخدمة حتى ينجح.",
    sentences: [["Test after every repair, before return to service.", "افحص بعد كل إصلاح وقبل العودة للخدمة."],
      ["Record measured values, not only pass or fail.", "سجّل القيم المقاسة لا ناجح أو فاشل فقط."],
      ["Failed devices are tagged out of service.", "الأجهزة الفاشلة تُوسم خارج الخدمة."]],
    terms: [["electrical safety", "السلامة الكهربائية"], ["safety", "السلامة"], ["measurement", "القياس"], ["maintenance", "الصيانة"]],
    quiz: [{ q: "Electrical safety testing is required:", options: ["only when new", "after every repair", "once a decade"], answer: 1, explain: "بعد كل إصلاح قبل الخدمة." },
      { q: "A failed device should be:", options: ["used carefully", "tagged out of service", "given to another ward"], answer: 1, explain: "وسم وإخراج من الخدمة." }],
    writing: "Write an electrical-safety test record with values and limits.",
    speaking: "Explain leakage current simply to a hospital manager.",
    summary: "تعلمت فحوص السلامة الكهربائية وحدودها وتوثيقها وقاعدة الوسم." },
  { id: "bio-pm-report", en: "Preventive Maintenance, Troubleshooting and the Technical Report",
    ar: "الصيانة الوقائية واستكشاف الأعطال والتقرير الفني",
    unit: "Unit 6: Authored Clinical Devices", unitAr: "الوحدة السادسة: أجهزة سريرية مؤلفة",
    intro: "Clinical engineering quality is visible in two habits: scheduled preventive maintenance, and reports that another engineer can follow without guessing.",
    explain: "Preventive maintenance is planned by device risk and use: inspection, performance tests, calibration, consumable replacement and documentation. Troubleshooting checks the simplest likely causes first — power, cables, settings, accessories — changing one variable at a time. A complete technical report states the complaint, device identity, checks performed, root cause, parts used, tests after repair, and the return-to-service decision with date and signature.",
    facilitation: "جودة الهندسة السريرية تظهر في عادتين: صيانة وقائية مجدولة وتقارير يستطيع مهندس آخر تتبعها دون تخمين. تُخطط الصيانة الوقائية حسب خطورة الجهاز واستخدامه: فحص واختبارات أداء ومعايرة واستبدال مستهلكات وتوثيق. استكشاف الأعطال يفحص الأبسط والأكثر احتمالًا أولًا — طاقة وكابلات وإعدادات وملحقات — بتغيير متغير واحد في كل مرة. التقرير الفني الكامل يذكر الشكوى وهوية الجهاز والفحوص والسبب الجذري والقطع المستخدمة واختبارات ما بعد الإصلاح وقرار العودة للخدمة بالتاريخ والتوقيع.",
    sentences: [["Check power and cables before opening the device.", "افحص الطاقة والكابلات قبل فتح الجهاز."],
      ["Change one variable at a time.", "غيّر متغيرًا واحدًا في كل مرة."],
      ["A report must state root cause and post-repair tests.", "يجب أن يذكر التقرير السبب الجذري واختبارات ما بعد الإصلاح."]],
    terms: [["preventive maintenance", "الصيانة الوقائية"], ["troubleshooting", "استكشاف الأعطال"], ["maintenance", "الصيانة"], ["calibration", "المعايرة"]],
    quiz: [{ q: "Troubleshooting starts with:", options: ["most expensive part", "simplest likely causes", "full disassembly"], answer: 1, explain: "الأبسط والأكثر احتمالًا أولًا." },
      { q: "A complete technical report includes:", options: ["opinion only", "root cause and post-repair tests", "device colour"], answer: 1, explain: "سبب جذري واختبارات موثقة." }],
    writing: "Write a complete technical report for a repaired patient monitor (10–12 lines).",
    speaking: "Present your preventive-maintenance plan for one department in two minutes.",
    summary: "تعلمت تخطيط الصيانة الوقائية ومنهج استكشاف الأعطال وبنية التقرير الفني الكامل." },
];

function bioLessons(): TasahilLesson[] {
  return BIO_LESSONS_IN.map((b, i) => {
    const terms = b.terms.map(([w, a]) => termCard(w, a, b.en, b.ar,
      { related: b.terms.filter(([x]) => x !== w).map(([x]) => x).join(", ") }));
    return {
      id: `spec-biomedical-engineering-authored-${i + 1}`,
      stage: "specialized", facultyId: "engineering",
      specId: "biomedical-engineering",
      unit: b.unit, unitAr: b.unitAr, titleEn: b.en, titleAr: b.ar,
      minutes: 35,
      objectives: [
        `Explain ${b.en} in clear academic English.`,
        "Use the lesson's clinical-engineering terminology accurately.",
        "Apply the safety and documentation rules in a realistic hospital task.",
      ],
      introEn: b.intro, explanationEn: b.explain, facilitationAr: b.facilitation,
      sentences: b.sentences.map(([en, ar]) => ({ en, ar })),
      terms,
      exercises: [
        ...b.quiz.map((q) => ({ type: "mcq", ...q })),
        ...exercisesFor(terms, b.en, b.ar).slice(0, 2),
      ],
      writingPrompt: b.writing, speakingPrompt: b.speaking,
      summaryAr: b.summary,
    };
  });
}
export const TASAHIL_BIOMEDICAL_AUTHORED = BIO_LESSONS_IN.length;

const SPEC_LESSONS = new Map<string, TasahilLesson[]>();
for (const f of TASAHIL_FACULTIES) for (const s of f.specs) SPEC_LESSONS.set(s.id, specLessons(f, s));
// دروس الهندسة الطبية المؤلفة تُضاف لنفس تخصصها دون حذف الدروس التأسيسية
SPEC_LESSONS.set("biomedical-engineering", [
  ...(SPEC_LESSONS.get("biomedical-engineering") ?? []), ...bioLessons(),
]);

export const tasahilSpecLessons = (specId: string): TasahilLesson[] => SPEC_LESSONS.get(specId) ?? [];
export function tasahilFindSpec(specId: string): { faculty: TasahilFaculty; spec: TasahilSpec } | null {
  for (const f of TASAHIL_FACULTIES) {
    const s = f.specs.find((x) => x.id === specId);
    if (s) return { faculty: f, spec: s };
  }
  return null;
}
const LESSON_MAP = new Map<string, TasahilLesson>();
for (const st of TASAHIL_STAGES) for (const l of st.lessons) LESSON_MAP.set(l.id, l);
for (const lessons of SPEC_LESSONS.values()) for (const l of lessons) LESSON_MAP.set(l.id, l);
export function tasahilFindLesson(lessonId: string): TasahilLesson | null {
  return LESSON_MAP.get(lessonId) ?? null;
}
export const TASAHIL_TOTALS = {
  faculties: TASAHIL_FACULTIES.length,
  specs: TASAHIL_FACULTIES.reduce((n, f) => n + f.specs.length, 0),
  subfields: TASAHIL_FACULTIES.reduce((n, f) => n + f.specs.reduce((m, s) => m + s.subs.length, 0), 0),
  lessons: TASAHIL_STAGES.reduce((n, s) => n + s.lessons.length, 0)
    + [...SPEC_LESSONS.values()].reduce((n, l) => n + l.length, 0),
};

// ============================================================
// الهيكل الجامعي الجديد (2026-12-27): تصنيفات ← كليات ← أقسام ←
// تخصصات ← مقررات ← وحدات ← دروس. يُبنى فوق المحتوى الحالي نفسه
// دون حذف أو تكرار: دروس التخصصات السابقة هي الدروس المنشورة،
// والموضوعات المتقدمة التي لم تُكتب بعد تظهر «قيد الإعداد» بصراحة.
// ============================================================

export interface TasahilDeptNode {
  id: string; en: string; ar: string;
  specId: string; // التخصص الأصلي صاحب الدروس المنشورة
  subIndex: number; // -1: القسم هو تخصص أصلي كامل بفروعه
}
export interface TasahilFacultyNode {
  id: string; categoryId: string; groupAr: string;
  en: string; ar: string; descAr: string; icon: string;
  specIds: string[]; departments: TasahilDeptNode[];
}
export interface TasahilCategory {
  id: string; en: string; ar: string; descAr: string; icon: string;
  faculties: TasahilFacultyNode[];
}

const specOf = (id: string): TasahilSpec => {
  const found = tasahilFindSpec(id);
  if (!found) throw new Error(`tasahil spec missing: ${id}`);
  return found.spec;
};
const deptFromSub = (specId: string, subEn: string, en?: string, ar?: string): TasahilDeptNode => {
  const s = specOf(specId);
  const i = s.subs.findIndex((x) => x.en === subEn);
  if (i < 0) throw new Error(`tasahil sub missing: ${specId}/${subEn}`);
  const sub = s.subs[i] as { en: string; ar: string };
  return { id: `${specId}--${slug(sub.en)}`, en: en ?? sub.en, ar: ar ?? sub.ar, specId, subIndex: i };
};
const deptsFromSpec = (specId: string): TasahilDeptNode[] =>
  specOf(specId).subs.map((sub) => deptFromSub(specId, sub.en));
const deptFromSpec = (specId: string, en?: string, ar?: string): TasahilDeptNode => {
  const s = specOf(specId);
  return { id: `dept-${specId}`, en: en ?? s.en, ar: ar ?? s.ar, specId, subIndex: -1 };
};
const node = (
  id: string, categoryId: string, groupAr: string, en: string, ar: string,
  icon: string, specIds: string[], departments?: TasahilDeptNode[], descAr?: string,
): TasahilFacultyNode => ({
  id, categoryId, groupAr, en, ar, icon, specIds,
  departments: departments ?? specIds.flatMap(deptsFromSpec),
  descAr: descAr ?? `الإنجليزية الأكاديمية والمهنية في ${ar.replace(/^كلية /, "")}: أقسامها وتخصصاتها الدقيقة ومقرراتها ومصطلحاتها ومراجعها.`,
});
const facultyFromSpec = (
  specId: string, categoryId: string, groupAr: string, icon: string,
  over: { id?: string; en?: string; ar?: string; extraDepts?: TasahilDeptNode[]; descAr?: string } = {},
): TasahilFacultyNode => {
  const s = specOf(specId);
  return node(over.id ?? specId, categoryId, groupAr, over.en ?? s.en,
    over.ar ?? `كلية ${s.ar}`, icon, [specId],
    [...deptsFromSpec(specId), ...(over.extraDepts ?? [])], over.descAr);
};

const ENG = "engineering-faculties";
const MED = "medical-faculties";
const ART = "arts-faculties";
const G_ENG = "الكليات الهندسية والتكنولوجية";
const G_MED = "الكليات الطبية والصحية";

const MEDICINE_DEPTS: TasahilDeptNode[] = [
  deptFromSub("human-medicine", "Human Anatomy", "Anatomy", "التشريح"),
  deptFromSub("human-medicine", "Physiology", "Physiology", "علم وظائف الأعضاء"),
  deptFromSub("chemistry", "Biochemistry", "Biochemistry", "الكيمياء الحيوية"),
  deptFromSub("medical-laboratory-sciences", "Histopathology Techniques", "Histology", "علم الأنسجة"),
  deptFromSpec("pathology", "Pathology", "علم الأمراض"),
  deptFromSub("pharmacy", "Pharmacology", "Pharmacology", "علم الأدوية"),
  deptFromSub("medical-laboratory-sciences", "Microbiology", "Microbiology", "علم الأحياء الدقيقة"),
  deptFromSub("medical-laboratory-sciences", "Immunology", "Immunology", "علم المناعة"),
  deptFromSpec("internal-medicine", "Internal Medicine", "الطب الباطني"),
  deptFromSpec("general-surgery", "General Surgery", "الجراحة العامة"),
  deptFromSpec("pediatrics", "Pediatrics", "طب الأطفال"),
  deptFromSpec("obstetrics-and-gynecology", "Obstetrics and Gynecology", "النساء والتوليد"),
  deptFromSpec("cardiology", "Cardiology", "طب القلب"),
  deptFromSpec("neurology", "Neurology", "طب الأعصاب"),
  deptFromSpec("dermatology", "Dermatology", "طب الجلد"),
  deptFromSpec("ophthalmology", "Ophthalmology", "طب العيون"),
  deptFromSpec("ent", "ENT", "الأنف والأذن والحنجرة"),
  deptFromSpec("orthopedics", "Orthopedics", "جراحة العظام"),
  deptFromSpec("emergency-medicine", "Emergency Medicine", "طب الطوارئ"),
  deptFromSpec("anesthesiology", "Anesthesiology", "التخدير"),
  deptFromSpec("radiology", "Radiology", "الأشعة والتصوير الطبي"),
  deptFromSpec("psychiatry", "Psychiatry", "الطب النفسي"),
  deptFromSpec("oncology", "Oncology", "علم الأورام"),
  deptFromSpec("nephrology", "Nephrology", "طب الكلى"),
  deptFromSpec("urology", "Urology", "المسالك البولية"),
  deptFromSpec("pulmonology", "Pulmonology", "طب الصدر"),
  deptFromSpec("gastroenterology", "Gastroenterology", "الجهاز الهضمي"),
];

const LAW_DEPTS: TasahilDeptNode[] = [
  deptFromSub("public-law", "Constitutional Law", "Constitutional Law", "القانون الدستوري"),
  deptFromSub("public-law", "Criminal Law", "Criminal Law", "القانون الجنائي"),
  deptFromSub("private-law", "Civil Law", "Civil Law", "القانون المدني"),
  deptFromSub("international-and-commercial-law", "Commercial Law", "Commercial Law", "القانون التجاري"),
  deptFromSub("international-and-commercial-law", "International Law", "International Law", "القانون الدولي"),
  deptFromSub("public-law", "Administrative Law", "Administrative Law", "القانون الإداري"),
  deptFromSub("private-law", "Contract Law", "Contract Law", "قانون العقود"),
  deptFromSub("international-and-commercial-law", "Corporate Law", "Corporate Law", "قانون الشركات"),
  deptFromSub("private-law", "Labor Law", "Labor Law", "قانون العمل"),
  deptFromSub("private-law", "Family Law", "Family Law", "قانون الأسرة"),
  deptFromSub("public-law", "Human Rights Law", "Human Rights Law", "قانون حقوق الإنسان"),
  deptFromSub("international-and-commercial-law", "Environmental Law", "Environmental Law", "القانون البيئي"),
  deptFromSub("public-law", "Criminal Procedure", "Criminal Procedure", "الإجراءات الجنائية"),
  deptFromSub("private-law", "Civil Procedure", "Civil Procedure", "الإجراءات المدنية"),
  deptFromSub("legal-practice-and-research", "Legal Research", "Legal Research", "البحث القانوني"),
  deptFromSub("legal-practice-and-research", "Legal Writing", "Legal Writing", "الكتابة القانونية"),
];

export const TASAHIL_CATEGORIES: TasahilCategory[] = [
  {
    id: ENG, en: "ENGINEERING & TECHNOLOGY FACULTIES", ar: G_ENG, icon: "engineering",
    descAr: "كليات الهندسة والتقنية: من الهندسة الطبية الحيوية إلى الذكاء الاصطناعي وتقنية المعلومات، كل كلية بأقسامها وتخصصاتها ومقرراتها.",
    faculties: (TASAHIL_FACULTIES.find((f) => f.id === "engineering")?.specs ?? [])
      .map((s) => s.id === "biomedical-engineering"
        ? node(s.id, ENG, G_ENG, s.en, "كلية الهندسة الطبية الحيوية", "engineering", [s.id], [
            deptFromSub(s.id, "Medical Instrumentation", "Medical Devices and Equipment", "الأجهزة والمعدات الطبية"),
            deptFromSub(s.id, "Medical Imaging", "Medical Imaging", "التصوير الطبي"),
            deptFromSub(s.id, "Biomedical Electronics", "Medical Electronics", "الإلكترونيات الطبية"),
            deptFromSub(s.id, "Clinical Engineering", "Clinical Engineering", "الهندسة السريرية"),
            deptFromSub(s.id, "Medical Equipment Maintenance", "Medical Equipment Maintenance", "صيانة الأجهزة الطبية"),
            deptFromSub(s.id, "Biomaterials", "Biomaterials", "المواد الحيوية"),
            deptFromSub(s.id, "Biomechanics", "Biomechanics", "الميكانيكا الحيوية"),
            deptFromSub(s.id, "Rehabilitation Engineering", "Rehabilitation Engineering", "هندسة التأهيل"),
            deptFromSub(s.id, "Medical Physics", "Medical Physics", "الفيزياء الطبية"),
            deptFromSub(s.id, "Healthcare Technology", "Healthcare Technology", "تقنيات الرعاية الصحية"),
            deptFromSub(s.id, "Medical Device Design", "Medical Device Design", "تصميم الأجهزة الطبية"),
            deptFromSub(s.id, "Laboratory Equipment", "Medical Laboratory Devices", "أجهزة المختبرات الطبية"),
          ])
        : facultyFromSpec(s.id, ENG, G_ENG, "engineering")),
  },
  {
    id: MED, en: "MEDICAL & HEALTH SCIENCES FACULTIES", ar: G_MED, icon: "medicine",
    descAr: "كليات الطب والعلوم الصحية: الطب والجراحة بأقسامه السريرية والأساسية، وطب الأسنان والصيدلة والتمريض والمختبرات وغيرها.",
    faculties: [
      node("medicine-and-surgery", MED, G_MED, "Medicine and Surgery", "كلية الطب والجراحة", "medicine",
        ["medicine-and-surgery", "human-medicine"], MEDICINE_DEPTS,
        "كلية الطب والجراحة مقسمة إلى أقسام أساسية وسريرية واضحة: التشريح ووظائف الأعضاء حتى القلب والأعصاب والطوارئ، كل قسم بتخصصاته ومقرراته."),
      facultyFromSpec("dentistry", MED, G_MED, "medicine", { ar: "كلية طب الأسنان" }),
      facultyFromSpec("pharmacy", MED, G_MED, "medicine", { ar: "كلية الصيدلة" }),
      facultyFromSpec("physiotherapy", MED, G_MED, "medicine", { ar: "كلية العلاج الطبيعي" }),
      facultyFromSpec("nursing", MED, G_MED, "medicine", { ar: "كلية التمريض" }),
      facultyFromSpec("medical-laboratory-sciences", MED, G_MED, "medicine", { ar: "كلية علوم المختبرات الطبية" }),
      facultyFromSpec("radiology", MED, G_MED, "medicine", { ar: "كلية الأشعة والتصوير الطبي" }),
      facultyFromSpec("public-health", MED, G_MED, "medicine", { ar: "كلية الصحة العامة" }),
      facultyFromSpec("nutrition", MED, G_MED, "medicine", { ar: "كلية التغذية" }),
      facultyFromSpec("veterinary-medicine", MED, G_MED, "medicine", { ar: "كلية الطب البيطري" }),
      node("health-sciences", MED, G_MED, "Health Sciences", "كلية العلوم الصحية", "medicine",
        ["public-health"],
        [...deptsFromSpec("public-health"), deptFromSub("nursing", "Community Health Nursing", "Community Health Nursing", "تمريض صحة المجتمع")],
        "العلوم الصحية التطبيقية: الوبائيات وتعزيز الصحة وصحة البيئة والمجتمع وإدارة الخدمات الصحية."),
      node("anesthesia-intensive-care", MED, G_MED, "Anesthesia and Intensive Care", "كلية التخدير والعناية المكثفة", "medicine",
        ["anesthesiology", "emergency-medicine"],
        [...deptsFromSpec("anesthesiology"),
          deptFromSub("anesthesiology", "Intensive Care Basics", "Intensive Care", "العناية المكثفة"),
          deptFromSub("emergency-medicine", "Resuscitation", "Resuscitation", "الإنعاش")],
        "التخدير العام والناحي وتدبير مجرى الهواء والألم والعناية المكثفة والإنعاش."),
    ],
  },
  {
    id: ART, en: "ARTS, HUMANITIES & SCIENCES FACULTIES", ar: "الكليات الأدبية والعلمية والإدارية", icon: "arts",
    descAr: "كليات الإدارة والاقتصاد والقانون والسياسة والعلوم الأساسية والإنسانية واللغات والإعلام والزراعة والبيئة.",
    faculties: [
      // كليات الإدارة والاقتصاد
      facultyFromSpec("business-administration", ART, "كليات الإدارة والاقتصاد", "business",
        { extraDepts: [deptFromSpec("strategic-management"), deptFromSpec("entrepreneurship")] }),
      facultyFromSpec("economics", ART, "كليات الإدارة والاقتصاد", "business"),
      facultyFromSpec("accounting", ART, "كليات الإدارة والاقتصاد", "business"),
      node("finance-and-banking", ART, "كليات الإدارة والاقتصاد", "Finance and Banking", "كلية العلوم المالية والمصرفية", "business",
        ["finance", "banking"],
        [...deptsFromSpec("finance"), ...deptsFromSpec("banking"),
          deptFromSpec("investment"), deptFromSpec("auditing"),
          deptFromSpec("risk-management"), deptFromSpec("financial-management")]),
      facultyFromSpec("marketing", ART, "كليات الإدارة والاقتصاد", "business",
        { extraDepts: [deptFromSpec("digital-marketing")] }),
      facultyFromSpec("human-resources", ART, "كليات الإدارة والاقتصاد", "business"),
      facultyFromSpec("project-management", ART, "كليات الإدارة والاقتصاد", "business"),
      node("commerce", ART, "كليات الإدارة والاقتصاد", "Commerce", "كلية التجارة", "business",
        ["international-business", "supply-chain-management"],
        [...deptsFromSpec("international-business"), ...deptsFromSpec("supply-chain-management")]),
      facultyFromSpec("management-information-systems", ART, "كليات الإدارة والاقتصاد", "business",
        { extraDepts: [deptFromSpec("business-analytics")] }),
      // كليات القانون والسياسة
      node("law", ART, "كليات القانون والسياسة", "Law", "كلية القانون", "law",
        ["public-law", "private-law", "international-and-commercial-law", "legal-practice-and-research"],
        LAW_DEPTS,
        "كلية القانون بأقسامها الستة عشر: الدستوري والجنائي والمدني والتجاري والدولي وغيرها. الأنظمة القانونية تختلف بين الدول، ولا يُقدَّم قانون دولة على أنه قانون عالمي؛ وعند دراسة نص قانوني محدد يُذكر اسم الدولة ومصدره وتاريخ آخر تحديث."),
      facultyFromSpec("political-science", ART, "كليات القانون والسياسة", "law"),
      node("international-relations", ART, "كليات القانون والسياسة", "International Relations", "كلية العلاقات الدولية", "law",
        ["political-science"],
        [deptFromSub("political-science", "International Relations"),
          deptFromSub("international-and-commercial-law", "International Law"),
          deptFromSub("political-science", "Diplomacy"),
          deptFromSub("political-science", "Comparative Politics")]),
      node("diplomatic-studies", ART, "كليات القانون والسياسة", "Diplomatic Studies", "كلية الدراسات الدبلوماسية", "law",
        ["political-science"],
        [deptFromSub("political-science", "Diplomacy", "Diplomacy", "الدبلوماسية"),
          deptFromSub("political-science", "International Relations", "International Relations", "العلاقات الدولية"),
          deptFromSub("political-science", "Political Systems", "Political Systems", "النظم السياسية"),
          deptFromSub("political-science", "Public Policy", "Public Policy", "السياسة العامة")]),
      // كليات العلوم الأساسية
      facultyFromSpec("mathematics", ART, "كليات العلوم الأساسية", "science"),
      facultyFromSpec("physics", ART, "كليات العلوم الأساسية", "science"),
      facultyFromSpec("chemistry", ART, "كليات العلوم الأساسية", "science"),
      facultyFromSpec("biology", ART, "كليات العلوم الأساسية", "science", { ar: "كلية الأحياء" }),
      facultyFromSpec("statistics", ART, "كليات العلوم الأساسية", "science"),
      facultyFromSpec("geology", ART, "كليات العلوم الأساسية", "science"),
      facultyFromSpec("environmental-science", ART, "كليات العلوم الأساسية", "science", { ar: "كلية العلوم البيئية" }),
      // كليات العلوم الإنسانية والاجتماعية
      facultyFromSpec("psychology", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities"),
      facultyFromSpec("sociology", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities"),
      facultyFromSpec("history", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities"),
      facultyFromSpec("geography", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities"),
      facultyFromSpec("philosophy", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities"),
      facultyFromSpec("anthropology", ART, "كليات العلوم الإنسانية والاجتماعية", "humanities", { ar: "كلية الأنثروبولوجيا" }),
      facultyFromSpec("education", ART, "كليات العلوم الإنسانية والاجتماعية", "education", { ar: "كلية التربية" }),
      node("educational-sciences", ART, "كليات العلوم الإنسانية والاجتماعية", "Educational Sciences", "كلية العلوم التربوية", "education",
        ["educational-psychology", "curriculum-development", "teaching-methods", "special-education"],
        [deptFromSpec("educational-psychology"), deptFromSpec("curriculum-development"),
          deptFromSpec("teaching-methods"), deptFromSpec("special-education")]),
      // كليات اللغات والإعلام
      node("languages-and-translation", ART, "كليات اللغات والإعلام", "Languages and Translation", "كلية اللغات والترجمة", "language",
        ["translation"], [...deptsFromSpec("translation"), deptFromSpec("linguistics")]),
      node("english-language", ART, "كليات اللغات والإعلام", "English Language", "كلية اللغة الإنجليزية", "language",
        ["linguistics", "english-literature"], deptsFromSpec("linguistics")),
      facultyFromSpec("arabic-language-and-literature", ART, "كليات اللغات والإعلام", "language",
        { id: "arabic-language", en: "Arabic Language", ar: "كلية اللغة العربية" }),
      facultyFromSpec("english-literature", ART, "كليات اللغات والإعلام", "language", { ar: "كلية الأدب الإنجليزي" }),
      facultyFromSpec("media-studies", ART, "كليات اللغات والإعلام", "language", { id: "media", en: "Media", ar: "كلية الإعلام" }),
      facultyFromSpec("journalism", ART, "كليات اللغات والإعلام", "language", { ar: "كلية الصحافة" }),
      facultyFromSpec("communication", ART, "كليات اللغات والإعلام", "language", { id: "mass-communication", en: "Mass Communication", ar: "كلية الاتصال الجماهيري" }),
      facultyFromSpec("linguistics", ART, "كليات اللغات والإعلام", "language", { id: "linguistic-studies", en: "Linguistic Studies", ar: "كلية الدراسات اللغوية" }),
      // كليات الزراعة والبيئة
      facultyFromSpec("agronomy", ART, "كليات الزراعة والبيئة", "agriculture", { id: "agricultural-sciences", en: "Agricultural Sciences", ar: "كلية العلوم الزراعية" }),
      facultyFromSpec("agricultural-engineering", ART, "كليات الزراعة والبيئة", "agriculture"),
      facultyFromSpec("animal-production", ART, "كليات الزراعة والبيئة", "agriculture"),
      facultyFromSpec("plant-sciences", ART, "كليات الزراعة والبيئة", "agriculture"),
      facultyFromSpec("food-science", ART, "كليات الزراعة والبيئة", "agriculture", { ar: "كلية علوم الأغذية" }),
      facultyFromSpec("forestry", ART, "كليات الزراعة والبيئة", "agriculture", { ar: "كلية الغابات" }),
    ],
  },
];

export const tasahilFacultyNode = (id: string): { category: TasahilCategory; faculty: TasahilFacultyNode } | null => {
  for (const category of TASAHIL_CATEGORIES) {
    const faculty = category.faculties.find((f) => f.id === id);
    if (faculty) return { category, faculty };
  }
  return null;
};

// دروس متقدمة قيد الإعداد لكل قسم: هيكل كامل معلن بصراحة، لا يُعرض كمكتمل
export const TASAHIL_IN_PREP: { en: (d: string) => string; ar: (d: string) => string }[] = [
  { en: (d) => `Advanced Concepts and Theories in ${d}`, ar: (d) => `المفاهيم والنظريات المتقدمة في ${d}` },
  { en: (d) => `Specialized Topics in ${d}`, ar: (d) => `موضوعات متخصصة في ${d}` },
  { en: (d) => `Practical Applications and Projects in ${d}`, ar: (d) => `التطبيقات العملية والمشاريع في ${d}` },
  { en: (d) => `Reading Advanced References in ${d}`, ar: (d) => `قراءة المراجع المتقدمة في ${d}` },
  { en: (d) => `Research Writing in ${d}`, ar: (d) => `كتابة الأبحاث والتقارير في ${d}` },
  { en: (d) => `Comprehensive Review and Final Assessment in ${d}`, ar: (d) => `المراجعة الشاملة والاختبار النهائي في ${d}` },
];

export interface TasahilLessonRef {
  id: string; titleEn: string; titleAr: string; minutes: number;
  unit: string; unitAr: string; status: "published" | "in_preparation";
}
export interface TasahilCourseNode {
  id: string; en: string; ar: string; descAr: string;
  units: { en: string; ar: string; lessons: TasahilLessonRef[] }[];
}
const refOf = (l: TasahilLesson): TasahilLessonRef => ({
  id: l.id, titleEn: l.titleEn, titleAr: l.titleAr, minutes: l.minutes,
  unit: l.unit, unitAr: l.unitAr, status: "published",
});

export interface TasahilSpecializationNode {
  id: string; en: string; ar: string; descAr: string; subIndex: number;
}
/** تخصصات القسم: مستوى مستقل بين القسم والمقررات */
export function tasahilDeptSpecializations(dept: TasahilDeptNode): TasahilSpecializationNode[] {
  if (dept.subIndex >= 0) {
    return [{
      id: `${dept.id}--specialization`,
      en: `${dept.en} Specialization`, ar: `تخصص ${dept.ar}`,
      descAr: `التخصص الدقيق في ${dept.ar}: مقرراته ووحداته ودروسه المنشورة وقيد الإعداد، من الأساسيات حتى البحث والممارسة المهنية.`,
      subIndex: dept.subIndex,
    }];
  }
  const spec = specOf(dept.specId);
  return spec.subs.map((sub, i) => ({
    id: `${dept.id}--spec-${slug(sub.en)}`,
    en: `${sub.en} Specialization`, ar: `تخصص ${sub.ar}`,
    descAr: `التخصص الدقيق في ${sub.ar} ضمن قسم ${dept.ar}: مقرراته ووحداته ودروسه من الأساسيات حتى الممارسة المهنية.`,
    subIndex: i,
  }));
}

/** مقررات تخصص قسم: أساسيات الكلية + مقرر القسم التخصصي + البحث والممارسة المهنية */
export function tasahilDeptCourses(dept: TasahilDeptNode, specializationSubIndex?: number): TasahilCourseNode[] {
  const lessons = tasahilSpecLessons(dept.specId);
  const spec = specOf(dept.specId);
  const core = lessons.slice(0, 3);
  const deptLessons = specializationSubIndex !== undefined && specializationSubIndex >= 0
    ? lessons.slice(3 + specializationSubIndex, 4 + specializationSubIndex)
    : dept.subIndex >= 0
      ? lessons.slice(3 + dept.subIndex, 4 + dept.subIndex)
      : lessons.slice(3, 3 + spec.subs.length);
  const prof = lessons.slice(3 + spec.subs.length);
  const byUnit = (ls: TasahilLesson[]) => {
    const units: { en: string; ar: string; lessons: TasahilLessonRef[] }[] = [];
    for (const l of ls) {
      let u = units.find((x) => x.en === l.unit);
      if (!u) { u = { en: l.unit, ar: l.unitAr, lessons: [] }; units.push(u); }
      u.lessons.push(refOf(l));
    }
    return units;
  };
  return [
    {
      id: `${dept.id}--foundations`,
      en: `English Foundations for ${spec.en}`, ar: `أساسيات إنجليزية ${spec.ar}`,
      descAr: "مقدمة المجال ومفاهيمه الأساسية ومصطلحاته العلمية وقراءة نصوصه الأكاديمية — مقرر مشترك بين أقسام الكلية.",
      units: byUnit(core),
    },
    {
      id: `${dept.id}--specialized`,
      en: `${dept.en} — Specialized English`, ar: `${dept.ar} — الإنجليزية التخصصية`,
      descAr: "المقرر التخصصي للقسم: دروس منشورة الآن، وموضوعات متقدمة معلنة قيد الإعداد تُنشر تباعًا بعد مراجعتها.",
      units: [
        { en: `Unit 1: Introduction to ${dept.en}`, ar: `الوحدة الأولى: مقدمة ${dept.ar}`, lessons: deptLessons.map(refOf) },
        {
          en: `Unit 2: Advanced ${dept.en}`, ar: `الوحدة الثانية: ${dept.ar} المتقدم`,
          lessons: TASAHIL_IN_PREP.map((t, i) => ({
            id: `inprep-${dept.id}-${i + 1}`, titleEn: t.en(dept.en), titleAr: t.ar(dept.ar),
            minutes: 30, unit: `Unit 2: Advanced ${dept.en}`, unitAr: `الوحدة الثانية: ${dept.ar} المتقدم`,
            status: "in_preparation" as const,
          })),
        },
      ],
    },
    {
      id: `${dept.id}--professional`,
      en: `Research and Professional Practice in ${spec.en}`, ar: `البحث والممارسة المهنية في ${spec.ar}`,
      descAr: "قراءة المراجع وكتابة التقارير والأبحاث والتواصل المهني ودراسات الحالة وحل المشكلات والمراجعة الشاملة.",
      units: byUnit(prof),
    },
  ];
}

export const tasahilFacultyPublishedCount = (f: TasahilFacultyNode): number => {
  const ids = new Set<string>();
  for (const specId of new Set([...f.specIds, ...f.departments.map((d) => d.specId)])) {
    for (const l of tasahilSpecLessons(specId)) ids.add(l.id);
  }
  return ids.size;
};
export const tasahilFacultyInPrepCount = (f: TasahilFacultyNode): number =>
  f.departments.length * TASAHIL_IN_PREP.length;

/** موقع الدرس داخل الهيكل: تصنيف ← كلية ← قسم ← مقرر */
export function tasahilLessonPath(lessonId: string): string[] {
  for (const st of TASAHIL_STAGES) {
    if (st.lessons.some((l) => l.id === lessonId)) return ["أكاديمية تساهيل العلمي", st.ar];
  }
  for (const category of TASAHIL_CATEGORIES) {
    for (const faculty of category.faculties) {
      for (const dept of faculty.departments) {
        for (const course of tasahilDeptCourses(dept)) {
          if (course.units.some((u) => u.lessons.some((l) => l.id === lessonId))) {
            const specNode = tasahilDeptSpecializations(dept)[0];
            return [category.ar, faculty.ar, `قسم ${dept.ar}`, specNode?.ar ?? `تخصص ${dept.ar}`, course.ar];
          }
        }
      }
    }
  }
  return ["أكاديمية تساهيل العلمي"];
}

export interface TasahilSearchResult {
  kind: "category" | "faculty" | "department" | "specialization" | "course" | "lesson" | "term" | "stage_lesson";
  titleEn: string; titleAr: string; pathAr: string;
  categoryId: string; facultyId: string; deptId: string; lessonId: string; specId: string;
  specializationId: string;
  status: "published" | "in_preparation";
}
/** بحث ذكي بالعربية والإنجليزية في الكليات والأقسام والمقررات والدروس والمصطلحات */
export function tasahilSearch(query: string): TasahilSearchResult[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hit = (en: string, ar: string) => en.toLowerCase().includes(q) || ar.includes(query.trim());
  const out: (TasahilSearchResult & { rank: number })[] = [];
  const push = (r: TasahilSearchResult, rank: number) => out.push({ ...r, rank });
  for (const st of TASAHIL_STAGES) {
    for (const l of st.lessons) {
      if (hit(l.titleEn, l.titleAr)) push({
        kind: "stage_lesson", titleEn: l.titleEn, titleAr: l.titleAr,
        pathAr: `أكاديمية تساهيل ← ${st.ar} ← ${l.titleAr}`,
        categoryId: "", facultyId: "", deptId: "", lessonId: l.id, specId: "", specializationId: "", status: "published",
      }, 3);
    }
  }
  const seenLessons = new Set<string>();
  const seenTerms = new Set<string>();
  for (const category of TASAHIL_CATEGORIES) {
    if (hit(category.en, category.ar)) push({
      kind: "category", titleEn: category.en, titleAr: category.ar, pathAr: category.ar,
      categoryId: category.id, facultyId: "", deptId: "", lessonId: "", specId: "", specializationId: "", status: "published",
    }, 1);
    for (const faculty of category.faculties) {
      const fPath = `${category.ar} ← ${faculty.ar}`;
      if (hit(faculty.en, faculty.ar)) push({
        kind: "faculty", titleEn: faculty.en, titleAr: faculty.ar, pathAr: fPath,
        categoryId: category.id, facultyId: faculty.id, deptId: "", lessonId: "",
        specId: faculty.specIds[0] ?? "", specializationId: "", status: "published",
      }, 1);
      for (const dept of faculty.departments) {
        const dPath = `${fPath} ← قسم ${dept.ar}`;
        if (hit(dept.en, dept.ar)) push({
          kind: "department", titleEn: dept.en, titleAr: dept.ar, pathAr: dPath,
          categoryId: category.id, facultyId: faculty.id, deptId: dept.id, lessonId: "",
          specId: dept.specId, specializationId: "", status: "published",
        }, 2);
        for (const specNode of tasahilDeptSpecializations(dept)) {
          if (hit(specNode.en, specNode.ar)) push({
            kind: "specialization", titleEn: specNode.en, titleAr: specNode.ar,
            pathAr: `${dPath} ← ${specNode.ar}`,
            categoryId: category.id, facultyId: faculty.id, deptId: dept.id, lessonId: "",
            specId: dept.specId, specializationId: specNode.id, status: "published",
          }, 2);
        }
        const specLabel = tasahilDeptSpecializations(dept)[0]?.ar ?? `تخصص ${dept.ar}`;
        const sPath = `${dPath} ← ${specLabel}`;
        for (const course of tasahilDeptCourses(dept)) {
          if (hit(course.en, course.ar)) push({
            kind: "course", titleEn: course.en, titleAr: course.ar, pathAr: `${sPath} ← ${course.ar}`,
            categoryId: category.id, facultyId: faculty.id, deptId: dept.id, lessonId: "",
            specId: dept.specId,
            specializationId: tasahilDeptSpecializations(dept)[0]?.id ?? "", status: "published",
          }, 3);
          for (const unit of course.units) {
            for (const l of unit.lessons) {
              if (seenLessons.has(l.id)) continue;
              const lesson = l.status === "published" ? tasahilFindLesson(l.id) : null;
              const termHit = lesson?.terms.find((t) => t.word.toLowerCase() === q || t.ar === query.trim());
              if (hit(l.titleEn, l.titleAr)) {
                seenLessons.add(l.id);
                push({
                  kind: "lesson", titleEn: l.titleEn, titleAr: l.titleAr,
                  pathAr: `${sPath} ← ${course.ar} ← ${l.titleAr}`,
                  categoryId: category.id, facultyId: faculty.id, deptId: dept.id, lessonId: l.id,
                  specId: dept.specId,
                  specializationId: tasahilDeptSpecializations(dept)[0]?.id ?? "", status: l.status,
                }, l.status === "published" ? 2 : 5);
              } else if (termHit && !seenTerms.has(`${termHit.word}|${faculty.id}`)) {
                seenLessons.add(l.id);
                seenTerms.add(`${termHit.word}|${faculty.id}`);
                push({
                  kind: "term", titleEn: termHit.word, titleAr: termHit.ar,
                  pathAr: `${sPath} ← ${course.ar} ← ${termHit.word}`,
                  categoryId: category.id, facultyId: faculty.id, deptId: dept.id, lessonId: l.id,
                  specId: dept.specId,
                  specializationId: tasahilDeptSpecializations(dept)[0]?.id ?? "", status: "published",
                }, 0);
              }
            }
          }
        }
      }
    }
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, 30)
    .map(({ rank: _rank, ...r }) => r);
}

export const TASAHIL_TREE_TOTALS = {
  categories: TASAHIL_CATEGORIES.length,
  faculties: TASAHIL_CATEGORIES.reduce((n, c) => n + c.faculties.length, 0),
  departments: TASAHIL_CATEGORIES.reduce((n, c) => n + c.faculties.reduce((m, f) => m + f.departments.length, 0), 0),
  publishedLessons: TASAHIL_TOTALS.lessons,
  inPrepLessons: TASAHIL_CATEGORIES.reduce((n, c) =>
    n + c.faculties.reduce((m, f) => m + tasahilFacultyInPrepCount(f), 0), 0),
};
