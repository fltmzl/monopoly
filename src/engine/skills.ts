import type { ActiveSkillId, PassiveSkillId } from './types'

export interface PassiveSkillDef {
  id: PassiveSkillId
  name: string
  emoji: string
  shortLabel: string
  description: string
}

export interface ActiveSkillDef {
  id: ActiveSkillId
  name: string
  emoji: string
  cooldown: number
  needsTargetModal: boolean
  shortLabel: string
  description: string
}

export const MAX_PACKET_SNIFFER_USES = 10

export const PASSIVE_SKILLS: readonly PassiveSkillDef[] = [
  {
    id: 'land_broker',
    name: 'Makelar Tanah',
    emoji: '🏷️',
    shortLabel: 'Diskon Beli 10%',
    description: 'Semua pembelian properti langsung (BUY) didiskon 10%.',
  },
  {
    id: 'master_builder',
    name: 'Kontraktor Kilat',
    emoji: '🏗️',
    shortLabel: 'Bangun -15%',
    description: 'Biaya bangun Rumah & Hotel selalu lebih murah 15% permanen.',
  },
  {
    id: 'rent_tycoon',
    name: 'Juragan Properti',
    emoji: '👑',
    shortLabel: 'Sewa +15%',
    description: 'Semua propertimu menagih +15% tarif sewa tambahan ke lawan.',
  },
  {
    id: 'thick_shield',
    name: 'Tameng Hukum',
    emoji: '🛡️',
    shortLabel: 'Bayar Sewa -25%',
    description: 'Setiap tagihan sewa properti lawan yang kamu bayar didiskon 25%.',
  },
  {
    id: 'tax_evader',
    name: 'Diplomat Bebas Pajak',
    emoji: '🧾',
    shortLabel: 'Bebas Pajak $0',
    description: 'Bebas pajak petak 100% ($0) & denda tebus keluar Penjara dipotong 50%.',
  },
  {
    id: 'passport_vip',
    name: 'Pemburu Gaji MULAI',
    emoji: '✈️',
    shortLabel: '+$75 Lewat MULAI',
    description: 'Mendapat ekstra +$75 setiap kali melewati atau mendarat di MULAI.',
  },
  {
    id: 'lucky_double',
    name: 'Raja Kembar',
    emoji: '🎲',
    shortLabel: '+$100 Dadu Kembar',
    description: 'Setiap lemparan dadu kembar (double) langsung memberi bonus +$100.',
  },
  {
    id: 'sabotage_ward',
    name: 'Pengawal Aset',
    emoji: '🔒',
    shortLabel: 'Perisai + $200 Awal',
    description: 'Memulai pertandingan dengan +$200 ekstra & 1 Perisai Anti-Takeover.',
  },
  {
    id: 'toll_collector',
    name: 'Pungli Jalanan',
    emoji: '🚧',
    shortLabel: '+$15 Lewat Properti',
    description:
      'Setiap kali lawan melewati propertimu tanpa berhenti di sana, kamu tetap memungut uang tol +$15 per properti.',
  },
  {
    id: 'rent_skimmer',
    name: 'Parasit Sewa',
    emoji: '🕵️',
    shortLabel: 'Sedot 10% Sewa Orang',
    description:
      'Setiap kali pemain lain membayar sewa ke pemilik properti mana pun (bukan kamu), kamu ikut menyedot komisi gelap 10% ($15–$60).',
  },
  {
    id: 'hush_money',
    name: 'Uang Tutup Mulut',
    emoji: '⚖️',
    shortLabel: '+$100 Lawan Dipenjara',
    description:
      'Setiap kali ada lawan masuk Penjara (dari dadu, kartu, jebakan, atau petak Penjara), kamu langsung mendapat +$100.',
  },
  {
    id: 'loan_shark',
    name: 'Lintah Hipotek',
    emoji: '🏚️',
    shortLabel: '+$50 Gadai & +10% Tebus',
    description:
      'Setiap kali lawan menggadaikan properti, kamu langsung dapat komisi +$50; biaya tebus gadai mereka juga +10% masuk ke kasmu.',
  },
  {
    id: 'overclock',
    name: 'Overclock CPU',
    emoji: '⚡',
    shortLabel: 'Cooldown -1 (MULAI / Kembar)',
    description:
      'Setiap kali kamu melewati/mendarat di MULAI atau lempar dadu kembar (double), cooldown Skill Aktifmu langsung berkurang ekstra -1!',
  },
  {
    id: 'packet_sniffer',
    name: 'Packet Sniffer',
    emoji: '🕵️',
    shortLabel: 'Intip 2 Kartu (Maks 10×)',
    description:
      'Saat mendarat di petak Undian atau Paspor Traveling, kamu bisa memilih untuk mengintip 2 kartu teratas lalu pilih 1 (maks 10× per game), atau skip untuk menghemat jatah!',
  },
] as const

export const ACTIVE_SKILLS: readonly ActiveSkillDef[] = [
  {
    id: 'precision_roll',
    name: 'Dadu Ganjil / Genap',
    emoji: '🎯',
    cooldown: 4,
    needsTargetModal: true,
    shortLabel: 'Pilih Ganjil / Genap',
    description: 'Pilih hasil lemparan dadu berikutnya harus Ganjil (3,5,7,9,11) atau Genap (2,4,6,8,10,12).',
  },
  {
    id: 'instant_cash',
    name: 'Dana Darurat',
    emoji: '💰',
    cooldown: 5,
    needsTargetModal: false,
    shortLabel: 'Kas +$120–$240',
    description: 'Suntik kas +$240 dikurangi $20 per properti milikmu (minimal +$120).',
  },
  {
    id: 'rent_immunity',
    name: 'Kebal Sewa 1 Giliran',
    emoji: '🕊️',
    cooldown: 4,
    needsTargetModal: false,
    shortLabel: 'Bebas Sewa $0',
    description: 'Jika giliran ini mendarat di properti lawan, biaya sewamu otomatis $0!',
  },
  {
    id: 'turbo_boost',
    name: 'Overdrive 1.5× Sewa',
    emoji: '⚡',
    cooldown: 5,
    needsTargetModal: false,
    shortLabel: '1.5× Sewa 1 Putaran',
    description: 'Seluruh propertimu menagih sewa 1.5× (+50%) selama 1 putaran penuh.',
  },
  {
    id: 'pickpocket',
    name: 'Copet Kas Lawan',
    emoji: '🦊',
    cooldown: 4,
    needsTargetModal: true,
    shortLabel: 'Copet ±4 Petak 10% ($30–$180)',
    description:
      'Curi 10% uang tunai ($30–$180) dari 1 lawan dalam jarak maks 4 petak di depan atau belakangmu.',
  },
  {
    id: 'deploy_trap',
    name: 'Jaring Taktis',
    emoji: '🕸️',
    cooldown: 5,
    needsTargetModal: true,
    shortLabel: 'Pasang Jaring (±1 Petak)',
    description:
      'Pasang 1 Jaring di petak pilihan (maks 1 aktif). Lawan yang berhenti di petak ini atau ±1 petak di sebelahnya akan ketarik ke petak jaring!',
  },
  {
    id: 'freeze_rent',
    name: 'Sabotase Blokade',
    emoji: '❄️',
    cooldown: 4,
    needsTargetModal: true,
    shortLabel: 'Embargo 1 Negara',
    description: 'Pilih 1 grup warna lawan — sewanya dibekukan jadi $0 selama 1 putaran.',
  },
  {
    id: 'quick_upgrade',
    name: 'Renovasi Ekspres',
    emoji: '🔨',
    cooldown: 5,
    needsTargetModal: true,
    shortLabel: '+1 Bangunan Gratis (Set)',
    description: 'Bangun +1 Rumah/Hotel gratis pada komplek warna lengkapmu (sesuai aturan bangun merata).',
  },
  {
    id: 'body_swap',
    name: 'Tukar Posisi',
    emoji: '🔄',
    cooldown: 6,
    needsTargetModal: true,
    shortLabel: 'Tukar Posisi Lawan',
    description:
      'Tukar posisi bidakmu di papan secara instan dengan 1 lawan (yang tidak di Penjara) tanpa memicu efek petak.',
  },
  {
    id: 'rent_hijack',
    name: 'Bajak Sewa',
    emoji: '🏴‍☠️',
    cooldown: 5,
    needsTargetModal: true,
    shortLabel: 'Bajak 1 Properti (1 Putaran)',
    description:
      'Pilih 1 properti milik lawan selama 1 putaran: siapa pun yang mendarat di sana, uang sewanya masuk ke kantongmu!',
  },
  {
    id: 'scapegoat_bill',
    name: 'Lempar Tagihan',
    emoji: '💸',
    cooldown: 5,
    needsTargetModal: false,
    shortLabel: '50% Tagihan ke Terkaya',
    description:
      'Aktifkan sebelum jalan: jika giliran ini kamu terkena sewa properti atau pajak, 50% tagihan otomatis dibayar pemain terkaya!',
  },
  {
    id: 'curse_roll',
    name: 'Dadu Terkutuk',
    emoji: '🎲',
    cooldown: 5,
    needsTargetModal: true,
    shortLabel: 'Kutuk Dadu Lawan (2–5)',
    description:
      'Kutuk 1 lawan: lemparan dadu berikutnya dipaksa kecil (total 2–5) dan tidak bisa keluar kembar!',
  },
  {
    id: 'police_trap',
    name: 'Razia Polisi',
    emoji: '🚓',
    cooldown: 6,
    needsTargetModal: true,
    shortLabel: 'Pasang Razia Penjara',
    description:
      'Pasang 1 jebakan Razia Polisi tersembunyi di petak pilihan (maks 1 aktif). Lawan yang mendarat di sana langsung masuk Penjara!',
  },
  {
    id: 'skill_spoof',
    name: 'Spoofing Skill',
    emoji: '🎭',
    cooldown: 5,
    needsTargetModal: true,
    shortLabel: 'Kloning Skill Aktif Lawan',
    description:
      'Pilih 1 lawan dan kloning serta langsung jalankan Skill Aktif miliknya pada giliran ini!',
  },
  {
    id: 'packet_split',
    name: 'Packet Split',
    emoji: '🎯',
    cooldown: 4,
    needsTargetModal: false,
    shortLabel: 'Pilih Dadu 1 / Dadu 2 / Total',
    description:
      'Aktifkan sebelum melempar dadu: setelah 2 dadu keluar, kamu bebas memilih maju sejauh Dadu 1, Dadu 2, atau Total keduanya!',
  },
] as const

export function getInstantCashBonus(ownedPropertyCount: number): number {
  return Math.max(120, 240 - Math.max(0, ownedPropertyCount) * 20)
}

export function getPickpocketAmount(targetCash: number): number {
  if (targetCash <= 0) return 0
  return Math.min(targetCash, Math.max(30, Math.min(180, Math.round(targetCash * 0.1))))
}

export function getPassiveSkill(id: PassiveSkillId | null | undefined): PassiveSkillDef | null {
  if (!id) return null
  return PASSIVE_SKILLS.find((s) => s.id === id) ?? null
}

export function getActiveSkill(id: ActiveSkillId | null | undefined): ActiveSkillDef | null {
  if (!id) return null
  return ACTIVE_SKILLS.find((s) => s.id === id) ?? null
}
