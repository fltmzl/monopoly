# Rencana Implementasi Mega Board (56 Petak)

Dokumen ini merangkum desain papan **Mega Board (56 Petak)** sebagai opsi konfigurasi baru di samping papan **Standar (40 Petak)**.

---

## 1. Konfigurasi Papan (`GameConfig`)

Menambahkan opsi ukuran papan pada `GameConfig` (dapat dipilih di Lobi / `MatchConfigPanel`):
- `boardPreset: 'standard_40' | 'mega_56'` (default: `'standard_40'`)
- **Standar (40 Petak):** 4 sudut (`0, 10, 20, 30`) + 9 petak per sisi (aturan & tata letak tetap seperti sekarang).
- **Mega Board (56 Petak):** 4 sudut (`0, 14, 28, 42`) + 13 petak per sisi (**+4 petak baru per sisi = 16 petak baru**).
- *(Opsional penyeimbang tempo 56 petak)*: Gaji `MULAI` / kas awal direkomendasikan sedikit lebih tinggi saat memilih preset `mega_56`.

---

## 2. Komposisi 16 Petak Baru (Mode 56 Petak)

### A. 3 Kompleks Negara Asia Baru (8 Petak Properti)
Mengikuti aturan `countryBuyFirst` (1 petak Negara sebagai *hub* + landmark di negara tersebut):
1. **Sisi 1 — Kamboja (`teal` • Toska • 2 Petak, `$80–$90`)**
   - `Negara Kamboja` *(Hub)* + `Angkor Wat`
2. **Sisi 2 — India (`violet` • Ungu • 3 Petak, `$170–$190`)**
   - `Negara India` *(Hub)* + `Taj Mahal` + `Hawa Mahal (Jaipur)`
3. **Sisi 4 — Uni Emirat Arab (`amber` • Emas • 3 Petak, `$340–$380`)**
   - `Negara UEA` *(Hub)* + `Burj Khalifa` + `Palm Jumeirah`

### B. 6 Blok Petak Unik Baru (6 Petak)
Semua mekanik berbasis **core system Monopoly** (properti, sewa, lelang, kepemilikan, pergerakan papan) dan **tetap berfungsi penuh meski `Skills` dimatikan**:

1. **🎪 Zona Festival (`festival_zone`) — 1 Petak (Sisi 3)**
   - Saat mendarat di sini, pemain memilih **1 properti miliknya** (atau milik rekan setim di *Mode Team*) untuk mendapat status **Kota Festival (Sewa 1,5×)**.
   - Status Festival menempel permanen di properti tersebut hingga ada pemain lain mendarat di Zona Festival dan memindahkannya.

2. **🔨 Balai Lelang Global (`global_auction`) — 1 Petak (Sisi 1)**
   - Saat mendarat di sini, pemain memilih **1 properti tak bertuan mana saja di seluruh papan** untuk langsung dilelang saat itu juga (harga bid awal diskon, misal 50% harga dasar).
   - Jika seluruh properti di papan sudah bertuan, aksi dapat dilewati (atau opsi menebus/lelang ulang properti terhipotek).

3. **🌪️ Zona Ekonomi Wilayah (`district_economy`) — 1 Petak (Sisi 3)**
   - Saat mendarat di sini, pemain memilih **1 dari 4 sisi papan** untuk diberi status sementara selama **1 putaran penuh**:
     - **Boom Wisata:** Seluruh properti di sisi tersebut sewanya **+50%**.
     - **Resesi Pasar:** Seluruh properti di sisi tersebut sewanya **-50%**.

4. **🌉 Jembatan Tol (`toll_bridge`) — 1 Petak (Sisi 1, *Ownable*)**
   - Dapat dibeli seharga `$500` atau dilelang.
   - Siapa pun (selain pemilik & rekan setim di *Mode Team*) yang **melewati atau berhenti tepat** di petak ini wajib membayar biaya tol tetap `$100` ke pemilik.
   - Pemindahan paksa ke Penjara (*Go to Jail*) tidak memicu biaya tol.

5. **🏬 Kawasan Komersial / Mall (`commercial_hub`) — 1 Petak (Sisi 2, *Ownable*)**
   - Dapat dibeli (`$250`) atau dilelang sebagai properti tunggal.
   - Pemilik dapat langsung melakukan upgrade **Lv.1 → Lv.3** (`$150 / level`) di gilirannya **tanpa harus melengkapi grup warna / monopoli terlebih dahulu**, dengan sewa meningkat hingga `$600` pada Lv.3 (`$60 / $170 / $350 / $600`).

6. **👑 Monumen Dunia (`monument`) — 1 Petak (Sisi 4, *Ownable + Buyout*)**
   - Properti tunggal prestisius dengan **harga beli & sewa awal sama (`$200`)**.
   - Lawan yang mendarat membayar sewa saat ini terlebih dahulu (awal `$200`), lalu setelah membayar diberi opsi **Buyout (beli alih paksa)** seharga **1,5× harga sekarang** (`$300`, lalu jika diambil alih harga & sewa Monumen naik ke `$300` → buyout berikutnya `$450`, dst.) yang dibayarkan langsung ke pemilik lama.

### C. 2 Petak Kartu Penyeimbang (2 Petak)
- **+1 Paspor Traveling (`community_chest`)** di **Sisi 3** (total menjadi 4 petak).
- **+1 Kartu Undian (`chance`)** di **Sisi 3** (total menjadi 4 petak).

---

## 3. Distribusi Per Sisi (Total 56 Petak)

| Sisi | Rentang ID | Sudut Awal | Penambahan (+4 Petak / Sisi) |
| :--- | :--- | :--- | :--- |
| **Sisi 1** | `#0 – #13` | `#0` **BERANGKAT (MULAI)** | Kamboja (2) + Balai Lelang Global (1) + Jembatan Tol (1) |
| **Sisi 2** | `#14 – #27` | `#14` **PENJARA** | India (3) + Kawasan Komersial / Mall (1) |
| **Sisi 3** | `#28 – #41` | `#28` **TRANSIT BEBAS** | +1 Paspor (1) + +1 Undian (1) + Zona Festival (1) + Zona Ekonomi Wilayah (1) |
| **Sisi 4** | `#42 – #55` | `#42` **MASUK PENJARA** | UEA / Dubai (3) + Monumen Dunia (1) |

---

## 4. Cakupan Implementasi Teknis

1. **Engine & Rules (`src/engine/`)**
   - `types.ts`: Tambah `boardPreset` di `GameConfig`, `ColorGroup` baru (`teal`, `violet`, `amber`), `TileType` baru (`festival_zone`, `global_auction`, `district_economy`, `toll_bridge`, `commercial_hub`, `monument`), serta state papan persisten di `GameState` (`festivalTileId`, `districtEconomy`, `commercialLevels`, dll.) dan fase aksi interaktifnya.
   - `boardData.ts`: Pisahkan builder/data untuk `STANDARD_BOARD_TILES` (40) dan `MEGA_BOARD_TILES` (56) dengan helper `getBoardTiles(config)` & `getBoardSize(config)`.
   - `cards.ts`: Sesuaikan kartu `move_to` agar menarget petak secara dinamis mengikuti preset papan aktif (tidak hardcode ke ID papan 40).
   - `reducer.ts`: Implementasi aturan lewat Jembatan Tol, upgrade mandiri Kawasan Komersial, Buyout Monumen Dunia, Zona Festival, Balai Lelang Global, dan Zona Ekonomi Wilayah + integrasi *Mode Team*.
   - `botAI.ts`: Logika keputusan Bot untuk 6 petak baru (memilih properti festival terbaik, memilih tanah lelang, menentukan sisi boom/resesi, memutuskan kapan buyout/upgrade).

2. **Visual 3D (`src/scene/`)**
   - `boardLayout.ts`: Parameterisasi `getTileTransforms(boardSize)` untuk 40 vs 56 petak serta penyesuaian ukuran papan dan kamera default.
   - `Board3D.tsx`: Render visual khusus untuk 6 tipe petak baru (efek sorotan Kota Festival, indikator Boom/Resesi per sisi, bangunan Lv.1–3 Mall, mahkota Monumen, gerbang Jembatan Tol) dan penyesuaian posisi bangunan dekat sudut (`id % sideLen`).
   - Aset gambar landmark (`public/landmarks/`) untuk petak negara & petak spesial baru.

3. **UI & Pengujian (`src/ui/`, `server/`)**
   - `MatchConfigPanel.tsx` & `LobbyModal.tsx`: Pemilih preset papan **Standar (40 Petak)** vs **Mega Board (56 Petak)**.
   - Modal/panel aksi untuk memilih petak (Festival / Lelang Global), memilih sisi & efek (Zona Ekonomi), dan konfirmasi Buyout (Monumen Dunia).
   - `ManualBookModal.tsx`: Dokumentasi aturan Mega Board & 6 petak baru.
   - Unit test di `src/engine/reducer.test.ts` untuk memastikan preset 40 tetap stabil dan seluruh mekanik 56 petak berjalan akurat.
