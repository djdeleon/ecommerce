import { createContainerProfile } from '#factory/containers.factory.js'
import { FastifyInstance } from 'fastify'

const coreContainerProfiles = [
  {
    brand: 'Partners Brand',
    type: 'Gaylord Box',
    variant: 'Single-Wall Corrugated (GL484048)',
    maxWeightGrams: 150000, // 150 kg realistic limit
    maxVolumeCbm: 1.51, // ~1.51 CBM internal volume
    lengthCm: 121.9, // 48 inches
    widthCm: 101.6, // 40 inches
    heightCm: 121.9 // 48 inches
  },
  {
    brand: 'Quantum Storage Systems',
    type: 'Plastic Tote',
    variant: 'Attached Lid Tote (QDC2820-15)',
    maxWeightGrams: 68000, // 68kg capacity
    maxVolumeCbm: 0.113, // 29.9 gallons (~113 Liters)
    lengthCm: 65.4,
    widthCm: 50.1,
    heightCm: 39.7
  },
  {
    brand: 'Generic',
    type: 'Woven Sack',
    variant: 'PP Woven Cargo Bag (50x75cm)',
    maxWeightGrams: 30000, // 30 kg capacity
    maxVolumeCbm: 0.08, // ~80 Liters
    lengthCm: 50.0,
    widthCm: 35.0, // Flat width mapped to approximate 3D volume
    heightCm: 75.0
  }
]

export async function seedContainerProfiles(
  fastify: FastifyInstance,
  totalCount: number = 10
) {
  try {
    console.log(
      `Starting Container Profiles seeding (Target Total: ${totalCount})...`
    )

    for (const profile of coreContainerProfiles) {
      await createContainerProfile(fastify, profile)
    }

    const seededCount = coreContainerProfiles.length
    const remainingToSeed = totalCount - seededCount

    if (remainingToSeed > 0) {
      console.log(
        `Generating ${remainingToSeed} additional random container profiles...`
      )

      const randomBrands = [
        'Quantum Storage Systems',
        'Generic',
        'Partners Brand',
        'Rehrig Pacific',
        'Smurfit Kappa'
      ]
      const randomTypes = [
        'Gaylord Box',
        'Plastic Tote',
        'Wire Mesh Bin',
        'Security Bag',
        'Woven Sack'
      ]

      for (let i = 1; i <= remainingToSeed; i++) {
        const brand =
          randomBrands[Math.floor(Math.random() * randomBrands.length)]
        const containerType =
          randomTypes[Math.floor(Math.random() * randomTypes.length)]

        await createContainerProfile(fastify, {
          brand: brand,
          type: containerType,
          variant: i % 2 === 0 ? 'Standard Duty' : 'Heavy Duty Reinforced',
          maxWeightGrams: Math.floor(Math.random() * 200000) + 10000,
          maxVolumeCbm: parseFloat((Math.random() * 1.2 + 0.05).toFixed(3)),
          lengthCm: 50 + i * 10,
          widthCm: 40 + i * 5,
          heightCm: 30 + i * 8
        })
      }
    }

    console.log(
      `Container Profiles seeding complete! (Total: ${Math.max(seededCount, totalCount)})`
    )
  } catch (error) {
    console.error('Seeding Container Profiles process failed:', error)
  }
}
