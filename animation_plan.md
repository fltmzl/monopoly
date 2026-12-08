# Rencana & Standar Animasi Karakter Token 3D

Dokumen ini mencatat aturan teknis yang **wajib dipertahankan** ketika menambahkan animasi **idle** dan **jalan** pada karakter token 3D di `src/scene/Token3D.tsx` dan `src/store/gameStore.ts`.

---

## 10 Poin Wajib (Standar Kualitas Animasi)

1. **Tidak boleh patah-patah antar petak**
   - Posisi horizontal (`x`, `z`) selama bergerak melintasi banyak petak harus dihitung secara kontinu per segmen memakai `activeTokenMove` (`src/store/gameStore.ts` + `src/scene/Token3D.tsx`), bukan mengejar `visualPositions` dengan *exponential lerp* yang mengerem di setiap batas petak.
2. **Kecepatan gerak per petak nyaman & konsisten (`baseStepMs = 280`)**
   - Pertahankan durasi langkah standar `280ms` per petak (`120ms` untuk lompatan jauh `> 12` petak) dan tetap ikuti multiplier `animationSpeed` (`1x` / `2x`).
3. **Matikan lompatan generik bila karakter punya gerak custom**
   - Daftarkan karakter ke `hasCustomMotion` di `Token3D` agar `appliedHopY`, `idleBob` generik, dan `HopParticles` tidak ikut membuat karakter loncat-loncat bila tidak sesuai (contoh: pesawat terbang, mobil melaju, kapal berlayar, roket meluncur).
4. **Pisahkan komponen model dengan `useFrame` & `motionRef` (`TokenMotionState`)**
   - Ikuti pola `PlaneTokenModel`: buat komponen `*TokenModel` terpisah yang membaca `motionRef` (`dx`, `dz`, `dist`, `isMoving`, `moveBlend`, `hopProgress`, `isCurrentTurn`, `inJail`, `bankrupt`, `slotSeed`) di dalam `useFrame` supaya animasi berjalan 60fps tanpa memicu re-render React.
5. **Transisi mulus antara `idle` ↔ `gerak` (`moveBlend`)**
   - Gunakan `moveBlend` (`0..1`) agar perubahan dari diam/idle ke gerak jalan (lepas landas, mulai melangkah, tancap gas) dan saat berhenti di petak tujuan selalu halus.
6. **Animasi saat jalan harus tetap hidup (tidak kaku lurus)**
   - Pastikan saat `moveBlend -> 1`, animasi khas tetap berjalan (misal pesawat mengayun kanan-kiri dan naik-turun di udara, roda/bodi bergetar halus, kepala/ekor/telinga ikut bergerak), bukan habis teredam `(1 - blend)`.
7. **Hadap ke arah gerak (`atan2(-dz, dx)`) & belok halus (`lerpAngle`)**
   - Karakter yang memiliki sisi depan jelas diputar halus mengikuti vektor gerak segmen `(dx, dz)` memakai `lerpAngle`, lalu kembali ke pose netral saat berhenti.
8. **Fase idle unik per slot (`slotSeed`) & lebih ekspresif saat giliran (`isCurrentTurn`)**
   - Selalu sertakan `slotSeed` pada `Math.sin`/`Math.cos` agar karakter kembar di satu papan tidak bergerak serempak, dan beri energi tambahan ketika sedang giliran pemain (`isCurrentTurn`).
9. **Hormati kondisi `inJail` dan `bankrupt`**
   - Saat di penjara (`inJail`), redam amplitudo animasi agar tidak menembus `JailCage3D` (atau matikan efek berlebih seperti afterburner).
   - Saat `bankrupt`, hentikan animasi aktif dan arahkan ke pose nonaktif/rebah.
10. **Aman untuk teleport & resync (`activeTokenMove === null`)**
    - Saat token berpindah instan tanpa langkah per petak (seperti `jailedEvent` ke Penjara atau resync state online), animasi tetap mendarat rapi melalui fallback lerp tanpa nyangkut di pose bergerak.

---

## Status Implementasi Karakter (`TokenShape`)

| Token (`TokenShape`) | Status Animasi Custom (`idle` + `jalan`) | Catatan Implementasi |
| --- | --- | --- |
| `plane` | **Selesai** | `PlaneTokenModel` + `hasCustomMotion`: hover idle, lepas landas & terbang mulus lintas petak, ayun kanan-kiri (`flightSwayRoll` + `lateralSway`), naik-turun (`flightBobY` + `flightSwayPitch`), banking di tikungan, afterburner aktif. |
| `car` | **Selesai** | `CarTokenModel` + `hasCustomMotion`: model supercar balap GT (splitter depan karbon, sayap belakang GT bertiang, bodi lebar berotot + fender mengembang, garis balap ganda, kokpit kaca gelap, intake samping/atap, kisi mesin belakang, velg multi-spoke + center-lock, knalpot ganda). Idle getar mesin & blayer tipis saat giliran; saat jalan ngebut mulus lintas petak sambil zig-zag arogan kiri-kanan (`swerveYaw` + `swerveDrift`), roda berputar, ban depan berbelok mengikuti manuver, dan suspensi miring/menungging halus. |
| `ship` | **Selesai** | `ShipTokenModel` + `hasCustomMotion`: model yacht/kapal pesiar V-hull tajam (`ExtrudeGeometry`) lengkap dengan dek kayu jati, pagar haluan, dua tingkat kabin berkaca gelap, cerobong ganda, lampu navigasi & radar berputar; di bawahnya terdapat hamparan air laut mengilap + riak V-bow wave + busa buih buritan. Idle mengapung tenang; saat berlayar berkelok-kelok (`seaWeaveYaw` + `seaDrift`) mulus lintas petak dengan haluan terangkat (`bowLift`), badan miring ke samping, dan jejak buih air di belakang. |
| `rocket` | **Selesai** | `RocketTokenModel` + `hasCustomMotion`: hover tipis & getar pra-peluncuran di atas landasan saat idle dengan api thruster menyala; saat jalan melesat naik lalu menukik miring ke arah terbang (`forwardPitch`), berputar pelan di porosnya (`hullSpinRef`), mengayun kiri-kanan & atas-bawah di udara dengan semburan plasma thruster memanjang. |
| `mouse` (`Tikus Koruptor`) | **Selesai** | `MouseTokenModel` + `hasCustomMotion`: model dirombak menjadi tikus berdasi berjas gelap lengkap dengan kemeja putih, lapel, kancing jas & klip dasi emas, monokel emas, alis licik, dan koper penuh uang hijau di tangan kanan. Idle melirik mengawasi sekitar, mengendus, menimbang koper uang saat giliran, dan telinga/ekor bergerak; saat jalan ngacir cepat condong ke depan (`scuttleLean`) mulus lintas petak sambil mengayunkan koper, dasi, sepatu pantofel, dan berkelok ringan. |
| `turban` (`Sorban`) | **Selesai** | `TurbanTokenModel` + `hasCustomMotion`: napas halus, lirik kiri-kanan & anggukan berwibawa saat idle (berbeda fase per `slotSeed`), plus kain ekor sorban tertiup angin; saat jalan melangkah mulus menghadap arah gerak (`atan2(dx, dz)`) dengan condong depan, ayun bahu/langkah ritmis, kepala menoleh saat belok, dan ekor sorban berkibar ke belakang. |
| `cat` | **Selesai** | `CatTokenModel` + `hasCustomMotion`: saat idle **duduk manis** dengan napas perut halus, kepala miring penasaran, telinga berkedut, lambaian kaki maneki saat giliran, dan ekor melambai; saat jalan **berubah mulus menjadi posisi berjalan 4 kaki** (badan condong horizontal, kepala maju tegak ke depan bahu, 4 kaki depan-belakang melangkah diagonal sinkron, kalung & lonceng mengikuti leher, ekor tegak bergoyang) melaju mulus lintas petak tanpa patah-patah. |
| `crown` | **Selesai** | `CrownTokenModel` + `hasCustomMotion`: melayang anggun di atas pedestal sambil berputar tenang & permata puncak berdenyut kilau lembut saat idle; saat jalan terangkat lebih tinggi, condong ke arah lintasan sambil berputar lebih cepat & berayun halus kanan-kiri mulus lintas petak. |
| `gem` | **Selesai** | `GemTokenModel` + `hasCustomMotion`: berlian melayang & berputar di atas 4 cakar emas cawan dengan gerak napas cakar saat idle; saat jalan melayang lebih tinggi, berputar dinamis kencang, miring ke arah laju & berayun lembut mengikuti lintasan. |
| `hat` | **Selesai** | `HatTokenModel` + `hasCustomMotion`: mengapung ringan, memberi hormat (*tip o' the hat*) saat giliran, & bulu emas melambai saat idle; saat jalan menghadap arah gerak dengan lenggang pesulap lincah, ayunan kanan-kiri, dan bulu berayun riang. |
| `pig` (`Babi`) | **Selesai** | `PigTokenModel` + `hasCustomMotion`: model babi anatomis (`ExtrudeGeometry`) dengan siluet punggung melengkung, dada tebal, kepala menyudut berpipi penuh & pangkal moncong cekung, piringan moncong tumpul, telinga segitiga terkulai ke depan, kaki meruncing bersepatu kuku belah gelap, ekor keriting, syal sewarna pemain, dan kubangan lumpur cokelat mengilap. Idle siklus berdiri mengendus → rebah telentang guling-guling di lumpur sambil menendang kaki & mencipratkan lumpur → bangun bergetar mengibas badan; saat jalan berlari ceria berantakan mulus lintas petak. |
| `caping` (`Caping`) | **Selesai** | `CapingTokenModel` + `hasCustomMotion`: karakter petani Nusantara bertopi caping kerucut bambu bertepi gelap + pita warna pemain, selempang kain & sabuk sewarna pemain, tangkai rumput padi goyang di mulut, cangkul mini di tangan kanan, serta pedestal rumput pematang. Idle napas santai, menoleh sekitar, mengetuk cangkul saat giliran, dan sesekali mengangkat caping sambil mengipas wajah; saat jalan melangkah mantap mulus lintas petak sambil memanggul cangkul di bahu. |
