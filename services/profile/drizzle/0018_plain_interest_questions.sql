-- Plainer Malay for the 30 interest test questions: everyday words, with an example where the activity may be unfamiliar.
-- Each keeps the meaning of its O*NET Mini-IP item, so answers and scores already given still stand. The English text is
-- the published one and is not touched.
UPDATE "profile"."question" AS q SET "question_text" = v.text
FROM (VALUES
  ('9eea2ee0-7f21-5ca6-99dd-bebaca945055'::uuid, 'Buat kabinet dapur'),
  ('b5133a76-6cc6-5584-8bff-733b588b77e2'::uuid, 'Cipta ubat baharu'),
  ('93660f8b-a679-51f4-b124-a2f9b9fdcc1e'::uuid, 'Tulis buku atau skrip drama'),
  ('6fc7fffa-8d69-5c43-a3d0-06104264240a'::uuid, 'Bantu orang yang ada masalah peribadi atau sedang tertekan'),
  ('d3218550-50a3-5c9e-95de-1c318c112fb3'::uuid, 'Jadi ketua satu jabatan di syarikat besar'),
  ('4622b757-a342-5c76-ac9e-4b052a0fae29'::uuid, 'Pasang perisian (software) pada semua komputer di sebuah syarikat besar'),
  ('503da07b-83fe-53d2-a63a-9f881f7ec61a'::uuid, 'Baiki barang elektrik di rumah, contohnya kipas atau mesin basuh'),
  ('291307ff-799b-568f-9e4a-8fdab2763e45'::uuid, 'Kaji cara untuk kurangkan pencemaran air'),
  ('39d0a8ca-98f4-5a1b-8858-b9dcde118b02'::uuid, 'Cipta lagu atau susun muzik'),
  ('331fd3d7-cde9-5f87-92eb-b1aaff14fcd7'::uuid, 'Bantu orang pilih kerjaya yang sesuai'),
  ('1705df96-9518-5a8f-9669-59c10c549d8d'::uuid, 'Buka perniagaan sendiri'),
  ('c74c73c8-981a-5206-9395-585c43edfd3d'::uuid, 'Buat kiraan guna kalkulator'),
  ('52a18e31-3654-5c06-bd55-9911d89c4acc'::uuid, 'Cantumkan bahagian-bahagian alat elektronik'),
  ('0e877b16-7392-5d1a-8987-d2c6708cca3a'::uuid, 'Buat eksperimen kimia'),
  ('ca856dac-59a8-5aea-9c31-c38631be3c84'::uuid, 'Buat kesan khas untuk filem, contohnya letupan'),
  ('1a20a421-0faa-5028-9f75-42ab389d4532'::uuid, 'Bantu pesakit pulih dengan terapi, contohnya berlatih berjalan semula'),
  ('428ea705-0a20-5650-89ef-a4451c037071'::uuid, 'Berbincang tentang harga dan syarat dalam kontrak perniagaan'),
  ('37345129-635d-5cf1-a4a0-d6f8c84d2de1'::uuid, 'Catat barang yang dihantar dan diterima'),
  ('e77937b5-9cb2-5597-80c4-12c1958cf501'::uuid, 'Pandu lori untuk hantar bungkusan ke rumah dan pejabat'),
  ('4629182e-24f8-5142-8e5e-b9bcaa52da9b'::uuid, 'Periksa sampel darah guna mikroskop'),
  ('21549e45-e6ff-56a0-816d-781b73a25718'::uuid, 'Cat latar belakang pentas untuk teater'),
  ('cc3415d8-f954-5843-99af-01003693e78a'::uuid, 'Jadi sukarelawan di badan kebajikan'),
  ('56322651-f093-5ccc-86f9-c55b7c867968'::uuid, 'Promosikan koleksi pakaian baharu supaya orang beli'),
  ('60691a94-e7b2-5112-9226-a8cfae7c6106'::uuid, 'Kira stok barang dan rekod guna alat kecil seperti pengimbas'),
  ('4de08fa9-c9c1-5b95-8103-bd9083f79cc5'::uuid, 'Uji alat ganti untuk pastikan kualitinya bagus sebelum dihantar'),
  ('e186565d-0e05-580c-a553-3be97cf976c6'::uuid, 'Cari cara untuk ramal cuaca dengan lebih tepat'),
  ('a988b89a-d6f3-5735-b95b-f856c95d6e3d'::uuid, 'Tulis skrip filem atau rancangan TV'),
  ('67f9c53e-50a4-58de-98c9-a6d361b9300d'::uuid, 'Ajar pelajar sekolah menengah di dalam kelas'),
  ('a1ed34b8-bac7-5268-aeef-d0384f971f46'::uuid, 'Jual barang di pusat beli-belah'),
  ('3a813101-72a9-5aad-bf0b-31cb29f58c74'::uuid, 'Cop, asingkan dan edarkan surat di pejabat')
) AS v(id, text)
WHERE q."id" = v.id;
