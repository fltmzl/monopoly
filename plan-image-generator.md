# Plan Image Generator (Task Lanjutan Setelah Kuota Reset)

Dokumen ini mencatat seluruh aset gambar yang di-generate menggunakan tool **`image-generator`** (**100% SELESAI pada `2026-12-03 14:12 WIB`** — seluruh 40 petak papan termasuk 4 bandara unik kini memakai ilustrasi 3D game-art `.webp`).

**Standar Gaya Visual (wajib konsisten dengan 13 gambar pertama):**
> *Vibrant stylized cartoon 3D mobile board-game illustration like Clash of Clans / Let's Get Rich, cheerful saturated colors, clean edges, 16:9 landscape aspect ratio (1:1 untuk sudut), NO text, NO words, NO letters, NO watermarks.*

---

## Status Aset Saat Ini

### Sudah Selesai di-Generate AI (22 Kartu Properti — Seluruh Negara & Landmark Lengkap)
- `public/landmarks/tile-01-vietnam.webp` — Negara Vietnam
- `public/landmarks/tile-03-halong.webp` — Teluk Ha Long
- `public/landmarks/tile-06-thailand.webp` — Negara Thailand
- `public/landmarks/tile-08-watarun.webp` — Wat Arun
- `public/landmarks/tile-09-phiphi.webp` — Pulau Phi Phi
- `public/landmarks/tile-11-malaysia.webp` — Negara Malaysia
- `public/landmarks/tile-13-petronas.webp` — Menara Petronas
- `public/landmarks/tile-14-batucaves.webp` — Batu Caves
- `public/landmarks/tile-16-indonesia.webp` — Negara Indonesia
- `public/landmarks/tile-18-borobudur.webp` — Candi Borobudur
- `public/landmarks/tile-19-rajaampat.webp` — Raja Ampat
- `public/landmarks/tile-21-china.webp` — Negara Tiongkok
- `public/landmarks/tile-23-greatwall.webp` — Tembok Besar
- `public/landmarks/tile-24-forbiddencity.webp` — Kota Terlarang
- `public/landmarks/tile-26-korea.webp` — Negara Korea Selatan
- `public/landmarks/tile-27-nseoul.webp` — Menara N Seoul
- `public/landmarks/tile-29-gyeongbok.webp` — Istana Gyeongbokgung
- `public/landmarks/tile-31-japan.webp` — Negara Jepang
- `public/landmarks/tile-32-fuji.webp` — Gunung Fuji
- `public/landmarks/tile-34-shibuya.webp` — Persimpangan Shibuya
- `public/landmarks/tile-37-singapore.webp` — Negara Singapura
- `public/landmarks/tile-39-marinabay.webp` — Marina Bay Sands

---

## Task 1 — Prioritas Utama: 9 Kartu Negara & Landmark (Selesai!)

Seluruh 9 gambar di bawah sudah selesai di-generate AI dan disalin ke `public/landmarks/`:

- [x] **Tile #21 — Negara Tiongkok** (`public/landmarks/tile-21-china.webp`)
  - *Prompt:* Colorful stylized Shanghai & Beijing skyline with modern pearl tower, glowing red lanterns, curved pagoda roof over a sparkling river at sunset, 16:9, no text.
- [x] **Tile #23 — Tembok Besar** (`public/landmarks/tile-23-greatwall.webp`)
  - *Prompt:* Winding ancient Great Wall of China with stone watchtowers curving across lush emerald green mountain ridges under golden sunlight, 16:9, no text.
- [x] **Tile #27 — Menara N Seoul** (`public/landmarks/tile-27-nseoul.webp`)
  - *Prompt:* Colorful illuminated N Seoul Tower on lush green Namsan hill surrounded by blooming pink cherry blossoms at twilight sunset, 16:9, no text.
- [x] **Tile #29 — Istana Gyeongbokgung** (`public/landmarks/tile-29-gyeongbok.webp`)
  - *Prompt:* Grand colorful traditional Korean wooden royal palace Gyeongbokgung with ornate curved roofs, stone courtyard, and misty blue mountains behind, 16:9, no text.
- [x] **Tile #31 — Negara Jepang** (`public/landmarks/tile-31-japan.webp`)
  - *Prompt:* Bright vermilion red torii gate floating over calm turquoise water, traditional wooden pagoda, and blooming pink cherry blossom trees under sunny sky, 16:9, no text.
- [x] **Tile #32 — Gunung Fuji** (`public/landmarks/tile-32-fuji.webp`)
  - *Prompt:* Majestic snow-capped Mount Fuji reflecting in a crystal blue lake with a vibrant red five-story pagoda and pink sakura petals floating in the foreground, 16:9, no text.
- [x] **Tile #34 — Persimpangan Shibuya** (`public/landmarks/tile-34-shibuya.webp`)
  - *Prompt:* Playful colorful bustling Tokyo Shibuya diagonal crosswalk surrounded by bright glowing modern neon buildings and cute billboards without readable letters, 16:9, no text.
- [x] **Tile #37 — Negara Singapura** (`public/landmarks/tile-37-singapore.webp`)
  - *Prompt:* Iconic white Merlion fountain spraying sparkling water overlooking glowing futuristic purple-pink Supertrees and lush tropical bay gardens, 16:9, no text.
- [x] **Tile #39 — Marina Bay Sands** (`public/landmarks/tile-39-marinabay.webp`)
  - *Prompt:* Three gleaming futuristic curved towers of Marina Bay Sands topped by a grand sky-park ship overlooking sparkling twilight bay waters and lotus museum, 16:9, no text.

---

## Task 2 — Petak Khusus, Bandara & Utilitas (Selesai 100%!)

Seluruh petak khusus, 4 Bandara unik (`Soetta`, `Changi`, `Incheon`, `Haneda`), dan utilitas sudah di-generate ke `.webp` dan diperbarui di `src/engine/boardData.ts`:

- [x] **Tile #0 — BERANGKAT (MULAI)** (`public/landmarks/tile-00-start.webp`, 1:1)
  - *Prompt:* Cheerful stylized cartoon passenger airplane taking off over a golden arrow and bright travel luggage on a warm sunset sky, 1:1 square, no text.
- [x] **Tile #2, #17, #33 — Paspor Traveling** (`public/landmarks/tile-02-paspor.webp`, 16:9)
  - *Prompt:* Cute bright yellow travel suitcase covered in colorful stickers next to an open navy passport and golden plane ticket on vibrant crimson backdrop, 16:9, no text.
- [x] **Tile #4 — Bea Cukai** (`public/landmarks/tile-04-beacukai.webp`, 16:9)
  - *Prompt:* Playful stacks of shiny gold coins next to a cute travel briefcase and luggage tag on rich royal purple backdrop, 16:9, no text.
- [x] **Tile #5, #15, #25, #35 — Bandara Asia (4 Versi Unik!)**
  - `public/landmarks/tile-05-soetta.webp` — Bandara Soekarno-Hatta (16:9)
  - `public/landmarks/tile-15-changi.webp` — Bandara Changi (16:9)
  - `public/landmarks/tile-25-incheon.webp` — Bandara Incheon (16:9)
  - `public/landmarks/tile-35-haneda.webp` — Bandara Haneda (16:9)
- [x] **Tile #7, #22, #36 — Kartu Undian** (`public/landmarks/tile-07-undian.webp`, 16:9)
  - *Prompt:* Pair of glossy white dice with red and blue pips floating in front of a lucky golden treasure wheel and sparkling stars on emerald green backdrop, 16:9, no text.
- [x] **Tile #10 — Penjara (Hanya Lewat)** (`public/landmarks/tile-10-imigrasi.webp`, 1:1)
  - *Prompt:* Friendly stylized cartoon jail cell window with iron bars, golden padlock, and warm outer walkway bench on dark slate backdrop, 1:1 square, no text.
- [x] **Tile #12 — Listrik Tenaga Surya** (`public/landmarks/tile-12-listrik.webp`, 16:9)
  - *Prompt:* Clean stylized cartoon solar power plant panels gleaming under a bright sun with a playful glowing golden lightning bolt, 16:9, no text.
- [x] **Tile #20 — Transit Bebas** (`public/landmarks/tile-20-transit.webp`, 1:1)
  - *Prompt:* Cozy tropical airport lounge beach chair under a colorful red-and-yellow umbrella next to a relaxing yellow suitcase on sunny sky, 1:1 square, no text.
- [x] **Tile #28 — Air Bersih Asia** (`public/landmarks/tile-28-air.webp`, 16:9)
  - *Prompt:* Sparkling stylized cartoon water treatment fountain with giant glossy turquoise water droplets and clean ocean waves, 16:9, no text.
- [x] **Tile #30 — Masuk Penjara** (`public/landmarks/tile-30-ditahan.webp`, 1:1)
  - *Prompt:* Playful cartoon red-and-blue police siren beacon flashing over warning barrier stripes on vibrant crimson backdrop, 1:1 square, no text.
- [x] **Tile #38 — Pajak Wisata** (`public/landmarks/tile-38-pajak.webp`, 16:9)
  - *Prompt:* Shiny golden tourist ticket and overflowing bag of gold coins on vibrant violet backdrop, 16:9, no text.

---

## Catatan Eksekusi Besok
1. Jalankan batch maksimal 6–8 `image-generator` paralel per kali jalan supaya stabil.
2. Ingat bahwa `image-generator` menyimpan `.webp` ke direktori artifact — salin dan rename ke `C:\Project gabut\monopoly\public\landmarks\...`.
3. Update path `.svg` → `.webp` di `src/engine/boardData.ts` (untuk Task 2), lalu jalankan `npm test` dan `npm run build`.
