# Laporan audit sistem EduLaunch, 30 Disember 2026

Audit dibuat pada komputer pembangunan sahaja. Sebelum reset, data sebenar hanya dibaca, dan ujian yang menulis data menggunakan pangkalan data sementara. Selepas reset pada hari yang sama, ujian pelajar dibuat dengan akaun ujian. Status **BLOCKED** bermaksud belum diuji, bukan lulus.

## Ringkasan

- 14 perkara direkodkan (EDU-01 hingga EDU-14). 5 pepijat sudah dibaiki (1 kritikal, 2 tinggi, 1 sederhana secara sebahagian, 1 rendah) dan 2 isu data sudah selesai selepas import baharu. 7 masih terbuka.
- **EDU-11** dibaiki pada paparan: pelajar Diploma, DVM dan DKM kini diberitahu "Syarat am dipenuhi, semak Syarat Khas dengan universiti". Syarat Khas mereka masih tiada dalam sumber.
- Selepas import, 1,417 program dan 5,333 syarat diterbitkan melalui borang admin sendiri.
- Pepijat kritikal: senarai cadangan pelajar STPM, Matrikulasi, Asasi dan A-Level boleh gagal sepenuhnya.
- Simpan/ubah/padam oleh admin dalam pelayar dan ujian beban belum diuji.

## Seni bina yang diperiksa

| Bahagian | Teknologi | Port |
|---|---|---|
| Web | Next.js | 3000 |
| Gateway (token, had permintaan) | NestJS | 4000 |
| Catalogue, Profile, Recommendation, Engagement | NestJS | 4101 hingga 4104 |
| Content (bacaan ePanduan, AI) | Python | 4200 |
| Data | Supabase Postgres, satu skema bagi setiap servis | 54322 |

API: 99 laluan (83 tertutup, 16 awam). Tiada spesifikasi OpenAPI, jadi Schemathesis tidak boleh digunakan terus.

## Status mengikut bahagian

| Bahagian | Status | Bukti atau sebab |
|---|---|---|
| Ujian unit sedia ada dan baharu | PASS | 771 lulus: web 340, catalogue 143, content 132, recommendation 89, profile 48, gateway 7, engagement 5, nest-kit 4, ddd 3 (4 ujian content tidak dijalankan mengikut tetapan projek) |
| Ujian integrasi dengan pangkalan data | PASS | 63 lulus: catalogue 46, profile 11, recommendation 6. Catalogue dijalankan semula selepas pembaikan EDU-10. Engagement tiada ujian integrasi |
| Akses tanpa log masuk | PASS | 83 laluan tertutup semuanya memulangkan 401; laluan dalaman 404 melalui gateway |
| Token palsu | Sebahagian | Semua panggilan yang sempat dinilai ditolak (401); selebihnya terkena had permintaan |
| Pelajar memanggil laluan admin | PASS | 44 laluan, semuanya 403 |
| Pelajar melihat atau mengubah rekod pelajar lain | PASS | Baca, ubah, sahkan dan padam subjek: semuanya 403, rekod tidak berubah |
| Input salah pada borang keputusan | PASS | CGPA 5, gred tidak wujud dan teks skrip ditolak (400 atau 422) |
| Rekod keputusan bagi setiap laluan | PASS | 15 pelajar ujian berjaya menyimpan dan mengesahkan keputusan |
| Panggilan terus ke servis tanpa gateway | PASS | 4101 hingga 4104 dan 4200 memulangkan 401 |
| Program draf tidak bocor | PASS | Draf memulangkan 404; penapis status tidak boleh dipintas |
| Enjin kelayakan (rawak) | PASS selepas dibaiki | 7,500 kes rawak setiap kali ujian dijalankan (750,000 kes dalam satu semakan tambahan) dibandingkan dengan semakan bebas |
| Enjin kelayakan (syarat sebenar) | PASS selepas dibaiki | 121,400 semakan, tiada ralat; 119,910 yang boleh dibandingkan, tiada percanggahan |
| Kelayakan A-Level | PASS selepas dibaiki | EDU-02; halaman cadangan, program dan roadmap disemak dalam pelayar |
| Kelayakan Asasi | PASS selepas import baharu | EDU-03: 198 daripada 198 baris Matrikulasi kini berpasangan dengan baris Asasi |
| Kelayakan Diploma, DVM, DKM | PASS untuk paparan (sumber masih tidak lengkap) | EDU-11 |
| Kekuatan ujian (mutasi) | PASS | 30 daripada 31 perubahan sengaja dikesan; yang tinggal tidak mengubah hasil |
| Halaman awam dan admin (paparan) | PASS | 35 alamat dibuka: tiada ralat konsol, tiada skrol mendatar pada 375 px, tiada butang atau medan tanpa nama |
| Halaman pelajar selepas log masuk (dibuka sahaja) | PASS | Halaman utama pelajar dibuka tanpa ralat konsol; pelajar yang membuka halaman admin dihantar balik. Skrol mendatar pada 375 px disemak untuk 6 halaman sahaja |
| Admin tambah, ubah, padam dalam pelayar | BLOCKED | Tidak dibuat pada data sebenar; hanya dilindungi oleh ujian integrasi |
| Cadangan | PASS selepas dibaiki | 13 laluan ujian memulangkan senarai; EDU-10. A-Level sengaja kosong dengan penerangan |
| Roadmap | PASS (paparan) | Dibuka untuk 6 pelajar tanpa ralat; memilih laluan dan program belum diuji |
| Terbitkan secara pukal | PASS | 1,417 program, 22 institusi, 0 gagal; tiada program terbit tanpa syarat terbit |
| Import ePanduan secara langsung | PASS | 20 universiti, 1,367 program, 6,887 panel Syarat Khas, 0 gagal |
| Bacaan portal KV secara langsung | BLOCKED | Belum dijalankan; data KV datang daripada fail yang sudah dikumpul |
| Prestasi ringan | PASS | Senarai program p95 25 ms (40 permintaan); halaman utama p95 177 ms (10 permintaan), mod pembangunan |
| Ujian beban, ZAP, aplikasi Android | BLOCKED | Tidak dijalankan |
| Kebergantungan pakej | PASS dengan nota | 0 tinggi atau kritikal, 2 sederhana (semver) |

## Laluan pendidikan

Pelajar rekaan dengan semua A, CGPA 4.00 dan MUET 5.5, disemak dengan semua syarat tersimpan (termasuk draf):

| Laluan | Program dengan syarat | Layak | Status |
|---|---|---|---|
| Tingkatan 1 hingga 3 | 54 | 54 | PASS |
| SPM | 31 | 31 | PASS |
| STPM | 298 | 298 | PASS |
| Matrikulasi | 273 | 273 | PASS |
| Asasi | 273 | 245 | FAIL semasa audit; data dibaca semula selepas itu (EDU-03) |
| A-Level | 298 | 0 | FAIL semasa audit; dibaiki selepas itu (EDU-02) |
| Diploma | 293 | 293 | PASS |
| DVM | 302 | 302 | PASS |
| DKM | 302 | 302 | PASS |
| SVM, SKM, sijil | - | - | BLOCKED, tidak diuji |
| STAM, O-Level, IGCSE | - | - | Tidak disokong oleh sistem |

Tingkatan 1, 2 dan 3 berkongsi satu tahap dalam sistem, jadi tiada ujian berasingan. Sistem mengasingkan kelayakan daripada kesesuaian minat: kelayakan sentiasa disusun dahulu.

## Senarai pepijat

### EDU-01, kritikal, DIBAIKI: senarai cadangan gagal bagi pelajar lepasan STPM, Matrikulasi, Asasi dan A-Level

- **Berlaku apabila:** syarat meminta gred yang tiada pada skala SPM (contohnya B-) untuk subjek yang pelajar tidak ambil.
- **Punca:** gred minimum dibaca pada skala SPM, lalu ralat `"B-" is not a SPM grade` menghentikan semakan. Satu program sudah cukup untuk menggagalkan seluruh senarai.
- **Bukti:** dengan syarat program yang diterbitkan, bilangan pelajar rekaan yang gagal ialah STPM 39/40, Matrikulasi 40/40, Asasi 23/40 dan A-Level 40/40. Selepas dibaiki, tiada.
- **Pembaikan:** `services/recommendation/src/modules/eligibility/domain/rules.ts`.
- **Ujian:** `eligibility.property.spec.ts` (gagal sebelum pembaikan, lulus selepasnya).

### EDU-02, tinggi, DIBAIKI: A-Level sentiasa "belum layak"

- **Punca:** tiada syarat A-Level, jadi sistem menggunakan syarat STPM. Subjek A-Level tidak dikira sebagai subjek STPM.
- **Kesan:** pelajar A-Level diberi jawapan yang salah untuk semua program.
- **Pembaikan:** A-Level tidak lagi disemak dengan syarat STPM. Pelajar diberitahu tiada syarat rasmi untuk laluan mereka dan diminta semak dengan universiti. Jika syarat A-Level rasmi ditambah nanti, sistem terus menggunakannya.
- **Ujian:** `entry-route.spec.ts` dan `eligibility-result.spec.tsx`.

### EDU-03, sederhana, SELESAI (data dibaca semula): syarat "Matrikulasi / Asasi" disimpan untuk Matrikulasi sahaja

- **Bukti:** 28 daripada 273 program menolak pelajar Asasi yang mendapat semua A. Contoh teks rasmi: "Physics di peringkat Matrikulasi / Asasi". Kebanyakannya draf; 4 syarat UTM sudah diterbitkan.
- **Punca berkemungkinan:** dibaca oleh versi pembaca yang lama. Bacaan yang lebih baharu menyimpan kedua-duanya.
- **Selepas import baharu:** setiap 198 baris "Matrikulasi / Asasi" yang menamakan subjek Matrikulasi mempunyai pasangan subjek Asasi dalam kumpulan pilihan yang sama. Semakan pelajar semua A belum diulang.

### EDU-04, sederhana, BELUM DIBAIKI: semua pelawat berkongsi had 120 permintaan seminit

- **Punca:** gateway mengira pelawat mengikut alamat IP, tetapi permintaan daripada halaman web datang daripada alamat pelayan web yang sama.
- **Cadangan:** hantar alamat pelawat dari pelayan web dengan cara yang dipercayai, sebelum sistem dibuka kepada umum.

### EDU-05, sederhana untuk pelancaran, BELUM DIBAIKI: servis dalaman boleh dicapai dari rangkaian

- **Bukti:** port 4101 hingga 4104 dan 54322 mendengar pada semua alamat rangkaian. Servis masih meminta token dalaman.
- **Cadangan:** hadkan kepada komputer sendiri, dan dedahkan gateway serta web sahaja di pelayan.

### EDU-06, rendah, DIBAIKI: carian "%" memulangkan semua program

- **Pembaikan:** aksara `%` dan `_` dibaca sebagai teks biasa dalam carian program awam dan admin.
- **Ujian:** `services/catalogue/src/infrastructure/db/like.spec.ts`. Disahkan pada API: 109 hasil menjadi 0.

### EDU-07, rendah, BELUM DIBAIKI: jawapan API besar tidak dimampatkan

- **Bukti:** senarai kumpulan kerjaya ialah 343 KB tanpa mampatan.

### EDU-08, rendah, SELESAI (data dibuang): rekod yang tidak lengkap

Keadaan sebelum reset. Reset pada hari yang sama membuang rekod ini.

- 4 aliran sampel Tingkatan 4 diterbitkan tanpa institusi dan tanpa pautan sumber.
- 3 akaun log masuk tiada profil, dan 2 profil tiada akaun log masuk.
- 4 program mempunyai dua versi syarat terbit untuk laluan sama. Ini sejarah versi; sistem membaca versi terbaharu sahaja.

### EDU-09, rendah, BELUM DIBAIKI: semua halaman pelajar bertajuk "EduLaunch"

- Tab pelayar dan pembaca skrin tidak dapat membezakan halaman. Disahkan pada 12 halaman pelajar.

### EDU-10, tinggi, DIBAIKI: cadangan gagal (ralat 500) apabila katalog besar

- **Berlaku apabila:** pelajar lepasan Asasi membuka cadangan sejurus selepas 1,147 program ijazah diterbitkan.
- **Punca:** model teks memproses semua nama program sekali gus dan menyekat servis, jadi panggilan ke katalog melebihi had 5 saat (`TimeoutError`). Syarat semua laluan juga dimuat turun walaupun satu laluan sahaja diperlukan.
- **Pembaikan:** model memproses 16 nama pada satu masa, sekali sahaja untuk semua pelajar, dan selepas panggilan katalog. Katalog menerima `entryRoutes` supaya hanya syarat laluan pelajar dihantar.
- **Bukti:** satu kiraan turun daripada 3.3 hingga 4.5 saat kepada 0.8 hingga 1.3 saat. Lima pelajar serentak sejurus selepas servis dihidupkan: tiada ralat, paling lama 8.1 saat.
- **Ujian:** `transformers-embedder.spec.ts` dan `drizzle-requirement.repository.int-spec.ts`.

### EDU-11, tinggi, PAPARAN DIBAIKI: pemegang Diploma, DVM dan DKM nampak "memenuhi syarat" untuk hampir semua ijazah

- **Bukti:** pelajar ujian Diploma Sains Komputer diberitahu "Anda memenuhi syarat" untuk Sarjana Muda Perubatan dan Pembedahan (UniSZA). Semakan hanya melihat MUET Band 1, Bahasa Melayu dan Sejarah.
- **Punca:** ePanduan memulangkan panel Syarat Khas yang kosong untuk laluan ini (2,789 panel; tiga dibuka semula secara terus dan disahkan kosong). Syarat amnya sendiri menyebut Syarat Khas bergantung pada program.
- **Kesan:** 1,106 syarat Diploma, 347 DVM dan 320 DKM.
- **Pembaikan:** API menambah medan `generalOnly`. Halaman program, cadangan, utama, simpanan, banding, laluan lain dan roadmap memaparkan "Syarat am dipenuhi", bukan "Layak". Label ini hilang sendiri apabila Syarat Khas ditambah pada laluan itu. Pelajar DVM dan DKM kini hanya disemak dengan laluan mereka sendiri (347 dan 320 program), bukan lagi melalui syarat Diploma. Diuji sebagai pelajar Diploma, DVM dan DKM pada Sarjana Muda Perubatan (UD6721001).
- **Cadangan:** jangan paparkan "memenuhi syarat". Nyatakan syarat am dipenuhi dan Syarat Khas perlu disemak dengan universiti.

### EDU-12, sederhana, DATA DIBAIKI, IMPORT BELUM: purata merit tidak disimpan semasa import

- **Punca:** medan TAHUN di ePanduan kini kosong, dan import hanya menyimpan merit yang ada tahun.
- **Kesan:** 1,284 purata merit dibaca tetapi tidak dipaparkan.
- **Bukti tahun:** 177 merit dalam sandaran bertanda 2026 (4 universiti) sama tepat dengan bacaan sekarang.
- **Pembaikan:** 1,284 merit disimpan dengan tahun 2026 (keputusan pemilik projek); semuanya sama dengan nilai sumber. Tahun disahkan untuk 177 merit sahaja, yang lain andaian.
- **Masih terbuka:** import seterusnya tetap tidak menyimpan merit selagi ePanduan mengosongkan TAHUN.

### EDU-13, sederhana, SEBAHAGIAN DIBAIKI: import universiti besar mencecah had permintaan

- **Berlaku apabila:** tab import UiTM (250 program) dibuka; had admin ialah 3,000 permintaan seminit.
- **Kesan:** 3 draf syarat UiTM ditinggalkan kosong kerana cipta draf dan simpan baris ialah dua permintaan berasingan.
- **Dibaiki:** draf kosong kini diisi semula sebelum diterbitkan (`apps/web/lib/admin/actions.ts`). Ketiga-tiganya disahkan terisi. Tiada ujian automatik.
- **Belum dibaiki:** bilangan permintaan tab import itu sendiri.

### EDU-14, rendah, BELUM DIBAIKI: 24 program tiada bidang minat

- 23 program Asasi atau Tamhidi (NEC 0011) dan Diploma Sains Gunaan UTHM (NEC 0000) menggunakan kod umum yang tidak dipadankan dengan mana-mana bidang. Program ini diterbitkan, tetapi padanan minatnya lemah.

## Data selepas import

| Kategori | Jumlah |
|---|---|
| Institusi | 22 (20 universiti, KPM, Kolej Vokasional) |
| Program | 1,417: ijazah 1,147, diploma 166, asasi 54, pilihan selepas Tingkatan 3 50 |
| Syarat kemasukan | 5,333 dengan 50,598 baris |
| Subjek | 109 |
| Kerjaya (eMASCO) | 2,161 |

Tiada kod program berganda, tiada syarat tanpa baris atau tanpa pautan sumber, dan tiada baris gred tanpa subjek. Politeknik, kolej komuniti, MARA dan institusi swasta belum diimport.

## Semakan data yang lulus (sebelum reset)

Tiada kod program berganda, tiada program berganda dalam institusi yang sama, tiada syarat tanpa baris, tiada baris gred tanpa subjek, tiada program terbit tanpa syarat terbit, dan tiada cadangan kepada program yang belum terbit.

## Langkah seterusnya

1. Dapatkan Syarat Khas untuk laluan Diploma, DVM dan DKM daripada universiti (EDU-11).
2. Tentukan cara import melabel tahun merit apabila ePanduan mengosongkannya (EDU-12).
3. Selesaikan EDU-04 dan EDU-05 sebelum pelancaran.
