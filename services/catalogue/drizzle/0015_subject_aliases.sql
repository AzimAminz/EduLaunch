-- Names ePanduan writes for subjects the catalogue already has, so the requirement reader matches them
-- (found by the requirement reading evaluation, apps/web/eval). Adds each alias once.
UPDATE "catalogue"."subject" SET "aliases" = array_append("aliases", 'Basic Engineering')
WHERE "subject_name" = 'Asas Kejuruteraan (Matrikulasi)' AND NOT ('Basic Engineering' = ANY("aliases"));--> statement-breakpoint
UPDATE "catalogue"."subject" SET "aliases" = array_append("aliases", 'Pendidikan Al-Quran dan Al-Sunnah')
WHERE "subject_name" = 'Pendidikan Al-Quran dan As-Sunnah' AND NOT ('Pendidikan Al-Quran dan Al-Sunnah' = ANY("aliases"));
