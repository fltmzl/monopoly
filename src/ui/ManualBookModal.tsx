import { useMemo, useState } from 'react'
import {
  BookOpen,
  Briefcase,
  Info,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import {
  ACTIVE_SKILLS,
  COLOR_GROUP_HEX,
  COLOR_GROUP_LABELS,
  DICE_SKINS,
  MAX_PLAYER_INVESTED_COMPLEXES,
  PASSIVE_SKILLS,
  RAILROAD_RENT_LEVELS,
  RENT_PHASE_PACE_LABELS,
  UTILITY_DICE_MULTIPLIERS,
  formatRentMultiplier,
  getRentPhaseMultiplier,
  getRentPhaseStartRound,
  type ColorGroup,
  type RentPhasePace,
} from '../engine'
import { useGameStore } from '../store/gameStore'
import { GameBadge, GameButton, GameModal, GamePanel, ModalSearchInput } from './components'

type ManualTab = 'dasar' | 'properti' | 'investor' | 'kartu' | 'skill'

interface ManualTabMeta {
  id: ManualTab
  label: string
  shortLabel: string
}

const MANUAL_TABS: ManualTabMeta[] = [
  { id: 'dasar', label: 'Dasar & Alur', shortLabel: 'Dasar' },
  { id: 'properti', label: 'Properti & Sewa', shortLabel: 'Properti' },
  { id: 'investor', label: 'Kartu Investor', shortLabel: 'Investor' },
  { id: 'kartu', label: 'Kartu & Petak', shortLabel: 'Kartu' },
  { id: 'skill', label: 'Skill & Dadu', shortLabel: 'Skill' },
]

function ManualSection({
  title,
  accent = 'amber',
  children,
}: {
  title: string
  accent?: 'amber' | 'emerald' | 'sky' | 'rose' | 'violet'
  children: React.ReactNode
}) {
  const toneClasses = {
    amber: 'border-amber-400/35 bg-amber-950/20 text-amber-300',
    emerald: 'border-emerald-400/35 bg-emerald-950/20 text-emerald-300',
    sky: 'border-sky-400/35 bg-sky-950/20 text-sky-300',
    rose: 'border-rose-400/35 bg-rose-950/20 text-rose-300',
    violet: 'border-violet-400/35 bg-violet-950/20 text-violet-300',
  }
  const [borderBg, headingColor] = toneClasses[accent].split(' text-')
  return (
    <section className={`rounded-2xl border ${borderBg} p-3.5 text-xs leading-relaxed text-slate-200`}>
      <h3 className={`mb-2 font-display text-sm font-extrabold text-${headingColor}`}>{title}</h3>
      {children}
    </section>
  )
}

export function ManualBookModal() {
  const open = useGameStore((s) => s.manualBookOpen)
  const setManualBookOpen = useGameStore((s) => s.setManualBookOpen)
  const rentPhasePace = useGameStore((s) => s.game?.config?.rentPhasePace ?? 'medium')

  const [activeTab, setActiveTab] = useState<ManualTab>('dasar')
  const [query, setQuery] = useState('')

  const normalizedQuery = query.trim().toLowerCase()
  const isSearching = normalizedQuery.length > 0

  const groupEntries = useMemo(
    () => Object.entries(COLOR_GROUP_LABELS) as [ColorGroup, string][],
    [],
  )

  const rentPhases = useMemo(
    () =>
      [1, 2, 3, 4, 5].map((phase) => ({
        phase,
        turn: getRentPhaseStartRound(phase, rentPhasePace),
        mult: formatRentMultiplier(getRentPhaseMultiplier(phase)),
      })),
    [rentPhasePace],
  )

  if (!open) return null

  const matchesSearch = (text: string) =>
    !isSearching || text.toLowerCase().includes(normalizedQuery)

  const showDasar = isSearching || activeTab === 'dasar'
  const showProperti = isSearching || activeTab === 'properti'
  const showInvestor = isSearching || activeTab === 'investor'
  const showKartu = isSearching || activeTab === 'kartu'
  const showSkill = isSearching || activeTab === 'skill'

  return (
    <GameModal
      open={open}
      onBackdropClick={() => setManualBookOpen(false)}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-50"
    >
      <GamePanel className="flex max-h-[88dvh] flex-col border-2 border-sky-400/60 bg-slate-950/95 p-4 text-white sm:p-5">
        {/* Header */}
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-300/60 bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-extrabold text-amber-300 sm:text-lg">
                Buku Panduan Resmi PolyVille 3D
              </h2>
              <p className="text-[11px] font-semibold text-slate-300">
                Aturan lengkap permainan: Dasar, Properti, Kartu Investor, Kartu Khusus, &amp; Skill.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setManualBookOpen(false)}
            className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Category Tabs */}
        <div className="mb-3 space-y-2">
          <ModalSearchInput
            value={query}
            onChange={setQuery}
            placeholder="Cari aturan (contoh: investor, dilusi, buy first, penjara, fase, jaring)..."
          />

          {!isSearching && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {MANUAL_TABS.map((tab) => {
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 font-display text-xs font-extrabold transition ${
                      active
                        ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                        : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="sm:hidden">{tab.shortLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Content Scroll Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {/* TAB 1: DASAR & ALUR */}
          {showDasar && (
            <>
              {matchesSearch('persiapan adu dadu urutan putaran pertama aman mulai gaji dobel kembar') && (
                <ManualSection title="1. Persiapan & Alur Giliran" accent="sky">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Pemain (2–8 Pemain):</strong> Bisa bermain lokal melawan Bot AI atau
                      Multiplayer Online. Modal awal default <strong>$1.500</strong> (dapat diubah di
                      tab <em>Aturan</em> Lobi).
                    </li>
                    <li>
                      <strong>Pemilihan Skill (Jika Aktif):</strong> Sebelum mulai, pemain memilih{' '}
                      <strong>1 Skill Pasif</strong> + <strong>1 Skill Aktif</strong> (atau diacak
                      otomatis oleh sistem).
                    </li>
                    <li>
                      <strong>Adu Dadu Penentu Urutan:</strong> Semua pemain melempar 2 dadu; total
                      tertinggi jalan pertama (seri akan diulang).
                    </li>
                    <li>
                      <strong>Putaran 1 Aman (Default ON):</strong> Sebelum melewati petak{' '}
                      <strong>MULAI</strong> untuk pertama kali, pemain belum bisa membeli/mengambil
                      aset dan <strong>kebal</strong> terhadap sewa, pajak, maupun Penjara.
                    </li>
                    <li>
                      <strong>Melewati / Tepat di MULAI:</strong> Menerima gaji <strong>+$200</strong>{' '}
                      (atau 2× gaji bila aturan Bonus 2× Tepat di MULAI aktif).
                    </li>
                    <li>
                      <strong>Dadu Kembar (Double):</strong> Jika kedua dadu bernilai sama, kamu
                      berhak melempar dadu <strong>1× lagi</strong>. Namun game tidak langsung melempar
                      otomatis—kamu bebas <strong>Trade, Bangun, Gadai, atau pakai Skill</strong>{' '}
                      dulu di tengah giliran sebelum klik lempar berikutnya! Lempar kembar{' '}
                      <strong>3× berturut-turut</strong> akan langsung melemparmu ke Penjara.
                    </li>
                  </ul>
                </ManualSection>
              )}

              {matchesSearch('penjara ditahan hanya lewat denda kartu bebas bangkrut pemenang') && (
                <ManualSection title="2. Penjara, Utang & Kondisi Menang" accent="rose">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Petak Imigrasi / Penjara (#10):</strong> Jika mendarat lewat lemparan
                      biasa statusnya hanya <strong>Hanya Lewat</strong> (aman). Kamu baru ditahan
                      jika masuk ke <strong>Masuk Penjara (#30)</strong>, kena kartu masuk sel,
                      jebakan penjara, atau 3× kembar.
                    </li>
                    <li>
                      <strong>Cara Keluar Penjara:</strong> Bayar denda <strong>$50</strong> sebelum
                      lempar dadu, gunakan <strong>Kartu Bebas Penjara</strong>, atau lempar dadu
                      kembar (maks 3 giliran; di giliran ke-3 jika tidak kembar wajib bayar denda).
                    </li>
                    <li>
                      <strong>Pelunasan Utang &amp; Amnesti:</strong> Jika uang tidak cukup membayar
                      sewa/pajak, kamu masuk fase <em>Pelunasan Utang</em> untuk menjual rumah,
                      menggadai properti, melakukan Trade, atau mengajukan <strong>Amnesti</strong> ke
                      kreditur (penawaran uang/properti untuk melunasi utang penuh).
                    </li>
                    <li>
                      <strong>Bangkrut &amp; Pemenang:</strong> Jika aset tidak lagi mencukupi, nyatakan{' '}
                      <strong>Bangkrut</strong>. Seluruh properti dan kartu simpanan pindah ke
                      kreditur (atau dilepas ke Bank bila bangkrut karena pajak/Bank). Pemain terakhir
                      yang bertahan menjadi <strong>Pemenang</strong>!
                    </li>
                  </ul>
                </ManualSection>
              )}
            </>
          )}

          {/* TAB 2: PROPERTI & SEWA */}
          {showProperti && (
            <>
              {matchesSearch('negara buy first komplek warna monopoli rumah hotel lelang gadai tebus') && (
                <ManualSection title="1. Kompleks Negara, Buy First & Bangunan" accent="emerald">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>8 Negara &amp; Kompleks Warna:</strong> Di papan PolyVille terdapat 8
                      kompleks warna:
                      <div className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
                        {groupEntries.map(([grp, label]) => (
                          <div
                            key={grp}
                            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2 py-1 text-[10px] font-bold"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: COLOR_GROUP_HEX[grp] }}
                            />
                            <span className="truncate">{label}</span>
                          </div>
                        ))}
                      </div>
                    </li>
                    <li>
                      <strong>Aturan Buy First Negara (Default ON):</strong> Di setiap kompleks warna
                      ada 1 petak <strong>Negara Utama</strong>. Petak Negara tersebut harus sudah
                      dimiliki terlebih dahulu sebelum kota/destinasi wisata di warna yang sama bisa
                      dibeli!
                    </li>
                    <li>
                      <strong>Lelang Otomatis:</strong> Jika pemain melewati pembelian properti tak
                      bertuan (atau uang kurang), properti langsung masuk ke sesi{' '}
                      <strong>Lelang Terbuka</strong> (minimal naik $10 per tawaran).
                    </li>
                    <li>
                      <strong>Monopoli &amp; Bangun Merata:</strong> Jika semua petak dalam 1 warna
                      dimiliki oleh pemain yang sama (tanpa gadai), tarif sewa tanah kosong otomatis{' '}
                      <strong>2× lipat</strong> dan kamu boleh membangun <strong>1–4 Rumah</strong>{' '}
                      hingga <strong>Hotel (level 5)</strong> secara merata.
                    </li>
                    <li>
                      <strong>Jual Bangunan &amp; Gadai:</strong> Menjual bangunan mengembalikan{' '}
                      <strong>50%</strong> biaya bangun. Menggadai properti kosong memberi pinjaman
                      tunai (sewa jadi $0); untuk menebus kembali harus bayar nilai gadai{' '}
                      <strong>+10%</strong>.
                    </li>
                  </ul>
                </ManualSection>
              )}

              {matchesSearch('bandara utilitas sewa fase putaran eskalasi trade amnesti') && (
                <ManualSection title="2. Bandara, Utilitas, Trade & Fase Sewa" accent="amber">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Bandara (4 Petak):</strong> Sewa bergantung jumlah bandara milik pemain
                      yang sama:{' '}
                      <strong>{RAILROAD_RENT_LEVELS.map((r) => `$${r}`).join(' → ')}</strong>.
                    </li>
                    <li>
                      <strong>Utilitas (Listrik &amp; Air Bersih):</strong> Sewa sebesar{' '}
                      <strong>{UTILITY_DICE_MULTIPLIERS[0]}× angka dadu</strong> (1 utilitas) atau{' '}
                      <strong>{UTILITY_DICE_MULTIPLIERS[1]}× angka dadu</strong> (2 utilitas).
                    </li>
                    <li>
                      <strong>Trade Properti:</strong> Bisa menukar uang, properti, dan Kartu Bebas
                      Penjara dengan counter-offer. Kompleks penuh yang sudah memiliki bangunan harus
                      dijual bangunannya dulu sebelum di-trade satuan; kompleks{' '}
                      <strong>ber-Investor</strong> hanya bisa di-trade sebagai{' '}
                      <strong>1 set lengkap sekaligus</strong>.
                    </li>
                    <li>
                      <strong>Eskalasi Fase Sewa (Berdasarkan Putaran START):</strong> Permainan
                      dimulai dari <strong>Putaran #1</strong> dan baru bertambah{' '}
                      <strong>+1 putaran</strong> setelah{' '}
                      <strong>semua pemain aktif selesai melewati petak MULAI (START)</strong>{' '}
                      (mengikuti pemain paling tertinggal). Saat mencapai ambang batas kecepatan yang
                      dipilih di Aturan Match (
                      {(['fast', 'medium', 'eternal'] as RentPhasePace[])
                        .map(
                          (k) =>
                            `${RENT_PHASE_PACE_LABELS[k].emoji} ${RENT_PHASE_PACE_LABELS[k].name}: ${RENT_PHASE_PACE_LABELS[k].schedule.replace('Putaran ', '')}`,
                        )
                        .join(' | ')}
                      ), tarif sewa naik:
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {rentPhases.map((p) => (
                          <span
                            key={p.phase}
                            className="rounded-lg border border-amber-400/35 bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-amber-200"
                          >
                            Fase {p.phase} (Putaran #{p.turn}): {p.mult}
                          </span>
                        ))}
                      </div>
                    </li>
                  </ul>
                </ManualSection>
              )}
            </>
          )}

          {/* TAB 3: KARTU INVESTOR */}
          {showInvestor && (
            <>
              {matchesSearch(
                'investor saham mendarat top up premi 25% 50% hotel gratis sewa 40% rumus cara 2 diskon korporat 15% anti takeover tukar paksa bongkar rumah demolish',
              ) && (
                <ManualSection title="1. Cara Kerja, Premi (+25% / +50%) & Aturan Sewa Investor" accent="amber">
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <GameBadge tone="gold">
                      <Briefcase className="h-3 w-3" /> 1%–40% Saham • Maks 1 Investor/Kompleks
                    </GameBadge>
                    <GameBadge tone="emerald">
                      <Sparkles className="h-3 w-3" /> +15% Sewa Korporat
                    </GameBadge>
                    <GameBadge tone="sky">
                      <ShieldCheck className="h-3 w-3" /> Kebal Takeover &amp; Tukar Paksa
                    </GameBadge>
                  </div>
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Syarat Kompleks &amp; Batas {MAX_PLAYER_INVESTED_COMPLEXES} Kompleks:</strong>{' '}
                      Hanya bisa di-invest saat kompleks warna sudah{' '}
                      <strong>komplet &amp; dimiliki penuh 1 pemain</strong> (tetap boleh walau ada
                      petak yang sedang digadai). Setiap pemain maksimal membeli saham di{' '}
                      <strong>{MAX_PLAYER_INVESTED_COMPLEXES} kompleks</strong> (tetap boleh{' '}
                      <strong>Top-Up</strong> hingga 40% di 2 kompleks tersebut, tidak ditawari beli
                      kompleks ke-3). <strong>Tidak ada fitur Buyback</strong> paksa oleh pemilik.
                    </li>
                    <li>
                      <strong>Wajib Mendarat Dulu &amp; Urutan Pembayaran:</strong> Penawaran
                      investasi hanya muncul saat kamu <strong>berhenti di salah satu petak</strong>{' '}
                      kompleks lawan tersebut. Kamu wajib selesaikan sewa dulu (bayar sewa / Kartu
                      Angel / Kebal Sewa / bayar utang), baru muncul{' '}
                      <strong>Popup Penawaran Investasi (1%–40%)</strong> jika kompleks belum punya
                      investor lain.
                    </li>
                    <li>
                      <strong>Aturan Sewa Saat Investor Singgah (Wajib 40% Untuk Gratis!):</strong>
                      <br />• <strong>Saham = 40% (Mentok):</strong> Barulah kamu mendapat{' '}
                      <strong>Gratis Sewa ($0)</strong> saat berhenti di kompleks tersebut!
                      <br />• <strong>Saham 1%–39% (Belum Maks):</strong> Tidak gratis—kamu tetap
                      membayar sewa terdiskon dengan rumus{' '}
                      <code>(Sewa × 50%) - saham%</code> (100% masuk Pemilik, lalu muncul tawaran{' '}
                      <strong>Top-Up</strong> hingga 40%).
                    </li>
                    <li>
                      <strong>Premi Masuk &amp; Top-Up (+25% Normal / +50% Full Hotel):</strong>
                      <br />• Kondisi normal: harga ={' '}
                      <code>round((TotalTanah + TotalBangunan) × %Beli × 1.25)</code>.
                      <br />• Kondisi <strong>Full Hotel</strong> (semua kota di kompleks berlevel
                      Hotel): premi naik jadi <strong>+50%</strong> → harga ={' '}
                      <code>round((TotalTanah + TotalBangunan) × %Beli × 1.50)</code>!
                      <br />
                      Seluruh uang pembelian saham{' '}
                      <strong>langsung masuk ke kas Pemilik Kompleks</strong>.
                    </li>
                    <li>
                      <strong>Bonus Korporat &amp; Imunitas Sabotase:</strong> Kompleks ber-investor
                      mendapat <strong>Bonus Sewa +15%</strong> (bisa <em>stack</em> dengan pasif
                      Juragan Properti) dan kebal <strong>Ambil Alih Paksa</strong> maupun{' '}
                      <strong>Tukar Paksa</strong>. Namun kartu{' '}
                      <strong>Bongkar Rumah (demolish_house)</strong>, <strong>Paksa Gadai</strong>,
                      dan <strong>Embargo</strong> tetap mempan!
                    </li>
                  </ul>
                </ManualSection>
              )}

              {matchesSearch(
                'bagi hasil jual saham bank 75% parsial penuh patungan bangun renovasi sewa terbalik dilusi gadai trade bangkrut',
              ) && (
                <ManualSection title="2. Patungan, Dilusi, Jual Saham (Bank vs Trade) & Bangkrut" accent="emerald">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Bagi Hasil Sewa &amp; Jual Rumah:</strong> Sewa dari lawan maupun hasil{' '}
                      <strong>Jual Rumah (50%)</strong> dibagi langsung sesuai porsi{' '}
                      <code>sharePercent%</code> untuk Investor dan sisanya untuk Pemilik.
                    </li>
                    <li>
                      <strong>Patungan Pengeluaran Kompleks:</strong> Investor wajib ikut menanggung{' '}
                      <code>sharePercent%</code> dari:
                      <br />• Biaya bersih bangun <strong>Rumah &amp; Hotel</strong> (setelah diskon
                      Kontraktor Kilat / Voucher Diskon). <em>(Upgrade Gratis $0 tetap menjaga %
                      saham utuh!)</em>
                      <br />• Kartu biaya bangunan (<strong>Renovasi Properti Serentak</strong>).
                      <br />• Tagihan kartu <strong>Sewa Terbalik</strong> saat aktif di kompleks
                      tersebut.
                    </li>
                    <li>
                      <strong>Dilusi Otomatis Saat Uang Investor Kurang:</strong> Jika kas Investor
                      tidak cukup saat tagihan patungan muncul, Pemilik{' '}
                      <strong>tidak pernah terhambat</strong>—Pemilik menalangi penuh dan persentase
                      saham Investor menyusut proporsional (gugur bila 0%).
                    </li>
                    <li>
                      <strong>Jual Saham ke Bank (Bebas Parsial/Penuh • Nilai 75%):</strong> Melalui
                      Dompet Properti atau saat melunasi utang, kamu bisa menjual sebagian (misal 1%–39%)
                      atau seluruh sahammu ke Bank dengan nilai cair{' '}
                      <code>round(Valuasi Kompleks × %Jual × 75%)</code> (tanpa pengembalian premi).
                      Jika penjualan parsial membuat saham turun ke &lt; 40%, hak Gratis $0 langsung
                      gugur; jika habis terjual (0%), slot investor kamu terbuka lagi.
                    </li>
                    <li>
                      <strong>Trade Saham Investor &amp; Kompleks Ber-Investor:</strong>
                      <br />• Kompleks ber-investor harus di-trade sebagai{' '}
                      <strong>1 kompleks penuh sekaligus</strong>.
                      <br />• Kartu saham investor bisa masuk Trade, namun{' '}
                      <strong>wajib ditransfer full 100% porsi</strong> (tidak bisa dicicil karena
                      maks 1 investor/kompleks). Jika ditukar ke Pemilik kompleksnya, saham melebur
                      jadi kepemilikan 100% penuh; jika ke pihak ketiga, penerima wajib masih muat
                      maks 2 slot saham.
                    </li>
                    <li>
                      <strong>Gadai &amp; Tebus:</strong> Uang pinjaman gadai dan biaya tebus (+10%)
                      sepenuhnya ditanggung/diterima Pemilik sendiri; petak tergadai sementara
                      menghasilkan $0 dividen.
                    </li>
                    <li>
                      <strong>Aturan Bangkrut &amp; Warisan Saham:</strong>
                      <br />• Investor bangkrut ke <strong>pihak ketiga</strong> → saham otomatis{' '}
                      <strong>pindah ke kreditur</strong>{' '}
                      <em>
                        (jika kreditur sudah memegang batas beli 2 kompleks, saham hasil
                        membangkrutkan lawan tetap sah diwarisi sebagai bonus, namun tetap tidak bisa
                        membeli investasi kompleks baru lagi selama slot ≥ 2)
                      </em>
                      .
                      <br />• Investor bangkrut ke <strong>Pemilik kompleksnya sendiri</strong> atau{' '}
                      <strong>Bank</strong> → saham <strong>hangus</strong>.
                      <br />• Pemilik bangkrut ke <strong>Investornya</strong> → tanah disita dan saham{' '}
                      <strong>melebur jadi 100%</strong>.
                      <br />• Pemilik bangkrut ke <strong>pihak ketiga</strong> → tanah pindah ke
                      kreditur, saham investor <strong>tetap melekat</strong> (ke Bank → hangus).
                      <br />• <strong>Korban ke-3 bangkrut di kompleks ber-investor:</strong> Sisa kas
                      tunai korban dibagi sesuai <code>sharePercent%</code> antara Pemilik &amp;
                      Investor; aset properti dan kartu simpanan korban tetap pindah ke Pemilik
                      utama kompleks.
                    </li>
                  </ul>
                </ManualSection>
              )}

              {matchesSearch(
                'ringkasan rumus harga sewa investor jual saham 75% 50% 25% 40% contoh jepang singapura',
              ) && (
                <ManualSection title="3. Ringkasan Rumus Resmi Kartu Investor" accent="sky">
                  <div className="grid gap-2 text-[11px] sm:grid-cols-2">
                    <div className="rounded-xl border border-amber-300/30 bg-amber-950/25 p-2.5">
                      <div className="font-extrabold text-amber-300">
                        Beli / Top-Up Saham
                      </div>
                      <p className="mt-1 text-slate-200">
                        • Normal: <code>Valuasi × %Beli × 1.25</code> (+25%)
                        <br />• Full Hotel: <code>Valuasi × %Beli × 1.50</code> (+50%)
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-300/30 bg-emerald-950/25 p-2.5">
                      <div className="font-extrabold text-emerald-300">
                        Sewa Investor Singgah
                      </div>
                      <p className="mt-1 text-slate-200">
                        • Saham = 40%: <strong>Gratis ($0)</strong>
                        <br />• Saham 1%–39%: <code>(Sewa × 50%) - saham%</code>
                        <br />
                        <span className="text-[10px] text-emerald-200/80">
                          Contoh: Sewa $1.000 &amp; saham 20% → ($500) - 20% = <strong>$400</strong>
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-sky-300/30 bg-sky-950/25 p-2.5">
                      <div className="font-extrabold text-sky-300">
                        Jual Saham ke Bank vs Trade
                      </div>
                      <p className="mt-1 text-slate-200">
                        • Ke Bank (parsial/penuh): <code>Valuasi × %Jual × 75%</code>
                        <br />• Via Trade: wajib full 100% saham (melebur jika ke Pemilik)
                      </p>
                    </div>
                    <div className="rounded-xl border border-rose-300/30 bg-rose-950/25 p-2.5">
                      <div className="font-extrabold text-rose-300">
                        Sabotase &amp; Proteksi
                      </div>
                      <p className="mt-1 text-slate-200">
                        • Kebal: <strong>Ambil Alih Paksa</strong> &amp; <strong>Tukar Paksa</strong>
                        <br />• Tetap Mempan: <strong>Bongkar Rumah</strong>, Gadai, Embargo
                      </p>
                    </div>
                  </div>
                </ManualSection>
              )}
            </>
          )}

          {/* TAB 4: KARTU & PETAK */}
          {showKartu && (
            <>
              {matchesSearch('transit bebas jackpot pot teleport pajak undian paspor kartu simpanan sabotase') && (
                <ManualSection title="1. Petak Spesial & Kartu Undian / Paspor" accent="violet">
                  <ul className="list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>Transit Bebas (#20):</strong> Jika <em>Jackpot Transit Bebas</em> aktif,
                      seluruh pajak &amp; denda terkumpul di POT tengah; pemain yang mendarat bisa
                      memilih mengambil <strong>Jackpot POT</strong> atau <strong>Teleport Gratis</strong>{' '}
                      ke petak mana saja di papan!
                    </li>
                    <li>
                      <strong>Kartu Simpanan (Bisa Disimpan / Ditahan):</strong>
                      <br />• <strong>Kartu Angel:</strong> Menjadikan 1× tagihan sewa mahal menjadi{' '}
                      <strong>$0 (Gratis)</strong>.
                      <br />• <strong>Bebas Penjara:</strong> Keluar penjara gratis atau bisa dijual di
                      Trade.
                      <br />• <strong>Voucher Diskon 50%:</strong> Potong separuh biaya bangun 1
                      Rumah/Hotel.
                      <br />• <strong>Perisai Anti-Takeover:</strong> Otomatis menangkis 1× serangan
                      Ambil Alih Paksa / Tukar Paksa.
                    </li>
                    <li>
                      <strong>Kartu Aksi &amp; Sabotase Strategis:</strong> Mencakup <em>Ambil Alih
                      Paksa</em>, <em>Tukar Paksa</em>, <em>Paksa Gadai</em>, <em>Bongkar Rumah</em>,{' '}
                      <em>Embargo Wisata</em> (sewa $0 selama 1 putaran), <em>Sewa Terbalik</em>,{' '}
                      <em>Ranjau Rahasia</em>, <em>Pajak Pemimpin (Sultan)</em>, <em>Robin Hood</em>,
                      dan <em>Pilihan Aman vs Taruhan Dadu</em>.
                    </li>
                  </ul>
                </ManualSection>
              )}
            </>
          )}

          {/* TAB 5: SKILL & DADU */}
          {showSkill && (
            <>
              {matchesSearch('skill pasif aktif cooldown dadu gacha peringkat leaderboard') && (
                <>
                  <ManualSection title="1. Daftar 8 Skill Pasif (Aktif Permanen)" accent="amber">
                    <div className="grid gap-2 sm:grid-cols-2">
                      {PASSIVE_SKILLS.map((sk) => (
                        <div
                          key={sk.id}
                          className="flex items-start gap-2 rounded-xl border border-white/10 bg-slate-900/75 p-2.5"
                        >
                          <span className="text-lg">{sk.emoji}</span>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-amber-200">
                              {sk.name}{' '}
                              <span className="text-[10px] font-bold text-slate-400">
                                ({sk.shortLabel})
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-300">{sk.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ManualSection>

                  <ManualSection title="2. Daftar 8 Skill Aktif (Pakai Sebelum Lempar Dadu)" accent="sky">
                    <div className="grid gap-2 sm:grid-cols-2">
                      {ACTIVE_SKILLS.map((sk) => (
                        <div
                          key={sk.id}
                          className="flex items-start gap-2 rounded-xl border border-white/10 bg-slate-900/75 p-2.5"
                        >
                          <span className="text-lg">{sk.emoji}</span>
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-sky-200">
                              {sk.name}{' '}
                              <span className="rounded bg-sky-500/20 px-1 py-0.2 text-[9px] text-sky-200">
                                CD {sk.cooldown}t
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-300">{sk.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ManualSection>

                  <ManualSection title={`3. Peringkat Multiplayer & Gacha ${DICE_SKINS.length} Skin Dadu`} accent="emerald">
                    <div className="flex items-start gap-2.5">
                      <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <div>
                        Login menggunakan <strong>Username</strong> di Lobi untuk menyimpan statistik
                        kemenanganmu lintas perangkat. Setiap kemenangan{' '}
                        <strong>Multiplayer Online (minimal 2 pemain manusia)</strong> otomatis
                        membuka sesi <strong>Buka Gacha Dadu</strong> yang disaksikan semua pemain di
                        room untuk mengoleksi seluruh <strong>{DICE_SKINS.length} Skin Dadu 3D</strong> unik!
                      </div>
                    </div>
                  </ManualSection>

                  <ManualSection title="4. Mode Team (2–4 Tim Fleksibel)" accent="sky">
                    <ul className="list-disc space-y-1 pl-4 text-xs">
                      <li>
                        Host/pemain bisa memilih <strong>Mode Team</strong> (2v2, 3v3, 2v2v2,
                        hingga formasi bebas 1v2/2v3) dengan warna kubu bebas sesuai palet yang
                        tersedia.
                      </li>
                      <li>
                        <strong>Sewa $0 &amp; Bantu Bangun</strong>: Mendarat di kota rekan setim
                        gratis ($0). Baik pemilik maupun rekan setim boleh langsung bantu bangun
                        Rumah/Hotel kapan saja saat gilirannya tanpa harus mendarat dulu.
                      </li>
                      <li>
                        <strong>Team Monopoly</strong>: Komplek warna yang lengkap dimiliki gabungan
                        anggota tim otomatis aktif sebagai komplek penuh (sewa tanah <strong>2×</strong>{' '}
                        &amp; bisa dibangun Rumah/Hotel).
                      </li>
                      <li>
                        <strong>Kebal Sabotase &amp; Bailout</strong>: Rekan setim kebal dari Jaring
                        Taktis, Copet, Embargo, maupun Takeover teman; bisa Trade bebas untuk bantu
                        dana saat terancam utang. Jika bangkrut ke Bank/Pajak, aset otomatis
                        diwariskan ke rekan setim yang masih bertahan.
                      </li>
                      <li>
                        <strong>Kemenangan Tim &amp; Gacha</strong>: Tim terakhir yang bertahan menang
                        mutlak, dan semua anggota manusia di tim pemenang berhak membuka{' '}
                        <strong>Gacha Dadu Kemenangan</strong>!
                      </li>
                    </ul>
                  </ManualSection>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <Info className="h-3.5 w-3.5 text-sky-300" />
            <span>Dapat dibuka kapan saja dari Lobi maupun menu atas saat bermain.</span>
          </div>
          <GameButton variant="gold" size="sm" onClick={() => setManualBookOpen(false)}>
            MENGERTI &amp; TUTUP
          </GameButton>
        </div>
      </GamePanel>
    </GameModal>
  )
}
