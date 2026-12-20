import { describe, expect, it } from 'vitest'
import {
  getModernTowerStaticParts,
  getMonasMergedParts,
  getNSeoulMergedParts,
  getPagodaStaticParts,
  getPetronasMergedParts,
  getResortStaticParts,
  getSharedFlagPoleGeos,
  getSharedOwnerFlagClothGeo,
  getWatArunMergedParts,
} from './landmarkGeometry'

function expectValidMergedGeo(
  geo: { getAttribute: (name: string) => { count: number } | undefined },
  minCount = 6,
) {
  const pos = geo.getAttribute('position')
  expect(pos).toBeDefined()
  expect(pos!.count).toBeGreaterThanOrEqual(minCount)
}

describe('landmarkGeometry merged buffers', () => {
  it('merges Wat Arun, Petronas, Monas, and N Seoul without attribute mismatches', () => {
    const watArun = getWatArunMergedParts()
    expectValidMergedGeo(watArun.mosaicShadowGeo, 500)
    expectValidMergedGeo(watArun.stoneMatteGeo, 500)
    expectValidMergedGeo(watArun.goldMetalGeo, 500)
    expectValidMergedGeo(watArun.goldGlowGeo, 200)
    expectValidMergedGeo(watArun.ownerPlinthGeo, 100)
    expectValidMergedGeo(watArun.ownerDoorGeo, 36)

    const petronas = getPetronasMergedParts()
    expectValidMergedGeo(petronas.facadeShadowGeo, 400)
    expectValidMergedGeo(petronas.metalShadowGeo, 500)
    expectValidMergedGeo(petronas.stoneMatteGeo, 100)
    expectValidMergedGeo(petronas.glassGlowGeo, 100)
    expectValidMergedGeo(petronas.ownerPlinthGeo, 100)
    expectValidMergedGeo(petronas.ownerGlowGeo, 100)

    const monas = getMonasMergedParts()
    expectValidMergedGeo(monas.marbleShadowGeo, 300)
    expectValidMergedGeo(monas.stoneMatteGeo, 300)
    expectValidMergedGeo(monas.waterGeo, 12)
    expectValidMergedGeo(monas.brazierGeo, 100)
    expectValidMergedGeo(monas.flameTonguesGeo, 200)
    expectValidMergedGeo(monas.ownerPlinthGeo, 100)
    expectValidMergedGeo(monas.ownerGlowGeo, 72)

    const nSeoul = getNSeoulMergedParts()
    expectValidMergedGeo(nSeoul.towerShadowGeo, 500)
    expectValidMergedGeo(nSeoul.parkDecorGeo, 500)
    expectValidMergedGeo(nSeoul.glassPodGeo, 100)
    expectValidMergedGeo(nSeoul.antennaGeo, 200)
    expectValidMergedGeo(nSeoul.ownerPlinthGeo, 100)
    expectValidMergedGeo(nSeoul.ownerGlowGeo, 300)
  })

  it('merges regional hotels and creates shared waving flag geometries', () => {
    const pagoda = getPagodaStaticParts()
    expectValidMergedGeo(pagoda.staticBodyGeo, 200)
    expectValidMergedGeo(pagoda.goldTrimGeo, 100)
    expectValidMergedGeo(pagoda.goldSpireGeo, 100)
    expectValidMergedGeo(pagoda.ownerRoofsGeo, 60)

    const resort = getResortStaticParts()
    expectValidMergedGeo(resort.staticBodyGeo, 200)
    expectValidMergedGeo(resort.goldTrimGeo, 72)
    expectValidMergedGeo(resort.poolGeo, 6)
    expectValidMergedGeo(resort.crownGeo, 24)
    expectValidMergedGeo(resort.ownerPartsGeo, 100)

    const modern = getModernTowerStaticParts()
    expectValidMergedGeo(modern.podiumGeo, 36)
    expectValidMergedGeo(modern.goldTrimGeo, 100)
    expectValidMergedGeo(modern.poolGeo, 6)
    expectValidMergedGeo(modern.spiresGeo, 100)
    expectValidMergedGeo(modern.ownerPartsGeo, 100)

    const cloth = getSharedOwnerFlagClothGeo()
    expectValidMergedGeo(cloth, 30)

    const poleGeos = getSharedFlagPoleGeos()
    expectValidMergedGeo(poleGeos.poleGeo, 24)
    expectValidMergedGeo(poleGeos.orbGeo, 24)
    expectValidMergedGeo(poleGeos.spearNeckGeo, 24)
    expectValidMergedGeo(poleGeos.spearTipGeo, 24)
  })
})
