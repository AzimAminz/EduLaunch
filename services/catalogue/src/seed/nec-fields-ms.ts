/**
 * Malay names for the 157 NEC fields. The NEC 2020 document (Ministry of Higher Education) is in English only; the Malay
 * names come from JPT ePanduan's programme pages (79 codes, read 23 Dec 2026) and, for the codes ePanduan does not
 * show, EduLaunch's own translation in the same style (marked "EduLaunch"). The official English name stays in
 * `nec-fields.ts`, is shown beside the Malay name and can still be searched.
 */
export const NEC_FIELD_NAMES_MS: Record<string, string> = {
  '0000': 'Program dan Kelayakan Generik Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0011': 'Program dan Kelayakan Asas',
  '0021': 'Literasi dan Numerasi', // EduLaunch
  '0031': 'Kemahiran Diri', // EduLaunch
  '0099': 'Program dan Kelayakan Generik Tidak Terkelas di Tempat Lain', // EduLaunch
  '0110': 'Pendidikan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0111': 'Sains Pendidikan',
  '0112': 'Latihan Perguruan Pra-Sekolah',
  '0113': 'Latihan Tenaga Pengajar tanpa Pengkhususan Subjek', // EduLaunch
  '0114': 'Latihan Tenaga Pengajar dengan Pengkhususan Subjek',
  '0119': 'Pendidikan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0188': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Pendidikan', // EduLaunch
  '0200': 'Sastera dan Kemanusiaan Tidak Dijelaskan dengan Lebih Lanjut',
  '0210': 'Seni Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0211': 'Teknik Audio-Visual dan Penerbitan Media',
  '0212': 'Fesyen, Reka Bentuk Industri dan Dalaman',
  '0213': 'Seni Halus',
  '0214': 'Kemahiran Kraf', // EduLaunch
  '0215': 'Muzik dan Seni Persembahan',
  '0216': 'Pengajian Filem, Televisyen dan Skrin', // EduLaunch
  '0219': 'Seni Tidak Terkelas di Tempat Lain', // EduLaunch
  '0220': 'Kemanusiaan (Kecuali Bahasa) Tidak Dijelaskan dengan Lebih Lanjut',
  '0221': 'Agama dan Teologi',
  '0222': 'Sejarah dan Arkeologi',
  '0223': 'Falsafah dan Etika', // EduLaunch
  '0224': 'Pengajian Islam',
  '0229': 'Kemanusiaan (Kecuali Bahasa) Tidak Terkelas di Tempat Lain', // EduLaunch
  '0230': 'Bahasa Tidak Dijelaskan dengan Lebih Lanjut',
  '0231': 'Pemerolehan Bahasa',
  '0232': 'Kesusasteraan dan Linguistik',
  '0233': 'Bahasa Kebangsaan',
  '0239': 'Bahasa Tidak Terkelas di Tempat Lain', // EduLaunch
  '0288': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Sastera dan Kemanusiaan', // EduLaunch
  '0299': 'Sastera dan Kemanusiaan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0300': 'Sains Sosial, Kewartawanan dan Maklumat Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0310': 'Sains Tingkah Laku dan Sosial Tidak Dijelaskan dengan Lebih Lanjut',
  '0311': 'Ekonomi',
  '0312': 'Dasar Awam dan Sains Politik',
  '0313': 'Psikologi',
  '0314': 'Sosiologi dan Pengajian Kebudayaan',
  '0319': 'Sains Tingkah Laku dan Sosial Tidak Terkelas di Tempat Lain', // EduLaunch
  '0320': 'Kewartawanan, Maklumat dan Komunikasi Tidak Dijelaskan dengan Lebih Lanjut',
  '0321': 'Kewartawanan, Pelaporan dan Komunikasi', // EduLaunch
  '0322': 'Pengajian Perpustakaan, Maklumat dan Arkib', // EduLaunch
  '0323': 'Media dan Komunikasi', // EduLaunch
  '0329': 'Kewartawanan, Maklumat dan Komunikasi Tidak Terkelas di Tempat Lain', // EduLaunch
  '0388': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Sains Sosial, Kewartawanan dan Maklumat', // EduLaunch
  '0399': 'Sains Sosial, Kewartawanan dan Maklumat Tidak Terkelas di Tempat Lain', // EduLaunch
  '0400': 'Perniagaan, Pentadbiran dan Undang-Undang Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0410': 'Perniagaan dan Pentadbiran Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0411': 'Perakaunan, Pengauditan dan Percukaian',
  '0412': 'Kewangan, Perbankan dan Insurans',
  '0413': 'Perbankan dan Kewangan Islam', // EduLaunch
  '0414': 'Pengurusan dan Pentadbiran',
  '0415': 'Pemasaran dan Pengiklanan',
  '0416': 'Pengajian Kesetiausahaan dan Pejabat', // EduLaunch
  '0417': 'Kemahiran Kerja', // EduLaunch
  '0419': 'Perniagaan dan Pentadbiran Tidak Terkelas di Tempat Lain', // EduLaunch
  '0421': 'Undang-Undang',
  '0488': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Perniagaan, Pentadbiran dan Undang-Undang', // EduLaunch
  '0499': 'Perniagaan, Pentadbiran dan Undang-Undang Tidak Terkelas di Tempat Lain', // EduLaunch
  '0500': 'Sains Tabii, Matematik dan Statistik Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0510': 'Biologi dan Sains Berkaitan Tidak Dijelaskan dengan Lebih Lanjut',
  '0511': 'Biologi',
  '0512': 'Biokimia',
  '0519': 'Biologi dan Sains Berkaitan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0520': 'Alam Sekitar Tidak Dijelaskan dengan Lebih Lanjut',
  '0521': 'Sains Alam Sekitar',
  '0522': 'Persekitaran Semula Jadi dan Hidupan Liar', // EduLaunch
  '0529': 'Alam Sekitar Tidak Terkelas di Tempat Lain', // EduLaunch
  '0530': 'Sains Fizikal Tidak Dijelaskan dengan Lebih Lanjut',
  '0531': 'Kimia',
  '0532': 'Sains Kaji Bumi',
  '0533': 'Fizik',
  '0539': 'Sains Fizikal Tidak Terkelas di Tempat Lain',
  '0540': 'Matematik dan Statistik Tidak Dijelaskan dengan Lebih Lanjut',
  '0541': 'Matematik', // EduLaunch
  '0542': 'Statistik',
  '0588': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Sains Tabii, Matematik dan Statistik', // EduLaunch
  '0599': 'Sains Tabii, Matematik dan Statistik Tidak Terkelas di Tempat Lain', // EduLaunch
  '0610': 'Teknologi Maklumat dan Komunikasi Tidak Dijelaskan dengan Lebih Lanjut',
  '0611': 'Teknologi Maklumat dan Sistem Maklumat',
  '0612': 'Kejuruteraan Perisian',
  '0613': 'Sains Komputer',
  '0614': 'Penggunaan Komputer', // EduLaunch
  '0619': 'Teknologi Maklumat dan Komunikasi Tidak Terkelas di Tempat Lain', // EduLaunch
  '0688': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Teknologi Maklumat dan Komunikasi', // EduLaunch
  '0700': 'Kejuruteraan, Pembuatan dan Pembinaan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0710': 'Kejuruteraan dan Tred Kejuruteraan Tidak Dijelaskan dengan Lebih Lanjut',
  '0711': 'Kejuruteraan Kimia dan Proses',
  '0712': 'Kuasa Elektrik dan Tenaga',
  '0713': 'Elektronik dan Automasi',
  '0714': 'Mekanik dan Tred Logam',
  '0715': 'Kenderaan Bermotor, Kapal dan Pesawat Udara',
  '0716': 'Kejuruteraan Awam',
  '0717': 'Teknologi Perlindungan Alam Sekitar', // EduLaunch
  '0719': 'Kejuruteraan dan Tred Kejuruteraan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0720': 'Pembuatan dan Pemprosesan Tidak Dijelaskan dengan Lebih Lanjut',
  '0721': 'Pemprosesan Makanan',
  '0722': 'Bahan (Kaca, Kertas, Plastik dan Kayu)',
  '0723': 'Tekstil (Pakaian, Kasut dan Kulit)', // EduLaunch
  '0724': 'Perlombongan dan Pengekstrakan',
  '0729': 'Pembuatan dan Pemprosesan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0730': 'Seni Bina, Kaji Ukur dan Perancangan Bandar Tidak Dijelaskan dengan Lebih Lanjut',
  '0731': 'Seni Bina', // EduLaunch
  '0732': 'Perancangan Bandar dan Wilayah', // EduLaunch
  '0733': 'Bangunan dan Pembinaan',
  '0734': 'Kaji Ukur',
  '0741': 'Teknologi Kejuruteraan',
  '0788': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Kejuruteraan, Pembuatan dan Pembinaan', // EduLaunch
  '0799': 'Kejuruteraan, Pembuatan dan Pembinaan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0800': 'Pertanian, Perhutanan, Perikanan dan Veterinar Tidak Dijelaskan dengan Lebih Lanjut',
  '0810': 'Pertanian Tidak Dijelaskan dengan Lebih Lanjut',
  '0811': 'Penghasilan Tanaman dan Ternakan',
  '0812': 'Hortikultur',
  '0819': 'Pertanian Tidak Terkelas di Tempat Lain', // EduLaunch
  '0821': 'Perhutanan',
  '0831': 'Perikanan',
  '0841': 'Veterinar',
  '0888': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Pertanian, Perhutanan, Perikanan dan Veterinar',
  '0899': 'Pertanian, Perhutanan, Perikanan dan Veterinar Tidak Terkelas di Tempat Lain', // EduLaunch
  '0900': 'Kesihatan dan Kebajikan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0910': 'Kesihatan Tidak Dijelaskan dengan Lebih Lanjut',
  '0911': 'Pengajian Pergigian',
  '0912': 'Perubatan',
  '0913': 'Kejururawatan, Perbidanan dan Pembantu Perubatan',
  '0914': 'Diagnostik Perubatan dan Teknologi Rawatan',
  '0915': 'Terapi dan Rehabilitasi',
  '0916': 'Farmasi',
  '0917': 'Perubatan dan Terapi Tradisional dan Komplementari', // EduLaunch
  '0919': 'Kesihatan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0920': 'Kebajikan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '0921': 'Penjagaan Warga Emas dan Orang Dewasa Kurang Upaya', // EduLaunch
  '0922': 'Penjagaan Kanak-Kanak dan Perkhidmatan Belia', // EduLaunch
  '0923': 'Kaunseling dan Kerja Sosial',
  '0929': 'Kebajikan Tidak Terkelas di Tempat Lain', // EduLaunch
  '0988': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Kesihatan dan Kebajikan', // EduLaunch
  '0999': 'Kesihatan dan Kebajikan Tidak Terkelas di Tempat Lain', // EduLaunch
  '1000': 'Perkhidmatan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '1010': 'Perkhidmatan Peribadi Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '1011': 'Perkhidmatan Domestik', // EduLaunch
  '1012': 'Perkhidmatan Dandanan Rambut dan Kecantikan', // EduLaunch
  '1013': 'Hotel, Restoran dan Katering', // EduLaunch
  '1014': 'Sukan',
  '1015': 'Pengembaraan, Pelancongan dan Aktiviti Senggang',
  '1019': 'Perkhidmatan Peribadi Tidak Terkelas di Tempat Lain', // EduLaunch
  '1020': 'Perkhidmatan Kebersihan dan Kesihatan Pekerjaan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '1021': 'Sanitasi Komuniti', // EduLaunch
  '1022': 'Kesihatan dan Keselamatan Pekerjaan',
  '1029': 'Perkhidmatan Kebersihan dan Kesihatan Pekerjaan Tidak Terkelas di Tempat Lain', // EduLaunch
  '1030': 'Perkhidmatan Keselamatan Tidak Dijelaskan dengan Lebih Lanjut', // EduLaunch
  '1031': 'Ketenteraan dan Pertahanan', // EduLaunch
  '1032': 'Perlindungan Orang dan Harta Benda',
  '1039': 'Perkhidmatan Keselamatan Tidak Terkelas di Tempat Lain', // EduLaunch
  '1041': 'Perkhidmatan Pengangkutan', // EduLaunch
  '1088': 'Program dan Kelayakan Antara-Disiplin Yang Melibatkan Perkhidmatan', // EduLaunch
  '1099': 'Perkhidmatan Tidak Terkelas di Tempat Lain', // EduLaunch
};
