# Plan Image Generator (Task Lanjutan Setelah Kuota Reset)

Dokumen ini mencatat seluruh aset gambar yang perlu di-generate menggunakan tool **`image-generator`** (terakhir limit HTTP 429 pada `2026-12-03 06:15 WIB`, estimasi reset ~5 jam kemudian; seluruh Task 1 dan 2 gambar awal Task 2 sudah selesai).

**Standar Gaya Visual (wajib konsisten dengan 13 gambar pertama):**
> *Vibrant stylized cartoon 3D mobile board-game illustration like Clash of Clans / Let's Get Rich, cheerful saturated colors, clean edges, 16:9 landscape aspect ratio (1:1 untuk sudut), NO text, NO words, NO letters, NO watermarks.*

---

## Status Aset Saat Ini

### Sudah Selesai di-Generate AI (22 Kartu Properti — Seluruh Negara & Landmark Lengkap)
- `public/landmarks/tile-01-vietnam.jpg` — Negara Vietnam
- `public/landmarks/tile-03-halong.jpg` — Teluk Ha Long
- `public/landmarks/tile-06-thailand.jpg` — Negara Thailand
- `public/landmarks/tile-08-watarun.jpg` — Wat Arun
- `public/landmarks/tile-09-phiphi.jpg` — Pulau Phi Phi
- `public/landmarks/tile-11-malaysia.jpg` — Negara Malaysia
- `public/landmarks/tile-13-petronas.jpg` — Menara Petronas
- `public/landmarks/tile-14-batucaves.jpg` — Batu Caves
- `public/landmarks/tile-16-indonesia.jpg` — Negara Indonesia
- `public/landmarks/tile-18-borobudur.jpg` — Candi Borobudur
- `public/landmarks/tile-19-rajaampat.jpg` — Raja Ampat
- `public/landmarks/tile-21-china.jpg` — Negara Tiongkok
- `public/landmarks/tile-23-greatwall.jpg` — Tembok Besar
- `public/landmarks/tile-24-forbiddencity.jpg` — Kota Terlarang
- `public/landmarks/tile-26-korea.jpg` — Negara Korea Selatan
- `public/landmarks/tile-27-nseoul.jpg` — Menara N Seoul
- `public/landmarks/tile-29-gyeongbok.jpg` — Istana Gyeongbokgung
- `public/landmarks/tile-31-japan.jpg` — Negara Jepang
- `public/landmarks/tile-32-fuji.jpg` — Gunung Fuji
- `public/landmarks/tile-34-shibuya.jpg` — Persimpangan Shibuya
- `public/landmarks/tile-37-singapore.jpg` — Negara Singapura
- `public/landmarks/tile-39-marinabay.jpg` — Marina Bay Sands

---

## Task 1 — Prioritas Utama: 9 Kartu Negara & Landmark (Selesai!)

Seluruh 9 gambar di bawah sudah selesai di-generate AI dan disalin ke `public/landmarks/`:

- [x] **Tile #21 — Negara Tiongkok** (`public/landmarks/tile-21-china.jpg`)
  - *Prompt:* Colorful stylized Shanghai & Beijing skyline with modern pearl tower, glowing red lanterns, curved pagoda roof over a sparkling river at sunset, 16:9, no text.
- [x] **Tile #23 — Tembok Besar** (`public/landmarks/tile-23-greatwall.jpg`)
  - *Prompt:* Winding ancient Great Wall of China with stone watchtowers curving across lush emerald green mountain ridges under golden sunlight, 16:9, no text.
- [x] **Tile #27 — Menara N Seoul** (`public/landmarks/tile-27-nseoul.jpg`)
  - *Prompt:* Colorful illuminated N Seoul Tower on lush green Namsan hill surrounded by blooming pink cherry blossoms at twilight sunset, 16:9, no text.
- [x] **Tile #29 — Istana Gyeongbokgung** (`public/landmarks/tile-29-gyeongbok.jpg`)
  - *Prompt:* Grand colorful traditional Korean wooden royal palace Gyeongbokgung with ornate curved roofs, stone courtyard, and misty blue mountains behind, 16:9, no text.
- [x] **Tile #31 — Negara Jepang** (`public/landmarks/tile-31-japan.jpg`)
  - *Prompt:* Bright vermilion red torii gate floating over calm turquoise water, traditional wooden pagoda, and blooming pink cherry blossom trees under sunny sky, 16:9, no text.
- [x] **Tile #32 — Gunung Fuji** (`public/landmarks/tile-32-fuji.jpg`)
  - *Prompt:* Majestic snow-capped Mount Fuji reflecting in a crystal blue lake with a vibrant red five-story pagoda and pink sakura petals floating in the foreground, 16:9, no text.
- [x] **Tile #34 — Persimpangan Shibuya** (`public/landmarks/tile-34-shibuya.jpg`)
  - *Prompt:* Playful colorful bustling Tokyo Shibuya diagonal crosswalk surrounded by bright glowing modern neon buildings and cute billboards without readable letters, 16:9, no text.
- [x] **Tile #37 — Negara Singapura** (`public/landmarks/tile-37-singapore.jpg`)
  - *Prompt:* Iconic white Merlion fountain spraying sparkling water overlooking glowing futuristic purple-pink Supertrees and lush tropical bay gardens, 16:9, no text.
- [x] **Tile #39 — Marina Bay Sands** (`public/landmarks/tile-39-marinabay.jpg`)
  - *Prompt:* Three gleaming futuristic curved towers of Marina Bay Sands topped by a grand sky-park ship overlooking sparkling twilight bay waters and lotus museum, 16:9, no text.

---

## Task 2 — Petak Khusus, Bandara & Utilitas (Saat Ini Pakai SVG Vektor)

Opsional/sekalian untuk mengganti seluruh `.svg` di `public/landmarks/` agar 100% petak papan memakai ilustrasi 3D game-art yang seragam (jangan lupa update ekstensi `.svg` → `.jpg` di `src/engine/boardData.ts` setelahnya):

- [x] **Tile #0 — BERANGKAT (MULAI)** (`public/landmarks/tile-00-start.jpg`, 1:1)
  - *Prompt:* Cheerful stylized cartoon passenger airplane taking off over a golden arrow and bright travel luggage on a warm sunset sky, 1:1 square, no text.
- [x] **Tile #2, #17, #33 — Paspor Traveling** (`public/landmarks/tile-02-paspor.jpg`, 16:9)
  - *Prompt:* Cute bright yellow travel suitcase covered in colorful stickers next to an open navy passport and golden plane ticket on vibrant crimson backdrop, 16:9, no text.
- [ ] **Tile #4 — Bea Cukai** (`public/landmarks/tile-04-beacukai.jpg`, 16:9)
  - *Prompt:* Playful stacks of shiny gold coins next to a cute travel briefcase and luggage tag on rich royal purple backdrop, 16:9, no text.
- [ ] **Tile #5, #15, #25, #35 — Bandara Asia** (`public/landmarks/tile-05-bandara.jpg` — atau buat 4 versi unik: `cgk`, `changi`, `incheon`, `haneda`, 16:9)
  - *Prompt:* Vibrant cartoon international airport terminal with sleek glass roof, orange-and-white jetliner taking off over sunny runway, and control tower, 16:9, no text.
- [ ] **Tile #7, #22, #36 — Kartu Undian** (`public/landmarks/tile-07-undian.jpg`, 16:9)
  - *Prompt:* Pair of glossy white dice with red and blue pips floating in front of a lucky golden treasure wheel and sparkling stars on emerald green backdrop, 16:9, no text.
- [ ] **Tile #10 — Penjara (Hanya Lewat)** (`public/landmarks/tile-10-imigrasi.jpg`, 1:1)
  - *Prompt:* Friendly stylized cartoon jail cell window with iron bars, golden padlock, and warm outer walkway bench on dark slate backdrop, 1:1 square, no text.
- [ ] **Tile #12 — Listrik Tenaga Surya** (`public/landmarks/tile-12-listrik.jpg`, 16:9)
  - *Prompt:* Clean stylized cartoon solar power plant panels gleaming under a bright sun with a playful glowing golden lightning bolt, 16:9, no text.
- [ ] **Tile #20 — Transit Bebas** (`public/landmarks/tile-20-transit.jpg`, 1:1)
  - *Prompt:* Cozy tropical airport lounge beach chair under a colorful red-and-yellow umbrella next to a relaxing yellow suitcase on sunny sky, 1:1 square, no text.
- [ ] **Tile #28 — Air Bersih Asia** (`public/landmarks/tile-28-air.jpg`, 16:9)
  - *Prompt:* Sparkling stylized cartoon water treatment fountain with giant glossy turquoise water droplets and clean ocean waves, 16:9, no text.
- [ ] **Tile #30 — Masuk Penjara** (`public/landmarks/tile-30-ditahan.jpg`, 1:1)
  - *Prompt:* Playful cartoon red-and-blue police siren beacon flashing over warning barrier stripes on vibrant crimson backdrop, 1:1 square, no text.
- [ ] **Tile #38 — Pajak Wisata** (`public/landmarks/tile-38-pajak.jpg`, 16:9)
  - *Prompt:* Shiny golden tourist ticket and overflowing bag of gold coins on vibrant violet backdrop, 16:9, no text.

---

## Catatan Eksekusi Besok
1. Jalankan batch maksimal 6–8 `image-generator` paralel per kali jalan supaya stabil.
2. Ingat bahwa `image-generator` menyimpan `.jpg` ke direktori artifact — salin dan rename ke `C:\Project gabut\monopoly\public\landmarks\...`.
3. Update path `.svg` → `.jpg` di `src/engine/boardData.ts` (untuk Task 2), lalu jalankan `npm test` dan `npm run build`.
