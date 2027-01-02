import fastify, { FastifyInstance } from 'fastify'
import main from '../../src/app.js'
import { createClient } from '#factory/client.factory.js'
import {
  megaGatewayFacility,
  localBranchFacility
} from '#factory/infrastructure.factory.js'
import { seedClients } from './clients.seed.js'

export async function firstMileInfrastructureSeed(fastify: FastifyInstance) {
  await fastify.prisma.$executeRawUnsafe(`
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

  const mainClient = await createClient(fastify, {
    name: 'Eco Logistics Main Client'
  })
  console.log(`Main Client created: ${mainClient.name} (ID: ${mainClient.id})`)

  await seedClients(fastify)

  const megaGatewayData = await megaGatewayFacility(fastify)

  const localBranch = await localBranchFacility(
    fastify,
    megaGatewayData.megaGatewayData.id
  )

  return {
    megaGateway: megaGatewayData,
    localBranch
  }

  /**
   * TODO: Use the Orchestrator to automatically trigger the Parcel Creation from the Ecommerce
   * - The goal * Parcel Creation (a parcel can be booked by system: Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff])
   * - - This isn't about K6. K6 is for stress testing, but we can use K6 to trigger the Ecommerce Order Creation Endpoint to trigger the Parcel Creation Endpoint of Logistic
   * - Should I do now the Ecommerce Frontend
   * - - I think we are taking this like we need to build the foundation of UI, but we can simply just build the Infrastructure and the Order Creation Endpoint
   * - - - so we could proceed immediately laying out the Logistic Frontend.
   */
}
