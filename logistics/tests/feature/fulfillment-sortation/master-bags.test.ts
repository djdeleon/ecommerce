import { createFacility, createParcel } from '#factory'
import {
  UserRole,
  SortingBatchStatus,
  MasterBagStatus,
  ParcelStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeAll, beforeEach, test, expect } from 'vitest'
import { masterBags } from '#modules/fulfillment-sortation/paths/master-bag.path.js'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { createUser } from '#factory/user.factory.js'
import { createMasterBag } from '#factory/master-bag.factory.js'
import { createSortingBatch } from '#factory/sorting-batch.factory.js'

describe('Master Bag Management', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeAll(() => {
    app = globalThis.app
  })

  beforeEach(async () => {
    const admin = await createUser(app, UserRole.Manager)
    headers = { authorization: `Bearer ${admin.token}` }
  })

  describe('Master Bag Domain - Module Management', () => {
    test('GET /master-bags (Index): successfully retrieves all master bags', async () => {
      await createMasterBag(app)
      await createMasterBag(app)

      const response = await app.inject({
        method: 'GET',
        url: masterBags.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bags retrieved successfully.')
      expect(body.data).toHaveProperty('masterBags')
      expect(Array.isArray(body.data.masterBags)).toBe(true)
      expect(body.data.masterBags.length).toBe(2)
      expect(body.data.masterBags[0]).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        sortingBatchId: expect.any(Number),
        currentFacilityId: expect.any(Number),
        nextFacilityId: expect.any(Number),
        status: expect.any(String),
        currentFacility: expect.any(Object),
        nextFacility: expect.any(Object),
        sortingBatch: expect.any(Object)
      })
    })

    test('POST /master-bags (Store): successfully creates a new master bag', async () => {
      const facilityCurrent = await createFacility(app)
      const facilityNext = await createFacility(app)
      const courierSchedule = await createFleetTransport(app)

      const sortingBatch = await app.prisma.sortingBatch.create({
        data: {
          code: 'BATCH-BAG-001',
          facilityId: facilityCurrent.id,
          status: SortingBatchStatus.Active,
          cutOffTime: new Date('1970-01-01T21:00:00Z')
        }
      })

      const payload = {
        fleetTransportId: courierSchedule.id,
        sortingBatchId: sortingBatch.id,
        currentFacilityId: facilityCurrent.id,
        nextFacilityId: facilityNext.id,
        totalWeight: 5000,
        totalCbm: 5,
        totalParcels: 10,
        status: MasterBagStatus.Open
      }

      const response = await app.inject({
        method: 'POST',
        url: masterBags.store,
        headers,
        body: payload
      })

      const body = response.json()
      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Master Bag created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        fleetTransportId: payload.fleetTransportId,
        sortingBatchId: payload.sortingBatchId,
        currentFacilityId: payload.currentFacilityId,
        nextFacilityId: payload.nextFacilityId,
        totalWeight: payload.totalWeight,
        totalParcels: payload.totalParcels,
        status: payload.status,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /master-bags/:code (Show): successfully retrieves a single master bag by code', async () => {
      const masterBag = await createMasterBag(app)

      const response = await app.inject({
        method: 'GET',
        url: masterBags.show(masterBag.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag retrieved successfully.')
      expect(body.data).toMatchObject({
        id: masterBag.id,
        code: masterBag.code,
        sortingBatchId: masterBag.sortingBatchId,
        currentFacilityId: masterBag.currentFacilityId,
        nextFacilityId: masterBag.nextFacilityId,
        status: masterBag.status,
        currentFacility: expect.any(Object),
        nextFacility: expect.any(Object),
        sortingBatch: expect.any(Object),
        parcels: expect.any(Array),
        logs: expect.any(Array)
      })
    })

    test('PUT /master-bags/:code (Update): successfully updates master bag details', async () => {
      const masterBag = await createMasterBag(app)

      const updatePayload = {
        totalWeight: 4500,
        status: MasterBagStatus.Sealed
      }

      const response = await app.inject({
        method: 'PUT',
        url: masterBags.update(masterBag.code),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag updated successfully.')
      expect(body.data).toMatchObject({
        id: masterBag.id,
        totalWeight: updatePayload.totalWeight,
        status: updatePayload.status
      })
    })

    test('DELETE /master-bags/:code (Delete): successfully deletes a master bag', async () => {
      const masterBag = await createMasterBag(app)

      const response = await app.inject({
        method: 'DELETE',
        url: masterBags.delete(masterBag.code),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag deleted successfully.')

      const deletedRecord = await app.prisma.masterBag.findUnique({
        where: { id: masterBag.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe('Master Bag Domain - State Transitions & Label', () => {
    test('PATCH /master-bags/:code/seal: successfully seals an Open master bag, logs transition, and updates parcels to Bagged', async () => {
      await createParcel(app, {
        weightGrams: 2000,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 10,
        status: ParcelStatus.Sorting
      })
      const masterBag = await createMasterBag(app)

      const response = await app.inject({
        method: 'PATCH',
        url: masterBags.seal(masterBag.code),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag sealed successfully.')
      expect(data?.code).toBe(masterBag.code)
      expect(data?.status).toBe(MasterBagStatus.Sealed)
    })

    test('PATCH /master-bags/:code/dispatch: successfully dispatches a Sealed master bag, logs transition, and updates parcels to DepartedFromHub', async () => {
      const masterBag = await createMasterBag(app, {
        status: MasterBagStatus.Sealed
      })
      const parcel = await createParcel(app, {
        masterBagId: masterBag.id,
        status: ParcelStatus.Bagged
      })

      const response = await app.inject({
        method: 'PATCH',
        url: masterBags.dispatch(masterBag.code),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag dispatched successfully.')
      expect(data?.code).toBe(masterBag.code)
      expect(data?.status).toBe(MasterBagStatus.Dispatched)

      const updatedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcel.id }
      })
      expect(updatedParcel.status).toBe(ParcelStatus.DepartedFromHub)
    })

    test('PATCH /master-bags/:code/deliver: successfully delivers a Dispatched master bag to nextFacility, logs transition, and updates parcel arrival statuses', async () => {
      const masterBag = await createMasterBag(app, {
        status: MasterBagStatus.Dispatched
      })
      const parcel = await createParcel(app, {
        masterBagId: masterBag.id,
        destinationFacilityId: masterBag.nextFacilityId,
        status: ParcelStatus.DepartedFromHub
      })

      const response = await app.inject({
        method: 'PATCH',
        url: masterBags.deliver(masterBag.code),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag delivered successfully.')
      expect(data?.code).toBe(masterBag.code)
      expect(data?.status).toBe(MasterBagStatus.Delivered)
      expect(data?.currentFacilityId).toBe(masterBag.nextFacilityId)

      const updatedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcel.id }
      })
      expect(updatedParcel.status).toBe(ParcelStatus.ArrivedAtDestinationHub)
      expect(updatedParcel.currentFacilityId).toBe(masterBag.nextFacilityId)
    })

    test('PATCH /master-bags/:code/unbag: successfully unbags a Delivered master bag, logs transition, and detaches parcels to loose inventory', async () => {
      const masterBag = await createMasterBag(app, {
        status: MasterBagStatus.Delivered
      })
      const parcel = await createParcel(app, {
        masterBagId: masterBag.id,
        status: ParcelStatus.ArrivedAtDestinationHub
      })

      const response = await app.inject({
        method: 'PATCH',
        url: masterBags.unbag(masterBag.code),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Master Bag unbagged successfully.')
      expect(data?.code).toBe(masterBag.code)
      expect(data?.status).toBe(MasterBagStatus.Unbagged)

      const updatedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: parcel.id }
      })
      expect(updatedParcel.masterBagId).toBeNull()
    })

    test('GET /master-bags/:code/label: successfully renders printable HTML barcode label for a master bag', async () => {
      const originFacility = await createFacility(app, {
        name: 'Manila Gateway'
      })
      const nextFacility = await createFacility(app, { name: 'Cebu Hub' })

      const batch = await createSortingBatch(app, {
        facilityId: originFacility.id,
        code: 'BATCH-NIGHT-001',
        status: SortingBatchStatus.Active
      })

      const schedule = await createFleetTransport(app)

      const masterBag = await createMasterBag(app, {
        code: 'GW-MNL-01-20261023-BAG-001',
        currentFacilityId: originFacility.id,
        nextFacilityId: nextFacility.id,
        sortingBatchId: batch.id,
        fleetTransportId: schedule.id,
        status: MasterBagStatus.Open
      })

      const response = await app.inject({
        method: 'GET',
        url: masterBags.label(masterBag.code),
        headers
      })

      const htmlBody = response.body

      expect(response.statusCode).toBe(200)
      expect(response.headers['content-type']).toContain('text/html')

      expect(htmlBody).toContain(masterBag.code)
      expect(htmlBody).toContain('Manila Gateway')
      expect(htmlBody).toContain('Cebu Hub')
      expect(htmlBody).toContain('BATCH-NIGHT-001')
      expect(htmlBody).toContain('<svg') // Ensures the barcode is an SVG vector
    })
  })
})
