import type { ActivityContent } from '../infrastructure/db/schema.js';

export interface ActivitySeed {
  key: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  minutes: number;
  content: ActivityContent;
}

/**
 * Short, self-checking tasks that give a taste of a field. Every answer is basic school-level
 * fact (arithmetic, Ohm's law, pH, simple costing, design contrast), so it can be checked by hand.
 */
export const activityContent: Record<string, ActivitySeed> = {
  'logic-puzzle': {
    key: 'logic-puzzle',
    titleEn: 'Programming logic puzzles',
    summary: 'Ikut langkah aturcara pendek dan teka hasilnya, seperti kerja harian pengaturcara.',
    summaryEn: 'Trace short programs and predict the result, like a programmer does every day.',
    minutes: 5,
    content: {
      intro: {
        ms: 'Pengaturcara menulis arahan yang komputer ikut satu per satu, mengikut urutan. Cuba ikut arahan di bawah dalam kepala anda.',
        en: 'Programmers write instructions that a computer follows one by one, in order. Try following the instructions below in your head.',
      },
      steps: [
        {
          prompt: { ms: 'x = 3, kemudian x = x + 2, kemudian x = x * 2. Berapakah nilai x akhirnya?', en: 'x = 3, then x = x + 2, then x = x * 2. What is x at the end?' },
          options: [{ ms: '8', en: '8' }, { ms: '10', en: '10' }, { ms: '11', en: '11' }, { ms: '7', en: '7' }],
          answer: 1,
          explain: { ms: 'Ikut urutan: 3 + 2 = 5, kemudian 5 × 2 = 10.', en: 'In order: 3 + 2 = 5, then 5 × 2 = 10.' },
        },
        {
          prompt: { ms: 'Gelung berjalan 4 kali. Setiap kali, jumlah bertambah 5. Jumlah bermula dengan 0. Berapakah jumlah akhirnya?', en: 'A loop runs 4 times. Each time, total goes up by 5. Total starts at 0. What is the final total?' },
          options: [{ ms: '9', en: '9' }, { ms: '15', en: '15' }, { ms: '20', en: '20' }, { ms: '25', en: '25' }],
          answer: 2,
          explain: { ms: 'Gelung mengulang kerja yang sama: 0 + 5 + 5 + 5 + 5 = 20.', en: 'A loop repeats the same work: 0 + 5 + 5 + 5 + 5 = 20.' },
        },
        {
          prompt: { ms: 'Aplikasi hanya membenarkan pengguna berumur 17 tahun ke atas. Syarat manakah yang betul?', en: 'An app only allows users aged 17 and above. Which condition is right?' },
          options: [{ ms: 'umur > 17', en: 'age > 17' }, { ms: 'umur >= 17', en: 'age >= 17' }, { ms: 'umur < 17', en: 'age < 17' }, { ms: 'umur == 18', en: 'age == 18' }],
          answer: 1,
          explain: { ms: '">=" bermaksud "lebih besar atau sama dengan", jadi umur 17 juga dibenarkan. "> 17" akan menolak pengguna berumur tepat 17.', en: '">=" means "greater than or equal to", so age 17 is also allowed. "> 17" would turn away someone who is exactly 17.' },
        },
        {
          prompt: { ms: 'Aturcara sepatutnya memaparkan nombor 1 hingga 5, tetapi hanya memaparkan 1 hingga 4. Ia bermula dengan i = 1 dan berulang selagi i < 5. Apakah pembetulannya?', en: 'A program should print the numbers 1 to 5 but only prints 1 to 4. It starts at i = 1 and repeats while i < 5. What is the fix?' },
          options: [{ ms: 'Tukar kepada i <= 5', en: 'Change it to i <= 5' }, { ms: 'Mulakan dengan i = 0', en: 'Start at i = 0' }, { ms: 'Tukar kepada i < 4', en: 'Change it to i < 4' }],
          answer: 0,
          explain: { ms: 'Dengan i < 5, gelung berhenti sebelum 5. "i <= 5" memasukkan 5. Mencari dan membaiki pepijat seperti ini ialah kerja biasa pengaturcara.', en: 'With i < 5, the loop stops before 5. "i <= 5" includes 5. Finding and fixing bugs like this is everyday programming work.' },
        },
      ],
      outro: {
        ms: 'Jika anda seronok menjejak langkah dan mencari kesilapan, bidang komputer dan teknologi maklumat mungkin sesuai untuk anda.',
        en: 'If you enjoyed tracing steps and spotting mistakes, computing and IT may suit you.',
      },
    },
  },
  circuit: {
    key: 'circuit',
    titleEn: 'Design a simple circuit',
    summary: 'Fikir seperti jurutera: bila lampu menyala, sambungan bersiri atau selari, dan hukum Ohm.',
    summaryEn: 'Think like an engineer: when a bulb lights, series or parallel, and Ohm’s law.',
    minutes: 5,
    content: {
      intro: {
        ms: 'Jurutera elektrik merancang laluan arus supaya peralatan berfungsi dengan selamat. Mari cuba beberapa soalan asas.',
        en: 'Electrical engineers plan the path of current so devices work safely. Try a few basic questions.',
      },
      steps: [
        {
          prompt: { ms: 'Bateri, suis dan mentol disambung dengan wayar. Bilakah mentol menyala?', en: 'A battery, a switch and a bulb are joined with wires. When does the bulb light?' },
          options: [{ ms: 'Apabila suis dibuka', en: 'When the switch is open' }, { ms: 'Apabila suis ditutup dan litar lengkap', en: 'When the switch is closed and the circuit is complete' }, { ms: 'Sentiasa, walaupun wayar putus', en: 'Always, even with a broken wire' }],
          answer: 1,
          explain: { ms: 'Arus hanya mengalir dalam litar tertutup. Suis yang ditutup melengkapkan laluan.', en: 'Current only flows in a closed circuit. Closing the switch completes the path.' },
        },
        {
          prompt: { ms: 'Tiga mentol disambung secara bersiri. Satu mentol terbakar. Apa jadi kepada dua yang lain?', en: 'Three bulbs are joined in series. One bulb burns out. What happens to the other two?' },
          options: [{ ms: 'Kedua-duanya padam', en: 'Both go out' }, { ms: 'Kedua-duanya terus menyala', en: 'Both stay lit' }, { ms: 'Menyala lebih terang', en: 'They get brighter' }],
          answer: 0,
          explain: { ms: 'Dalam litar bersiri hanya ada satu laluan. Bila satu mentol putus, laluan terputus. Sebab itu pendawaian rumah menggunakan sambungan selari.', en: 'A series circuit has only one path. When one bulb breaks, the path breaks. That is why house wiring uses parallel connections.' },
        },
        {
          prompt: { ms: 'Bateri 9 V disambung kepada perintang 3 Ω. Berapakah arus? (V = I × R)', en: 'A 9 V battery is connected to a 3 Ω resistor. What is the current? (V = I × R)' },
          options: [{ ms: '27 A', en: '27 A' }, { ms: '3 A', en: '3 A' }, { ms: '6 A', en: '6 A' }, { ms: '0.33 A', en: '0.33 A' }],
          answer: 1,
          explain: { ms: 'I = V ÷ R = 9 ÷ 3 = 3 A. Hukum Ohm digunakan setiap hari untuk memilih komponen yang sesuai.', en: 'I = V ÷ R = 9 ÷ 3 = 3 A. Engineers use Ohm’s law daily to choose the right parts.' },
        },
        {
          prompt: { ms: 'Bahan manakah paling sesuai untuk wayar penyambung?', en: 'Which material is best for a connecting wire?' },
          options: [{ ms: 'Getah', en: 'Rubber' }, { ms: 'Kuprum', en: 'Copper' }, { ms: 'Kayu', en: 'Wood' }, { ms: 'Plastik', en: 'Plastic' }],
          answer: 1,
          explain: { ms: 'Kuprum ialah konduktor yang baik. Getah dan plastik ialah penebat, sebab itu ia membalut wayar.', en: 'Copper is a good conductor. Rubber and plastic are insulators, which is why they cover the wire.' },
        },
      ],
      outro: {
        ms: 'Jika anda suka memikirkan bagaimana sesuatu berfungsi dan mengira untuk memastikannya selamat, kejuruteraan mungkin sesuai untuk anda.',
        en: 'If you like working out how things work and calculating to keep them safe, engineering may suit you.',
      },
    },
  },
  'virtual-lab': {
    key: 'virtual-lab',
    titleEn: 'Virtual lab: chemical reactions',
    summary: 'Ramal apa berlaku dalam eksperimen mudah: gas, penunjuk asid dan pH.',
    summaryEn: 'Predict what happens in simple experiments: gases, acid indicators and pH.',
    minutes: 5,
    content: {
      intro: {
        ms: 'Ahli sains membuat ramalan, menjalankan eksperimen dan memerhati. Cuba ramal hasil setiap eksperimen.',
        en: 'Scientists predict, run an experiment and observe. Try predicting the result of each experiment.',
      },
      steps: [
        {
          prompt: { ms: 'Cuka dicampur dengan soda penaik. Buih terhasil. Gas apakah itu?', en: 'Vinegar is mixed with baking soda. Bubbles form. Which gas is it?' },
          options: [{ ms: 'Oksigen', en: 'Oxygen' }, { ms: 'Karbon dioksida', en: 'Carbon dioxide' }, { ms: 'Hidrogen', en: 'Hydrogen' }, { ms: 'Nitrogen', en: 'Nitrogen' }],
          answer: 1,
          explain: { ms: 'Asid (cuka) bertindak balas dengan karbonat (soda penaik) menghasilkan karbon dioksida, air dan garam.', en: 'An acid (vinegar) reacts with a carbonate (baking soda) to give carbon dioxide, water and a salt.' },
        },
        {
          prompt: { ms: 'Kertas litmus biru dicelup ke dalam jus limau. Apa berlaku?', en: 'Blue litmus paper is dipped in lime juice. What happens?' },
          options: [{ ms: 'Kekal biru', en: 'It stays blue' }, { ms: 'Bertukar merah', en: 'It turns red' }, { ms: 'Bertukar hijau', en: 'It turns green' }],
          answer: 1,
          explain: { ms: 'Jus limau berasid. Asid menukar litmus biru kepada merah.', en: 'Lime juice is acidic. Acids turn blue litmus red.' },
        },
        {
          prompt: { ms: 'Berapakah pH larutan neutral seperti air tulen pada suhu bilik?', en: 'What is the pH of a neutral solution such as pure water at room temperature?' },
          options: [{ ms: '0', en: '0' }, { ms: '7', en: '7' }, { ms: '10', en: '10' }, { ms: '14', en: '14' }],
          answer: 1,
          explain: { ms: 'pH 7 ialah neutral. Bawah 7 berasid, atas 7 beralkali.', en: 'pH 7 is neutral. Below 7 is acidic, above 7 is alkaline.' },
        },
        {
          prompt: { ms: 'Bagaimanakah cara selamat mencairkan asid pekat di makmal?', en: 'What is the safe way to dilute a concentrated acid in the lab?' },
          options: [{ ms: 'Tuang air ke dalam asid dengan cepat', en: 'Pour water into the acid quickly' }, { ms: 'Tambah asid ke dalam air sedikit demi sedikit', en: 'Add the acid to the water slowly' }, { ms: 'Panaskan asid dahulu', en: 'Heat the acid first' }],
          answer: 1,
          explain: { ms: 'Pencairan membebaskan haba. Menambah asid ke dalam air perlahan-lahan mengelakkan percikan. Keselamatan makmal ialah sebahagian besar kerja ahli sains.', en: 'Diluting releases heat. Adding acid to water slowly prevents splashing. Lab safety is a big part of a scientist’s work.' },
        },
      ],
      outro: {
        ms: 'Jika anda seronok meramal dan menyemak dengan pemerhatian, sains tulen mungkin sesuai untuk anda.',
        en: 'If you enjoyed predicting and checking with observation, pure science may suit you.',
      },
    },
  },
  'mini-business': {
    key: 'mini-business',
    titleEn: 'Plan a small business',
    summary: 'Kira kos, untung dan titik pulang modal untuk gerai kek cawan pada hari sukan sekolah.',
    summaryEn: 'Work out cost, profit and break-even for a cupcake stall on school sports day.',
    minutes: 5,
    content: {
      intro: {
        ms: 'Anda membuka gerai kek cawan. Kos bahan RM1.20 sebiji, harga jual RM3.00, dan sewa gerai RM40 untuk sehari.',
        en: 'You run a cupcake stall. Ingredients cost RM1.20 per cupcake, you sell at RM3.00, and the stall rent is RM40 for the day.',
      },
      steps: [
        {
          prompt: { ms: 'Berapakah untung bagi setiap kek cawan sebelum sewa?', en: 'What is the profit per cupcake before rent?' },
          options: [{ ms: 'RM1.20', en: 'RM1.20' }, { ms: 'RM1.80', en: 'RM1.80' }, { ms: 'RM3.00', en: 'RM3.00' }, { ms: 'RM4.20', en: 'RM4.20' }],
          answer: 1,
          explain: { ms: 'RM3.00 − RM1.20 = RM1.80 sebiji.', en: 'RM3.00 − RM1.20 = RM1.80 each.' },
        },
        {
          prompt: { ms: 'Anda menjual 50 biji. Berapakah untung bersih selepas sewa?', en: 'You sell 50. What is the net profit after rent?' },
          options: [{ ms: 'RM90', en: 'RM90' }, { ms: 'RM50', en: 'RM50' }, { ms: 'RM150', en: 'RM150' }, { ms: 'RM110', en: 'RM110' }],
          answer: 1,
          explain: { ms: '50 × RM1.80 = RM90. Tolak sewa RM40, tinggal RM50.', en: '50 × RM1.80 = RM90. Minus RM40 rent leaves RM50.' },
        },
        {
          prompt: { ms: 'Berapa biji perlu dijual untuk menampung sewa (titik pulang modal)?', en: 'How many must you sell to cover the rent (break-even)?' },
          options: [{ ms: '14', en: '14' }, { ms: '20', en: '20' }, { ms: '23', en: '23' }, { ms: '34', en: '34' }],
          answer: 2,
          explain: { ms: 'RM40 ÷ RM1.80 = 22.2, jadi perlu 23 biji. 22 biji hanya membawa RM39.60.', en: 'RM40 ÷ RM1.80 = 22.2, so you need 23. Selling 22 only brings RM39.60.' },
        },
        {
          prompt: { ms: 'Apakah tabiat paling penting untuk tahu sama ada gerai benar-benar untung?', en: 'Which habit matters most to know whether the stall really made money?' },
          options: [{ ms: 'Simpan rekod jualan dan perbelanjaan', en: 'Keep records of sales and expenses' }, { ms: 'Kira duit dalam kotak sahaja', en: 'Just count the cash in the box' }, { ms: 'Naikkan harga setiap jam', en: 'Raise the price every hour' }],
          answer: 0,
          explain: { ms: 'Duit dalam kotak tidak menunjukkan kos yang sudah dibayar. Rekod jualan dan perbelanjaan ialah asas perakaunan.', en: 'Cash in the box does not show costs already paid. Records of sales and expenses are the basis of accounting.' },
        },
      ],
      outro: {
        ms: 'Jika anda suka mengira untung rugi dan merancang, perniagaan dan perakaunan mungkin sesuai untuk anda.',
        en: 'If you like working out profit and planning ahead, business and accounting may suit you.',
      },
    },
  },
  poster: {
    key: 'poster',
    titleEn: 'Design a school campaign poster',
    summary: 'Buat keputusan reka bentuk untuk poster kempen kitar semula: warna, hierarki dan ruang.',
    summaryEn: 'Make design decisions for a recycling campaign poster: colour, hierarchy and space.',
    minutes: 5,
    content: {
      intro: {
        ms: 'Sekolah anda mahu poster "Kitar Semula Bermula Di Kelas". Pereka grafik membuat pilihan supaya mesej mudah dibaca dari jauh.',
        en: 'Your school wants a "Recycling starts in class" poster. Graphic designers make choices so the message reads from far away.',
      },
      steps: [
        {
          prompt: { ms: 'Latar biru gelap. Warna teks manakah paling mudah dibaca?', en: 'The background is dark navy. Which text colour is easiest to read?' },
          options: [{ ms: 'Biru tua', en: 'Dark blue' }, { ms: 'Putih', en: 'White' }, { ms: 'Kelabu gelap', en: 'Dark grey' }],
          answer: 1,
          explain: { ms: 'Kontras tinggi antara teks dan latar menjadikan teks mudah dibaca, termasuk oleh orang yang kurang jelas penglihatan.', en: 'High contrast between text and background makes text easy to read, including for people with weaker eyesight.' },
        },
        {
          prompt: { ms: 'Apakah yang patut paling besar pada poster?', en: 'What should be largest on the poster?' },
          options: [{ ms: 'Logo sekolah', en: 'The school logo' }, { ms: 'Mesej utama kempen', en: 'The main campaign message' }, { ms: 'Tarikh dan masa', en: 'Date and time' }],
          answer: 1,
          explain: { ms: 'Hierarki visual: perkara paling penting dibuat paling besar supaya dilihat dahulu.', en: 'Visual hierarchy: the most important thing is largest so it is seen first.' },
        },
        {
          prompt: { ms: 'Berapa jenis fon yang sesuai untuk satu poster?', en: 'How many typefaces suit one poster?' },
          options: [{ ms: '1 hingga 2', en: '1 to 2' }, { ms: '5 atau lebih', en: '5 or more' }, { ms: 'Satu fon berbeza bagi setiap ayat', en: 'A different one for each sentence' }],
          answer: 0,
          explain: { ms: 'Satu atau dua fon memberi rupa yang kemas dan konsisten. Terlalu banyak fon membuat poster nampak serabut.', en: 'One or two typefaces look tidy and consistent. Too many make a poster look cluttered.' },
        },
        {
          prompt: { ms: 'Poster terasa sesak. Apakah langkah terbaik?', en: 'The poster feels crowded. What is the best step?' },
          options: [{ ms: 'Tambah lebih banyak gambar', en: 'Add more pictures' }, { ms: 'Buang yang tidak perlu dan beri ruang kosong', en: 'Remove what is not needed and leave white space' }, { ms: 'Kecilkan semua teks', en: 'Shrink all the text' }],
          answer: 1,
          explain: { ms: 'Ruang kosong membantu mata fokus pada mesej. Pereka sering membuang lebih banyak daripada menambah.', en: 'White space helps the eye focus on the message. Designers often remove more than they add.' },
        },
      ],
      outro: {
        ms: 'Jika anda seronok membuat pilihan visual dan menyampaikan mesej dengan jelas, seni dan reka bentuk mungkin sesuai untuk anda.',
        en: 'If you enjoyed visual choices and getting a message across clearly, art and design may suit you.',
      },
    },
  },
};
