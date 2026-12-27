import { FastifyInstance } from 'fastify'
import {
  ParcelStatus,
  DeliveryStatus,
  FleetTransportType,
  Prisma,
  UserRole
} from '@prisma/client'
import { createParcel } from './parcel.factory.js'
import { generateDeliveryCode } from '#modules/deliveries/service.js'
import { generateDeliveryEventDescription } from '#modules/deliveries/state-machine.js'

export interface CreateDeliveryOverrides {
  parcelAmount?: number
  parcelIds?: number[]
  parcelOverrides?: Record<string, unknown>
  fleetTransportOverrides?: Partial<Prisma.FleetTransportUncheckedCreateInput>
  deliveryOverrides?: Partial<Prisma.DeliveryUncheckedCreateInput>
}

export async function createDelivery(
  fastify: FastifyInstance,
  overrides: CreateDeliveryOverrides = {}
) {
  const facility = await fastify.prisma.facility.findFirstOrThrow({
    include: {
      sectors: true,
      vehicles: true,
      users: {
        where: { role: UserRole.Courier },
        include: { courier: true }
      }
    }
  })

  const sector = facility.sectors[0]
  const vehicle = facility.vehicles[0]
  const courier = facility.users[0]?.courier

  const parcelAmount = overrides.parcelAmount ?? 3
  const parcelIds: number[] = overrides.parcelIds || []
  if (parcelIds.length === 0) {
    for (let i = 0; i < parcelAmount; i++) {
      const parcel = await createParcel(fastify, {
        originSectorId: sector.id,
        destinationSectorId: sector.id,
        currentFacilityId: facility.id,
        status: ParcelStatus.ArrivedAtDestinationHub,
        weightGrams: 2000,
        calculatedCbm: 0.005,
        ...overrides.parcelOverrides
      })
      parcelIds.push(parcel.id)
    }
  }

  const code = await generateDeliveryCode(fastify)

  return await fastify.prisma.$transaction(async (tx) => {
    const fleetTransport = await tx.fleetTransport.create({
      data: {
        facilityId: facility.id,
        vehicleId: vehicle.id,
        courierId: courier?.id ?? null,
        scheduledFor: FleetTransportType.Delivery,
        scheduledTime: new Date(),
        ...overrides.fleetTransportOverrides
      }
    })

    const delivery = await tx.delivery.create({
      data: {
        sectorId: sector.id,
        fleetTransportId: fleetTransport.id,
        code,
        status: DeliveryStatus.Scheduled,
        totalWeightGrams: 6000,
        totalVolumeCbm: 0.015,
        totalDeclaredValue: 100.0,
        totalParcels: 1,
        ...overrides.deliveryOverrides
      },
      include: { sector: true }
    })

    await tx.parcel.updateMany({
      where: { id: { in: parcelIds } },
      data: { deliveryId: delivery.id }
    })

    await tx.deliveryLog.create({
      data: {
        deliveryId: delivery.id,
        status: DeliveryStatus.Scheduled,
        description: generateDeliveryEventDescription({
          status: DeliveryStatus.Scheduled,
          sectorCode: delivery.sector.code
        })
      }
    })

    return {
      delivery,
      fleetTransport,
      parcelIds
    }
  })
}
