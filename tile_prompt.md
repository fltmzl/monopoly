# Panduan & Prompt Generate Gambar Tile Mega Board (56 Petak)

Dokumen ini berisi **14 prompt siap pakai** untuk mengganti seluruh gambar placeholder polos pada **Mega Board (56 Petak)** agar menyatu sempurna dengan gambar tile yang sudah ada di project ini.

---

## 1. Spesifikasi Teknis Wajib (Sesuai Asset Existing)

Berdasarkan inspeksi langsung asset di `public/landmarks/`:
- **Ukuran / Resolusi Target**: **`720 × 402` piksel** (atau hasilkan di rasio **16:9** misalnya `1344×768` / `1280×720`, lalu export/resize ke **`720×402 px`**).
- **Rasio Aspek (`Aspect Ratio`)**: **`16:9` Landscape** (`--ar 16:9`).
- **Format & Lokasi Simpan**:
  - Simpan langsung ke folder `public/landmarks/` dengan **nama file `.png` yang sama persis** pada setiap petak di bawah (menimpa file placeholder yang sudah ada sehingga langsung terbaca di game tanpa perlu mengubah kode).
  - *(Opsional)* Jika ingin ukuran file lebih ringan seperti tile standar (~50–80 KB), Anda boleh mengonversi ke `.webp` lalu mengganti ekstensi path-nya di `src/engine/boardData.ts`.
- **Komposisi Aman Kartu (`DeedCard` & Papan 3D)**:
  - Pada tampilan Kartu Hak Milik (`DeedCard`), bagian atas (~38%) menjadi area teks judul & harga sewa dengan transisi gradasi ke gambar di 62% bawah.
  - Karena itu, **fokus objek utama berada di bagian tengah hingga bawah frame** dan sisakan **area langit/latar lembut yang agak lapang di bagian paling atas**.
  - **Dilarang ada teks, huruf, angka, tulisan nama negara, watermark, atau bingkai UI.**

---

## 2. Nama Gaya Gambar Tile Project Ini (Style Reference)

Gambar papan yang sudah ada menggunakan gaya **"Vibrant 3D Stylized Casual Mobile Game Art"** (mirip gaya visual **Monopoly GO! / Pixar-inspired stylized 3D diorama**) dengan 2 variasi utama:
1. **Petak Negara / Landmark / Properti** (contoh: `tile-37-singapore.webp`, `tile-39-marinabay.webp`):
   - Render 3D *semi-isometric / elevated 3/4 aerial diorama*, proporsi bangunan halus (*chunky rounded toy-scale architecture*), warna cerah & saturasi tinggi, awan 3D lembut mengembang (*puffy clouds*), vegetasi rimbun, air berkilau, dan pencahayaan hangat keemasan (*golden-hour / bright sunny lighting*).
2. **Petak Fitur Inti / Aksi Papan** (contoh: `tile-38-pajak.webp`):
   - *3D stylized mobile game diorama icon* yang berdiri di atas **plinth/pedestal bundar kayu & emas** dengan **latar studio radial gradient berwarna solid cerah** (tanpa pemandangan latar yang ramai), material *glossy bevel*, dan efek partikel *sparkle* ajaib.

---

## 3. Daftar Prompt Per Tile (14 Tile Baru Mega Board)

### A. Kompleks Negara Kamboja — Grup `#14b8a6` (Teal / Tosca)

#### 1. Petak `#4` — Negara Kamboja (`isCountryHub`)
- **File target**: `public/landmarks/tile-mega-cambodia.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a charming Cambodian cultural scenic diorama on a lush emerald-teal tropical island. Features golden-spired traditional Khmer royal palace roofs, smiling stone Bayon towers, vibrant lotus flower ponds, palm trees, colorful traditional wooden boat on sparkling turquoise river water, and tiny stylized tourists strolling along stone pathways. Soft puffy clouds in a warm bright turquoise-golden sky leaving clean airy sky space at the top edge. Smooth rounded 3D toy-like geometry, rich saturated colors, soft ambient occlusion, sunny warm daylight. Full-bleed 16:9 composition, 720x402px style, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 2. Petak `#5` — Angkor Wat
- **File target**: `public/landmarks/tile-mega-angkorwat.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of Angkor Wat temple complex surrounded by a wide shimmering turquoise moat reflecting the five iconic lotus-bud sandstone towers. Surrounded by lush tropical jungle canopies, ancient stone causeway bridges with glowing golden-hour sunlight hitting the carved warm sandstone facades, and puffy sunlit clouds in a clear teal-tinted sunset sky leaving open sky space near the top edge. Smooth chunky 3D stylized proportions, rich warm golden and teal color harmony, ultra-clean game art lighting. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

---

### B. Kompleks Negara India — Grup `#8b5cf6` (Violet / Ungu)

#### 3. Petak `#20` — Negara India (`isCountryHub`)
- **File target**: `public/landmarks/tile-mega-india.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a colorful miniature Indian heritage panorama. Combines royal Rajasthani palace domes, colorful festive marigold garlands and ceremonial elephants, a decorated lotus archway, vibrant bazaar umbrellas, lush palm gardens, and a calm reflecting pool under a warm violet-and-gold sunset sky with puffy stylized clouds and open sky space at the top. Smooth rounded 3D stylized modeling, bright royal purple and saffron-gold color accents, soft global illumination. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 4. Petak `#21` — Taj Mahal
- **File target**: `public/landmarks/tile-mega-tajmahal.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of the Taj Mahal mausoleum with creamy-white glowing marble domes, four slender minarets, symmetrical red sandstone side pavilions, manicured emerald Mughal gardens, cypress trees, and sparkling long reflecting water pools. Bathed in romantic twilight-violet and golden-hour sunlight with soft glowing puffy clouds and airy sky at the top edge. Clean chunky 3D stylized surfaces, luminous reflections, rich saturated colors. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 5. Petak `#22` — Hawa Mahal (Jaipur)
- **File target**: `public/landmarks/tile-mega-jaipur.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of the iconic Hawa Mahal (Palace of Winds) in Jaipur, featuring warm terracotta-pink and sandstone honeycomb facade with dozens of intricate tiny arched windows, ornate chhatri domes, busy festive courtyard street below with colorful tuk-tuks, flowering trees, and royal purple-gold dusk sky with soft stylized clouds and clean sky room at the top. Smooth beveled 3D toy-like architecture, crisp warm shadows, vivid colors. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

---

### C. Kompleks Negara Uni Emirat Arab — Grup `#f59e0b` (Amber / Emas)

#### 6. Petak `#48` — Negara Uni Emirat Arab (`isCountryHub`)
- **File target**: `public/landmarks/tile-mega-uae.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a glamorous United Arab Emirates oasis panorama combining sleek futuristic golden glass towers, traditional Arabic Arabian archways and desert fort towers, warm amber desert dunes with date palm trees, turquoise marina canal with luxury yachts, and a radiant amber-gold sunset sky with puffy clouds and clean upper sky space. Glossy stylized 3D game rendering, warm golden reflections, rich saturated palette. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 7. Petak `#49` — Burj Khalifa
- **File target**: `public/landmarks/tile-mega-burjkhalifa.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, dramatic elevated 3/4 aerial view of the towering Burj Khalifa gleaming silver-and-gold glass spire rising above a shimmering turquoise Dubai Fountain lake with illuminated water jets, sleek modern downtown plaza, palm-lined promenade, and tiny warm city lights at golden-hour sunset. Soft glowing amber clouds and open gradient sky space near the top edge. Smooth futuristic 3D stylized forms, sparkling water highlights, vibrant contrast. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 8. Petak `#50` — Palm Jumeirah
- **File target**: `public/landmarks/tile-mega-palmjumeirah.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of the Palm Jumeirah man-made palm-shaped island surrounded by crystal-clear turquoise Arabian Gulf water, crowned with the grand Atlantis-style pink-and-gold arched resort palace at the crescent, luxury beachfront villas along each sandy palm frond, tiny speedboats leaving white wakes, and glowing amber-gold tropical sunset sky with airy top margin. Chunky stylized 3D geometry, glossy water sheen, joyful resort atmosphere. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

---

### D. 3 Petak Aset Khusus Tunggal (Ownable Landmarks — Pemandangan 3D Diorama)

#### 9. Petak `#12` — Jembatan Tol Selat (`toll_bridge`, Harga `$500` / Tol `$100`)
- **File target**: `public/landmarks/tile-mega-tollbridge.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a grand golden-teal suspension toll bridge spanning across a deep sparkling ocean strait. Features sleek modern arched bridge towers, multi-lane toll plaza booths with glowing golden-amber barrier gates and small stylized colorful cars driving through, shimmering harbor boats passing underneath, and warm teal coastal cliffs under a sunny sky with puffy clouds leaving clean sky space at the top edge. Smooth rounded 3D PBR surfaces, vibrant emerald-teal and gold accents. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

#### 10. Petak `#26` — Grand Asia Mall (`commercial_hub`, Harga `$250` / Upgrade `$150` / Max Sewa `$600`)
- **File target**: `public/landmarks/tile-mega-mall.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a dazzling three-tier luxury modern shopping mall complex ("Grand Asia Mall" concept without text) featuring curved magenta-rose and gold illuminated glass facades, terraced rooftop gardens, glowing skylight dome, outdoor fountain plaza, miniature palm trees, and joyful tiny shoppers carrying colorful gift bags. Warm twilight magenta-and-gold sky with soft glowing clouds and open sky space at the top. Glossy toy-like 3D game asset polish, rich saturated lighting. Full-bleed 16:9 composition, no text, no letters, no numbers, no logos, no borders, no UI frames, no watermark.
```

#### 11. Petak `#54` — Monumen Keajaiban Dunia (`monument`, Harga & Sewa Awal `$200`, Takeover `1.5×`)
- **File target**: `public/landmarks/tile-mega-monument.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game illustration in the style of Monopoly GO and Pixar miniature diorama, elevated 3/4 aerial view of a majestic World Wonder Monument standing on a grand terraced white-marble and gold plaza: a monumental gilded triumphal obelisk and ornate golden crown pavilion surrounded by emerald gardens, glowing golden torches, shimmering reflecting pools, and festive banners under a radiant golden-amber sunset sky with puffy clouds and clean upper sky space. Luxurious glossy gold, ivory marble, royal crimson details, epic yet charming stylized 3D game rendering. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no UI frames, no watermark.
```

---

### E. 3 Petak Fitur Papan Inti (Studio Pedestal Icon — Gaya `tile-38-pajak.webp`)

#### 12. Petak `#8` — Balai Lelang Global (`global_auction`)
- **File target**: `public/landmarks/tile-mega-auction.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game diorama icon in the style of Monopoly GO, centered on a round polished wooden and gold-rimmed pedestal base against a clean studio radial gradient background in rich indigo-royal blue. Features a chunky glossy mahogany and gleaming gold auctioneer gavel striking a golden sounding block, paired with a miniature glowing crystal globe and neat stacks of shiny gold coins floating with subtle sparkle particles. Smooth beveled 3D PBR materials, soft studio rim lighting, generous background space near the top edge. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no watermark.
```

#### 13. Petak `#33` — Zona Festival (`festival_zone`, Sewa `2×`)
- **File target**: `public/landmarks/tile-mega-festival.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game diorama icon in the style of Monopoly GO, centered on a round wooden and gold-trimmed display plinth against a clean vibrant magenta-pink and warm gold radial gradient studio background. Features a joyful miniature festival carnival pavilion with striped red-and-gold tent canopy, colorful glowing paper lanterns, cheerful floating balloons, festive confetti, and bright golden star sparkles radiating warmth. Glossy stylized 3D game render, rounded toy-like geometry, clean top margin. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no watermark.
```

#### 14. Petak `#37` — Zona Ekonomi Wilayah (`district_economy`, Boom `+50%` / Resesi `-50%`)
- **File target**: `public/landmarks/tile-mega-economy.png`
- **Ukuran**: `720 × 402 px` (`16:9`)
- **Prompt (Copy-Paste ke AI)**:
```text
Vibrant 3D stylized mobile game diorama icon in the style of Monopoly GO, centered on a round polished wooden and gold-trimmed pedestal against a clean vivid sky-blue and teal radial gradient studio background. Features balanced golden-and-emerald scale or dynamic 3D stock trend arrows—one glowing emerald upward arrow and one sleek ruby downward arrow—flanking a miniature stylized golden city district block with floating glossy gold coins and sparkle particles. Crisp beveled 3D PBR materials, studio lighting, airy top space. Full-bleed 16:9 composition, no text, no letters, no numbers, no borders, no watermark.
```

---

## 4. Tips Cepat Setelah Generate
1. Pastikan hasil generate rasio **16:9** dan resize ke **`720 × 402 px`** (jika pakai Photoshop, Figma, GIMP, atau script resize).
2. Timpa file `.png` di `C:\Project gabut\monopoly\public\landmarks\` sesuai nama masing-masing petak di atas.
3. Reload halaman dev/build — papan 3D, kartu hak milik (`DeedCard`), tooltip hover, modal lelang, dan modal aksi khusus akan otomatis menampilkan gambar baru Anda!
