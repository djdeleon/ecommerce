import fastify from 'fastify'
import main from '../../src/app.js'
import { createClient } from '#factory/client.factory.js'
import {
  megaGatewayFacility,
  localBranchFacility
} from '#factory/infrastructure.factory.js'
import { seedClients } from './clients.seed.js'

export async function defaultInfrastructureSeed() {
  const app = fastify({ logger: false })
  await app.register(main)
  await app.ready()

  globalThis.app = app

  await app.prisma.$executeRawUnsafe(`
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

  const mainClient = await createClient(app, {
    name: 'Eco Logistics Main Client'
  })
  console.log(`Main Client created: ${mainClient.name} (ID: ${mainClient.id})`)

  await seedClients(app)

  const { megaGatewayData } = await megaGatewayFacility(app)

  await localBranchFacility(app, megaGatewayData.id)
}
