# Laporan audit sistem EduLaunch, 30 Disember 2026

Audit dibuat pada komputer pembangunan sahaja. Sebelum reset, data sebenar hanya dibaca, dan ujian yang menulis data menggunakan pangkalan data sementara. Selepas reset pada hari yang sama, ujian pelajar dibuat dengan akaun ujian. Status **BLOCKED** bermaksud belum diuji, bukan lulus.

## Ringkasan

- 7 pepijat atau kelemahan dan 2 isu data direkodkan. 3 sudah dibaiki dengan ujian (1 kritikal, 1 tinggi, 1 rendah).
- Pepijat kritikal: senarai cadangan pelajar STPM, Matrikulasi, Asasi dan A-Level boleh gagal sepenuhnya.
- Kandungan cadangan dan roadmap, simpan/ubah/padam oleh admin dalam pelayar, dan ujian beban belum diuji.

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
| Ujian unit sedia ada dan baharu | PASS | 767 lulus: web 340, catalogue 143, content 132, recommendation 85, profile 48, gateway 7, engagement 5, nest-kit 4, ddd 3 (4 ujian content tidak dijalankan mengikut tetapan projek) |
| Ujian integrasi dengan pangkalan data | PASS | 62 lulus: catalogue 45, profile 11, recommendation 6. Engagement tiada ujian integrasi |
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
| Kelayakan A-Level | PASS selepas dibaiki (ujian unit) | EDU-02; paparan dalam pelayar belum disemak |
| Kelayakan Asasi | FAIL (data) | EDU-03 |
| Kekuatan ujian (mutasi) | PASS | 30 daripada 31 perubahan sengaja dikesan; yang tinggal tidak mengubah hasil |
| Halaman awam dan admin (paparan) | PASS | 35 alamat dibuka: tiada ralat konsol, tiada skrol mendatar pada 375 px, tiada butang atau medan tanpa nama |
| Halaman pelajar selepas log masuk (dibuka sahaja) | PASS | Halaman utama pelajar dibuka tanpa ralat konsol; pelajar yang membuka halaman admin dihantar balik. Skrol mendatar pada 375 px disemak untuk 6 halaman sahaja |
| Admin tambah, ubah, padam dalam pelayar | BLOCKED | Tidak dibuat pada data sebenar; hanya dilindungi oleh ujian integrasi |
| Kandungan cadangan, roadmap dan dashboard | BLOCKED | Belum ada program yang diterbitkan selepas reset |
| Import ePanduan secara langsung | PASS (UPNM) | 26 program, 113 panel Syarat Khas, 0 gagal; universiti lain sedang dibaca |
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
| Asasi | 273 | 245 | FAIL (EDU-03) |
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

### EDU-03, sederhana, ISU DATA: syarat "Matrikulasi / Asasi" disimpan untuk Matrikulasi sahaja

- **Bukti:** 28 daripada 273 program menolak pelajar Asasi yang mendapat semua A. Contoh teks rasmi: "Physics di peringkat Matrikulasi / Asasi". Kebanyakannya draf; 4 syarat UTM sudah diterbitkan.
- **Punca berkemungkinan:** dibaca oleh versi pembaca yang lama. Bacaan yang lebih baharu menyimpan kedua-duanya.
- **Cadangan:** baca semula syarat tersebut daripada sumber. Sebahagian syarat memang menyebut Matrikulasi sahaja dan perlu disemak satu per satu.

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

### EDU-08, rendah, ISU DATA: rekod yang tidak lengkap

Keadaan sebelum reset. Reset pada hari yang sama membuang rekod ini.

- 4 aliran sampel Tingkatan 4 diterbitkan tanpa institusi dan tanpa pautan sumber.
- 3 akaun log masuk tiada profil, dan 2 profil tiada akaun log masuk.
- 4 program mempunyai dua versi syarat terbit untuk laluan sama. Ini sejarah versi; sistem membaca versi terbaharu sahaja.

### EDU-09, rendah, BELUM DIBAIKI: semua halaman pelajar bertajuk "EduLaunch"

- Tab pelayar dan pembaca skrin tidak dapat membezakan halaman. Disahkan pada 12 halaman pelajar.

## Semakan data yang lulus (sebelum reset)

Tiada kod program berganda, tiada program berganda dalam institusi yang sama, tiada syarat tanpa baris, tiada baris gred tanpa subjek, tiada program terbit tanpa syarat terbit, dan tiada cadangan kepada program yang belum terbit.

## Langkah seterusnya

1. Terbitkan program yang sudah disemak, kemudian uji cadangan dan roadmap dengan akaun ujian.
2. Baca semula syarat Matrikulasi / Asasi (EDU-03).
3. Selesaikan EDU-04 dan EDU-05 sebelum pelancaran.
