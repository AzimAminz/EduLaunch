# Manual test checklist

> For testing the whole system function by function, use [panduan-ujian-fungsi.md](panduan-ujian-fungsi.md) (Bahasa Melayu, 13 Dec 2026). This file keeps the older checks by build step.

Automatic tests check the code. These checks are done by a person, in the browser, after the automatic tests pass. Tick each box; if something does not match, write down what you saw and tell the team.

**Before you start:** Docker Desktop is open, `pnpm dev` is running, and the terminal shows `[gateway] listening on :4000`.

Tip: in Chrome or Edge, tick **Pretty-print** at the top of a JSON page to make it easier to read.

---

## Step 3 · Sample catalogue

### A. Loading the sample data

- [x] In a second terminal, run `pnpm db:seed`. It ends with a table: institutions **3**, fields **9**, subjects **83**, programmes **14**, requirements **14**, rules **37**, pathways **5**, careers **10**, activities **5**, admissionStats **5**.
- [x] Run `pnpm db:seed` again. The numbers are the same, and nothing is duplicated (check B1 still says 14).

### B. Programmes through the website address

| # | Open this address | You should see |
|---|---|---|
| B1 | http://localhost:3000/api/catalogue/programmes | `"total": 14` |
| B2 | http://localhost:3000/api/catalogue/programmes?studyLevel=diploma | `"total": 4` |
| B3 | http://localhost:3000/api/catalogue/programmes?studyLevel=form4_stream | `"total": 4`, and `"institutionId": null` on every one |
| B4 | http://localhost:3000/api/catalogue/programmes?studyLevel=degree | `"total": 3` |
| B5 | http://localhost:3000/api/catalogue/programmes?q=Komputer | `"total": 2`: Diploma Sains Komputer and Ijazah Sarjana Muda Sains Komputer |
| B6 | http://localhost:3000/api/catalogue/programmes?studyLevel=phd | An error saying `studyLevel: Invalid option…` (not a crash) |

- [x] B1 &nbsp; - [x] B2 &nbsp; - [x] B3 &nbsp; - [x] B4 &nbsp; - [x] B5 &nbsp; - [x] B6

### C. Lists used by the forms

| # | Open this address | You should see |
|---|---|---|
| C1 | http://localhost:3000/api/catalogue/subjects | 83 subjects (SPM, school, STPM, A-Level), including "Matematik" and "Sains (sekolah)" |
| C2 | http://localhost:3000/api/catalogue/fields | 9 fields, each with interest weights (`riasecWeights`) |
| C3 | http://localhost:3000/api/catalogue/institutions | 3 institutions, every name contains **Contoh** |

- [x] C1 &nbsp; - [x] C2 &nbsp; - [x] C3

### D. Entry requirements

- [x] Open http://localhost:3000/api/catalogue/requirements/published?programIds=c159b4ac-872f-50af-bffa-adf4af8b5daf (Diploma Sains Komputer; this ID is the same on every computer).
  - 6 rules.
  - Three rules share `"groupNo": 3`. These are the "one of Physics, Science or Additional Mathematics" choice.
  - Every `evidenceQuote` starts with **[Contoh]**, so nobody mistakes it for a real requirement.

### E. Database viewer

- [x] Open Supabase Studio (http://127.0.0.1:54323) → **Table Editor** → schema **catalogue** → table **program**. There are 14 rows and every `publish_status` is `published`.
- [x] Table **requirement**: `prepared_by` and `approved_by` are different on every row (two-admin rule).

### F. Services keep running without RabbitMQ (fix from this step)

- [x] Stop `pnpm dev` (Ctrl + C). Run `docker stop edulaunch-rabbitmq-1`, then `pnpm dev`.
  - Every service still prints `listening on :41xx`, with a yellow warning `RabbitMQ not reachable yet … retrying in the background`.
  - B1 still shows 14 programmes.
- [x] Run `docker start edulaunch-rabbitmq-1`. Within about 10 seconds each service prints `Connected to RabbitMQ`.

**Result:** ☑ All passed ☐ Problems found (describe below)

Tested by: AzimAminz Date: 26 Oct 2026

---

## Step 4 · Programme directory and programme page (BM and EN)

**Before you start:** `pnpm dev` is running and `pnpm db:seed` has been run once.

### A. Language

- [x] Open http://localhost:3000. It goes to **/ms/teroka** (or **/en/teroka** if your browser is set to English).
- [x] Click **EN** at the bottom of the sidebar. The address becomes /en/teroka and every label is in English. Click **BM** to go back.
- [x] Close the tab, open http://localhost:3000 again. It remembers the language you chose last.

### B. Directory (http://localhost:3000/ms/teroka)

Since Step 5 every portal page needs an account: log in first.

- [x] Sidebar on the left with **Teroka program** highlighted, and the navy search panel as in the Figma screen "Portal / Public directory".
- [x] It says **14 program dijumpai**, and that the list includes sample data.
- [x] Each card shows information only (no pictures): programme name as the title, the institution under it (**Sekolah menengah** for streams), level and length, field tags, and the requirement status with a coloured dot.
- [x] The "Lihat program & syarat" buttons line up at the bottom of each row.

### C. Searching

- [x] Click **Universiti**, type `komuniti`. Only "Kolej Komuniti Contoh C" is left. Press **Enter**, then **Cari program**: 2 programmes.
- [x] Click **Bidang / jurusan**, use the arrow keys and Enter to choose **Kejuruteraan**, set **Peringkat** to Diploma, search: only **Diploma Kejuruteraan Elektrik**.
- [x] Type something that matches nothing in a dropdown: it says **Tiada padanan**. Press **Escape**: the previous choice comes back.
- [x] Choose filters that give no results (for example Kolej Komuniti Contoh C + Ijazah): the "Tiada program sepadan" box appears with **Kosongkan penapis**.
- [x] Copy the address of a filtered search into a new tab: the same results and the same filters appear.

### D. Programme page

- [x] Click **Lihat program & syarat** on Diploma Sains Komputer.
  - Header: POLITEKNIK CONTOH B, the programme name, "Diploma • 3 tahun • Komputer & Teknologi Maklumat".
  - Requirements: Laluan kemasukan "Lepasan SPM", then Bahasa Melayu C, Matematik B, **Salah satu daripada** Fizik, Sains atau Matematik Tambahan, Bahasa Inggeris E, and "Pengesahan sumber" saying it is a sample record.
  - Right panel lists the 4 source sentences and shows the documents illustration with no slice of another picture at its edge.
- [x] Switch to **EN** on this page: it stays on the same programme; subjects become Malay Language, Mathematics, Physics…; the quoted source sentences stay in Malay (they are copied from the source).
- [x] Open http://localhost:3000/ms/teroka/bukan-id: a "Program ini tidak dijumpai" page, not an error.

### E. Sidebar

- [x] Click **Banding** (or any item other than Teroka program): a "Sedang dibina" page with a button back to the directory.

**Result:** ☑ All passed ☐ Problems found (describe below)

Tested by: AzimAminz Date: 26 Oct 2026

---

## Step 5 · Accounts: sign up, log in, password, onboarding

**Before you start:** `pnpm dev` is running. Once only, restart Supabase so the new login settings apply: stop `pnpm dev`, run `pnpm db:stop` and `pnpm db:start`, then `pnpm dev` again. Sign-up and password emails do not really go out; they arrive in the **test inbox** at http://127.0.0.1:54324.

### A. Private portal

- [x] Open http://localhost:3000. It goes to **/ms/log-masuk**.
- [x] Open http://localhost:3000/ms/teroka while logged out. It goes to the log in page, and the address ends with `?next=%2Fms%2Fteroka`.
- [x] Log in, then open http://localhost:3000/ms/log-masuk: it goes straight to the portal.

### B. Create an account (http://localhost:3000/ms/daftar)

- [x] The page looks like the Figma screen "W / Cipta akaun EduLaunch": form on the left, Rimau on the right.
- [x] Press **Cipta akaun** with everything empty: each field says what is missing, and the consent box asks to be ticked.
- [x] Type a password of 7 characters: "Kata laluan perlu sekurang-kurangnya 8 aksara."
- [x] **Tunjuk** shows the password, **Sembunyi** hides it again.
- [x] Fill in everything correctly. You arrive at **Mulakan dari situasi anda** (/ms/mula).
- [x] Log out and sign up again with the same email: "E-mel ini sudah mempunyai akaun. Cuba log masuk."

### C. Onboarding (/ms/mula)

- [x] The bar at the top shows Cipta akaun ✓ → **Situasi anda** → Dashboard.
- [x] Choose **Tingkatan 1–3**: the buttons 1, 2, 3 appear. Choose 3: the button says "Teruskan ke dashboard Tingkatan 3".
- [x] Press the button without choosing a form (choose Tingkatan 4–5 and press at once): "Pilih tingkatan anda."
- [x] Choose a level and continue: you arrive at the portal (/ms/utama, "Sedang dibina" for now).
- [x] Log out and log in again: you go straight to the portal, not to onboarding.

### D. Log in and log out (http://localhost:3000/ms/log-masuk)

- [x] The page looks like the Figma screen "P / Log masuk".
- [x] A wrong password says "E-mel atau kata laluan tidak betul." and keeps the email you typed.
- [x] The sidebar shows **Log masuk sebagai** with your name, and **Log keluar** takes you back to the log in page.
- [x] Switch to **EN**: every label on the log in, sign up and onboarding pages is in English.

### E. Forgot password

- [x] On the log in page click **Lupa kata laluan?**, enter your email, press **Hantar pautan pemulihan**: the "Semak peti masuk anda" page appears.
- [x] Open the test inbox (http://127.0.0.1:54324) and the newest email. It has the EduLaunch design (navy bar, yellow line, Rimau with a shield), greets you by name, and is in the language you last logged in with.
- [x] Click the button in the email: you land on **Tetapkan kata laluan baharu**.
- [x] Save a new password: you arrive in the portal. Log out and log in with the new password.
- [x] A second email arrives: **Kata laluan anda telah ditukar** (security notice).
- [x] Click the same email link again: you land on **Pulihkan akses akaun** with the message that the link has expired.

### F. Admin

- [x] In a terminal run `pnpm admin:grant <your email>`, then log out and log in: you land on **Konsol admin**.
- [x] As an admin, open http://localhost:3000/ms/teroka, /ms/utama and /ms/mula: each one goes back to the admin console (admins never see student pages).
- [x] Run `pnpm admin:grant <your email> --revoke`, log out and in: you are a student again. http://localhost:3000/ms/admin now goes to the portal.

### G. Sidebar on different screen sizes

- [x] Desktop: the panel button next to the logo shrinks the sidebar to icons only (hovering an icon shows its name). Reload the page: it stays small. Press again to widen it.
- [x] Make the window narrow (or open the page on your phone): the sidebar is hidden and a top bar with a menu button appears. The menu slides the sidebar in; tapping outside it, pressing Escape or choosing a page closes it.
- [x] On a phone, the directory, programme page and log in pages need no sideways scrolling.

**Result:** ☑ All passed ☐ Problems found (describe below)

Tested by: AzimAminz Date: 26 Oct 2026

---

## Step 6 · Academic results and profile

**Before you start:** `pnpm dev` is running, and `pnpm db:migrate` and `pnpm db:seed` have been run after pulling. Use a student account (not an admin).

### A. Results form follows the education level

- [x] Open **Dokumen akademik** in the sidebar. The form matches your level:
  - Tingkatan 1–3: **Prestasi sekolah anda**, grades A–F, with a tab for each year (Form 1, 2, 3).
  - Tingkatan 4–5: **Subjek SPM & sasaran**, white grade boxes like the other forms, and the note that targets are not official results. Form 4 shows one tab (**Tingkatan 4 · this year**); Form 5 shows **Tingkatan 5 · this year** and **Tingkatan 4 · last year**, with a note that the Form 4 tab is optional. Grades saved in Form 4 are still there after moving to Form 5.
  - Lepasan SPM: **Keputusan SPM sebenar**.
  - Lepasan Sijil / SVM / SKM, or Lepasan pra-U / Diploma: two tabs, **Kelayakan** and **SPM asas** (see D).
- [x] A new form starts with the compulsory subjects and no grades. The label at the top says **Belum diisi**.

### B. Subjects and grades (all dropdowns use the EduLaunch design)

- [x] Grade boxes and the year open the EduLaunch dropdown (not the browser's own list) and work with the keyboard (arrows, Enter, Escape).
- [x] In **Cari subjek…** type `arab`: Bahasa Arab appears. Type `add maths`: only Matematik Tambahan appears.
- [x] Type `Tasawwuf`: the list offers **+ Tambah “Tasawwuf” sebagai subjek lain**. Choose it: a row with the yellow label **Subjek lain** appears, and a short note explains it is not used in eligibility checks yet.
- [x] × removes a row. Under the table it only says how many subjects still need a grade (nothing when all are graded).
- [x] Press **Simpan & sahkan** with a missing grade: "Pilih gred untuk setiap subjek." and the empty boxes turn red.
- [x] Give every subject a grade and save: "✓ Disimpan dan disahkan." appears next to the button and the label at the top says **Disahkan**, without reloading. Change a grade: the label says **Ada perubahan belum disimpan**.
- [x] The "✓ Disimpan dan disahkan." message fades in, then fades out by itself after a few seconds. Press save again: it shows again.
- [x] Reload: the same subjects (including Tasawwuf), grades and year are there.

### C. Saved records (history)

- [x] **Rekod tersimpan** on the right lists every saved record, e.g. "Prestasi sekolah 2025", "Sasaran SPM 2026", "Diploma 2025 · PNGK 3.42 · MUET 3.5". The one in the form says **Sedang dibuka**.
- [x] **Lihat** opens an older record read only (subjects and grades, or CGPA and MUET).
- [x] Tingkatan 1–3: save results for two different year tabs; both appear in the list and each tab shows its own grades.

### D. After a certificate, pre-university or diploma

- [x] Onboarding lists five levels: Tingkatan 1–3, Tingkatan 4–5, Lepasan SPM, **Lepasan Sijil / SVM / SKM**, **Lepasan STPM / Matrikulasi / Asasi / A-Level / Diploma**.
- [x] Choosing one of the last two opens a dialog asking which qualification: Sijil Politeknik / Kolej Komuniti, SVM or SKM; or STPM, Matrikulasi, Asasi, A-Level, Diploma, DVM or DKM/DLKM.
- [x] Dokumen akademik shows only the chosen qualification ("Jenis kelayakan: …") with a link to change it in Profil.
- [x] **SKM**: Bidang, Nama program, Tahap (SKM Tahap 1–3), MUET, Tahun tamat; no PNGK. **Sijil** and **SVM**: Bidang, Nama program, PNGK, MUET, Tahun tamat.
- [x] **Diploma / DVM / DKM**: Bidang, Nama program, PNGK, MUET, Tahun tamat (DKM also asks DKM Tahap 4 or DLKM Tahap 5). No subject table.
- [x] Save without a year: "Pilih tahun keputusan." With PNGK `4.5`: "PNGK ialah nombor antara 0.00 dan 4.00…". With `3,42` (comma): it saves.
- [x] **Matrikulasi**: choose **Jurusan** (Sains Modul I/II/III, Kejuruteraan, Perakaunan, Perakaunan Profesional); its four subjects appear by themselves, you only add grades (A to E). Saving without a jurusan: "Pilih jurusan Matrikulasi anda." Subjects left without a grade are not saved, but they are listed again when you come back.
- [x] **Asasi**: Bidang, Nama program (e.g. Asasi Sains Hayat), PNGK, MUET, and an optional subject table. **+ Tambah subjek** lists Asasi subjects only (Biologi (Asasi), Kimia (Asasi)…), not matriculation ones.
- [x] The page title names your qualification: **Kelayakan Matrikulasi**, **Kelayakan Asasi**, **Kelayakan Diploma**, **Kelayakan SKM**…
- [x] **Keputusan semester** (Matrikulasi and Asasi): two semesters to start; **+ Tambah semester** adds one (up to 8), × removes the last. Enter PNGS for the semesters you finished (e.g. 3.50 and 3,80); after saving and reloading they are still there. Diploma has no semester section.
- [x] **Bidang**: type a field that is not in the list (e.g. Sains Sukan) and choose **+ Tambah “Sains Sukan” sebagai bidang lain**; it is kept after reloading.
- [x] **STPM** has a subject table starting with Pengajian Am; **A-Level** has subjects (A*–E) but no PNGK.
- [x] The blue box "Apa yang universiti semak" summarises the usual requirements for the level.
- [x] Tab **SPM asas**: the SPM form, with a note on why SPM still matters.

### E. Profile (click your name at the bottom of the sidebar)

- [x] **Profil saya** shows your name, email, level and a summary: "Disahkan · N subjek", or for diploma and pre-university "Diploma · PNGK 3.42 · MUET 3.5".
- [x] Open **Tukar tahap pendidikan**, choose a higher level, press **Simpan tahap**: "Tahap pendidikan dikemas kini." fades in and out, you stay on the page, the chosen level stays selected and the summary above changes at once (no reload).
- [x] Dokumen akademik now shows the form for the new level, and your earlier records are still in Rekod tersimpan (after moving up).

### F. Changing level: what is kept and what is deleted

- [x] Tingkatan 1 shows one tab (**Tingkatan 1 · this year**); Tingkatan 2 shows two (this year and last year); Tingkatan 3 shows three.
- [x] Moving up (Tingkatan 1 → 2, Tingkatan 3 → 4–5, Tingkatan 5 → Lepasan SPM): no dialog, and all saved records stay in Rekod tersimpan.
- [x] Moving down (for example Tingkatan 2 → 1 with results saved for last year): a dialog lists **Prestasi sekolah (last year)** under "Rekod ini akan dipadam". **Batal** changes nothing; **Sahkan & simpan** deletes it.
- [x] Choosing **Lepasan STPM / Matrikulasi / Asasi / A-Level**: a dialog asks which qualification. After choosing Asasi, Dokumen akademik shows the Asasi form only (no buttons for the others), with a link to change it in Profil.
- [x] Asasi (with results saved) → Diploma (same level, other qualification): the dialog lists **Asasi** to be deleted; after confirming, the diploma form shows and Asasi is gone from Rekod tersimpan. The SPM results stay.
- [x] SKM (saved) → Diploma: no records are deleted; Rekod tersimpan shows both. Then Diploma → SVM: the dialog lists Diploma and SKM to be deleted.
- [x] A student can save up to 30 subjects (for example 20 SPM subjects).

### G. Phone

- [x] On a narrow window the forms fit without sideways scrolling (the Kategori column is hidden, fields stack).

**Result:** ☑ All passed ☐ Problems found (describe below)

Tested by: AzimAminz Date: 26 Oct 2026

---

## Step 7 · "Can I get in?" on the programme page

**Before you start:** `pnpm dev` is running, and you have a student account. Open a programme from **Teroka program** (for example Diploma Sains Komputer).

### A. Without results

- [x] A new student (no confirmed results) sees **Boleh ke saya masuk?** with "Isi dan sahkan keputusan anda dahulu…" and a button **Isi keputusan saya** that opens Dokumen akademik.

### B. After SPM

- [x] Level Lepasan SPM, with actual SPM results saved (Bahasa Melayu B, Matematik C+, Fizik B, …). The card says **Hampir layak** or **Belum memenuhi syarat** for laluan Lepasan SPM, and lists every requirement:
  - ✓ "Bahasa Melayu: perlu C, anda B"
  - ✗ "Matematik: perlu B, anda C+"
  - an either/or requirement as **Salah satu daripada:** with each subject.
- [x] Change Matematik to B in Dokumen akademik, come back: the card says **Anda memenuhi syarat** and the "Kemas kini keputusan" button is gone.

### C. Targets and other routes

- [x] Level Tingkatan 4–5 with SPM targets saved: the card adds "Berdasarkan gred sasaran anda, bukan keputusan sebenar."
- [x] Level Lepasan pra-U / Diploma with STPM: on a programme that only lists the SPM route, the card says the programme has no requirements for your route yet and names the routes it lists.
- [x] On a programme without verified requirements: "Syarat program ini belum disahkan…" (no guess).
- [x] Switch to **EN**: the card is in English ("Can I get in?", "Mathematics: B needed, you have C+").

**Result:** ☑ All passed ☐ Problems found (describe below)

Tested by: AzimAminz Date: 26 Oct 2026

---

## Step 8 · Admin console

> **Changed on 15 Dec 2026:** there is now one kind of admin and no review step (no Peti tugasan, Hantar untuk semakan or Luluskan; drafts are published directly). Steps below about a second admin no longer apply; use section 7 of [panduan-ujian-fungsi.md](panduan-ujian-fungsi.md).

**Before you start:** `pnpm dev` is running, and `pnpm db:migrate` has been run after pulling. You need **two admin accounts** (the person who prepares a draft cannot approve it): sign up twice in the web app, then run `pnpm admin:grant <email>` for each. Use two browsers (or one normal and one private window), one per admin. Below they are called **Admin A** and **Admin B**.

**Quick demo with one account:** log in as the demo super admin (`superadmin@edulaunch.test` / `EduLaunch@2026`, created by `pnpm db:seed`). The sidebar shows a yellow **Super admin** tag. After **Hantar untuk semakan**, the panel offers **Luluskan** on your own programme, and it appears under **Peti tugasan → Untuk saya**. Admin A and Admin B (ordinary admins) still cannot approve their own work; check that too.

### A. Admin pages are for admins only

- [x] Admin A logs in and lands on **Laman utama** ("Selamat datang, …") with three tasks: **Semak draf yang menunggu**, **Kemas kini syarat program**, **Tambah program baharu**.
- [x] The sidebar shows **Kerja hari ini** (Laman utama, Peti tugasan) and **Katalog** (Institusi, then Program). It collapses like the student sidebar, and works as a menu on a phone.
- [x] A student who types `/ms/admin` in the address bar is sent back to the student portal.

### B. Institutions (start here)

- [x] **Institusi** → **Tambah institusi** (top right): name, short name, type, **Negeri** and website (`https://…`), then **Simpan**. The new institution's **profile** opens.
- [x] A website without `https://` shows "Laman web mesti bermula dengan https://".
- [x] The profile has four tabs. **Ringkasan**: counts (Diterbitkan, Belum diterbitkan, Tanpa syarat diterbitkan, Diarkib; each opens the matching list) and one **Langkah seterusnya** (for a new institution: add its first programme).
- [x] **Sumber & import**: the website is listed; add a source (type **Prospektus / PDF syarat**, a link, a note), then **Buang** removes it.
- [x] **Tetapan**: change the details and **Simpan**. In the institution list each row shows its programmes ("4 program · 4 diterbitkan") and **Buka**.
- [x] **Padam institusi…** (Tetapan, Zon bahaya) opens a window listing what goes with it (programmes, requirement versions, merit records, pathways, sources). **Padam semua** stays grey until you type the short name (for example `UTeM`; letter case does not matter).
- [x] An institution with no published programmes is deleted at once, with everything under it, and you return to the list.
- [x] Universiti Contoh A (students see its programmes): typing `UCA` gives **Hantar untuk kelulusan**. Nothing is deleted; Admin B sees "Permintaan padam institusi" in **Peti tugasan** and, on the institution's Tetapan tab, can **Luluskan & padam semua** or **Batalkan permintaan**. (Use **Batalkan** unless you want to lose the sample data.)

### C. Programmes: view, edit and the two-admin rule

- [x] The form has three steps with a step line at the top: **1 Identiti → 2 Akademik → 3 Kemasukan & sumber**. **Seterusnya** with an empty name or level marks them red and stays on the step; **Kembali** and the step line go back; the last step has the save button. Every value is kept between steps.
- [x] The button bar stays at the bottom of the form in the same place on every step: going back on the left (**Batal** on step 1, **Kembali** after), going forward on the right (**Seterusnya**, then **Simpan draf** only on the last step).
- [x] Clicking **Seterusnya** quickly from step 2 to 3, or pressing **Enter** in a field on step 1 or 2, only moves to the next step. Nothing is saved until **Simpan draf** on step 3.
- [x] After **Simpan draf** / **Simpan perubahan** you land on the programme page with the new details (no reload needed). **Tambah program** again starts with an empty form. **Sunting** again shows the values just saved.
- [x] Cause an error (for example a Kod program another programme already uses), leave the page, then open **Sunting** again: the error is gone and the stored values are back.
- [x] In the requirement editor, **Simpan draf** returns to the programme's **Syarat kemasukan** tab with "Draf syarat disimpan"; **Hantar untuk semakan** returns with "Syarat dihantar untuk semakan".
- [x] **Batal** with nothing typed leaves at once. After typing, it asks first ("…belum disimpan dan akan hilang"): **Teruskan mengisi** keeps everything, **Buang dan keluar** leaves.
- [x] In an institution's **Program** tab (and the **Program** list) each row has **Buka** and a main action: **Sunting** for drafts and published programmes, **Semak** when it waits for review.
- [x] Admin A: open the institution from B → **Tambah program di sini**: the institution is already chosen and fields marked * are required. Fill in Peringkat, name, Kod program (required: leaving it empty shows "Isi kod program…"; there is no fixed format yet, `uc6522001` becomes `UC6522001`), Bidang NEC (`0712` adds **Kejuruteraan** by itself), Tempoh 6 (shows "± 3 tahun"), Mod, Kampus, ticks and source link, then **Simpan draf**.
- [x] The programme page opens **read only**: a panel with three steps (**Draf → Semakan admin lain → Diterbitkan**), one sentence about what happens next, and the main action first (**Hantar untuk semakan**, then **Sunting**). Tabs **Maklumat** and **Syarat kemasukan**.
- [x] **Sunting** opens its own page with the same form and **Batal**. While the programme has never been published, Institusi and Peringkat can still be changed.
- [x] Admin B opens Admin A's draft: the panel says another admin prepared it and B **can** edit it. B edits and saves: B becomes the preparer, so B cannot approve it.
- [x] After **Hantar untuk semakan** the preparer sees only **Tarik balik** (to edit again); the other admin sees **Luluskan & terbitkan** and **Pulangkan dengan sebab** (asks for the reason). A returned draft shows the reason and **Sunting** first.
- [x] Once published, students find it in **Teroka program** (allow up to a minute).
- [x] **Sunting** a published programme: the edit page says your changes are a proposal; **Simpan sebagai perubahan**. The programme shows **Ada perubahan**, the steps **Perubahan → Semakan admin lain → Digunakan**, and a table **Perubahan yang dicadangkan** (Sekarang / Cadangan). Students still see the old details.
- [x] **Hantar perubahan untuk semakan** → the other admin sees "Perubahan pada program diterbitkan" in **Peti tugasan** and **Luluskan perubahan**; after approval the new values show. **Buang perubahan** (asks first) drops an unsent change and keeps the current version.
- [x] A second programme with the same Kod program is refused: "Kod program ini sudah digunakan oleh program lain."
- [x] **Program** in the sidebar: filter by institution, by status and by **Belum ada syarat diterbitkan**; programmes with a change show **Ada perubahan**.
- [x] **Arkibkan** asks to confirm, hides the programme from students, and leaves **Buka semula sebagai draf** and **Padam program**.
- [x] **Padam program** is offered for drafts (never published) and archived programmes only. It asks first ("Padam program ini bersama N versi syaratnya?"), then returns to the institution's programme list. A published programme has no delete: its panel says to archive it first.
- [x] After **Hantar untuk semakan** the panel says every other admin sees it in **Peti tugasan → Untuk saya** and any of them can approve it; the other admin's sidebar shows the count.

### D. Requirement wizard

- [x] On the programme's **Syarat kemasukan** tab, routes that have requirements are listed; **Tambah syarat untuk laluan** offers the other routes, the usual ones for the level first ("(biasa untuk peringkat ini)"). Admin A chooses Lepasan SPM and presses **Mula**: the wizard opens.
- [x] Press **Hantar untuk semakan** with nothing filled in: the missing parts turn red and a message says how many to fix.
- [x] Fill in the source link, then write:
  - "Pelajar perlu **Gred subjek** minimum **C** dalam **Bahasa Melayu**", with its source sentence;
  - **+ Tambah syarat**, type **Bilangan kepujian**, gred C, 3 subjects;
  - **+ Tambah syarat** with Matematik, then **+ atau pilihan lain** with Fizik ("SALAH SATU daripada").
- [x] **Apa pelajar nampak** on the right updates while typing. **Simpan draf** shows "Draf disimpan." and "Ada perubahan belum disimpan" disappears.
- [x] Changing a subject to an STPM subject clears an SPM-only grade such as A+.
- [x] **Hantar untuk semakan**: the page shows **Menunggu semakan** and Admin A can no longer edit it.

### E. Reviewing requirements

- [x] Admin B opens it from **Peti tugasan**: **1. Apa yang berubah?** shows the current version (or "Ini syarat pertama") next to the new draft; **2. Semak sumber** has the source link and the quoted sentences.
- [x] **Pulangkan dengan soalan** with a reason: Admin A sees the reason at the top of the wizard, changes a grade and sends again.
- [x] Admin B: **Luluskan & terbitkan**. A student opening the programme sees the new requirements and the "Boleh ke saya masuk?" check uses them.
- [x] Admin A: **Kemas kini syarat** on the same route starts **versi 2** with the published rules already filled in. Admin B's review shows the changed line marked **Baharu** and the old one **Dibuang**. **Buang draf** (by Admin A) removes the draft and version 1 stays published.

### F. Icons, sorting and pages

- [x] Every button in the admin has an icon next to its words (Sunting, Hantar, Luluskan, Padam…); a status chip shows an icon as well as a colour. Pressing Hantar or Simpan shows a spinner on that button until it finishes.
- [x] **Program**: click a column heading (Program, Institusi, Peringkat, Status, Dikemas kini). The list sorts by it, the heading shows ▲ or ▼, and clicking again flips the order. The address keeps it (`?susun=…&arah=…`), so the back button and a copied link show the same order.
- [x] With more than 20 programmes, page links appear under the table ("1–20 daripada N", ←, 1 2 3, →). Changing a filter or the sort goes back to page 1. A link to a page past the end opens the last page.
- [x] **Institusi**: search by name, short name or state; sort by Nama, Bilangan program or Negeri. A search with no match says so.
- [x] The institution profile's **Program** tab sorts and pages the same way; **Peti tugasan** pages a long tab.
- [x] With the keyboard (Tab), every button, tab and heading link shows a visible focus ring.

### G. Language and phone

- [x] Switch to **EN**: every admin page is in English.
- [x] On a narrow window the pages need no sideways scrolling (the programme table scrolls inside its box).

**Result:** ☑ All passed ☐ Problems found (describe below)

Accepted by the owner for now; this section is updated as the admin console changes.

Tested by: AzimAminz Date: 27 Oct 2026

---

## Step 9 · Programmes from ePanduan (institution first)

**Before you start:** pull, then `pnpm install`, `pnpm --filter @edulaunch/contracts build`, `pnpm db:migrate` (catalogue 0006, content 0002) and restart `pnpm dev`. Log in as an admin (or the demo super admin). The import reads the public JPT ePanduan site, so you need internet access; one run takes about a minute.

### A. ePanduan code on the institution

- [ ] **Institusi → Tambah institusi**: the form has **Kod di ePanduan JPT** with the universities, Politeknik, Kolej Komuniti and MARA. Add "Universiti Teknikal Malaysia Melaka" with code **UC · Universiti Teknikal Malaysia Melaka** (or open the existing one and set the code on **Tetapan**).
- [ ] The profile has the tabs Ringkasan, Program, **Import ePanduan**, Sumber rasmi, Tetapan.
- [ ] An institution without a code: the Import ePanduan tab says to set the code, with a button to Tetapan.

### B. Finding programmes

- [ ] **Import ePanduan → Cari program sekarang**: "Sedang membaca ePanduan… N halaman dibaca" with "Kategori: STPM Sains (3 daripada 13)" appears and the page updates by itself; after a few minutes it shows "Dibaca baru tadi · N halaman · N program" (numbers change as JPT updates the site).
- [ ] Each row shows the categories it was found under (for example "STPM Sains", "Matrikulasi / Asasi Sains", "Diploma UA"). **Butiran, syarat, yuran dan kerjaya** opens the details, Syarat Am for each category, fees and careers; Syarat Khas says "Dibaca selepas program ini diterima".
- [ ] The list shows each programme's code (UC…), name in normal letters (not all capitals), campus, STEM / TVET / Bumiputera / Perintis labels, level, duration in semesters, NEC code (hover for its name), average merit and status **Baharu**.
- [ ] The filters **Semua / Baharu / Berubah / Sama / Tiada di ePanduan** show their counts and filter the list.
- [ ] **Semak semula** while a read is running is not possible (the button waits); a second admin pressing it sees the same run.

### C. Accepting

- [ ] **Kosongkan pilihan**, tick two programmes, **Terima 2 sebagai draf**: "2 draf baharu dan 0 perubahan disimpan". The Program tab shows both as **Draf**, with their programme code; the two rows now say **Sama**.
- [ ] After accepting, open the row's details again: Syarat Khas shows "Sedang dibaca dari ePanduan…" and then the text for each category (the page updates by itself).
- [ ] Open one draft → **Syarat kemasukan**: a card **Rujukan dari ePanduan** shows each category's Syarat Am and Syarat Khas to copy as evidence.
- [ ] Open one draft: its details (code, level, duration, NEC, mode, campus, interview, flags, source link) are filled in. It goes through **Hantar untuk semakan** and another admin approves it, as in Step 8.
- [ ] Change one draft's name by hand, then **Semak semula**: the row says **Berubah** with "Berubah: nama"; accepting it puts the ePanduan name back and keeps the other details.
- [ ] A programme with a change in review, or in review itself, cannot be ticked and says why.
- [ ] **Tiada di ePanduan** lists catalogue programmes of this institution whose code ePanduan no longer shows; nothing is archived automatically.

### D. Politeknik and language

- [ ] **Politeknik** (FB) is one institution: its programmes become drafts by themselves like a university's, and each polytechnic is a campus of the programmes it offers.
- [ ] Switch to **EN**: the tab is in English.

**Result:** ☐ All passed ☐ Problems found (describe below)

Tested by: ____________ Date: ____________

---

## Step 10 (part) · Requirements shaped like ePanduan

**Before you start:** pull, `pnpm install`, `pnpm --filter @edulaunch/contracts build`, `pnpm db:migrate` (catalogue 0007 to 0010; content 0003), restart `pnpm dev`. Use a programme that came from the ePanduan import (for example a UTM programme), logged in as the admin who will prepare the requirements.

### A. Programme page

- [ ] **Syarat kemasukan** shows the programme's facts from ePanduan, then a tab per entry route (Lepasan STPM, Lepasan Matrikulasi…) in route order. Each tab says where its requirements stand ("Belum ada syarat", "Draf · anda", "Diterbitkan · v1").
- [ ] A tab shows **Syarat Lepasan X** with one action (**Mula syarat**, **Buka draf** or **Lihat**), then the ePanduan text it is written from (Syarat Am, Syarat Khas).
- [ ] **Sunting** at the end of the tab row shows a delete badge on routes that can go (not published, your own unsent draft). Delete asks in a dialog; after **Ya, padam** the tab and its draft are gone.

### B. Adding requirements (steps)

- [ ] **Tambah syarat** opens step 1 **Laluan**: routes on ePanduan first (with their categories), then those usual for the level, then the rest. A route with a draft says so.
- [ ] Under the chosen route, **Mula dengan** offers **Teks ePanduan**, **Salin syarat yang sudah diluluskan** (only when another programme of the institution has approved requirements for that route) and **Kosong**. Copy without choosing a programme is refused with a message.
- [ ] **Seterusnya** opens step 2 **Syarat Am** filled from ePanduan (green note with the number of lines), or with the copied lines (copied note), or empty.
- [ ] Steps 2 and 3 show a tab per section (SPM, STPM, MUET… or Umum) with its line count; a count turns red when a line in it has a problem. **+ Tambah bahagian** adds a section; **Tambah baris X** adds a line to the open section; **Buang bahagian X** asks first.
- [ ] Opening a line shows its kind as chips and **Apa yang sistem semak** written like ePanduan ("Gred [C] bagi matapelajaran [subjek]", "[2] Gred [C] dalam mana-mana matapelajaran", "Sekurang-kurangnya BAND [1.0] dalam MUET"), with the official sentence below.
- [ ] DAN / ATAU only joins lines of one section; sections are always joined by DAN.
- [ ] Step 4 **Semak & hantar** shows the lines as the system reads them and what students see. **Hantar untuk semakan** with a line problem or no source link goes back to the step to fix.

### D. Programme form (Tambah program / Sunting)

- [ ] Four steps in ePanduan's order: **Program** (level, institution, code, name, university code, faculty), **Pengajian** (NEC, duration, mode, campuses, fields), **Kemasukan** (interview, Bumiputera, STEM, TVET, joint degree, feeder), **Maklumat lanjut** (careers, fees, note, source).
- [ ] Type a code ePanduan has (for example UT6341003) and press **Isi dari ePanduan**: every step fills, the institution is chosen from the code, and a green note says the year. A code not read yet says how to read it; nothing is changed.
- [ ] Campuses and careers are added with Enter or **Tambah** and removed with ×; a repeat is ignored.
- [ ] A programme saved with an ePanduan code gets its route tabs and average merit at once, like an imported one.
- [ ] A programme without ePanduan (private college) can be saved with every field typed by hand.
- [ ] The **Maklumat** tab shows campuses, careers (chips), fees and note; a change to a published programme lists them in the before / after table.

### C. Student

- [ ] After approval, a student on that route sees **Boleh ke saya masuk?** checked line by line, including "Gred B- dalam 2 subjek daripada: …", and a yellow box **Perlu disahkan sendiri** for declarations (for example the interview).

**Result:** ☐ All passed ☐ Problems found (describe below)

Tested by: ____________ Date: ____________

---

## Admin redesign and draft workflow (8 Nov 2026)

> **Changed on 15 Dec 2026:** there is now one kind of admin and no review step (no Peti tugasan, Hantar untuk semakan or Luluskan; drafts are published directly). Steps below about a second admin no longer apply; use section 7 of [panduan-ujian-fungsi.md](panduan-ujian-fungsi.md).

Log in as `superadmin@edulaunch.test` (password `EduLaunch@2026`) unless a step says otherwise.

### A. Lists and the way back

- [ ] **Institusi**, **Program**, an institution's **Program** tab and **Peti tugasan** are the same kind of table: numbered rows, the whole row opens the item, hovering a row shows a navy bar on the left and an arrow on the right, Tab moves through rows with a visible focus.
- [ ] Clicking a column heading sorts by it; clicking it again flips the order; only the sorted column shows an arrow.
- [ ] Search and filters (institution, status) sit on one row; choosing a filter updates the list at once; **Kosongkan penapis** clears them.
- [ ] Under each table: "1–20 daripada N", rows per page (10 · 20 · 50) and page numbers on one line. Numbers carry on across pages (page 2 starts at 21).
- [ ] Open UTeM → **Program** tab → page 2 → a programme. The breadcrumb reads **Institusi › Universiti Teknikal Malaysia Melaka › code**. Clicking the institution returns to the **Program** tab, page 2.
- [ ] Open a programme from **Program** (with a status filter on). The breadcrumb's first item is **Program** and returns to the filtered list. The same from **Peti tugasan** returns to the inbox tab.
- [ ] From a programme, open a requirement, edit and save it: the page after saving still has the same breadcrumb.

### B. Institution summary

- [ ] **Ringkasan** shows one strip of counts (Program, Diterbitkan, Dalam proses, Tanpa syarat diterbitkan, Diarkib); each opens the matching list.
- [ ] **Perlu tindakan** lists programmes waiting for review, sent back, and published without requirements (5 each, with **Lihat semua N**), or says nothing is waiting.
- [ ] The side shows the institution's facts, the last ePanduan import (programmes found and when) and its official sources.

### C. Drafts and publishing

- [ ] **Peti tugasan → Draf admin lain** lists drafts another admin started. As super admin, tick some and **Luluskan yang dipilih**: they are published; the list and the home counts go down.
- [ ] As an ordinary admin (`admin.b@contoh.com`), the same tab offers **Hantar yang dipilih**; the items move to another admin's **Untuk saya**.
- [ ] A draft requirement another admin prepared opens in the editor with a note saying you become its preparer when you save or send it.
- [ ] Sending a draft programme for review sends its requirement drafts too; approving it approves those in review. As super admin, approving also publishes its drafts.
- [ ] A published programme with requirement drafts shows "N syarat program ini masih draf…" with **Terbitkan N syarat** (super admin) or **Hantar N syarat untuk semakan** (others).
- [ ] A published requirement has **Buat versi baharu** (on its page and its route tab): version 2 opens with the same lines; students keep version 1 until version 2 is approved.
- [ ] As super admin, a published programme has **Nyahterbit untuk disunting** beside **Arkibkan**; after confirming it is a draft again and can be edited. Ordinary admins do not see it.

### D. Import

- [ ] **Import ePanduan → Terima** for many programmes saves all of them (no "Could not save" part way). A programme that cannot be saved is listed with its reason.

**Result:** ☐ All passed ☐ Problems found (describe below)

Tested by: ____________ Date: ____________

---

## Merit Lab and merit against the programme average (8 Nov 2026)

Formulas come from the ePanduan merit calculator (Kementerian Pendidikan Tinggi), read 8 Nov 2026. Use a student account with SPM results.

### A. SPM merit

- [ ] **Merit Lab** opens with the student's SPM grades (actual results, else targets). The four universal subjects come first (BM, BI, Matematik, Sejarah); a missing one is listed with "—".
- [ ] The stream follows the official rule for the subjects taken (Physics, Chemistry, Additional Mathematics and Computer Science is STEM B); choosing another one marks the merit **Cubaan**.
- [ ] Check one case by hand against the official calculator (https://online.mohe.gov.my/epanduan/kalkulatorMerit/spm) with the same grades, stream and co-curricular mark: both give the same merit to two decimals.
- [ ] Straight A+ in BM, BI, Matematik, Sejarah, Biologi, Kimia, Fizik and Pendidikan Islam, STEM A, co-curricular 10 gives **100.00**.
- [ ] Changing a grade updates the mark at once, the label turns to "Simulasi", and the row shows "asalnya X". Reloading the page brings back the profile's grades (nothing was saved).
- [ ] **Tambah subjek** adds a subject; × removes it. STEM C counts one package subject.
- [ ] The breakdown shows Universal /40, Pakej /30, Tambahan /10, Akademik /90, Kokurikulum /10; a missing universal or package subject is explained under it.

### B. CGPA merit

- [ ] A student after STPM, matriculation or foundation sees **PNGK anda**: CGPA 3.50 with co-curricular 9 gives **87.75**.
- [ ] A diploma student sees CGPA only (no co-curricular): CGPA 3.00 gives **75.00**.
- [ ] An A-Level student sees a note that there is no official A-Level formula, and the SPM merit.

### C. By level, and merit on the profile

- [ ] A Form 1–3 student has no **Merit Lab** in the menu. Opening `/ms/merit-lab` directly says merit starts in Form 4, with what helps now (interest test, exploring programmes). No merit card shows on programme pages or on the profile.
- [ ] A Form 4–5 student sees **Merit sasaran anda** in Merit Lab, worked out from their SPM target grades (even if a trial result was saved as actual), and the programme card says it is a target merit.
- [ ] After SPM (and after pre-university or a diploma), Merit Lab shows the merit from actual results or the CGPA.
- [ ] **Profil saya** shows the merit worked out automatically from the saved results (or "Merit sasaran anda" in Form 4–5), with **Cuba dalam Merit Lab**. Saving new results changes it without opening Merit Lab. A student with no results is told the merit appears once they add them.

### D. Against the programme average

- [ ] On a programme that takes SPM leavers and has an average merit (for example Diploma Sains Komputer, UTeM), the card **Merit anda berbanding purata program** shows both numbers, the gap in words and the year, tinted green (3 or more above), yellow (near) or red (more than 2 below), with the note that the average is not a guarantee.
- [ ] On a degree programme for STPM / matriculation students, an SPM student is told the average is for another group and no comparison is made.
- [ ] Set co-curricular to 7.5 in Merit Lab, then open the programme again: the card uses 7.5.
- [ ] A student with no results is asked to add them, with a link to Merit Lab.
- [ ] Both pages work in English (`/en/...`) and on a phone.

**Result:** ☐ All passed ☐ Problems found (describe below)

Tested by: ____________ Date: ____________
