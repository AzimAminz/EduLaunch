# Kajian data Kolej Vokasional (KV) Malaysia

Dikutip pada 30 Disember 2026 daripada portal rasmi. Fail ini ialah data kajian. Ia belum dimasukkan ke dalam pangkalan data.

## Fail

| Fail | Isi |
|---|---|
| colleges.json, kolej.csv | 86 kolej: alamat, telefon, emel, laman web, media sosial |
| programmes.json | 1,234 rekod program mengikut kolej |
| admission_requirements.json | Syarat kemasukan bagi setiap program, dengan teks asal sumber |
| program_dan_syarat.csv | Program dan syarat dalam satu jadual, untuk semakan dalam Excel |
| research_sources.json | Sumber dan pautan |
| kemajuan.csv | Kemajuan mengikut negeri |

## Kemajuan mengikut negeri

| Negeri | KV | Program | Tingkatan 3 (SVM/SKM) | TVET MADANI | Ada syarat | Perlu semak |
|---|---|---|---|---|---|---|
| Johor | 11 | 153 | 69 | 84 | 134 | 22 |
| Kedah | 5 | 77 | 40 | 37 | 77 | 1 |
| Kelantan | 6 | 83 | 42 | 41 | 83 | 0 |
| Kuala Lumpur | 2 | 24 | 12 | 12 | 22 | 2 |
| Labuan | 1 | 12 | 7 | 5 | 12 | 0 |
| Melaka | 3 | 48 | 24 | 24 | 48 | 1 |
| Negeri Sembilan | 6 | 90 | 45 | 45 | 89 | 2 |
| Pahang | 8 | 105 | 53 | 52 | 105 | 0 |
| Perak | 10 | 138 | 69 | 69 | 138 | 9 |
| Perlis | 2 | 39 | 20 | 19 | 39 | 0 |
| Pulau Pinang | 5 | 62 | 31 | 31 | 62 | 2 |
| Sabah | 8 | 126 | 64 | 62 | 126 | 1 |
| Sarawak | 6 | 102 | 51 | 51 | 102 | 0 |
| Selangor | 8 | 104 | 53 | 51 | 104 | 3 |
| Terengganu | 5 | 71 | 36 | 35 | 71 | 0 |
| JUMLAH | 86 | 1234 | 616 | 618 | 1212 | 43 |

Putrajaya tiada KV dalam mana-mana senarai rasmi yang dibaca.

## Apa yang disahkan

- Kolej: 86 kolej dalam TVET MADANI sepadan dengan 86 kolej dalam portal SPSKT4. KPM juga menyatakan 86 kolej.
- Program Tingkatan 3: 599 tawaran Sijil (SVM) dan 17 tawaran Kemahiran (SKM), sesi 2027.
- Program TVET MADANI: 598 diploma dan 20 kursus sijil pendek.
- Syarat Sijil dan Kemahiran ialah satu set syarat umum KPM bagi setiap jenis program. Portal tidak menyiarkan syarat khusus bagi setiap kursus.
- Syarat TVET MADANI dibaca daripada rekod setiap program di setiap kolej.

## Had data

- 498 rekod menyebut SPM 2024 atau 2025, iaitu kumpulan ambilan Mei 2026. Jangan papar sebagai syarat 2027 sebelum disahkan.
- 22 rekod menyatakan "Tiada pra-syarat kursus yang telah ditetapkan".
- 19 rekod mempunyai percanggahan dalam sumbernya sendiri. Lihat medan `conflicts`.
- 12 kolej mempunyai nombor telefon berbeza antara dua portal.
- Daerah tidak dinyatakan oleh sumber, jadi ditulis "Not Found".
- KV Pasir Gudang tiada diploma dan laman web dalam TVET MADANI.
- Jenis Sijil atau Kemahiran ditentukan daripada kod kursus. Kod 2xxx ada 35 kursus, sama dengan "35 program" yang dinyatakan KPM.
- Tarikh permohonan 10 Julai hingga 14 Ogos 2026 datang daripada media, bukan dokumen rasmi yang dibaca.
- KV Tun Hussein Onn hanya ada dalam senarai lama BPLTV yang tidak bertarikh, jadi tidak dikira.
- Laman web kolej hanya digunakan untuk pautan media sosial. Senarai program di laman setiap kolej belum dibandingkan.
- Nama penyelaras kursus tidak disimpan kerana itu data peribadi.
