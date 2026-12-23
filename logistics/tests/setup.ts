import { afterAll, beforeAll, beforeEach } from 'vitest'
import main from '../src/app.js'
import fastify, { FastifyInstance } from 'fastify'
import { disconnectDb, prisma } from '#commons/database/prisma.js'

let app: FastifyInstance

beforeAll(async () => {
  app = fastify({ logger: false })
  await app.register(main)
  await app.ready()

  globalThis.app = app
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE 
      parcel_facility_pipelines,
      parcel_logs,
      vehicle_location_logs,
      parcels,
      container_barcode_logs,
      container_barcodes,
      containers,
      container_profiles,
      manifests,
      deliveries,
      sorting_batches,
      fleet_transports,
      physical_vehicles,
      network_legs,
      barangays,
      cities,
      provinces,
      regions,
      sectors,
      couriers,
      vehicle_profiles,
      tracking_numbers,
      stores,
      clients,
      users,
      facility_schedules,
      facilities
    RESTART IDENTITY CASCADE;
  `)
})

afterAll(async () => {
  if (app) {
    await app.close()
  }

  await disconnectDb()
})
