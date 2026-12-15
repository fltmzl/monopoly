import { Search, X } from 'lucide-react'

export function ModalSearchInput({
  value,
  onChange,
  placeholder = 'Cari nama properti, komplek, atau pemilik...',
  className = '',
}: {
  value: string
  onChange: (val: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1.5 text-xs focus-within:border-amber-300/70 ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent font-bold text-white placeholder:font-semibold placeholder:text-slate-500 focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          title="Hapus pencarian"
          className="cursor-pointer rounded-md p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
