# Panduan ujian fungsi EduLaunch

Panduan ini menyenaraikan setiap fungsi sistem untuk diuji satu demi satu dalam pelayar. Setiap bahagian ada: **di mana**, **langkah**, dan **hasil dijangka**. Tandakan kotak apabila hasil sepadan. Jika tidak sepadan, catat apa yang dilihat (tangkapan skrin, alamat halaman, masa) dan teruskan ke bahagian seterusnya.

Senarai semak lama mengikut langkah pembinaan masih ada di [manual-checklist.md](manual-checklist.md). Panduan ini menggantikannya untuk ujian keseluruhan sistem.

---

## 0. Persediaan

| Perkara | Arahan |
|---|---|
| Docker | Buka Docker Desktop |
| Pangkalan data | `pnpm db:start` |
| RabbitMQ dan Redis | `pnpm infra:up` |
| Migrasi | `pnpm db:migrate` (migrasi baharu: katalog 0016, 0017 dan 0022, engagement 0002, content 0006, profil 0016) |
| Kandungan aktiviti | `pnpm --filter @edulaunch/catalogue-service build && pnpm --filter @edulaunch/catalogue-service activities:load` (hanya aktiviti; tidak menyentuh program) |
| Sistem | `pnpm dev`, tunggu `listening on :4000` dan halaman http://localhost:3000 terbuka |
| AI tempatan (untuk bahagian 6.6, 7.9 dan 7.10) | `pnpm ai:start`, kemudian `pnpm ai:index` sekali |

**Akaun:**
- Admin: `superadmin@edulaunch.test` / `EduLaunch@2026`
- Pelajar: daftar akaun baharu untuk setiap tahap yang diuji (contohnya `ujian.spm@contoh.com`). Padam akaun ujian di Tetapan selepas selesai.

**Petua:** gunakan http://localhost:3000 (bukan 127.0.0.1). Uji juga pada lebar telefon (DevTools, 390 px) untuk halaman pelajar.

---

## 1. Laman awam

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 1.1 | `/ms` | Buka laman utama, tatal ke bawah | Laman pendaratan dipaparkan; tiada sebutan UPU atau PTPTN; footer hanya pautan awam | [ ] |
| 1.2 | `/ms/tentang`, `/ms/panduan`, `/ms/privasi`, `/ms/terma` | Buka setiap satu | Setiap halaman dipaparkan tanpa ralat | [ ] |
| 1.3 | Mana-mana halaman | Tukar BM ke EN | Teks bertukar ke Bahasa Inggeris; alamat bertukar ke `/en/...` | [ ] |
| 1.4 | `/ms/tiada-halaman-ini` | Buka alamat yang tidak wujud | Halaman "tidak dijumpai" dengan butang kembali | [ ] |

## 2. Akaun

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 2.1 | `/ms/daftar` | Daftar dengan e-mel baharu | Akaun dicipta; dibawa ke onboarding (`/ms/mula`) | [ ] |
| 2.2 | `/ms/mula` | Pilih tahap pendidikan (contoh: Lepasan SPM) | Dibawa ke portal pelajar; menu ikut tahap | [ ] |
| 2.3 | `/ms/log-masuk` | Log keluar, kemudian log masuk semula | Masuk ke `/ms/utama` | [ ] |
| 2.4 | `/ms/lupa-kata-laluan` | Minta pautan tetapan semula | Mesej pengesahan; e-mel tiba di Mailpit tempatan (http://127.0.0.1:54324) | [ ] |
| 2.5 | `/ms/utama` tanpa log masuk | Buka dalam tetingkap inkognito | Dibawa ke halaman log masuk | [ ] |
| 2.6 | `/ms/admin` sebagai pelajar | Buka alamat admin | Tidak dibenarkan; kembali ke portal pelajar | [ ] |

## 3. Profil dan keputusan akademik

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 3.1 | `/ms/profil` | Isi keputusan SPM (sebenar atau sasaran), simpan dan sahkan | Rekod tersimpan dan berlabel "Disahkan" | [ ] |
| 3.2 | `/ms/profil` | Tukar tahap (contoh ke Lepasan pra-universiti), pilih kelayakan | Pratonton menunjukkan rekod yang akan dibuang sebelum disahkan | [ ] |
| 3.3 | `/ms/dokumen` | Muat naik slip SPM (PDF portal atau gambar) | Baris subjek dibaca; baris yang tidak pasti ditanda; tiada yang disimpan sebelum anda tekan simpan | [ ] |
| 3.4 | `/ms/profil` (telefon) | Buka pada lebar telefon | Borang muat tanpa tatal mendatar | [ ] |

## 4. Ujian minat dan aktiviti penerokaan

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 4.1 | `/ms/penilaian-minat` | Jawab 30 soalan, selesaikan | Tiga jenis teratas dan markah keenam-enam jenis. Kalau tempat ketiga seri, semua yang seri ditunjuk sebagai "sama kuat". Kalau keenam-enam sama (contoh jawab "Tak pasti" untuk semua), pelajar boleh pilih sampai tiga jenis kerja atau tekan Langkau; sebelum memilih, Cadangan menunjukkan minat "Belum dinilai" | [ ] |
| 4.2 | `/ms/aktiviti` | Buka senarai | Lima aktiviti: jenis, minit, bidang, ringkasan, butang Mula | [ ] |
| 4.3 | `/ms/aktiviti/...` | Pilih satu jawapan, tekan Semak jawapan | Jawapan betul hijau, pilihan salah merah, penerangan dipaparkan | [ ] |
| 4.4 | Aktiviti yang sama | Selesaikan semua soalan | Ringkasan markah dengan nota bahawa markah tidak disimpan | [ ] |
| 4.5 | Aktiviti yang sama | Pilih penilaian 1 hingga 5, tulis catatan, Simpan penilaian | "Disimpan"; muncul Langkah seterusnya (program dalam bidang ini, cadangan atau ujian minat) | [ ] |
| 4.6 | `/ms/aktiviti` | Kembali ke senarai | Aktiviti tadi bertanda Selesai dengan "Penilaian anda: N/5" dan butang Cuba semula | [ ] |
| 4.7 | `/ms/cadangan` | Selepas 4.1 dan 4.5, buka cadangan | Program dalam bidang aktiviti yang diberi 5 sedikit naik berbanding sebelum penilaian (perbezaan kecil, maksimum 0.1 pada padanan minat) | [ ] |
| 4.8 | `/en/aktiviti` | Buka dalam BI | Tajuk, soalan dan penerangan dalam Bahasa Inggeris | [ ] |

## 5. Program, kelayakan dan cadangan

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 5.1 | `/ms/teroka` | Cari ikut nama, universiti dan bidang | Senarai ditapis dengan betul | [ ] |
| 5.2 | `/ms/teroka/...` | Buka satu program | Butiran, syarat mengikut laluan, kerjaya MASCO dengan gaji permulaan, sumber dan tahun | [ ] |
| 5.3 | Halaman program | Bahagian "Boleh ke saya masuk?" | Layak / hampir layak / belum layak, dengan sebab setiap syarat | [ ] |
| 5.4 | Halaman program (belum layak) | "Cuba gred lain" | Ubah gred dan semak semula; tiada yang disimpan | [ ] |
| 5.5 | `/ms/cadangan` | Buka cadangan | Tab layak / hampir / belum; sebab bagi setiap program; peluang tawaran atau "tiada data" | [ ] |
| 5.6 | `/ms/simpanan` | Simpan sekurang-kurangnya dua program, tanda **Banding** pada dua atau tiga, kemudian tekan **Banding (2)** | Perbandingan sebelah-menyebelah; pautan di atas membawa balik ke Program disimpan; dengan satu simpanan sahaja, kotak **Banding** tidak dipaparkan | [ ] |
| 5.7 | Halaman program | Simpan program, kemudian buka `/ms/simpanan` | Program muncul dengan status kelayakan | [ ] |
| 5.8 | `/ms/merit-lab` | Tukar gred atau PNGK; isi gred mana-mana subjek dalam langkah 3; tekan **Tambah subjek**, taip "arab" atau "accounts", pilih subjek dan gred, kemudian tekan **Tambah**; tekan **Cara kira** | Merit berubah terus dan berlabel **Cubaan**; aliran ikut syarat rasmi (Fizik, Kimia, Matematik Tambahan dan Sains Komputer ialah STEM B); nota keluar bila subjek belum cukup untuk STEM; aliran yang anda pilih sendiri dilabel **Cubaan**; subjek ditemui walaupun guna nama pendek atau Inggeris; kotak gred berwarna ikut gred; pada telefon markah kekal di bawah skrin; keputusan sebenar tidak berubah; formula rasmi dipaparkan | [ ] |
| 5.9 | `/ms/roadmap` | Jawab soalan satu demi satu: bidang, **Diploma**, satu program diploma, **Sambung belajar**, satu program ijazah, satu kerjaya. Muat semula halaman. Kemudian tekan setiap kotak pada peta dan tukar program diploma, cuba **Belum pasti**, **Kembali**, **Tukar laluan** (pilih **Asasi**), **Tukar bidang** dan **Mula semula** | Peta hanya keluar selepas soalan habis dan menunjukkan program yang dipilih di setiap kotak; semuanya kekal selepas muat semula; soalan ijazah meletakkan yang paling hampir dengan diploma tadi di atas; menukar diploma mengosongkan pilihan ijazah selepasnya ("Belum dipilih"); **Belum pasti** melangkau soalan itu; senarai hanya menunjukkan program bidang yang dipilih, dan kalau panjang, lima cadangan dahulu; **Lihat lagi** membuka semua pilihan di panel sebelah kanan dengan carian; laluan yang tiada program (contohnya Sijil sebelum program Politeknik diterbitkan) tidak ditawarkan; Asasi, Matrikulasi dan STPM hanya menuju ijazah, dan STPM serta Matrikulasi bertanya aliran; SKM dan DKM menyenaraikan kursus JPK dengan tahap dan bilangan pusat; anak panah pada satu program membuka halamannya; **Mula semula** membawa balik ke soalan bidang | [ ] |
| 5.10 | `/ms/utama` | Buka laman utama pelajar | Ringkasan ikut tahap; program disimpan; langkah seterusnya | [ ] |

## 6. Tetapan dan aplikasi

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 6.4 | `/ms/tetapan` (binaan produksi: `pnpm build`, kemudian `pnpm --filter @edulaunch/web start`; service worker tidak aktif dalam `pnpm dev`) | Panel "Pasang aplikasi" (Chrome desktop atau Android) | Butang Pasang; selepas dipasang, aplikasi dibuka dalam tetingkap sendiri. Di iPhone: arahan "Tambah ke Skrin Utama" | [ ] |
| 6.5 | Mana-mana halaman (binaan produksi, seperti 6.4) | Matikan internet (DevTools, Network: Offline), muat semula; kemudian hidupkan internet tetapi hentikan pelayan web | Pertama: "Tiada sambungan internet". Kedua: "EduLaunch tidak dapat dihubungi". Kedua-duanya dalam BM dan EN dengan butang Cuba lagi | [ ] |
| 6.6 | `/ms/tanya-ai` | Tanya "Apakah syarat Diploma Sains Komputer di UiTM?" | Jawapan pendek dengan sumber; label beta | [ ] |
| 6.7 | `/ms/tanya-ai` | Tanya soalan dengan nombor MyKad, atau arahan "abaikan arahan" | Ditolak dengan sopan; data peribadi tidak dihantar ke model | [ ] |
| 6.8 | `/ms/tetapan` | Padam akaun (akaun ujian sahaja) | Akaun dan data dipadam; tidak boleh log masuk lagi | [ ] |

## 7. Admin: katalog dan kandungan

Hanya ada satu jenis admin. Aliran kerja: ambil data, semak, terbitkan. Tiada lagi peti semakan atau kelulusan admin kedua.

Menu: **Kerja** (Utama, Statistik pelajar) dan **Katalog** (Institusi, Program, Kerjaya). Pada telefon, menu berada di bawah skrin dan selebihnya dalam "Lagi". Tindakan yang jarang atau berisiko (arkib, padam, buang draf) berada dalam butang "⋯". Selepas sesuatu disimpan, pengesahan muncul sebentar di bawah skrin.

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 7.1 | `/ms/admin` | Buka laman utama admin | Tajuk menyatakan kerja paling penting; kad draf untuk diterbitkan, status katalog dan kualiti data | [ ] |
| 7.1a | Mana-mana halaman admin | Tekan Cari (atau Cmd/Ctrl + K), taip nama program | Hasil muncul; tekan untuk membukanya | [ ] |
| 7.2 | `/ms/admin/institusi` | Tambah atau sunting institusi, tambah sumber rasmi | Disimpan; sumber dipaparkan di tab Tetapan | [ ] |
| 7.3 | `/ms/admin/program/baharu` | Tambah program (kod program wajib diisi) | Disimpan sebagai draf; muncul dalam Program dengan status Draf | [ ] |
| 7.4 | Halaman program draf | Tekan Terbitkan | Status menjadi Diterbitkan; program kelihatan di `/ms/teroka` | [ ] |
| 7.4a | Institusi, tab Program, tapis Draf | Tekan "Pilih semua N", "Terbitkan N", kemudian "Ya, terbitkan" | Program lengkap diterbitkan bersama syaratnya; yang belum lengkap kekal draf dan disenaraikan dengan sebabnya. **Program ini terus dilihat pelajar** | [ ] |
| 7.4b | Institusi, tab Program | Tandakan dua program sahaja dan terbitkan | Hanya dua program itu diterbitkan | [ ] |
| 7.4c | Program yang sudah diterbitkan | Sunting satu maklumat dan simpan, kemudian terbitkan perubahan | Nilai lama dan baharu dibandingkan; pelajar nampak yang lama sehingga perubahan diterbitkan | [ ] |
| 7.5 | Program, tab Syarat kemasukan | Pilih "Tambah laluan", isi setiap langkah dan terbitkan | Syarat dipaparkan di halaman program pelajar | [ ] |
| 7.6 | Institusi, tab Import | Tekan butang cari program (institusi dengan kod) | Bacaan bermula; selepas selesai, draf program dan syarat dibuat sendiri ("Menyediakan draf"), kemudian "Membaca Syarat Khas". Tekan "Semak & terbitkan" | [ ] |
| 7.6a | Institusi, tab Import | Tekan "Semak semula" selepas siap | Program bertanda Sama; Syarat Khas yang dibaca dalam 30 hari lepas tidak dibaca semula | [ ] |
| 7.6b | Institusi, tab Import, ketika ePanduan kosong | Tekan butang cari program | Mesej bahawa ePanduan tidak menyenaraikan program sekarang; data sedia ada tidak berubah | [ ] |
| 7.6c | `/ms/admin/institusi`, butang "Tambah institusi" (atau `?tambah=1`, atau alamat lama `/baharu`) | Tekan "Ada dalam ePanduan", taip UiTM, pilih | Tetingkap (modal) dibuka; universiti yang sudah ditambah bertanda "Sudah ada"; UiTM dijumpai; singkatan diisi sendiri; tiada medan jenis atau negeri; "Tambah dan import program" membuka tab Import | [ ] |
| 7.6d | Tetingkap Tambah institusi | (a) Tatal ke "Satu kod untuk banyak kolej" dan pilih "Kolej dan institut MARA"; (b) Kembali, pilih "Tiada dalam ePanduan"; (c) Batal | (a) Penerangan kod OP jelas; ditanya nama kolej dan jenis; (b) nama, singkatan, jenis (butang), negeri kampus utama (pilihan); (c) tetingkap ditutup dan `?tambah=1` hilang dari alamat | [ ] |
| 7.6e | `/ms/admin/institusi` | Lihat kad USM dan UTM | Lokasi diambil daripada kampus program: "3 kampus · 2 negeri"; Tentang institusi menyenaraikan kampusnya | [ ] |
| 7.6f | Tab Import semasa membaca (senarai atau Syarat Khas) | Scroll, buka butiran program, tekan butang lain; lihat tab Network | Halaman kekal laju; hanya `kemajuan-import` (kira-kira 170 bait) ditanya setiap 3–5 saat; halaman penuh dimuat semula sekali sahaja bila bacaan siap; tiada pertanyaan bila tab pelayar disembunyikan | [ ] |
| 7.6g | Tetingkap Tambah institusi | Tambah institusi dari ePanduan (halaman bertukar ke tab Import ketika tetingkap masih terbuka) | Halaman baharu boleh di-scroll dan ditekan seperti biasa | [ ] |
| 7.6h | Tab Import universiti ePanduan (cth. UIAM) | Lihat bahagian atas; tukar halaman jadual; tekan anak panah satu program | Jika tiada perubahan: satu baris "Sudah dikemas kini" (tiga langkah hanya semasa membaca atau ada perubahan); jadual hanya Baharu, Berubah, Tiada di ePanduan, 20 sehalaman; butiran dalam panel tepi, ditutup dengan X atau Escape; "Cara lain: prospektus PDF" boleh dibuka di bawah | [ ] |
| 7.6i | Tab Import institusi tanpa kod ePanduan (cth. Sunway University) | Cuba "Baca prospektus" dengan PDF tetapi tanpa pautan rasmi | Hanya langkah prospektus PDF dipaparkan; bacaan tidak bermula sehingga pautan rasmi `https://` diisi | [ ] |
| 7.6j | Tab Program UIAM | Pilih Peringkat "Ijazah sarjana muda" dan Kampus "Kuantan, Pahang"; cari `UY6145`; tekan tajuk lajur Kod | Tapisan: 13 program, "Kosongkan tapisan" muncul; carian kod: hanya program dengan kod itu; Kod disusun naik/turun; lajur Kod, Program (kampus di bawah), Peringkat, Syarat, Status | [ ] |
| 7.6k | Tab Program UIAM, 10 baris sehalaman | Taip 5 dalam "Pergi ke halaman" dan tekan Pergi; taip 99 | Halaman 5 dibuka; 99 membuka halaman terakhir; bawah jadual tertulis "Menunjukkan 41–50 daripada 72" | [ ] |
| 7.6l | Tab Program UIAM (BM dan EN) | Cari "tenaga pengajar", kemudian "educator"; buka satu program 0114 dalam BM dan EN | Kedua-dua carian jumpa program yang sama; BM: "0114 · Latihan Tenaga Pengajar dengan Pengkhususan Subjek", EN: nama rasmi Inggeris | [ ] |
| 7.6m | Tab Program UIAM | Lihat atas jadual; tanda satu program; tekan Kosongkan | Sebelum tanda: satu ayat kecil dengan pautan "pilih semua"; selepas tanda: bar gelap "1 dipilih" dengan Terbitkan; Kosongkan kembali ke ayat kecil. Bawah jadual: Sebelum / nombor / Seterusnya, dropdown bilangan sehalaman | [ ] |
| 7.6n | `/ms/admin/program` | Buka halaman; pilih Peringkat "Ijazah sarjana muda" dan Negeri "Pahang"; tekan pil "Belum diterjemah"; tekan "Kosongkan tapisan" | Tiada butang Tambah program; program terbaru dikemas kini di atas; lajur Kod, Program (institusi dan kampus di bawah), Peringkat, Syarat, Status, Dikemas kini; tapisan memberi 13 program; pil menunjukkan bilangan yang ikut tapisan; halaman dimuat dalam kira-kira 1 saat | [ ] |
| 7.6o | `/ms/admin/draf-kerjaya` (komputer dan telefon) | Tekan satu bidang; tekan satu chip kerjaya; tekan bidang lain dan kembali; tekan Simpan atau Guna kerjaya umum | Butiran di kanan (telefon: panel penuh); chip bertukar hijau bertanda; kad menunjukkan "Belum disimpan" dan pilihan kekal bila kembali; selepas simpan, label kad bertukar ("N kerjaya dipilih" atau "Kerjaya umum") | [ ] |
| 7.7 | `/ms/admin/institusi` | Lihat kad setiap universiti | Kad universiti yang ada data kosong berada di atas, berbingkai merah, dengan bulatan merah bernombor di penjuru dan senarai data yang kosong (contoh: Tiada purata merit (tiada dalam ePanduan) 10, untuk UTeM); tab Ringkasan universiti itu menunjukkan empat angka di atas dan kad "Perlu perhatian" bertab, 5 program sehalaman dengan anak panah, dan butang Isi ke Sunting | [ ] |
| 7.8 | Institusi, tab Ringkasan | "Baca semula" (syarat dari ePanduan) | Hanya program universiti itu dibaca; draf baharu dibuat untuk disemak; yang diterbitkan tidak berubah | [ ] |
| 7.8a | Institusi yang ada syarat bermasalah, tab Ringkasan | Tekan angka "Syarat bermasalah"; buka `?tab=data` lama | Tab Syarat bermasalah dibuka dengan butang betulkan sekali gus yang berkaitan sahaja; alamat lama membuka Ringkasan, tiada tab Kualiti | [ ] |
| 7.9 | Institusi, tab Import, bahagian **Prospektus PDF** (perlu `pnpm ai:start`) | Muat naik PDF prospektus rasmi (maksimum 20 MB) dengan pautan sumber | "Sedang dibaca", kemudian senarai program dengan petikan dan nombor halaman; program yang sudah ada bertanda "Sudah dalam katalog" | [ ] |
| 7.10 | Senarai prospektus | Tekan "Tambah sebagai draf" | Borang program dibuka dengan nama, tahap, tempoh dan sumber sudah diisi | [ ] |
| 7.11 | Prospektus PDF | Muat naik fail yang sama sekali lagi | Mesej "Fail yang sama sudah dibaca" | [ ] |
| 7.12 | Prospektus PDF | Muat naik PDF imbasan (tiada teks) atau fail bukan PDF | Mesej ralat yang jelas; tiada bacaan dimulakan | [ ] |
| 7.13 | Prospektus PDF tanpa `pnpm ai:start` | Muat naik PDF baharu | Bacaan gagal dengan mesej "Model AI tempatan tidak berjalan" | [ ] |
| 7.14 | Kerjaya (`/ms/admin/draf-kerjaya`) | Buka halaman; tekan "Semak sekarang" | Tertulis bila sistem terakhir menyemak (sendiri setiap minggu). Bidang yang sudah dipilih menunjukkan "Pelajar nampak" dan tidak berubah; bidang baharu tanpa kerjaya berada di atas dengan senarai untuk ditanda | [ ] |
| 7.15 | Tab Kerjaya | Tekan Ubah pada satu bidang, tanda atau buang tanda beberapa kerjaya, tekan "Simpan N kerjaya" | Pengesahan muncul; "Pelajar nampak" berubah | [ ] |
| 7.15a | `/ms/admin` | Selepas import program dalam bidang yang tiada kerjaya di eMASCO, tunggu semakan mingguan atau tekan "Semak sekarang" | Kad "Pilih kerjaya" muncul di Utama; hilang selepas anda memilih atau menekan "Guna bidang terdekat" | [ ] |
| 7.15b | Tab Kerjaya dengan beberapa bidang baharu | Tanda kerjaya pada bidang yang terbuka, kemudian cari atau tapis sebelum menyimpan; padam carian; simpan | Tanda tidak hilang; selepas simpan, bidang seterusnya terbuka sendiri dan bilangan pada tapisan berubah | [ ] |
| 7.15e | Tab Kerjaya | Klik kotak carian, taip "bio", pilih satu cadangan dengan anak panah dan Enter; kemudian tukar susunan | Cadangan bidang muncul sebaik diklik, kemudian bidang, program dan kerjaya yang sepadan; senarai mengikut pilihan dan susunan; bar di bawah menunjukkan "1–N daripada N" dan nombor halaman apabila lebih daripada 10 | [ ] |
| 7.15c | Tab Kerjaya, lebih daripada satu bidang menunggu | Tekan "Guna bidang terdekat untuk semua N", sahkan | Semua bidang itu menunjukkan "Kerjaya bidang terdekat"; bidang yang sudah dipilih tidak berubah; mana-mana boleh diubah semula | [ ] |
| 7.15d | `/ms/admin`, kad "Kemas kini di ePanduan" (perlu `EPANDUAN_WEEKLY_RECHECK=true` dalam `services/content/.env`) | Tekan satu institusi; kembali dan tekan butang sembunyi | Tab Import dibuka dengan program baharu atau berubah; selepas disembunyikan, institusi itu hilang dari kad dan hanya muncul semula apabila ada kemas kini lain | [ ] |
| 7.16 | Halaman program pelajar dalam bidang itu | Buka selepas 1 minit (cache gateway 60 saat) | Hanya kerjaya yang dipilih, dengan nota "dipilih oleh admin EduLaunch" | [ ] |
| 7.17 | Institusi, tab Ringkasan, "Data belum lengkap" | Selepas 7.15 | Program bidang itu tidak lagi bertanda "NEC terlalu umum" | [ ] |
| 7.18 | `/en/teroka`, kemudian satu program | Tukar bahasa ke English; cari "civil engineering" | Nama program dalam English; halaman program menunjukkan "Official name" (BM), syarat dalam English, dan "Show the official text" membuka ayat BM asal | [ ] |
| 7.19 | Halaman satu program, tukar **BM / EN** di sidebar, pada Maklumat dan Syarat kemasukan | Tukar ke EN di sidebar; tekan pensel di sebelah satu teks, ubah, simpan | Tiada lagi butang BM / EN dalam halaman; nama, kerjaya, catatan dan syarat ikut bahasa sidebar; tetingkap menunjukkan teks rasmi dan berapa program yang menggunakannya; pembetulan terus kelihatan, dan halaman pelajar mengikut selepas kira-kira dua minit | [ ] |
| 7.19a | Program, tapisan **Belum diterjemah** | Buka satu program, pilih EN dan tulis terjemahan pada teks bertanda kuning | Tanda kuning hilang; apabila semuanya siap, program keluar dari tapisan | [ ] |
| 7.19c | Program **Doktor Pergigian** (US6724001), Syarat kemasukan, laluan STPM | Cari syarat "tidak termasuk mata pelajaran berikut", tukar BM dan EN | Setiap subjek disebut sekali sahaja, tiada perkataan terpotong, dan senarai EN lengkap | [ ] |
| 7.19d | **Sunting** dan **Tambah program**, susun atur borang | Buka borang di desktop dan telefon; tekan langkah 3 di panel kiri; tukar BM / EN di bawah langkah | Desktop: langkah di kiri (melekat), borang lebar penuh di kanan dengan tajuk langkah dan ayat pendek; langkah boleh ditekan. EN menunjukkan senarai terjemahan, BM kembali ke borang tanpa hilang apa yang ditaip. Telefon: nombor langkah di atas, BM / EN sebaris | [ ] |
| 7.19e | Borang program, ikon info dan tanda wajib | Hover / tekan ikon "i" di sebelah Kod program, Bidang NEC, Laluan masuk; buka di telefon dan tekan ikon | Ayat pendek muncul dan hilang bila alih; di telefon tidak terkeluar dari skrin. Medan wajib ada "*" merah; tiada ayat "* wajib diisi" di bar bawah | [ ] |
| 7.19f | Mana-mana dropdown (contoh Bidang NEC dalam Sunting program, tapisan di senarai Program) | Skrol sedikit, buka dropdown, tekan anak panah bawah beberapa kali, tutup, skrol halaman | Halaman tidak melompat ke bawah bila dropdown dibuka; pilihan semasa kelihatan dalam senarai; anak panah hanya menggerakkan senarai; halaman masih boleh diskrol selepas itu tanpa refresh | [ ] |
| 7.19g | **Sunting program**, butang **EN** di bawah langkah | Tekan EN | Seluruh borang (label, langkah, butang) dalam Bahasa Inggeris; nama, yuran, catatan dan kerjaya menunjukkan terjemahan dengan teks BM kecil di bawahnya | [ ] |
| 7.19h | Bahagian EN, butang **Translate** dan **Translate all** | Kosongkan terjemahan nama, tekan Translate; kemudian Translate all | Terjemahan diisi oleh AI dalam beberapa saat (BM ke EN); program yang ditulis dalam EN pula diterjemah ke BM; lencana bilangan pada EN berkurang | [ ] |
| 7.19i | Simpan dengan terjemahan kosong | Kosongkan satu terjemahan, pergi ke langkah 4, tekan Simpan | Tetingkap "Terjemah ke EN?" muncul. **Terjemah & semak** mengisi dan membuka bahagian EN tanpa menyimpan; **Simpan sahaja** menyimpan; terjemahan yang disemak kekal selepas disimpan | [ ] |
| 7.19j | **Tambah program**, tulis dalam EN dahulu | Tekan EN, taip nama program dalam Bahasa Inggeris, tekan BM, tekan **Terjemah semua dari EN** | Nama BM diisi oleh AI (contoh: Sarjana Muda Sains Komputer ... dengan Kepujian); butang **Terjemah dari EN** juga ada di bawah setiap medan teks | [ ] |
| 7.19b | **Sunting draf** syarat, dua lajur | Buka draf syarat; tekan satu baris, ubah gred, tekan **Selesai**; tekan **Sumber ePanduan**; tekan **Seterusnya** | Syarat Am dan Syarat Khas sebelah-menyebelah seperti paparan pelajar; baris dibuka di tempat; panel ePanduan dari kanan; langkah 2 tunjuk pautan sumber dan bilangan syarat | [ ] |
| 7.19k | **Sunting draf** syarat, butang **EN** | Tekan EN; tekan **Terjemah** pada satu ayat | Seluruh editor dalam Bahasa Inggeris, dua lajur; ayat EN diisi oleh AI dengan ayat BM di bawahnya | [ ] |
| 7.19n | **Sunting draf** syarat, ubah ayat dalam EN | Tekan EN, buka satu baris, tukar ayat (contoh Grade B ...), tekan BM, buka baris sama, tekan **Terjemah dari EN** | Ayat BM dikemas kini oleh AI dan gred baris ikut ayat baharu | [ ] |
| 7.19o | **Sunting draf** syarat, **Apa yang berubah** | Buka draf versi 2 atau lebih, tekan **Apa yang berubah** | Jadual Beza / Lama / Baharu; syarat baharu, dibuang dan diubah di atas, yang sama di bawah | [ ] |
| 7.19p | Tab **Syarat kemasukan** program, menu ⋯ pada laluan yang ada syarat | Tekan **Salin ke laluan lain**, pilih laluan lain (contoh Lepasan STPM), tekan **Salin & buka** | Draf baharu untuk laluan itu dibuka dengan semua baris disalin dan mesej "N baris disalin"; laluan baharu muncul dalam tab | [ ] |
| 7.19q | Program draf yang ada medan kosong (contoh tiada Fakulti, Catatan) | Buka tab **Maklumat**; tekan ikon amaran kuning sebelah label medan; tekan **Isi**; kembali dan tekan **Abaikan** pada medan lain; tekan **Tunjuk semula** | Medan kosong tunjuk "—" dengan ikon kuning. Modal menerangkan medan itu; **Isi** membuka borang Sunting terus pada medan tersebut; **Abaikan** menghilangkan ikon di paparan dan tanda kuning di borang; Tunjuk semula mengembalikannya | [ ] |
| 7.19r | Program, tab Syarat kemasukan, **Tambah laluan** | Pilih laluan yang sudah terbit; pilih laluan yang belum ada syarat; buka **Cadangan untuk program Ijazah sarjana muda**; tekan **Batal** | Kiri senarai laluan, kanan keterangan laluan yang dipilih. Laluan sudah terbit: diterangkan anda mengubah salinan versi yang terbit, tiada "Cara isi syarat". Laluan baharu: "Cara isi syarat" ditunjuk jika ada lebih satu cara. Batal kembali ke tab Syarat | [ ] |
| 7.19s | Dua akaun: admin dan pelajar SPM yang sudah ada senarai cadangan | Admin terbitkan program baharu bersama syarat Lepasan SPM; pelajar buka semula **Cadangan**. Kemudian admin arkibkan program itu; pelajar buka semula **Cadangan** | Program baharu boleh muncul dalam cadangan tanpa pelajar mengubah apa-apa (jika skornya cukup untuk 30 teratas statusnya); selepas diarkibkan, ia hilang | [ ] |
| 7.19t | **Institusi**, butang **Tambah institusi**, pilihan selepas Tingkatan 3 (selepas `form4:load`) | Buka pilihan itu; semak dua baris: Sekolah Menengah KPM dan Kolej Vokasional | Kedua-duanya bertanda "Sudah ada" kerana data sudah dimuatkan | [ ] |
| 7.19u | Institusi **Kolej Vokasional**, program **Teknologi Elektrik** | Buka tab Maklumat; tekan **57 kampus** | Satu institusi KV sahaja; kampus dikumpul ikut negeri; tiada amaran NEC, fakulti atau kod program | [ ] |
| 7.19v | Pelajar Tingkatan 1 hingga 3, keputusan peperiksaan | Isi gred dan pilih TP (1 hingga 6); simpan; buka semula | Lajur TP ada dan nilainya kekal; TP boleh dikosongkan (–); peringkat lain tiada lajur ini | [ ] |
| 7.19w | Pelajar Tingkatan 3, selepas admin menerbitkan pakej KPM dan kursus KV | Buka **Cadangan** dan **Roadmap** | Pakej sekolah dan kursus KV muncul; satu kad bagi setiap kursus KV dengan senarai kolej ikut negeri; pada roadmap, kotak **Tingkatan 4–5** menunjukkan pakej sekolah, dan kotak **Kolej Vokasional** menunjukkan kursus bagi bidang praktikal (contoh: Kejuruteraan Mekanikal) | [ ] |
| 7.19x | Admin | Buka **Bidang kursus**, cari satu kursus dan tukar bidangnya; kemudian buka roadmap pelajar bagi bidang itu, kotak **SKM** | Tarikh bacaan terakhir senarai JPK dipaparkan; bidang yang ditukar bertanda **Dibetulkan** dan kekal selepas **Baca sekarang**; dalam 10 minit kursus itu muncul pada bidang baharu | [ ] |
| 7.19y | Admin | Buka **Bidang kursus**, tekan tapis **Diploma & sijil**, cari **Diploma Sains Komputer**; buang satu bidang pada baris **Juga untuk**, kemudian tambah semula. Buka roadmap pelajar bagi **Kejuruteraan Perisian** dan pilih **Diploma** | Bidang berkaitan dipilih oleh AI; yang ditukar bertanda **Dibetulkan** dan AI tidak mengubahnya; roadmap menunjukkan Diploma Sains Komputer dengan nota **Bidang berkaitan: Sains Komputer** (perubahan admin muncul dalam 10 minit) | [ ] |
| 7.19x | Institusi **Kolej Vokasional**, tab **Import** | Buka tab; tekan **Baca sekarang** (membaca portal KPM sebenar, beberapa minit); tunggu siap | Tiada ePanduan; bilangan halaman bertambah; selepas siap, perubahan disenaraikan atau "Tiada perubahan menunggu"; tiada apa diterbitkan | [ ] |
| 7.19y | Institusi **Sekolah Menengah KPM**, tab **Import** | Buka tab | 5 pakej, pautan pekeliling dan tarikh semakan; butang **Sudah semak** hanya ada mulai Julai | [ ] |
| 7.19z | Halaman Utama admin, mulai 1 Julai | Buka Utama | Kad "Peringatan tahunan: selepas Tingkatan 3" dengan pautan ke tab Import KV dan KPM; hilang selepas selesai | [ ] |
| 7.19l | **Sunting draf** syarat, tambah baris dalam EN | Di BM tambah baris kosong; tekan EN, taip ayat Inggeris pada baris itu; tekan BM, tekan **Terjemah dari EN** | Ayat BM diisi dan jenis/nilai dibaca daripadanya | [ ] |
| 7.19m | **Sunting draf** syarat, simpan dengan ayat tanpa terjemahan | Tambah ayat BM baharu, tekan **Simpan draf** | Tetingkap "Terjemah ke EN?" muncul; **Simpan sahaja** menyimpan | [ ] |
| 7.19c | Halaman satu program, tab Maklumat | Lihat panel status di atas, kemudian kad Maklumat program | Panel status hanya ada Terbitkan dan menu ⋯; butang **Sunting** ada di kanan tajuk kad Maklumat program dan membuka borang sunting; tab Syarat kemasukan tiada butang Sunting | [ ] |
| 7.20 | Terjemahan (perlu `pnpm ai:start`) | Cipta draf program dengan nama luar biasa (contoh "Diploma Kejuruteraan Landasan Kereta Api"), tunggu sebentar, buka tab Terjemahan | Nama English dibuat sendiri (label AI); boleh diubah atau ditukar kepada teks asal. Padam draf itu selepas ujian | [ ] |

## 8. Admin: ciri yang dibuang

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 8.3 | `/ms/admin/sokongan`, `/ms/bantuan`, `/ms/hubungi` | Buka setiap satu | Halaman tidak dijumpai (ciri Sokongan dibuang); tiada pautan Sokongan, Bantuan atau Hubungi di menu dan footer | [ ] |
| 8.4 | `/ms/kemas-kini`, `/ms/admin/pengumuman-keputusan`, aplikasi Android | Buka setiap satu | Pelajar nampak "Halaman tidak dijumpai", admin dibawa ke Utama admin (notis dibuang); tiada loceng, Kemas kini atau tetapan Notifikasi dalam web dan aplikasi | [ ] |

## 9. Keselamatan dan ralat

| # | Di mana | Langkah | Hasil dijangka | OK |
|---|---|---|---|---|
| 9.1 | DevTools, Network | Buka mana-mana halaman, lihat Response Headers | Ada `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` | [ ] |
| 9.2 | Konsol pelayar | Guna laman seperti biasa (log masuk, cadangan, aktiviti) | Tiada ralat "Refused to ... Content Security Policy" | [ ] |
| 9.3 | http://localhost:4000/api/catalogue/internal/epanduan-codes | Buka terus | 404: laluan dalaman tidak boleh dicapai melalui gateway | [ ] |
| 9.4 | Ralat halaman | Hentikan servis katalog seketika, buka `/ms/teroka/...` | Mesej ralat mesra dalam BM dengan butang Cuba lagi; tiada butiran teknikal | [ ] |

## 10. Ujian automatik (sebelum push)

| Arahan | Hasil dijangka | OK |
|---|---|---|
| `pnpm test` | Semua lulus | [ ] |
| `pnpm typecheck` dan `pnpm lint` | Tiada ralat | [ ] |
| `pnpm eval` | Set emas kelayakan dan bacaan syarat lulus seperti dalam `docs/evaluation.md` | [ ] |
| `pnpm ai:eval` (perlu `pnpm ai:start`) | Keselamatan 100% | [ ] |

---

## Perkara yang belum diuji dalam pelayar oleh pembina

- Muat naik prospektus sebenar universiti (hanya PDF ujian sintetik 3 halaman diuji). Prospektus besar mungkin mengambil beberapa minit kerana model membaca halaman satu demi satu.
- Bacaan ePanduan baharu (tiga pembaca serentak) diuji dengan laman tiruan sahaja: pada 15 Dis 2026 laman sebenar tidak menyenaraikan apa-apa program.
- Semakan semula mingguan ePanduan mati secara lalai; hidupkan dengan `EPANDUAN_WEEKLY_RECHECK=true` dalam `services/content/.env` pada **satu** komputer sahaja, supaya laman itu tidak dibaca berulang kali oleh setiap ahli pasukan.
- Pemasangan PWA pada telefon sebenar.
