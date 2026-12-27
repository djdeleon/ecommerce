import { ContainerStatus, FleetTransportType, UserRole } from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'
import { containerBarcodes } from '#modules/containers/paths/container-barcode.path.js'
import {
  createContainer,
  createContainerBarcode
} from '#factory/containers.factory.js'
import { createFacility } from '#factory/facility.factory.js'
import { createUser } from '#factory/user.factory.js'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { generateManifestCode } from '#modules/manifests/service.js'
import { createSector } from '#factory/sector.factory.js'

describe('Container Barcode Domain', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}

  beforeEach(async () => {
    app = globalThis.app
    const { token: adminToken } = await createUser(app, UserRole.Admin)
    headers = { authorization: `Bearer ${adminToken}` }
  })

  describe('Container Barcodes Domain - Module Management', () => {
    test('GET /container-barcodes (Index): successfully retrieves all container barcodes', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-001',
        status: ContainerStatus.Open
      })

      const response = await app.inject({
        method: 'GET',
        url: containerBarcodes.index,
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcodes retrieved successfully.')
      expect(Array.isArray(body.data)).toBe(true)
      expect(body.data.length).toBeGreaterThan(0)
      expect(body.data[0]).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        containerId: barcodeRecord.containerId,
        status: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('POST /container-barcodes (Store): successfully creates a new container barcode', async () => {
      const container = await createContainer(app)

      const payload = {
        code: 'CB-20261005-999',
        containerId: container.id,
        status: ContainerStatus.Open,
        totalWeightGrams: 1000,
        totalVolumeCbm: 0.5,
        totalDeclaredValue: 100.0,
        totalParcels: 5
      }

      const response = await app.inject({
        method: 'POST',
        url: containerBarcodes.store,
        headers,
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Container Barcode created successfully.')
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        code: payload.code,
        containerId: payload.containerId,
        status: payload.status,
        totalWeightGrams: payload.totalWeightGrams,
        totalVolumeCbm: payload.totalVolumeCbm,
        totalParcels: payload.totalParcels,
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /container-barcodes/:id (Show): successfully retrieves a single container barcode by id', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-088',
        status: ContainerStatus.Sealed
      })

      const response = await app.inject({
        method: 'GET',
        url: containerBarcodes.show(barcodeRecord.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode retrieved successfully.')
      expect(body.data).toMatchObject({
        id: barcodeRecord.id,
        code: barcodeRecord.code,
        containerId: barcodeRecord.containerId,
        status: ContainerStatus.Sealed
      })
    })

    test('PUT /container-barcodes/:id (Update): successfully updates container barcode details', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-077',
        status: ContainerStatus.Open
      })

      const updatePayload = {
        status: ContainerStatus.Full,
        totalParcels: 12
      }

      const response = await app.inject({
        method: 'PUT',
        url: containerBarcodes.update(barcodeRecord.id),
        headers,
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode updated successfully.')
      expect(body.data).toMatchObject({
        id: barcodeRecord.id,
        status: updatePayload.status,
        totalParcels: updatePayload.totalParcels
      })
    })

    test('DELETE /container-barcodes/:id (Delete): successfully deletes a container barcode', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-066',
        status: ContainerStatus.Open
      })

      const response = await app.inject({
        method: 'DELETE',
        url: containerBarcodes.delete(barcodeRecord.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode deleted successfully.')

      const deletedRecord = await app.prisma.containerBarcode.findUnique({
        where: { id: barcodeRecord.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe('Container Barcode Domain - State Transitions', () => {
    test('PATCH /container-barcodes/:id/full: successfully marks an Open container barcode as Full and logs transition', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-FULL-01',
        status: ContainerStatus.Open
      })

      const response = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.full(barcodeRecord.id),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe(
        'Container Barcode marked as full successfully.'
      )
      expect(data?.id).toBe(barcodeRecord.id)
      expect(data?.status).toBe(ContainerStatus.Full)

      const logs = await app.prisma.containerBarcodeLog.findMany({
        where: { barcodeId: barcodeRecord.id }
      })
      expect(logs.length).toBeGreaterThan(0)
      expect(logs[logs.length - 1].status).toBe(ContainerStatus.Full)
    })

    test('PATCH /container-barcodes/:id/seal: successfully seals a container barcode and logs transition', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-SEAL-01',
        status: ContainerStatus.Full
      })

      const response = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.seal(barcodeRecord.id),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode sealed successfully.')
      expect(data?.id).toBe(barcodeRecord.id)
      expect(data?.status).toBe(ContainerStatus.Sealed)

      const logs = await app.prisma.containerBarcodeLog.findMany({
        where: { barcodeId: barcodeRecord.id }
      })
      expect(logs.length).toBeGreaterThan(0)
      expect(logs[logs.length - 1].status).toBe(ContainerStatus.Sealed)
    })

    test('PATCH /container-barcodes/:id/in-cargo: successfully loaded into cargo a container barcode and logs transition', async () => {
      const fleetTransport = await createFleetTransport(app, {
        scheduledFor: FleetTransportType.Manifest
      })

      const sector = await createSector(app)

      await app.prisma.manifest.create({
        data: {
          fleetTransportId: fleetTransport.id,
          code: await generateManifestCode(app),
          sectorId: sector.id
        }
      })

      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-DEL-01',
        status: ContainerStatus.Sealed,
        fleetTransportId: fleetTransport.id
      })

      const response = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.inCargo(barcodeRecord.id),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe(
        'Container Barcode loaded into cargo successfully.'
      )
      expect(data?.id).toBe(barcodeRecord.id)
      expect(data?.status).toBe(ContainerStatus.InCargo)

      const logs = await app.prisma.containerBarcodeLog.findMany({
        where: { barcodeId: barcodeRecord.id }
      })
      expect(logs.length).toBeGreaterThan(0)
      expect(logs[logs.length - 1].status).toBe(ContainerStatus.InCargo)
    })

    test('PATCH /container-barcodes/:id/deliver: successfully delivers a container barcode and logs transition', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-DEL-01',
        status: ContainerStatus.Sealed
      })

      const response = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.deliver(barcodeRecord.id),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode delivered successfully.')
      expect(data?.id).toBe(barcodeRecord.id)
      expect(data?.status).toBe(ContainerStatus.Delivered)

      const logs = await app.prisma.containerBarcodeLog.findMany({
        where: { barcodeId: barcodeRecord.id }
      })
      expect(logs.length).toBeGreaterThan(0)
      expect(logs[logs.length - 1].status).toBe(ContainerStatus.Delivered)
    })

    test('PATCH /container-barcodes/:id/unbag: successfully unbags a container barcode and logs transition', async () => {
      const barcodeRecord = await createContainerBarcode(app, {
        code: 'CB-20261005-UNBAG-01',
        status: ContainerStatus.Delivered
      })

      const response = await app.inject({
        method: 'PATCH',
        url: containerBarcodes.unbag(barcodeRecord.id),
        headers
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Container Barcode unbagged successfully.')
      expect(data?.id).toBe(barcodeRecord.id)
      expect(data?.status).toBe(ContainerStatus.Unbagged)

      const logs = await app.prisma.containerBarcodeLog.findMany({
        where: { barcodeId: barcodeRecord.id }
      })
      expect(logs.length).toBeGreaterThan(0)
      expect(logs[logs.length - 1].status).toBe(ContainerStatus.Unbagged)
    })
  })

  test('GET /container-barcodes/:id/label: successfully renders printable HTML barcode label for a container barcode', async () => {
    const originFacility = await createFacility(app, {
      name: 'Manila Gateway'
    })
    const nextFacility = await createFacility(app, { name: 'Cebu Hub' })

    const container = await createContainer(app, {
      currentFacilityId: originFacility.id,
      nextFacilityId: nextFacility.id
    })

    const barcodeRecord = await createContainerBarcode(app, {
      containerId: container.id,
      code: 'CB-20261023-LABEL-01',
      status: ContainerStatus.Open
    })

    const response = await app.inject({
      method: 'GET',
      url: containerBarcodes.label(barcodeRecord.id),
      headers
    })

    const htmlBody = response.body

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/html')
    expect(htmlBody).toContain(barcodeRecord.code)
    expect(htmlBody).toContain('Manila Gateway')
    expect(htmlBody).toContain('Cebu Hub')
    expect(htmlBody).toContain('<svg')
  })
})
