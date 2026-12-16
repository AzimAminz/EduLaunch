/**
 * Job titles from programmes' official career lists, BM to English. Most are a job and its field ("Jurutera reka
 * bentuk produk"), turned round in English ("Product Design Engineer"). Null whenever a part is not known: the
 * model on this machine reads those.
 */
const table = (text: string) =>
  new Map(
    text
      .trim()
      .split('\n')
      .map((line) => line.trim().split(' = ') as [string, string]),
  );

const JOBS = table(`
  agamawan = Religious Scholar
  ahli akademik = Academic
  ahli farmasi = Pharmacist
  ahli perniagaan = Businessperson
  ahli statistik = Statistician
  ahli biostatistik = Biostatistician
  ahli metallurgi = Metallurgist
  ahli mineralogi = Mineralogist
  akauntan = Accountant
  arkitek = Architect
  artis = Artist
  bendahari = Treasurer
  diplomat = Diplomat
  doktor = Doctor
  doktor pakar = Medical Specialist
  editor = Editor
  ejen = Agent
  eksekutif = Executive
  fasilitator = Facilitator
  guru = Teacher
  ilmuwan = Scholar
  inspektor = Inspector
  jurnalis = Journalist
  juruanalisa = Analyst
  juruaudit = Auditor
  jurufoto = Photographer
  jurulatih = Trainer
  jururawat = Nurse
  jurureka = Designer
  juruteknik = Technician
  jurutera = Engineer
  juruterapi = Therapist
  jurutari = Dancer
  juru ukur bahan = Quantity Surveyor
  jurukur bahan = Quantity Surveyor
  juru ukur bangunan = Building Surveyor
  jurukur bangunan = Building Surveyor
  juru ukur = Surveyor
  jurukur = Surveyor
  kerani = Clerk
  ketua pegawai eksekutif = Chief Executive Officer
  ketua pegawai maklumat = Chief Information Officer
  komposer = Composer
  konsultan = Consultant
  konsultant = Consultant
  kontraktor = Contractor
  koreografer = Choreographer
  kurator = Curator
  pakar = Specialist
  pakar perunding = Specialist Consultant
  pegawai = Officer
  pegawai penyelidik = Research Officer
  pegawai penyelidikan = Research Officer
  pegawai perancang = Planning Officer
  pegawai perancang bandar = Town Planning Officer
  pegawai perancang bahasa = Language Planning Officer
  pegawai tadbir = Administrative Officer
  pegawai pergigian = Dental Officer
  peguam = Lawyer
  peguam syarie = Syariah Lawyer
  pelakon = Actor
  pelukis = Artist
  pelukis pelan = Draughtsperson
  pemaju = Developer
  pembaca berita = Newsreader
  pembangun = Developer
  pembantu = Assistant
  pembantu makmal = Laboratory Assistant
  pembantu arkitek = Architect's Assistant
  pembuat dasar = Policy Maker
  pemeriksa = Inspector
  pemuzik = Musician
  penasihat = Adviser
  penasihat undang-undang = Legal Adviser
  pendidik = Educator
  penerbit = Producer
  pengacara = Host
  pengajar = Instructor
  penganalisa = Analyst
  penganalisis = Analyst
  pengarah = Director
  pengarang = Author
  pengaturcara = Programmer
  pengurus = Manager
  penilai = Valuer
  penjawat awam = Civil Servant
  penolong = Assistant
  penolong jurutera = Assistant Engineer
  penolong pegawai = Assistant Officer
  pensyarah = Lecturer
  pentadbir = Administrator
  penulis = Writer
  penyelia = Supervisor
  penyelidik = Researcher
  penyemak = Proofreader
  penyiar = Broadcaster
  penyunting = Editor
  perancang = Planner
  pereka = Designer
  pereka bentuk = Designer
  perekabentuk = Designer
  pereka tari = Choreographer
  pereka kandungan = Content Designer
  pereka bahan = Material Designer
  perunding = Consultant
  saintis = Scientist
  tenaga akademik = Academic Staff
  tenaga pengajar = Teaching Staff
  teknologis = Technologist
  tutor = Tutor
  usahawan = Entrepreneur
  wartawan = Journalist
`);

/** Titles that do not follow the job + field order. */
const TITLES = table(`
  guru kimia = Chemistry Teacher
  pensyarah kimia = Chemistry Lecturer
  juruaudit dalaman = Internal Auditor
  konsultan kewangan = Financial Consultant
  penasihat kewangan = Financial Adviser
  penganalisa kewangan = Financial Analyst
  penganalisis kewangan = Financial Analyst
  perancang kewangan = Financial Planner
  penasihat ekonomi = Economic Adviser
  pakar ekonomi = Economist
  pegawai galian = Minerals Officer
  penerbit = Publisher
  pengarang berita = News Writer
  pereka reka bentuk = Designer
  pereka reka bentuk pergerakan = Motion Designer
  arkitek laut = Naval Architect
  guru bahasa inggeris = English Language Teacher
  guru tadika = Kindergarten Teacher
  jurutera kanan = Senior Engineer
  jurutera perunding = Consultant Engineer
  jurutera bunyi = Sound Engineer
  kerani tapak = Site Clerk
  kontraktor perkhidmatan fasiliti dan penyenggaraan = Facility Services and Maintenance Contractor
  pegawai hal ehwal agama islam = Islamic Religious Affairs Officer
  pegawai hal ehwal islam = Islamic Affairs Officer
  pegawai perhubungan awam = Public Relations Officer
  pegawai daerah = District Officer
  pelatih kecergasan = Fitness Trainer
  pelatih pengurusan = Management Trainee
  pelukis pelan senibina = Architectural Draughtsperson
  pelukis perspektif = Perspective Artist
  penggubal lagu = Songwriter
  penolong duta = Assistant Ambassador
  penyimpan rekod = Records Keeper
  penyanyi solo = Solo Singer
  penyanyi koir = Choir Singer
  pembangun web = Web Developer
  penulis buku = Book Writer
  penulis modul = Module Writer
  pembaca pruf = Proofreader
  penimbang tara = Arbitrator
  penyari kata = Subtitler
  ahli biologi sel = Cell Biologist
  ahli sejarah kebudayaan = Cultural Historian
  duta kebudayaan dan kesenian = Cultural and Arts Ambassador
  pengacara tv = TV Host
  setiausaha majlis = Council Secretary
  pembela hak-hak sosial = Social Rights Advocate
  pemilik studio produksi = Production Studio Owner
  pengusaha bengkel seni = Art Workshop Operator
  konduktor koir = Choir Conductor
  pekerja sosial = Social Worker
  eksekutif teknikal = Technical Executive
  tenaga penyelidik = Research Staff
  jabatan kerajaan = Government Department
  perkhidmatan kerajaan = Government Service
  pihak berkuasa tempatan = Local Authority
  firma perundingan = Consulting Firm
  firma persendirian = Private Firm
  syarikat perundingan = Consulting Company
  organisasi bukan kerajaan = Non-Governmental Organisation
  syarikat tempatan dan antarabangsa = Local and International Companies
  swasta dan ngo = Private Sector and NGOs
  sektor swasta dan kerajaan = Private and Government Sectors
  jurutera sistem mekanikal jurutera pembuatan = Mechanical Systems Engineer, Manufacturing Engineer
`);

/** Fields that only describe a job: never a line of work on their own. */
const DESCRIBING = table(`
  aeroangkasa = Aerospace
  aeronautik = Aeronautical
  aeronautika = Aeronautical
  aerodinamik = Aerodynamics
  alam sekitar = Environmental
  artistik = Artistic
  avionik = Avionics
  bangunan = Building
  bebas = Freelance
  bioperubatan = Biomedical
  dalaman = Interior
  fizik = Physics
  galeri = Gallery
  geologi = Geological
  harta tanah = Property
  hartanah = Property
  industri = Industrial
  industrial = Industrial
  interaktif = Interactive
  interaksi = Interaction
  kajian kawasan = Area Studies
  kesenian = Arts
  kebudayaan = Cultural
  kebudayaan dan kesenian = Cultural and Arts
  kimia = Chemical
  kimia makanan = Food Chemical
  korporat = Corporate
  kreatif = Creative
  landskap = Landscape
  luar = External
  luar pantai = Offshore
  marin = Marine
  mekanikal = Mechanical
  operasi marin = Marine Operations
  perubatan = Medical
  peranti perubatan = Medical Devices
  profesional = Professional
  reka bentuk bersepadu = Integrated Design
  seni bina = Architectural
  senibina = Architectural
  sistem mekanikal = Mechanical Systems
  sosial = Social
  struktur = Structural
  struktur luar pantai = Offshore Structures
  struktur pesawat = Aircraft Structures
  syarikat = Company
  teknikal = Technical
  teknikal jualan = Technical Sales
  tapak = Site
  tapak bangunan = Building Site
`);

/** Fields that are also a line of work on their own ("Pemasaran"). */
const FIELDS = table(`
  acara sukan = Sports Events
  agama = Religious Studies
  analisis makmal = Laboratory Analysis
  aplikasi = Applications
  aplikasi tenaga = Energy Applications
  arkib = Archives
  arkib dan galeri = Archives and Gallery
  aset = Asset
  aset dan fasiliti = Asset and Facilities
  audit dalaman = Internal Audit
  automasi elektronik = Electronic Automation
  bahasa = Language
  bahasa dan kesusasteraan = Language and Literature
  bahasa inggeris = English Language
  bank = Bank
  belanjawan = Budget
  berita = News
  carigali = Oil and Gas Exploration
  minyak dan carigali = Oil and Exploration
  biologi = Biology
  daerah = District
  data = Data
  dasar sosial = Social Policy
  drama = Drama
  ekonomi = Economics
  fasiliti = Facilities
  filem = Film
  galian = Minerals
  geomatik = Geomatics
  grafik = Graphic
  hubungan antarabangsa = International Relations
  instrumen = Instruments
  instrumentasi = Instrumentation
  instrumentasi medikal = Medical Instrumentation
  insurans = Insurance
  insurans perubatan = Medical Insurance
  jaminan kualiti = Quality Assurance
  jualan = Sales
  jualan perubatan = Medical Sales
  kakisan = Corrosion
  kawalan = Control
  kawalan bangunan = Building Control
  kawalan kualiti = Quality Control
  kawalan kualiti industri = Industrial Quality Control
  kawalan mutu = Quality Control
  kejuruteraan = Engineering
  keselamatan = Safety
  keselamatan maklumat = Information Security
  kesan visual = Visual Effects
  kesihatan = Health
  kesusasteraan = Literature
  kewangan = Finance
  komunikasi = Communication
  komunikasi korporat = Corporate Communication
  kontrak = Contracts
  kos = Cost
  kredit = Credit
  kuari = Quarry
  kualiti = Quality
  kualiti pembekal = Supplier Quality
  kualiti perisian = Software Quality
  kualiti produk = Product Quality
  kuasa = Power
  lakonan = Acting
  logistik = Logistics
  makmal = Laboratory
  matematik = Mathematics
  media = Media
  media cetak = Print Media
  media dan komunikasi = Media and Communication
  minyak & gas = Oil & Gas
  minyak dan gas = Oil and Gas
  model = Model
  multimedia = Multimedia
  muzik = Music
  muzium = Museum
  operasi = Operations
  operasi tenaga = Energy Operations
  pangkalan data = Database
  pasaran = Market
  pasaran harta tanah = Property Market
  pasaran saham = Stock Market
  pelaburan = Investment
  pelaburan harta tanah = Property Investment
  pelancongan = Tourism
  pelancongan dan hospitaliti = Tourism and Hospitality
  pemasaran = Marketing
  pembangunan = Development
  pembangunan ekonomi = Economic Development
  pembangunan produk = Product Development
  pembangunan sistem = System Development
  pembelajaran mesin = Machine Learning
  pembinaan kapal = Shipbuilding
  pembuatan = Manufacturing
  pembungkusan = Packaging
  pemprosesan = Processing
  pemprosesan mineral = Mineral Processing
  pendidikan = Education
  pendidikan jasmani = Physical Education
  pendidikan khas = Special Education
  penerangan = Information
  penerbitan = Publishing
  pengangkutan awam = Public Transport
  pengeluaran = Production
  penggerudian = Drilling
  penggrudian = Drilling
  pengiklanan = Advertising
  pengujian = Testing
  pengujian perisian = Software Testing
  pengurusan = Management
  pengurusan korporat = Corporate Management
  pengurusan sumber manusia = Human Resource Management
  pengurusan tenaga = Energy Management
  pentadbiran = Administration
  pentadbiran projek = Project Administration
  pentadbiran tanah = Land Administration
  penyelenggaraan = Maintenance
  penyenggaraan = Maintenance
  penyelidikan = Research
  penyelidikan maklumat = Information Research
  penyiaran = Broadcasting
  penyiaran dan kewartawanan = Broadcasting and Journalism
  perancangan = Planning
  perbankan = Banking
  perakaunan = Accounting
  perhubungan awam = Public Relations
  perhubungan diplomatik = Diplomatic Relations
  perisian = Software
  perisian komputer = Computer Software
  perkilangan = Manufacturing
  perlindungan kebakaran = Fire Protection
  permainan = Games
  permainan komputer = Computer Games
  perniagaan = Business
  perniagaan sukan = Sports Business
  polimer = Polymer
  pra sekolah = Preschool
  produk = Product
  produk kreatif = Creative Products
  produksi = Production
  produksi media = Media Production
  projek = Project
  projek binaan = Construction Project
  projek perisian = Software Project
  promosi = Promotions
  qa = QA
  qc = QC
  r&d = R&D
  r & d = R&D
  radio = Radio
  rangkaian = Network
  rantaian bekalan = Supply Chain
  reka bentuk = Design
  rekabentuk = Design
  reka bentuk bahan = Materials Design
  reka bentuk pergerakan = Motion Design
  reka bentuk produk = Product Design
  rekabentuk produk = Product Design
  rekaan produk = Product Design
  rekabentuk pesawat = Aircraft Design
  risiko = Risk
  risiko kredit = Credit Risk
  sains = Science
  sains komputer = Computer Science
  semikonduktor = Semiconductors
  seni = Art
  seni dan reka bentuk = Art and Design
  sistem = Systems
  sistem komputer = Computer Systems
  sistem kuasa = Power Systems
  sistem maklumat = Information Systems
  sukan = Sports
  sumber manusia = Human Resources
  syariah = Syariah
  tadbir = Administration
  tanah = Land
  teater = Theatre
  teknologi = Technology
  teknologi maklumat = Information Technology
  telekomunikasi = Telecommunications
  tenaga = Energy
  terjemahan = Translation
  tv = TV
  tvet = TVET
  ujian = Testing
  ujian perisian = Software Testing
  universiti = University
  web = Web
`);

const PLACES = table(`
  agensi kerajaan = government agencies
  akademia = academia
  awam dan swasta = public and private
  badan kawal selia = regulatory bodies
  bidang industri = industry
  bidang perdagangan = commerce
  bidang seni dan reka bentuk = art and design
  farmasi komuniti = community pharmacies
  hospital = hospitals
  industri automotif = the automotive industry
  industri farmaseutikal = the pharmaceutical industry
  industri hiburan = the entertainment industry
  industri petrokimia = the petrochemical industry
  minyak dan gas = oil and gas
  ngo = NGOs
  sektor awam = the public sector
  sektor awam & swasta = the public and private sectors
  sektor awam dan swasta = the public and private sectors
  sektor kerajaan atau swasta = the government or private sector
  sektor korporat dan swasta = the corporate and private sectors
  sektor swasta = the private sector
  syarikat percetakan = printing companies
`);
/** Nouns that read better in the singular before a job. */
const BEFORE_A_JOB = new Map([
  ['Semiconductors', 'Semiconductor'],
  ['Contracts', 'Contract'],
  ['Medical Devices', 'Medical Device'],
  ['Instruments', 'Instrument'],
  ['Games', 'Game'],
  ['Computer Games', 'Computer Game'],
  ['Testing', 'Test'],
  ['Software Testing', 'Software Test'],
]);

const field = (text: string): string | null => {
  const known = DESCRIBING.get(text) ?? FIELDS.get(text);
  if (known) return known;
  const parts = text.split(/ dan | & /);
  const each = parts.map((p) => DESCRIBING.get(p) ?? FIELDS.get(p));
  return parts.length > 1 && each.every(Boolean) ? each.join(text.includes(' dan ') ? ' and ' : ' & ') : null;
};

/** A job and its field, as [field, job]; a job on its own has no field. */
function jobAndField(text: string): { before: string; job: string } | null {
  const words = text.split(' ');
  for (let n = words.length; n > 0; n--) {
    const job = JOBS.get(words.slice(0, n).join(' '));
    if (!job) continue;
    if (n === words.length) return { before: '', job };
    const before = field(words.slice(n).join(' '));
    return before ? { before: BEFORE_A_JOB.get(before) ?? before, job } : null;
  }
  return null;
}

/** "Assistant Design Engineer", not "Design Assistant Engineer". */
const name = ({ before, job }: { before: string; job: string }) => {
  const [, rank = '', rest = ''] = /^(Assistant )?(.+)$/.exec(job)!;
  return `${rank}${before && `${before} `}${rest}`;
};

/** Jobs written together; a field only after the last one belongs to them all ("Pentadbir/pengurus sistem"). */
function together(jobs: string[], joined: string): string | null {
  const each = jobs.map((x) => (TITLES.has(x) ? null : jobAndField(x)));
  if (!each.every((x) => x !== null)) return null;
  const last = each.at(-1)!;
  if (last.before && each.slice(0, -1).every((x) => !x.before)) return `${last.before} ${each.map((x) => x.job).join(joined)}`;
  return each.map(name).join(joined);
}

function one(text: string): string | null {
  const title = TITLES.get(text) ?? FIELDS.get(text);
  if (title) return title;
  const simple = jobAndField(text);
  if (simple) return name(simple);
  const inPlace = /^(.+?) (?:di|dalam) (.+)$/.exec(text);
  if (inPlace) {
    const [job, place] = [one(inPlace[1]!), PLACES.get(inPlace[2]!)];
    return job && place ? `${job} in ${place}` : null;
  }
  // "Penyelidik dan usahawan": two jobs.
  const jobs = text.split(/ dan | atau /);
  return jobs.length === 2 ? together(jobs, text.includes(' dan ') ? ' and ' : ' or ') : null;
}

export function translateCareer(career: string): string | null {
  const text = career.toLowerCase().replace(/\s+/g, ' ').trim();
  const bracket = /^([^()]+) \(([^()]+)\)$/.exec(text);
  if (bracket) {
    if (/\([A-Z&]{2,8}\)$/.test(career.trim())) {
      const outer = translateCareer(bracket[1]!);
      return outer && `${outer} ${/\([^()]+\)$/.exec(career.trim())![0]}`;
    }
    const inner = PLACES.get(bracket[2]!)?.replace(/^the /, '') ?? field(bracket[2]!) ?? one(bracket[2]!);
    const outer = translateCareer(bracket[1]!);
    return outer && inner ? `${outer} (${inner})` : null;
  }
  if (/[()]/.test(text)) return null;
  const parts = text.split(/ ?\/ ?/);
  if (parts.length === 1) return one(text);
  const separator = text.includes(' / ') ? ' / ' : '/';
  // "Jurutera pembuatan/pengeluaran": one job, two fields.
  const first = jobAndField(parts[0]!);
  const others = parts.slice(1).map((p) => (JOBS.has(p.split(' ')[0]!) ? null : field(p)));
  if (first?.before && others.every(Boolean)) return `${[first.before, ...others].join(separator)} ${first.job}`;
  const shared = separator === '/' ? together(parts, '/') : null;
  if (shared) return shared;
  const each = parts.map(one);
  // "Penyunting / Editor" is one word in English.
  return each.every(Boolean) ? [...new Set(each)].join(separator) : null;
}
