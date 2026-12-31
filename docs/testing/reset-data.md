# Reset dan isi semula data (komputer pembangunan sahaja)

Reset memadam semua rekod dan semua akaun. Struktur pangkalan data kekal. Skrip menolak pelayan yang bukan di komputer sendiri.

1. Buat backup di luar folder projek, kemudian cuba pulihkannya untuk memastikan ia boleh digunakan:

   ```bash
   docker exec supabase_db_edulaunch pg_dump -U postgres -Fc postgres > ../EduLaunch-backups/<tarikh>/database.dump
   ```

2. Lihat apa yang akan dipadam, kemudian padam. Backup mesti kurang daripada sehari:

   ```bash
   node tools/scripts/reset-data.mjs --backup <fail backup>
   node tools/scripts/reset-data.mjs --backup <fail backup> --yes
   ```

3. Masukkan 30 soalan ujian minat daripada `services/profile/drizzle/0013_interest_test_mini_ip.sql` dan kemudian `services/profile/drizzle/0018_plain_interest_questions.sql` (ayat yang lebih mudah), dengan log masuk pangkalan data servis profile.

4. Isi data asas (dari `services/catalogue`), kemudian akaun:

   ```bash
   pnpm reference:load   # bidang, NEC, subjek, aktiviti
   pnpm masco:load       # pekerjaan MASCO
   pnpm form4:load       # draf Tingkatan 4 dan Kolej Vokasional
   cd ../.. && pnpm db:seed:demo                  # admin
   node tools/scripts/seed-test-students.mjs      # 15 pelajar ujian
   ```

   Jangan guna `pnpm db:seed` untuk data sebenar: ia turut memasukkan institusi "Contoh".

5. Log masuk sebagai admin, tambah setiap universiti dan baca programnya dari tab Import. Semua masuk sebagai draf.

6. Semak dan terbitkan program, kemudian bina indeks Tanya AI dengan `pnpm ai:index`.

Akaun pelajar ujian bernama `ujian.<laluan>@edulaunch.test`, contohnya `ujian.stpm@edulaunch.test`.
