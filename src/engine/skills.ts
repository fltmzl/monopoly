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
