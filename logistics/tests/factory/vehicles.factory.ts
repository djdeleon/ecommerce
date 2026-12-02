import { PhysicalVehicleStatus, VehicleType } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { createFacility } from './facility.factory.js'
import { storeVehicleProfile } from '#modules/vehicles/services/vehicle-profile.service.js'
import { storePhysicalVehicle } from '#modules/vehicles/services/physical-vehicle.service.js'
import { StorePhysicalVehicleBody } from '#modules/vehicles/schemas/physical-vehicle.schema.js'
import { StoreVehicleProfileBody } from '#modules/vehicles/schemas/vehicle-profile.schema.js'

export async function createVehicleProfile(
  fastify: FastifyInstance,
  overrides: Partial<StoreVehicleProfileBody> = {}
) {
  const payload: StoreVehicleProfileBody = {
    brand: 'Mitsubishi',
    modelName: 'L300',
    variant: 'Aluminum Van',
    maxWeightCapacityG: 1000000,
    maxUsableVolumeCbm: 3.3,
    allocationVolumeTarget: 0.75,
    lengthMm: 4200,
    widthMm: 1700,
    heightMm: 1900,
    type: VehicleType.Van,
    ...overrides
  }

  return await storeVehicleProfile(fastify, payload)
}

export async function createPhysicalVehicle(
  fastify: FastifyInstance,
  overrides: Partial<StorePhysicalVehicleBody> = {}
) {
  const vehicleProfileId =
    overrides.vehicleProfileId ?? (await createVehicleProfile(fastify)).id

  const assignedFacilityId =
    overrides.assignedFacilityId ?? (await createFacility(fastify)).id

  const plateNumber =
    overrides.plateNumber ?? `ABC-${Math.floor(1000 + Math.random() * 9000)}`

  const status = overrides.status ?? PhysicalVehicleStatus.Available

  const physicalVehicle = await storePhysicalVehicle(fastify, {
    vehicleProfileId,
    assignedFacilityId,
    plateNumber,
    status
  })

  await fastify.prisma.physicalVehicleLog.create({
    data: {
      physicalVehicleId: physicalVehicle.id,
      status
    }
  })

  return physicalVehicle
}
