-- الرقم الافتراضي القديم أُزيل من تعريف الجدول نفسه؛ لا قيمة مضمّنة هنا.
UPDATE level_configs SET whatsapp = '' WHERE whatsapp <> '' AND length(whatsapp) = 10 AND whatsapp LIKE '01%';
