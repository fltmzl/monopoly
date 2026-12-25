# Plan Implementasi & Game Design: Mode Team (Ala Let's Get Rich)

Dokumen ini merangkum seluruh rancangan mekanisme permainan dan rencana implementasi teknis **Mode Team** di **PolyVille** (mendukung Mode **Lokal** maupun **Multiplayer Online**).

---

## 1. Struktur Tim Fleksibel (2–4 Tim, Formasi & Warna Bebas)

1. **ID Tim Generik (`team_1` s.d. `team_4`)**
   - Tidak dikunci pada `'red' | 'blue'`, melainkan mendukung hingga **4 tim** untuk maksimal 8 pemain (`TeamId = 'team_1' | 'team_2' | 'team_3' | 'team_4'`).
   - Mendukung semua formasi seimbang maupun ganjil/asimetris:
     - **2v2** (4P), **3v3** (6P), **4v4** (8P)
     - **2v2v2** (6P), **2v2v2v2** (8P)
     - **1v2**, **2v3**, **1v2v2**, **1v3v4**, dll.
2. **Warna Tim Bebas Sesuai Palet**
   - Setiap tim memiliki **warna tim** bebas dari palet `PLAYER_COLORS` yang tersedia (dapat dipilih/ganti di Lobi).
   - Anggota yang bergabung ke suatu tim otomatis memakai/menyesuaikan **warna kubu tim** sebagai warna utama petak, bendera, & podium Lobi agar kepemilikan di papan 3D mudah dibedakan seketika antara rekan dan lawan.
   - Validasi mulai match: tombol **MAIN SEKARANG! / Start Game** aktif hanya jika minimal ada **2 tim berbeda** yang masing-masing memiliki minimal 1 pemain aktif.

---

## 2. Mekanisme Gameplay Inti Mode Team

### A. Injak Kota Rekan Setim & Bantu Bangun Bebas (Tanpa Harus Mendarat)
- **Sewa $0**: Pemain yang mendarat di properti milik rekan setim tidak membayar sewa (**$0 Gratis**).
- **Bantu Bangun Kapan Saja**:
  - Baik **pemilik asli petak** maupun **rekan setimnya** bisa langsung membangun Rumah/Hotel di petak milik timnya pada gilirannya sendiri (lewat panel petak di papan `TileInspector` maupun modal kelola) **tanpa harus mendarat di petak tersebut terlebih dahulu**.
  - Pembangun membayar biaya bangun menggunakan kasnya sendiri (termasuk efek skill pasif `master_builder` atau Kartu Diskon Bangun milik si pembangun), sedangkan **hak kepemilikan petak tetap tercatat pada pemilik aslinya**.
  - Aturan **bangun merata (*even building*)** & syarat **tidak ada petak tergadai** di komplek tetap berlaku.
  - **Jual Bangunan & Gadai (`SELL_HOUSE` / `MORTGAGE`)**: tetap hanya boleh dilakukan oleh **pemilik asli petak** agar rekan setim tidak bisa menjual/menggadaikan aset teman secara sepihak.

### B. Team Monopoly (Komplek Gabungan Setim)
- Satu komplek warna dianggap **Komplek Lengkap Tim (*Team Monopoly*)** apabila seluruh petaknya dimiliki oleh 1 pemain **atau gabungan anggota dari tim yang sama** (contoh: Jakarta milik Pemain A & Bali milik Pemain B di Tim 1).
- Efek:
  - Sewa tanah kosong pada komplek lengkap tim naik menjadi **2×** (kecuali jika berlaku aturan atau status lain).
  - Membuka izin bangun Rumah/Hotel di komplek tersebut bagi seluruh anggota tim yang bersangkutan.
  - Di papan 3D, komplek lengkap tim memunculkan efek sorotan/mahkota setara komplek lengkap.

### C. Kebal Sabotase, Kartu, & Skill Antar Rekan Setim
Untuk mencegah *friendly fire*, semua mekanik serangan otomatis menyaring keluar rekan setim:
- **Jaring Taktis (`deploy_trap`)**: Bidak rekan setim yang mendarat di petak jaring / `±1` petak di sebelahnya otomatis **lolos/kebal** (jaring tetap aktif menunggu lawan, dan muncul notifikasi singkat).
- **Copet Kas (`pickpocket`)** & **Embargo Blokade (`freeze_rent`)**: Tidak dapat memilih rekan setim atau komplek milik tim sendiri.
- **Kartu Undian `forced_takeover` & `swap_property`**: Hanya menawarkan properti milik **tim lawan** sebagai target.
- **Kartu Investor**: Pemain tidak ditawarkan / tidak bisa membeli saham investor di komplek yang dimiliki oleh timnya sendiri (slot investor difokuskan ke komplek tim lawan).

### D. Sinergi Ekonomi, Trade Teman, & Team Bailout
- **Kas Terpisah per Pemain**: Tiap pemain tetap mengelola uang tunainya sendiri agar fitur Lelang, Skill, Pajak, dan Kartu Investor tetap seimbang.
- **Trade Bebas Antar Rekan**: Pemain dapat melakukan Trade dengan rekan setim kapan pun pada fase normal (kirim dana bantuan tunai atau tukar/oper properti untuk melengkapi atau menyatukan komplek).
- **Team Bailout Saat Utang (`awaiting_debt_settlement`)**: Saat anggota tim terjerat utang besar yang belum lunas dan kas/asetnya terancam, rekan setim tetap bisa saling melakukan Trade/transfer bantuan tunai sebelum keputusan gadai/bangkrut diambil.

### E. Kebangkrutan & Warisan Aset Tim
1. **Bangkrut ke Bank / Pajak / Kartu (Bukan disita lawan)**
   - Jika pemain bangkrut bukan karena tagihan sewa lawan dan masih ada rekan setimnya yang bertahan, **properti & bangunan milik pemain tersebut tidak hangus ke Bank**, melainkan **diwariskan ke rekan setim yang masih aktif** (dengan kas/aset tertinggi).
2. **Bangkrut ke Tim Lawan (Gagal Bayar Sewa / Tagihan Lawan)**
   - Aset disita oleh pemain lawan penagih seperti aturan standar PolyVille (`settleBankruptcy`).
3. **Permainan Tetap Berlanjut**
   - Selama sebuah tim masih memiliki minimal **1 anggota aktif (tidak bangkrut)**, tim tersebut belum gugur dan pertandingan terus berjalan.

### F. Syarat Menang (*Victory Condition*) & Hadiah Online
- **Menang Mutlak**: Permainan selesai (`phase: 'game_over'`) saat hanya tersisa **1 Tim** yang masih memiliki anggota aktif (seluruh tim lawan sudah bangkrut).
- **Pemenang Tim**: `winnerTeamId` diset ke ID tim yang bertahan, dan **seluruh anggota tim pemenang** (termasuk rekan yang lebih dulu bangkrut) dirayakan di `VictoryModal`.
- **Leaderboard & Victory Gacha Online**:
  - Di [MonopolyRoom.ts](file:///C:/Project%20gabut/monopoly/server/MonopolyRoom.ts) & [leaderboardStore.ts](file:///C:/Project%20gabut/monopoly/server/leaderboardStore.ts), seluruh anggota manusia pada tim pemenang dicatat sebagai **pemenang (*win*)**.
  - **Semua anggota manusia di tim pemenang berhak memutar Gacha Dadu Kemenangan** di `VictoryModal` (dengan slot gacha per pemain pemenang yang terdaftar di room).

---

## 3. Rencana Implementasi Teknis (4 Tahap)

### Tahap 1 — Engine & Aturan Inti (`src/engine/`)
- [types.ts](file:///C:/Project%20gabut/monopoly/src/engine/types.ts):
  - Tambah `TeamId = 'team_1' | 'team_2' | 'team_3' | 'team_4'`.
  - Tambah `teamMode?: boolean` pada `GameConfig`.
  - Tambah `teamId?: TeamId` pada `PlayerSetupConfig` dan `Player`.
  - Tambah `winnerTeamId?: TeamId | null` pada `GameState` & field opsional pada event `GAME_WON`.
- [boardData.ts](file:///C:/Project%20gabut/monopoly/src/engine/boardData.ts):
  - Update `DEFAULT_GAME_CONFIG` (`teamMode: false`) & `normalizeGameConfig`.
- [reducer.ts](file:///C:/Project%20gabut/monopoly/src/engine/reducer.ts):
  - Helper `isTeammate(state, pidA, pidB)` & `teamOwnsFullColorGroup(state, playerId, group)`.
  - Update kalkulasi sewa (`$0` ke rekan, `2×` Team Monopoly), `canBuildHouse` (izinkan rekan membangun tanpa harus mendarat, tetap pakai aturan even-build & tidak tergadai; `SELL_HOUSE`/`MORTGAGE` tetap khusus pemilik), `ACTIVATE_ACTIVE_SKILL` (`pickpocket`, `freeze_rent`, `quick_upgrade`), `deploy_trap` trigger bypass untuk rekan, kartu `forced_takeover`/`swap_property`, pemblokiran investasi ke komplek tim sendiri, `settleBankruptcy` (warisan ke rekan saat bangkrut non-lawan), dan `checkWinner` berbasis tim.
- [botAI.ts](file:///C:/Project%20gabut/monopoly/src/engine/botAI.ts):
  - Bot mengenali rekan vs lawan: tidak menyerang teman, bantu bangun properti tim jika kas aman, mau Trade kooperatif dengan rekan, dan ikut bersaing di lelang agar properti strategis tidak jatuh murah ke tim lawan.

### Tahap 2 — Multiplayer Server & Protocol (`src/multiplayer/` & `server/`)
- [protocol.ts](file:///C:/Project%20gabut/monopoly/src/multiplayer/protocol.ts):
  - Tambah `teamId: TeamId` & `teamColors` pada snapshot room/seat.
  - Perluas `VictoryGachaState` agar mendukung daftar slot gacha multi-pemenang untuk seluruh anggota manusia tim pemenang.
- [MonopolyRoom.ts](file:///C:/Project%20gabut/monopoly/server/MonopolyRoom.ts) & [leaderboardStore.ts](file:///C:/Project%20gabut/monopoly/server/leaderboardStore.ts):
  - Tambah handler `set_seat_team` & `set_team_color` saat room berstatus `'waiting'`.
  - Validasi `start_game`: bila `teamMode` aktif, wajib ada minimal 2 tim aktif yang terisi.
  - Update `recordMatchResultIfFinished` & endpoint gacha agar semua anggota manusia tim pemenang tercatat menang dan masing-masing bisa roll gacha dadu.

### Tahap 3 — Lobi, HUD, Scene 3D, & Manual (`src/ui/`, `src/scene/`)
- [MatchConfigPanel.tsx](file:///C:/Project%20gabut/monopoly/src/ui/components/MatchConfigPanel.tsx) & [LobbyModal.tsx](file:///C:/Project%20gabut/monopoly/src/ui/LobbyModal.tsx):
  - Toggle **Solo (FFA)** vs **Mode Team** di Lobi.
  - Pemilih **Tim 1 – Tim 4** + **pemilih warna bebas** per tim (untuk lokal & online), plus badge peringatan jika hanya ada 1 tim yang terisi.
  - `VictoryModal`: Tampilan khusus kemenangan Tim (*Tim X Menang!*) dengan daftar semua anggota tim & tombol **"BUKA GACHA DADU!"** untuk setiap anggota pemenang.
- [LobbyStage3D.tsx](file:///C:/Project%20gabut/monopoly/src/scene/LobbyStage3D.tsx):
  - Panggung/pilar 3D menampilkan warna tim dan pengelompokan/badge tim per slot.
- [PlayerHUD.tsx](file:///C:/Project%20gabut/monopoly/src/ui/PlayerHUD.tsx), [BuyPropertyModal.tsx](file:///C:/Project%20gabut/monopoly/src/ui/BuyPropertyModal.tsx), [ActionDeck.tsx](file:///C:/Project%20gabut/monopoly/src/ui/ActionDeck.tsx), [CardTargetModal.tsx](file:///C:/Project%20gabut/monopoly/src/ui/CardTargetModal.tsx):
  - Badge Tim & ringkasan **Total Kekayaan Tim** di HUD.
  - Tombol **Bantu Bangun** di `TileInspector` dan `PropertyWalletModal` untuk petak rekan setim.
  - Filter target di `CardTargetModal` & `TradeModal` (label khusus *"Rekan Setim"* saat Trade).
- [ManualBookModal.tsx](file:///C:/Project%20gabut/monopoly/src/ui/ManualBookModal.tsx):
  - Tambah bagian panduan **Mode Team** lengkap.

### Tahap 4 — Pengujian & Verifikasi
- Tambah unit test komprehensif di [reducer.test.ts](file:///C:/Project%20gabut/monopoly/src/engine/reducer.test.ts) dan [leaderboardStore.test.ts](file:///C:/Project%20gabut/monopoly/server/leaderboardStore.test.ts):
  - Formasi 2v2v2 & 1v2, sewa $0 teman, *Team Monopoly* 2×, bantu bangun oleh rekan tanpa harus mendarat, kebal jaring/skill/kartu, warisan bankrut non-lawan, kondisi menang tim, serta multi-winner gacha.
- Jalankan `npm run build`, `npm test`, dan strict `tsc` check pada `server/MonopolyRoom.ts`.
