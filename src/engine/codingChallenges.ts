export type CodingChallengeCategory = 'fix_bug' | 'fill_blank' | 'predict_output'

export interface CodingChallenge {
  id: string
  patternId: string
  category: CodingChallengeCategory
  language: 'js' | 'python'
  title: string
  prompt: string
  code: string
  options: [string, string, string, string]
  correctIndex: number
  explanation: string
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function shuffleWithCorrect(
  correct: string,
  distractors: string[],
): { options: [string, string, string, string]; correctIndex: number } {
  const unique = new Set<string>([correct])
  const pool: string[] = [correct]
  for (const d of distractors) {
    if (!unique.has(d) && pool.length < 4) {
      unique.add(d)
      pool.push(d)
    }
  }
  let salt = 1
  while (pool.length < 4) {
    const fallback = `${correct}_${salt++}`
    if (!unique.has(fallback)) {
      unique.add(fallback)
      pool.push(fallback)
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return {
    options: pool as [string, string, string, string],
    correctIndex: pool.indexOf(correct),
  }
}

type GeneratorFn = () => Omit<CodingChallenge, 'id' | 'patternId'>

const VAR_NAMES = ['kas', 'saldo', 'modal', 'uang', 'dana', 'poin'] as const
const ITEM_NAMES = ['sewa', 'pajak', 'biaya', 'tarif', 'denda'] as const
const ARR_NAMES = ['kota', 'aset', 'harga', 'nilai', 'tiket'] as const

const ARCHETYPES: { patternId: string; build: GeneratorFn }[] = [
  // --- TIPE A: FIX THE BUG (6 procedural patterns) ---
  {
    patternId: 'bug_assign_in_if',
    build: () => {
      const v = pick(VAR_NAMES)
      const c = pick(ITEM_NAMES)
      const correct = `if (${v} >= ${c})`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `if (${v} = ${c})`,
        `if (${v} < ${c})`,
        `if (${v} !== ${c})`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: '🐛 Fix the Bug: Cek Saldo',
        prompt: `Fungsi ini harus mengembalikan true jika ${v} cukup untuk bayar ${c}. Patch mana yang benar?`,
        code: `function bisaBayar(${v}, ${c}) {\n  if (${v} = ${c}) { // <-- BUG!\n    return true;\n  }\n  return false;\n}`,
        options,
        correctIndex,
        explanation: `Gunakan operator perbandingan >= agar ${v} cukup (lebih besar atau sama dengan ${c}), bukan assignment (=).`,
      }
    },
  },
  {
    patternId: 'bug_off_by_one_loop',
    build: () => {
      const arr = pick(ARR_NAMES)
      const correct = `for (let i = 0; i < ${arr}.length; i++)`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `for (let i = 0; i <= ${arr}.length; i++)`,
        `for (let i = 1; i <= ${arr}.length; i++)`,
        `for (let i = 0; i < ${arr}.length - 1; i++)`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: '🐛 Fix the Bug: Off-by-One Loop',
        prompt: `Loop ini menghasilkan NaN karena akses index di luar array ${arr}. Mana perbaikan yang tepat?`,
        code: `function totalNilai(${arr}) {\n  let sum = 0;\n  for (let i = 0; i <= ${arr}.length; i++) { // <-- BUG!\n    sum += ${arr}[i];\n  }\n  return sum;\n}`,
        options,
        correctIndex,
        explanation: `Index array dimulai dari 0 sampai length - 1, jadi batas loop harus i < ${arr}.length.`,
      }
    },
  },
  {
    patternId: 'bug_discount_formula',
    build: () => {
      const pct = pick([10, 15, 20, 25, 30])
      const v = pick(ITEM_NAMES)
      const correct = `return ${v} * (1 - ${pct} / 100);`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `return ${v} * (${pct} / 100);`,
        `return ${v} - ${pct};`,
        `return ${v} * (1 + ${pct} / 100);`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: `🐛 Fix the Bug: Diskon ${pct}%`,
        prompt: `Fungsi seharusnya menghitung harga setelah diskon ${pct}%, bukan potongan atau kenaikan. Patch yang benar?`,
        code: `function hargaDiskon(${v}) {\n  return ${v} * (${pct} / 100); // <-- BUG!\n}`,
        options,
        correctIndex,
        explanation: `Harga setelah diskon ${pct}% adalah ${v} * (1 - ${pct} / 100).`,
      }
    },
  },
  {
    patternId: 'bug_strict_zero_check',
    build: () => {
      const v = pick(VAR_NAMES)
      const correct = `if (${v} <= 0) return "Bangkrut";`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `if (${v} > 0) return "Bangkrut";`,
        `if (${v} == null) return "Bangkrut";`,
        `if (${v} >= 0) return "Bangkrut";`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: '🐛 Fix the Bug: Status Bangkrut',
        prompt: `Pemain dianggap Bangkrut jika ${v} habis (0 atau minus). Kondisi mana yang benar?`,
        code: `function cekStatus(${v}) {\n  if (${v} > 0) return "Bangkrut"; // <-- BUG!\n  return "Aman";\n}`,
        options,
        correctIndex,
        explanation: `Habis atau minus berarti ${v} <= 0.`,
      }
    },
  },
  {
    patternId: 'bug_max_cap',
    build: () => {
      const cap = pick([200, 250, 300, 500])
      const v = pick(ITEM_NAMES)
      const correct = `return Math.min(${cap}, ${v});`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `return Math.max(${cap}, ${v});`,
        `return ${v} % ${cap};`,
        `return Math.floor(${v} / ${cap});`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: `🐛 Fix the Bug: Batas Maks $${cap}`,
        prompt: `Tarif ${v} tidak boleh melebihi $${cap}. Kenapa kode ini malah selalu minimal $${cap}? Perbaiki!`,
        code: `function batasMaks(${v}) {\n  return Math.max(${cap}, ${v}); // <-- BUG!\n}`,
        options,
        correctIndex,
        explanation: `Untuk membatasi nilai maksimum di $${cap}, gunakan Math.min(${cap}, ${v}).`,
      }
    },
  },
  {
    patternId: 'bug_and_vs_or',
    build: () => {
      const minCash = pick([100, 150, 200, 300])
      const correct = `return !inJail && kas >= ${minCash};`
      const { options, correctIndex } = shuffleWithCorrect(correct, [
        `return !inJail || kas >= ${minCash};`,
        `return inJail && kas >= ${minCash};`,
        `return !inJail && kas < ${minCash};`,
      ])
      return {
        category: 'fix_bug',
        language: 'js',
        title: '🐛 Fix the Bug: Syarat Ganda',
        prompt: `Pemain boleh beli hanya jika TIDAK di penjara DAN kas minimal $${minCash}. Patch yang benar?`,
        code: `function bolehBeli(inJail, kas) {\n  return !inJail || kas >= ${minCash}; // <-- BUG!\n}`,
        options,
        correctIndex,
        explanation: `Kedua syarat wajib terpenuhi bersamaan, jadi harus pakai operator && (AND).`,
      }
    },
  },

  // --- TIPE B: FILL IN THE BLANK (6 procedural patterns) ---
  {
    patternId: 'blank_array_filter',
    build: () => {
      const arr = pick(ARR_NAMES)
      const limit = pick([150, 200, 250, 300, 400])
      const { options, correctIndex } = shuffleWithCorrect('.filter', [
        '.find',
        '.map',
        '.reduce',
      ])
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Filter Properti',
        prompt: `Lengkapi method array agar menghasilkan SEMUA item ${arr} yang harganya >= ${limit}:`,
        code: `const mahal = ${arr}.____(x => x.price >= ${limit});`,
        options,
        correctIndex,
        explanation: `.filter() mengembalikan array berisi semua elemen yang memenuhi kondisi.`,
      }
    },
  },
  {
    patternId: 'blank_array_map',
    build: () => {
      const mult = pick([2, 3, 4])
      const arr = pick(ARR_NAMES)
      const { options, correctIndex } = shuffleWithCorrect('.map', [
        '.filter',
        '.some',
        '.includes',
      ])
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Lipat Gandakan Sewa',
        prompt: `Lengkapi method array untuk mengubah setiap angka di ${arr} menjadi ${mult}× lipat:`,
        code: `const baru = ${arr}.____(x => x * ${mult});`,
        options,
        correctIndex,
        explanation: `.map() membuat array baru dengan mentransformasi setiap elemennya.`,
      }
    },
  },
  {
    patternId: 'blank_array_reduce',
    build: () => {
      const arr = pick(ARR_NAMES)
      const { options, correctIndex } = shuffleWithCorrect('.reduce', [
        '.filter',
        '.slice',
        '.forEach',
      ])
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Total Aset',
        prompt: `Lengkapi method array untuk menjumlahkan seluruh angka dalam array ${arr}:`,
        code: `const total = ${arr}.____((acc, n) => acc + n, 0);`,
        options,
        correctIndex,
        explanation: `.reduce() mengakumulasi seluruh elemen array menjadi satu nilai total.`,
      }
    },
  },
  {
    patternId: 'blank_array_some',
    build: () => {
      const arr = pick(ARR_NAMES)
      const { options, correctIndex } = shuffleWithCorrect('.some', [
        '.every',
        '.map',
        '.join',
      ])
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Cek Minimal Satu',
        prompt: `Lengkapi agar bernilai true jika MINIMAL ADA SATU pemain yang sudah bangkrut:`,
        code: `const adaBangkrut = ${arr}.____(p => p.bankrupt);`,
        options,
        correctIndex,
        explanation: `.some() mengembalikan true jika minimal 1 elemen memenuhi kondisi.`,
      }
    },
  },
  {
    patternId: 'blank_modulo_wrap',
    build: () => {
      const boardSize = pick([40, 56])
      const { options, correctIndex } = shuffleWithCorrect(`(pos + steps) % ${boardSize}`, [
        `(pos + steps) / ${boardSize}`,
        `(pos * steps) % ${boardSize}`,
        `pos + (steps % ${boardSize})`,
      ])
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Posisi Papan Melingkar',
        prompt: `Lengkapi rumus agar posisi bidak kembali ke 0 setelah melewati petak ke-${boardSize - 1}:`,
        code: `const nextPos = ____;`,
        options,
        correctIndex,
        explanation: `Operator modulo (%) pada (pos + steps) % ${boardSize} menjaga posisi tetap di 0..${boardSize - 1}.`,
      }
    },
  },
  {
    patternId: 'blank_ternary_tax',
    build: () => {
      const high = pick([150, 200, 250])
      const low = pick([50, 75, 100])
      const thresh = pick([1000, 1200, 1500])
      const { options, correctIndex } = shuffleWithCorrect(
        `kas >= ${thresh} ? ${high} : ${low}`,
        [
          `kas >= ${thresh} ? ${low} : ${high}`,
          `kas < ${thresh} ? ${high} : ${low}`,
          `kas == ${thresh} ? ${high} : ${low}`,
        ],
      )
      return {
        category: 'fill_blank',
        language: 'js',
        title: '🧩 Lengkapi Kode: Pajak Progresif',
        prompt: `Jika kas >= $${thresh}, pajak $${high}; selain itu $${low}. Pilih ternary yang tepat:`,
        code: `const pajak = ____;`,
        options,
        correctIndex,
        explanation: `Ternary: kondisi ? nilaiJikaTrue : nilaiJikaFalse.`,
      }
    },
  },

  // --- TIPE C: PREDICT OUTPUT (6 procedural patterns with random math!) ---
  {
    patternId: 'output_for_loop_sum',
    build: () => {
      const start = randInt(2, 9) * 10
      const limit = randInt(3, 5)
      const stepMult = pick([5, 10, 15, 20])
      let total = start
      for (let i = 1; i <= limit; i += 1) total += i * stepMult
      const v = pick(VAR_NAMES)
      const { options, correctIndex } = shuffleWithCorrect(String(total), [
        String(total + stepMult),
        String(total - stepMult),
        String(start + limit * stepMult),
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: Loop Bonus',
        prompt: 'Berapa angka yang dicetak oleh console.log?',
        code: `let ${v} = ${start};\nfor (let i = 1; i <= ${limit}; i++) {\n  ${v} += i * ${stepMult};\n}\nconsole.log(${v});`,
        options,
        correctIndex,
        explanation: `Mulai dari ${start}, ditambah ${Array.from({ length: limit }, (_, k) => (k + 1) * stepMult).join(' + ')} = ${total}.`,
      }
    },
  },
  {
    patternId: 'output_if_else_branch',
    build: () => {
      const a = randInt(4, 12) * 20
      const b = randInt(3, 10) * 20
      const bonus = pick([30, 50, 70, 90])
      const ans = a >= b ? a - b + bonus : a + bonus
      const { options, correctIndex } = shuffleWithCorrect(String(ans), [
        String(a + b),
        String(Math.abs(a - b)),
        String(a >= b ? a + bonus : a - b + bonus),
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: Percabangan Kas',
        prompt: 'Apa hasil output dari potongan kode berikut?',
        code: `let kas = ${a}, sewa = ${b};\nif (kas >= sewa) {\n  kas = kas - sewa + ${bonus};\n} else {\n  kas = kas + ${bonus};\n}\nconsole.log(kas);`,
        options,
        correctIndex,
        explanation: `Karena ${a} ${a >= b ? '>=' : '<'} ${b}, maka hasil akhirnya adalah ${ans}.`,
      }
    },
  },
  {
    patternId: 'output_array_filter_len',
    build: () => {
      const nums = [randInt(1, 5) * 50, randInt(2, 7) * 50, randInt(1, 6) * 50, randInt(3, 8) * 50]
      const thresh = pick([150, 200, 250])
      const count = nums.filter((n) => n >= thresh).length
      const { options, correctIndex } = shuffleWithCorrect(String(count), [
        String((count + 1) % 5),
        String(Math.max(0, count - 1)),
        String(nums.length),
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: Filter Array',
        prompt: 'Berapa nilai yang tercetak di terminal?',
        code: `const sewa = [${nums.join(', ')}];\nconst hasil = sewa.filter(x => x >= ${thresh});\nconsole.log(hasil.length);`,
        options,
        correctIndex,
        explanation: `Elemen >= ${thresh} berjumlah ${count}.`,
      }
    },
  },
  {
    patternId: 'output_modulo_turn',
    build: () => {
      const pos = randInt(30, 39)
      const steps = randInt(4, 12)
      const size = 40
      const ans = (pos + steps) % size
      const { options, correctIndex } = shuffleWithCorrect(String(ans), [
        String(pos + steps),
        String((ans + 1) % size),
        String(Math.max(0, ans - 1)),
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: Modulo Papan',
        prompt: 'Di petak nomor berapa bidak berhenti?',
        code: `let pos = ${pos};\npos = (pos + ${steps}) % ${size};\nconsole.log(pos);`,
        options,
        correctIndex,
        explanation: `(${pos} + ${steps}) % ${size} = ${pos + steps} % ${size} = ${ans}.`,
      }
    },
  },
  {
    patternId: 'output_while_halving',
    build: () => {
      const start = pick([16, 24, 32, 48, 64])
      const stop = pick([4, 6, 8])
      let x = start
      let steps = 0
      while (x > stop) {
        x = Math.floor(x / 2)
        steps += 1
      }
      const { options, correctIndex } = shuffleWithCorrect(String(steps), [
        String(steps + 1),
        String(Math.max(0, steps - 1)),
        String(x),
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: While Loop',
        prompt: 'Berapa kali loop berjalan (nilai steps)?',
        code: `let x = ${start}, steps = 0;\nwhile (x > ${stop}) {\n  x = Math.floor(x / 2);\n  steps++;\n}\nconsole.log(steps);`,
        options,
        correctIndex,
        explanation: `Loop berjalan ${steps} kali sampai x <= ${stop}.`,
      }
    },
  },
  {
    patternId: 'output_string_slice',
    build: () => {
      const words = ['MONOPOLY', 'POLYVILLE', 'SEMARANG', 'PURWOKERTO', 'YOGYAKARTA']
      const w = pick(words)
      const start = randInt(1, 3)
      const end = start + randInt(3, 4)
      const ans = w.slice(start, end)
      const { options, correctIndex } = shuffleWithCorrect(`"${ans}"`, [
        `"${w.slice(start, end + 1)}"`,
        `"${w.slice(start - 1, end)}"`,
        `"${w.slice(start + 1, end + 1)}"`,
      ])
      return {
        category: 'predict_output',
        language: 'js',
        title: '🖥️ Tebak Output: String Slice',
        prompt: 'Potongan teks apa yang dicetak oleh console.log?',
        code: `const kota = "${w}";\nconsole.log(kota.slice(${start}, ${end}));`,
        options,
        correctIndex,
        explanation: `slice(${start}, ${end}) mengambil karakter dari index ${start} hingga ${end - 1}, yaitu "${ans}".`,
      }
    },
  },
]

export function generateDynamicCodingChallenge(
  usedPatternIds: readonly string[] = [],
): CodingChallenge {
  const usedSet = new Set(usedPatternIds)
  let available = ARCHETYPES.filter((a) => !usedSet.has(a.patternId))
  if (available.length === 0) {
    // All unique patterns exhausted in this match -> reset pool, still freshly randomized values!
    available = ARCHETYPES
  }
  const chosen = pick(available)
  const built = chosen.build()
  return {
    id: `code-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    patternId: chosen.patternId,
    ...built,
  }
}
