# Plan Awal: Web-Based 3D Monopoly

Dokumen ini mencatat rencana awal, pilihan *tech stack*, arsitektur, dan *roadmap* pengembangan game **Monopoly 3D berbasis web**.

---

## 1. Visi & Pendekatan Pengembangan

- **Platform:** Web Browser (Desktop & Mobile-friendly).
- **Mode Awal (Fase 1–3):** Single-player melawan **Bot AI** (dan opsional *pass-and-play* lokal).
- **Target Lanjutan (Fase 4):** **Multiplayer Online** (room code, sinkronisasi real-time, authoritative server).
- **Prinsip Arsitektur:** *Multiplayer-ready* sejak awal — logika aturan Monopoly ditulis sebagai modul **pure TypeScript** yang terpisah total dari UI dan 3D rendering, sehingga nanti mudah dipindahkan ke backend tanpa menulis ulang inti game.

---

## 2. Tech Stack (Versi Terbaru)

Seluruh framework dan library menggunakan **versi stabil terbaru** (terverifikasi kompatibel dengan **React 19** — tanpa memakai package/pola versi lama).

### Frontend & 3D Rendering
| Lapisan | Teknologi | Target Versi | Peran |
| :--- | :--- | :--- | :--- |
| **Build Tool** | **Vite** | `v8` (`^8.4`) | Dev server & bundler super cepat. |
| **UI Framework** | **React & React DOM** | `v19` (`^19.3`) | Arsitektur komponen modern (React 19). |
| **Bahasa** | **TypeScript** | `v7` (`^7.0`) | *Type-safety* penuh untuk aturan game yang kompleks. |
| **3D Engine** | **Three.js + @react-three/fiber** | `three ^0.187` / `R3F v9 (^9.8)` | Render papan 3D, pion, rumah, hotel, pencahayaan, dan kamera. |
| **3D Utilities** | **@react-three/drei** | `v10` (`^10.7`) | `OrbitControls`, loader `.glb`, teks 3D, *environment lighting*. |
| **Fisika Dadu** | **@react-three/rapier** | `v2` (`^2.2`) | Simulasi fisika lempar dadu 3D agar memantul realistis di papan. |
| **Styling UI** | **Tailwind CSS + `@tailwindcss/vite`** | `v4` (`^4.3`) | Styling HUD 2D dengan CSS-first config v4 (tanpa config PostCSS v3 lama). |
| **Animasi UI** | **Motion (`motion/react`)** | `v14` (`^14.14`) | Pengganti resmi `framer-motion` untuk transisi modal, kartu, dan HUD. |
| **State Management** | **Zustand** | `v5` (`^5.1`) | State UI & jembatan antara `game-core` dengan komponen React / Three.js. |
| **Audio** | **Howler.js** | `v2` (`^2.2`) | Efek suara dadu, langkah pion, koin/sewa, kartu, dan BGM. |

### Backend & Multiplayer (Tahap Lanjutan)
| Lapisan | Teknologi | Target Versi | Peran |
| :--- | :--- | :--- | :--- |
| **Multiplayer Server** | **Colyseus** *(atau Socket.io)* | `Colyseus ^0.18` / `Socket.io ^4.8` | Manajemen room, turn-based state sync, dan *authoritative game loop*. |
| **Monorepo** | **pnpm workspaces** | Latest | Berbagi paket `game-core` (aturan & tipe data) antara frontend dan server. |
| **Database (Opsional)** | **PostgreSQL (Supabase)** / **Redis** | Latest | Akun pemain, statistik, riwayat pertandingan, dan state room. |

> **Catatan Standar Versi:**
> - Tidak memakai package/versi legacy (seperti React 18, R3F v8, Drei v9, Tailwind CSS v3, atau `framer-motion` lama).
> - Saat instalasi/inisialisasi project di Fase 1, gunakan versi stabil terbaru yang tersedia di npm dan pastikan seluruh `peerDependencies` cocok dengan React 19.

---

## 3. Desain Visual 3D & Strategi Performa

- **Gaya Visual:** **Full 3D Stylized / Low-Poly** (bersih, ringan, tetap terlihat estetik).
- **Mode Kamera Fleksibel:**
  - *Free Orbit* (putar & zoom bebas di sekitar papan).
  - *Isometric Preset* (tampilan rapi seperti board game klasik).
  - *Action Focus* (kamera otomatis menyorot dadu saat dilempar atau pion saat bergerak — bisa di-toggle).
- **Strategi Agar Tetap Ringan di Browser:**
  - Gunakan model **Low-Poly** (`.glb` terkompresi Draco) dan material sederhana / *baked lighting*.
  - Gunakan `InstancedMesh` untuk objek berulang seperti rumah dan hotel.
  - Simulasi fisika (`@react-three/rapier`) hanya aktif saat dadu dilempar, lalu *sleep* ketika dadu berhenti.
  - Sediakan opsi **Graphics Quality** (*Low / Medium / High*) untuk mengatur *shadow map* dan *anti-aliasing* di perangkat spesifikasi rendah.

---

## 4. Arsitektur "Multiplayer-Ready"

Agar migrasi dari **vs Bot** ke **Multiplayer Online** mulus, proyek dipisahkan menjadi 3 lapisan jelas:

```text
monopoly/
├── plan.md
├── src/
│   ├── engine/          # Pure TypeScript (NO React, NO Three.js)
│   │   ├── types.ts     # Definisi Player, Tile, Property, GameState, Action
│   │   ├── boardData.ts # Konfigurasi 40 petak, harga, sewa, warna grup
│   │   ├── cards.ts     # Daftar kartu Kesempatan & Dana Umum
│   │   ├── reducer.ts   # Fungsi murni: (state, action) => { nextState, events }
│   │   └── botAI.ts     # Logika keputusan Bot (beli, bangun rumah, keluar penjara)
│   ├── store/           # Zustand store (menghubungkan engine <-> UI/3D)
│   ├── scene/           # Komponen 3D React Three Fiber
│   │   ├── Board3D.tsx
│   │   ├── Token3D.tsx
│   │   ├── Dice3D.tsx
│   │   ├── Buildings3D.tsx
│   │   └── CameraRig.tsx
│   └── ui/              # Overlay 2D (HUD, modal beli, kartu, panel pemain)
```

**Kenapa pola `Action -> Reducer -> Events` ini penting?**
- Saat **offline/bot**: Client langsung memanggil `dispatch(action)` ke `engine` lokal, lalu animasi 3D memutar urutan `events` (misal: `DICE_ROLLED` → `TOKEN_MOVED` → `RENT_PAID`).
- Saat **multiplayer nanti**: Client cukup mengirim `action` lewat WebSocket ke server; server menjalankan `engine` yang sama lalu menyiarkan `nextState` & `events` ke semua pemain. Layer 3D dan UI hampir tidak perlu diubah.

---

## 5. Roadmap Pengembangan

### Fase 1 — MVP Lokal & Pondasi 3D
- [x] Inisialisasi project dengan versi terbaru (Vite 8 + React 19 + TypeScript 7 + Tailwind CSS v4 `@tailwindcss/vite` + R3F v9 + Drei v10 + Zustand v5).
- [x] Buat `engine` dasar: 40 petak papan, giliran pemain, dadu (termasuk *double*), gerak pion, lewat *START* (+uang), beli properti, bayar sewa, dan bangkrut.
- [x] Render papan 3D dasar (40 petak dengan warna grup & label), pion 3D yang bergerak per petak, dan kamera `OrbitControls`.
- [x] HUD 2D minimal: info pemain, saldo, tombol *Roll Dice*, modal *Buy/Skip*, tombol *End Turn*.
- [x] Bot AI sederhana (otomatis lempar dadu & beli properti jika uang cukup).

### Fase 2 — Aturan Monopoly Lengkap
- [x] Sistem **Penjara (Jail)** (masuk karena petak/kartu/3x double, keluar via bayar/kartu/double).
- [x] Kartu **Kesempatan (Chance)** & **Dana Umum (Community Chest)**.
- [x] Petak **Pajak**, **Stasiun/Transportasi**, dan **Utilitas (Listrik/Air)**.
- [x] **Bangun Rumah & Hotel** (aturan bangun merata dalam 1 komplek warna) + muncul secara 3D di petak.
- [x] **Gadai (*Mortgage*)**, **Lelang (*Auction*)** jika pemain menolak beli, dan **Trading** antar pemain/bot.
- [x] Upgrade Bot AI (evaluasi nilai tukar, prioritas monopoli warna, bangun rumah).

### Fase 3 — Polish Visual 3D, Fisika & Audio
- [x] Integrasi **@react-three/rapier** untuk lemparan dadu 3D berbasis fisika.
- [x] Model 3D *low-poly* kustom (`.glb` / prosedural Three.js) untuk pion, rumah, hotel, dan properti dekorasi papan.
- [x] Animasi kamera sinematik (zoom saat lempar dadu / pindah petak) + preset kamera.
- [x] Efek suara dengan **Howler.js** + animasi UI (`motion/react`) + *floating money text*.
- [x] Menu pengaturan grafis & kecepatan animasi (penting agar giliran Bot tidak terasa lambat).

### Fase 4 — Multiplayer Online
- [x] Setup struktur *shared engine* (`src/engine` + `src/multiplayer/protocol.ts` + `server/`) yang simpel tanpa migrasi monorepo berat.
- [x] Setup server **Colyseus** menjalankan `gameReducer` & Bot AI secara *authoritative* (`server/MonopolyRoom.ts`, `server/index.ts`).
- [x] Fitur Lobby: *Create Room*, *Join via Room Code* (6 karakter), pilih pion/warna/nama, kombinasi Player + Bot.
- [x] Sinkronisasi animasi, *reconnection handling* (`allowReconnection` + `reconnectionToken`), dan sistem chat / emote *real-time*.

---

## 6. Catatan & Pertimbangan Awal

- **Sinkronisasi Fisika Dadu di Multiplayer:** Untuk tahap online, hasil angka dadu ditentukan oleh server (*authoritative RNG*), lalu animasi dadu 3D di client menyesuaikan hasil tersebut (atau menggunakan *deterministic seed* / *target orientation*) agar tidak bisa dimanipulasi dan semua pemain melihat angka yang sama.
- **Pacing / Kecepatan Game:** Monopoly bisa terasa lama jika animasi pion dan giliran bot terlalu pelan. Perlu fitur *animation speed* (`1x / 2x`) sejak awal.
- **Tema Papan:** Bisa dibuat tema klasik internasional, tema kota-kota Indonesia (Jakarta, Bandung, Bali, dst.), atau konfigurasi papan berbasis JSON agar mudah diganti temanya.
