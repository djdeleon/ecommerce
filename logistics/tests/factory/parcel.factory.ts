import {
  FacilityType,
  ParcelStatus,
  PipelineStatus,
  Prisma,
  UserRole
} from '@prisma/client'
import { createCourier, createFacility } from '#factory'
import { FastifyInstance } from 'fastify'
import { createSector } from './sector.factory.js'
import {
  generateParcelEventDescription,
  type TrackingEventPayload
} from '#modules/parcels/state-machine.js'
import { calculateRoutingPipeline } from '#modules/routing/service.js'
import { generateSortingCode } from '#commons/utils/sorting-code.js'
import { createContainerBarcode } from './containers.factory.js'
import { createUser } from './user.factory.js'

export interface CreateParcelOverrides extends Partial<Prisma.ParcelUncheckedCreateInput> {
  clientId?: number
  parcelAmount?: number
  pipelineStatus?: PipelineStatus
  storeOverrides?: {
    lng?: number
    lat?: number
    name?: string
    barangayId?: string
  }
  customerOverrides?: {
    lng?: number
    lat?: number
    name?: string
    barangayId?: string
  }
  recipientLocation?: {
    lng?: number
    lat?: number
  }
}

export async function createParcel(
  fastify: FastifyInstance,
  overrides: CreateParcelOverrides = {}
) {
  const randomSuffix = Math.floor(Math.random() * 1000000)

  const originFacility = overrides.originFacilityId
    ? await fastify.prisma.facility.findUniqueOrThrow({
        where: { id: overrides.originFacilityId }
      })
    : await createFacility(fastify, {
        name: `Origin Mega Hub ${randomSuffix}`
      })
  const originId =
    overrides.originFacilityId ??
    (
      await createFacility(fastify, {
        name: `Origin Mega Hub ${randomSuffix}`
      })
    ).id

  let originSectorId = overrides.originSectorId ?? null
  if (!originSectorId) {
    const { sectors } = await fastify.prisma.facility.findUniqueOrThrow({
      where: { id: originId },
      include: { sectors: true }
    })
    originSectorId =
      sectors[0]?.id ??
      (await createSector(fastify, { facilityId: originId })).id
  }

  const destinationId =
    overrides.destinationFacilityId ??
    (
      await createFacility(fastify, {
        name: `Destination Distribution Center ${randomSuffix}`,
        type: FacilityType.DistributionCenter
      })
    ).id

  let destinationSectorId = overrides.destinationSectorId ?? null
  if (!destinationSectorId) {
    const { sectors } = await fastify.prisma.facility.findUniqueOrThrow({
      where: { id: destinationId },
      include: { sectors: true }
    })
    destinationSectorId =
      sectors[0]?.id ??
      (await createSector(fastify, { facilityId: destinationId })).id
  }

  // Fetch destination sector code for sorting code generation
  const destinationSector = await fastify.prisma.sector.findUniqueOrThrow({
    where: { id: destinationSectorId }
  })

  const networkLegs = await fastify.prisma.networkLeg.findMany()
  let routingPipeline: string = 'MG-LB-S01'
  let sortingCode: string = 'MG-LB'

  if (networkLegs.length) {
    // ==========================================
    // CALCULATE DYNAMIC ROUTING & SORTING CODE
    // ==========================================
    routingPipeline = await calculateRoutingPipeline(
      fastify,
      originId,
      destinationId
    )

    sortingCode = generateSortingCode(routingPipeline, destinationSector.code)
  }

  // Seed default Barangay for store/recipient foreign keys
  await fastify.prisma.region.upsert({
    where: { id: '1300000000' },
    update: {},
    create: { id: '1300000000', name: 'NCR', code: 'NCR' }
  })
  const city = await fastify.prisma.city.upsert({
    where: { id: '1380600000' },
    update: {},
    create: { id: '1380600000', name: 'Manila', code: 'MNL', provinceId: null }
  })
  const brgy = await fastify.prisma.barangay.upsert({
    where: { id: '1380601148' },
    update: {},
    create: {
      id: '1380601148',
      name: 'Barangay 148',
      code: 'NCR-MNL-148',
      cityId: city.id
    }
  })

  const { courier } = await createCourier(fastify, {
    currentFacilityId: originId
  })

  // Use provided clientId or fallback to creating a "Default Client"
  let targetClientId = overrides.clientId

  if (!targetClientId) {
    const client = await fastify.prisma.client.upsert({
      where: { name: `Default Client ${randomSuffix}` },
      update: {},
      create: {
        name: `Default Client ${randomSuffix}`,
        apiKey: `key-${randomSuffix}`,
        apiSecret: `secret-${randomSuffix}`,
        webhookUrl: 'https://example.com/webhook',
        webhookSecret: 'wh-secret'
      }
    })
    targetClientId = client.id
  }

  let storeId: number | null = null
  if (
    overrides.storeOverrides &&
    Object.keys(overrides.storeOverrides).length > 0
  ) {
    const { lng, lat, ...storeOverrides } = overrides.storeOverrides
    const store = await fastify.prisma.store.create({
      data: {
        clientId: targetClientId,
        externalFacilityId: randomSuffix,
        name: `Store ${randomSuffix}`,
        contactNumber: '09225325754',
        streetAddress: 'Bulacan 123 Main St.',
        barangayId: brgy.id,
        ...storeOverrides
      }
    })
    storeId = store.id

    const storeLng = overrides.storeOverrides?.lng ?? 121.04
    const storeLat = overrides.storeOverrides?.lat ?? 14.5
    await fastify.prisma.$executeRaw`
      UPDATE stores
      SET location = ST_SetSRID(ST_MakePoint(${storeLng}, ${storeLat}), 4326)
      WHERE id = ${store.id}
    `
  }

  let customerId: number | null = null
  if (
    overrides.customerOverrides &&
    Object.keys(overrides.customerOverrides).length > 0
  ) {
    const {
      lng: _lng,
      lat: _lat,
      name,
      ...customerOverrides
    } = overrides.customerOverrides

    const customerUser = await createUser(app, UserRole.Customer, {
      firstName: name
    })

    const customer = await fastify.prisma.customer.create({
      data: {
        userId: customerUser.user.id,
        contactNumber: '09225325754',
        streetAddress: 'Bulacan 123 Main St.',
        barangayId: brgy.id,
        ...customerOverrides
      }
    })
    customerId = customer.id

    const customerLng = overrides.customerOverrides?.lng ?? 121.04
    const customerLat = overrides.customerOverrides?.lat ?? 14.5
    await fastify.prisma.$executeRaw`
      UPDATE customers
      SET location = ST_SetSRID(ST_MakePoint(${customerLng}, ${customerLat}), 4326)
      WHERE id = ${customer.id}
    `
  }

  const trackingNumber = `TRK-${Date.now()}-${randomSuffix}`
  const externalOrderId = `EXT-${randomSuffix}`

  await fastify.prisma.trackingNumber.create({
    data: {
      number: trackingNumber,
      clientId: targetClientId,
      isAssigned: true,
      assignedAt: new Date()
    }
  })

  const {
    clientId: _clientId,
    parcelAmount: _parcelAmount,
    pipelineStatus,
    storeOverrides: _storeOverrides,
    customerOverrides: _customerOverrides,
    recipientLocation,
    ...parcelOverrides
  } = overrides
  const initialStatus = parcelOverrides.status || ParcelStatus.Booked

  if (storeId) {
    parcelOverrides.storeId = storeId
  }

  if (customerId) {
    parcelOverrides.customerId = customerId
  }

  const parcel = await fastify.prisma.parcel.create({
    data: {
      trackingNumber,
      externalOrderId,
      weightGrams: 1500,
      lengthCm: 20,
      heightCm: 10,
      widthCm: 15,
      calculatedCbm: 0.003,
      declaredValue: 500.0,
      shippingServiceType: 'R',
      originSectorId: originSectorId,
      currentSectorId: null,
      destinationSectorId: destinationSectorId,
      originFacilityId: originId,
      destinationFacilityId: destinationId,
      currentFacilityId: originId,
      sortingCode,
      routingPipeline,
      recipientName: 'Doe John',
      recipientAddress: 'Marilao San Pablo 123 St.',
      recipientPhone: '09244562453',
      recipientBarangayId: brgy.id,
      assignedCourierId: courier.id,
      status: initialStatus,
      ...parcelOverrides
    }
  })

  if (parcelOverrides.originFacilityId) {
    const { currentContainers } =
      await fastify.prisma.facility.findUniqueOrThrow({
        where: { id: parcelOverrides.originFacilityId },
        include: { currentContainers: true }
      })

    if (currentContainers.length > 0 && !parcelOverrides.containerBarcodeId) {
      const containerBarcode = await createContainerBarcode(fastify, {
        containerId: currentContainers[0].id
      })

      await fastify.prisma.parcel.update({
        where: { id: parcel.id },
        data: { containerBarcodeId: containerBarcode.id }
      })
    }
  }

  await seedParcelLogs(fastify, parcel.id, initialStatus, {
    recipientName: parcel.recipientName,
    hubName: originFacility.name,
    courierName: `${courier.user.firstName} ${courier.user.lastName}`
  })

  if (pipelineStatus) {
    await seedParcelPipeline(fastify, parcel.id, originId, pipelineStatus)
  }

  const recipLng = recipientLocation?.lng ?? 121.05
  const recipLat = recipientLocation?.lat ?? 14.55
  await fastify.prisma.$executeRaw`
    UPDATE parcels
    SET recipient_location = ST_SetSRID(ST_MakePoint(${recipLng}, ${recipLat}), 4326)
    WHERE id = ${parcel.id}
  `

  return parcel
}

/**
 * Helper to seed parcel facility pipelines and status history.
 */
async function seedParcelPipeline(
  fastify: FastifyInstance,
  parcelId: number,
  facilityId: number,
  targetPipelineStatus: PipelineStatus
) {
  const pipelineSequence: PipelineStatus[] = [
    PipelineStatus.Incoming,
    PipelineStatus.Arrived,
    PipelineStatus.Departed
  ]

  const targetIndex = pipelineSequence.indexOf(targetPipelineStatus)
  const statusesToSeed =
    targetIndex !== -1
      ? pipelineSequence.slice(0, targetIndex + 1)
      : [PipelineStatus.Incoming, targetPipelineStatus]

  if (!statusesToSeed.includes(PipelineStatus.Incoming)) {
    statusesToSeed.unshift(PipelineStatus.Incoming)
  }

  for (const status of statusesToSeed) {
    await fastify.prisma.parcelFacilityPipeline.create({
      data: {
        parcelId,
        facilityId,
        sequenceOrder:
          status === PipelineStatus.Incoming
            ? 1
            : status === PipelineStatus.Arrived
              ? 2
              : 3,
        status,
        arrivedAt:
          status === PipelineStatus.Arrived ||
          status === PipelineStatus.Departed
            ? new Date()
            : null,
        departedAt: status === PipelineStatus.Departed ? new Date() : null
      }
    })
  }
}

interface SeedParcelLogContext {
  recipientName: string
  hubName?: string
  courierName?: string
  plateNumber?: string
  bagCode?: string
  reason?: string
}

function buildTrackingEventPayload(
  status: ParcelStatus,
  context: SeedParcelLogContext
): TrackingEventPayload {
  switch (status) {
    case ParcelStatus.Delivered:
      return {
        status: ParcelStatus.Delivered,
        recipientName: context.recipientName
      }
    case ParcelStatus.FailedDelivery:
      return {
        status: ParcelStatus.FailedDelivery,
        reason: context.reason ?? 'Recipient unavailable at delivery address'
      }
    case ParcelStatus.Rejected:
      return {
        status: ParcelStatus.Rejected,
        reason: context.reason ?? 'Package refused by recipient'
      }
    case ParcelStatus.PickedUp:
      return {
        status: ParcelStatus.PickedUp,
        courierName: context.courierName,
        plateNumber: context.plateNumber
      }
    case ParcelStatus.OutForDelivery:
      return {
        status: ParcelStatus.OutForDelivery,
        courierName: context.courierName
      }
    case ParcelStatus.Bagged:
      return {
        status: ParcelStatus.Bagged,
        bagCode: context.bagCode,
        hubName: context.hubName
      }
    case ParcelStatus.ArrivedAtOriginHub:
    case ParcelStatus.DepartedFromOriginHub:
    case ParcelStatus.ArrivedAtHub:
    case ParcelStatus.Sorting:
    case ParcelStatus.DepartedFromHub:
    case ParcelStatus.ArrivedAtDestinationHub:
      return {
        status,
        hubName: context.hubName
      }
    case ParcelStatus.ReadyForPickup:
    default:
      return { status: ParcelStatus.Booked }
  }
}

/**
 * Helper to seed parcel log history sequentially based on ParcelStatus progression.
 */
async function seedParcelLogs(
  fastify: FastifyInstance,
  parcelId: number,
  currentStatus: ParcelStatus,
  context: SeedParcelLogContext
) {
  const firstMileSequence: ParcelStatus[] = [
    ParcelStatus.Booked,
    ParcelStatus.ReadyForPickup,
    ParcelStatus.PickedUp,
    ParcelStatus.ArrivedAtOriginHub,
    ParcelStatus.DepartedFromOriginHub
  ]

  const midMileSequence: ParcelStatus[] = [
    ParcelStatus.Sorting,
    ParcelStatus.Bagged,
    ParcelStatus.DepartedFromHub,
    ParcelStatus.ArrivedAtHub,
    ParcelStatus.ArrivedAtDestinationHub
  ]

  const lastMileSequence: ParcelStatus[] = [
    ParcelStatus.OutForDelivery,
    ParcelStatus.Delivered,
    ParcelStatus.FailedDelivery,
    ParcelStatus.Rejected
  ]

  const allStatuses = [
    ...firstMileSequence,
    ...midMileSequence,
    ...lastMileSequence
  ]
  const targetIndex = allStatuses.indexOf(currentStatus)

  const statusesToLog =
    targetIndex !== -1
      ? allStatuses.slice(0, targetIndex + 1)
      : [ParcelStatus.Booked, currentStatus]

  if (!statusesToLog.includes(ParcelStatus.Booked)) {
    statusesToLog.unshift(ParcelStatus.Booked)
  }

  const now = Date.now()
  const totalItems = statusesToLog.length

  await fastify.prisma.parcelLog.createMany({
    data: statusesToLog.map((status, index) => ({
      parcelId,
      status,
      description: generateParcelEventDescription(
        buildTrackingEventPayload(status, context)
      ),
      createdAt: new Date(now - (totalItems - index) * 1000)
    }))
  })
}
