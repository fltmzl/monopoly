import { describe, expect, it } from 'vitest'
import { filterBoardTiles, getBoardTiles } from './index'

describe('tileSearch', () => {
  it('searches across standard_40, mega_56, and jateng_56 maps', () => {
    const std = getBoardTiles('standard_40')
    const mega = getBoardTiles('mega_56')
    const jateng = getBoardTiles('jateng_56')

    expect(filterBoardTiles(std, '').length).toBe(40)
    expect(filterBoardTiles(mega, '').length).toBe(56)
    expect(filterBoardTiles(jateng, '').length).toBe(56)

    // Matches tile by type keyword in Indonesian
    const taxMatches = filterBoardTiles(std, 'pajak')
    expect(taxMatches.length).toBeGreaterThan(0)
    expect(taxMatches.every((t) => t.type === 'tax')).toBe(true)

    // Matches Jateng map city/landmark
    const soloMatches = filterBoardTiles(jateng, 'solo')
    expect(soloMatches.length).toBeGreaterThan(0)

    // Matches exact tile id with # prefix
    const idMatches = filterBoardTiles(mega, '#14')
    expect(idMatches.some((t) => t.id === 14)).toBe(true)

    // Matches color group keyword
    const redMatches = filterBoardTiles(std, 'merah')
    expect(redMatches.some((t) => t.group === 'red')).toBe(true)
  })
})
