import { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Dices,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
  User,
} from 'lucide-react'
import {
  DEFAULT_GAME_CONFIG,
  RENT_PHASE_PACE_LABELS,
  getPresetEconomyDefaults,
  type BoardPreset,
  type GameConfig,
  type RentPhasePace,
} from '../../engine'
import { GamePillButton } from './GamePillButton'

interface NumberRuleRowProps {
  label: string
  value: number
  presets: number[]
  min: number
  max: number
  step?: number
  disabled?: boolean
  onChange: (next: number) => void
}

function NumberRuleRow({
  label,
  value,
  presets,
  min,
  max,
  step = 50,
  disabled,
  onChange,
}: NumberRuleRowProps) {
  return (
    <div className="space-y-1.5 rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-slate-200">{label}</span>
        <div className="flex items-center rounded-lg border border-white/20 bg-slate-900 px-2 py-0.5 focus-within:border-amber-300">
          <span className="mr-1 font-display text-xs font-extrabold text-amber-300">$</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            value={value}
            onChange={(e) => {
              const parsed = Number(e.target.value)
              if (Number.isFinite(parsed)) {
                onChange(Math.max(min, Math.min(max, Math.round(parsed))))
              }
            }}
            className="w-16 bg-transparent text-right font-display text-xs font-extrabold text-white outline-none disabled:opacity-60"
          />
        </div>
      </div>

      {!disabled && (
        <div className="flex flex-wrap gap-1">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition ${
                value === p
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              ${p.toLocaleString()}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface ToggleRuleRowProps {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}

function ToggleRuleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: ToggleRuleRowProps) {
  return (
    <label
      className={`flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-2.5 py-2 ${
        disabled ? 'opacity-75' : 'cursor-pointer hover:border-white/20'
      }`}
    >
      <div>
        <div className="text-[11px] font-extrabold text-white">{label}</div>
        <div className="text-[10px] font-semibold text-slate-400">{description}</div>
      </div>
      <input
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-amber-400"
      />
    </label>
  )
}

export function MatchConfigPanel({
  config,
  readOnly = false,
  onChange,
}: {
  config: GameConfig
  readOnly?: boolean
  onChange: (patch: Partial<GameConfig>) => void
}) {
  const [expanded, setExpanded] = useState(false)

  const summary = `Modal $${config.startingCash.toLocaleString()} • MULAI $${config.goSalary} • Denda $${config.jailBailCost}`
  const isTeamMode = Boolean(config.teamMode)
  const boardPreset: BoardPreset = config.boardPreset ?? 'standard_40'
  const isMegaBoard = boardPreset === 'mega_56'
  const isSkillsOn = Boolean(config.skillsEnabled)
  const isRandomSkills = isSkillsOn && config.skillDraftMode === 'random'
  const rentPhasePace: RentPhasePace = config.rentPhasePace ?? 'medium'
  const paceMeta = RENT_PHASE_PACE_LABELS[rentPhasePace]

  return (
    <div className="space-y-2.5 rounded-2xl border border-amber-400/30 bg-slate-950/55 p-3">
      {/* Always-visible 1-click Board Preset Selector (40 vs 56 Petak) */}
      <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-display text-[11px] font-extrabold tracking-wide text-emerald-200 uppercase">
            Ukuran Papan
          </span>
          {readOnly && (
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
              Diatur Host
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={() =>
              onChange({
                boardPreset: 'standard_40',
                ...getPresetEconomyDefaults('standard_40'),
              })
            }
            className={`flex flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              !isMegaBoard
                ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <span>Standar (40 Petak)</span>
            <span className="text-[9px] font-semibold text-slate-300/80">10x10 • $1.500 / Start $200</span>
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() =>
              onChange({
                boardPreset: 'mega_56',
                ...getPresetEconomyDefaults('mega_56'),
              })
            }
            className={`flex flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              isMegaBoard
                ? 'border-emerald-300 bg-emerald-500/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <span>Mega Board (56 Petak)</span>
            <span className="text-[9px] font-semibold text-emerald-200/85">
              56 Petak • $2.000 / Start $400
            </span>
          </button>
        </div>
      </div>

      {/* Always-visible 1-click Match Mode (Solo vs Team) */}
      <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-display text-[11px] font-extrabold tracking-wide text-sky-200 uppercase">
            Format Pertandingan
          </span>
          {readOnly && (
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
              Diatur Host
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ teamMode: false })}
            className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              !isTeamMode
                ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <User className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>Solo (FFA)</span>
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ teamMode: true })}
            className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              isTeamMode
                ? 'border-emerald-300 bg-emerald-500/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <Swords className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span>Mode Team (2–4 Tim)</span>
          </button>
        </div>
      </div>

      {/* Always-visible 1-click Skill Mode Selector */}
      <div className="rounded-xl border border-white/10 bg-slate-900/70 p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-display text-[11px] font-extrabold tracking-wide text-amber-200 uppercase">
            Mode Skill Pemain
          </span>
          {readOnly && (
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
              Diatur Host
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ skillsEnabled: true, skillDraftMode: 'pick' })}
            className={`flex items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              isSkillsOn && !isRandomSkills
                ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">Pilih Sendiri</span>
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ skillsEnabled: true, skillDraftMode: 'random' })}
            className={`flex items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              isRandomSkills
                ? 'border-emerald-300 bg-emerald-500/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span className="truncate">Random Sistem</span>
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ skillsEnabled: false })}
            className={`flex items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-[11px] font-extrabold transition ${
              !isSkillsOn
                ? 'border-sky-300 bg-sky-500/20 text-white shadow'
                : 'border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
            } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <Dices className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <span className="truncate">Tanpa Skill</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-display text-xs font-extrabold text-amber-300">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Aturan & Config Match</span>
            {readOnly && (
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                Diatur Host
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[10px] font-bold text-slate-300/85">
            {summary}
            {isMegaBoard ? ' • Mega Board 56' : ' • Standar 40'}
            {config.doubleGoBonus ? ' • 2x MULAI' : ''}
            {config.freeParkingJackpot ? ' • Jackpot Parkir' : ''}
            {config.rollForOrder ? ' • Undi Urutan' : ''}
            {config.firstRoundSafe ? ' • Aman Putaran 1' : ''}
            {config.countryBuyFirst ? ' • Buy First Negara' : ''}
            {config.investorCardsEnabled !== false ? ' • Investor Kompleks' : ''}
            {` • Fase ${paceMeta.name}`}
            {isTeamMode ? ' • Mode Team' : ' • Solo FFA'}
            {isSkillsOn ? (isRandomSkills ? ' • Skill Acak' : ' • Pilih Skill') : ' • Tanpa Skill'}
            {!config.auctionEnabled ? ' • Tanpa Lelang' : ''}
          </div>
        </div>
        <span className="rounded-lg bg-white/10 p-1 text-slate-200">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5">
          {!readOnly && (
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
              <div className="mb-1.5 text-[11px] font-extrabold text-slate-200">
                Template Ekonomi Cepat
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  {
                    id: 'classic',
                    label: 'Standar Klasik',
                    sub: '$1.500 / $200',
                    patch: {
                      boardPreset: 'standard_40' as const,
                      startingCash: 1500,
                      goSalary: 200,
                    },
                  },
                  {
                    id: 'mega',
                    label: 'Mega Seimbang',
                    sub: '$2.000 / $400',
                    patch: {
                      boardPreset: 'mega_56' as const,
                      startingCash: 2000,
                      goSalary: 400,
                    },
                  },
                  {
                    id: 'turbo',
                    label: 'Turbo Sultan',
                    sub: '$5.000 / $500',
                    patch: {
                      startingCash: 5000,
                      goSalary: 500,
                    },
                  },
                ].map((tpl) => {
                  const active =
                    config.startingCash === tpl.patch.startingCash &&
                    config.goSalary === tpl.patch.goSalary &&
                    (!tpl.patch.boardPreset || boardPreset === tpl.patch.boardPreset)
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onChange(tpl.patch)}
                      className={`cursor-pointer rounded-xl border px-2 py-1.5 text-center transition ${
                        active
                          ? 'border-amber-300 bg-amber-400/20 text-white'
                          : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[10px] font-extrabold">{tpl.label}</div>
                      <div className="text-[9px] font-bold text-amber-300/90">{tpl.sub}</div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <NumberRuleRow
            label="Uang Awal Pemain"
            value={config.startingCash}
            presets={[1000, 1500, 2000, 2500, 5000]}
            min={200}
            max={50000}
            step={100}
            disabled={readOnly}
            onChange={(startingCash) => onChange({ startingCash })}
          />

          <NumberRuleRow
            label="Gaji Lewat MULAI"
            value={config.goSalary}
            presets={[100, 200, 300, 400, 500]}
            min={0}
            max={10000}
            step={50}
            disabled={readOnly}
            onChange={(goSalary) => onChange({ goSalary })}
          />

          <NumberRuleRow
            label="Denda Keluar Penjara"
            value={config.jailBailCost}
            presets={[0, 50, 100, 150]}
            min={0}
            max={5000}
            step={25}
            disabled={readOnly}
            onChange={(jailBailCost) => onChange({ jailBailCost })}
          />

          <ToggleRuleRow
            label="Lelang Properti Otomatis"
            description="Jika pemain menolak atau kurang uang, petak dilelang ke pemain lain"
            checked={config.auctionEnabled}
            disabled={readOnly}
            onChange={(auctionEnabled) => onChange({ auctionEnabled })}
          />

          <ToggleRuleRow
            label="Bonus 2x Tepat di MULAI"
            description="Mendarat persis di petak MULAI mendapat 2x gaji"
            checked={config.doubleGoBonus}
            disabled={readOnly}
            onChange={(doubleGoBonus) => onChange({ doubleGoBonus })}
          />

          <ToggleRuleRow
            label="Jackpot Transit Bebas"
            description="Uang pajak & denda terkumpul di Transit Bebas untuk dipanen"
            checked={config.freeParkingJackpot}
            disabled={readOnly}
            onChange={(freeParkingJackpot) => onChange({ freeParkingJackpot })}
          />

          <ToggleRuleRow
            label="Adu Dadu Penentu Urutan"
            description="Sebelum mulai berjalan, semua pemain lempar dadu; angka tertinggi jalan duluan"
            checked={config.rollForOrder}
            disabled={readOnly}
            onChange={(rollForOrder) => onChange({ rollForOrder })}
          />

          <ToggleRuleRow
            label="Putaran 1 Aman (Bebas Aksi & Efek)"
            description="Sebelum melewati MULAI pertama kali, tidak bisa beli/ambil apa pun dan kebal pajak, sewa, serta penjara"
            checked={config.firstRoundSafe}
            disabled={readOnly}
            onChange={(firstRoundSafe) => onChange({ firstRoundSafe })}
          />

          <ToggleRuleRow
            label="Buy First Negara"
            description="Petak Negara harus terbeli terlebih dahulu sebelum kompleks wisata di grup warna yang sama bisa dibeli"
            checked={config.countryBuyFirst}
            disabled={readOnly}
            onChange={(countryBuyFirst) => onChange({ countryBuyFirst })}
          />

          <ToggleRuleRow
            label="Kartu Investor Kompleks (1%–40%)"
            description="Maks 2 komplek per pemain; mampir di komplek lengkap lawan untuk bagi hasil, gratis sewa, & +15% Korporat"
            checked={config.investorCardsEnabled !== false}
            disabled={readOnly}
            onChange={(investorCardsEnabled) => onChange({ investorCardsEnabled })}
          />

          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-white">Kecepatan Fase Sewa</span>
              <span className="text-[10px] font-bold text-amber-300">{paceMeta.schedule}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['fast', 'medium', 'eternal'] as RentPhasePace[]).map((paceKey) => {
                const meta = RENT_PHASE_PACE_LABELS[paceKey]
                const active = rentPhasePace === paceKey
                return (
                  <button
                    key={paceKey}
                    type="button"
                    disabled={readOnly}
                    title={meta.description}
                    onClick={() => onChange({ rentPhasePace: paceKey })}
                    className={`rounded-xl border-2 px-2 py-1.5 text-center transition ${
                      active
                        ? 'border-amber-300 bg-amber-400/20 text-white shadow'
                        : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    } ${readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
                  >
                    <div className="text-[11px] font-extrabold">
                      {meta.emoji} {meta.name}
                    </div>
                    <div className="mt-0.5 text-[9px] font-bold opacity-80">
                      {meta.schedule.replace('Putaran ', '')}
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="mt-1.5 text-[10px] font-semibold text-slate-400">
              {paceMeta.description} (1 putaran = semua pemain aktif melewati MULAI.)
            </div>
          </div>

          <ToggleRuleRow
            label="Skill Pemain (8 Pasif + 8 Aktif)"
            description="Setiap pemain mendapat 1 Skill Pasif & 1 Skill Aktif"
            checked={Boolean(config.skillsEnabled)}
            disabled={readOnly}
            onChange={(skillsEnabled) => onChange({ skillsEnabled })}
          />

          {isSkillsOn && (
            <ToggleRuleRow
              label="Acak Skill Otomatis (Random Sistem)"
              description="Jika aktif, sistem langsung mengacak skill tiap pemain tanpa fase pilih sendiri"
              checked={isRandomSkills}
              disabled={readOnly}
              onChange={(checked) => onChange({ skillDraftMode: checked ? 'random' : 'pick' })}
            />
          )}

          {!readOnly && (
            <div className="flex justify-end pt-1">
              <GamePillButton
                tone="slate"
                onClick={() =>
                  onChange({
                    ...DEFAULT_GAME_CONFIG,
                    boardPreset,
                    ...getPresetEconomyDefaults(boardPreset),
                  })
                }
                className="rounded-xl px-2.5 py-1 text-[10px]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </GamePillButton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
