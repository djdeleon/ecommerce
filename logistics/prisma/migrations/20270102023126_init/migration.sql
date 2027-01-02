CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum
CREATE TYPE "facility_type" AS ENUM ('mega_gateway', 'distribution_center', 'local_branch');

-- CreateEnum
CREATE TYPE "CourierStatus" AS ENUM ('available', 'busy', 'offline');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'manager', 'clerk', 'courier', 'customer');

-- CreateEnum
CREATE TYPE "ShippingServiceType" AS ENUM ('regular', 'express', 'bulky');

-- CreateEnum
CREATE TYPE "transit_mode" AS ENUM ('land_shuttle', 'highway_linehaul', 'maritime_roro', 'air_freight');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('van', 'truck', 'motorcycle');

-- CreateEnum
CREATE TYPE "PhysicalVehicleStatus" AS ENUM ('available', 'in_transit', 'maintenance');

-- CreateEnum
CREATE TYPE "FleetTransportType" AS ENUM ('manifest', 'linehaul', 'backhaul', 'delivery');

-- CreateEnum
CREATE TYPE "ManifestStatus" AS ENUM ('scheduled', 'accumulating', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "LinehaulStatus" AS ENUM ('scheduled', 'in_transit', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "BackhaulStatus" AS ENUM ('scheduled', 'in_transit', 'returned', 'cancelled');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('scheduled', 'distributing', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "ContainerStatus" AS ENUM ('open', 'full', 'sealed', 'in_cargo', 'delivered', 'unbagged');

-- CreateEnum
CREATE TYPE "SortingBatchStatus" AS ENUM ('scheduled', 'active', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "HandoffType" AS ENUM ('undecided', 'courier_pickup', 'sender_dropoff');

-- CreateEnum
CREATE TYPE "parcel_status" AS ENUM ('booked', 'pending_pickup', 'ready_for_pickup', 'picked_up', 'arrived_at_origin_hub', 'dropped_at_origin_hub', 'departed_from_origin_hub', 'arrived_at_hub', 'offloaded', 'sorting', 'bagged', 'in_cargo', 'departed_from_hub', 'arrived_at_destination_hub', 'out_for_delivery', 'delivered', 'failed_delivery', 'rejected');

-- CreateEnum
CREATE TYPE "PipelineStatus" AS ENUM ('incoming', 'arrived', 'departed');

-- CreateTable
CREATE TABLE "regions" (
    "id" VARCHAR(15) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(15) NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provinces" (
    "id" VARCHAR(15) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "region_id" TEXT NOT NULL,

    CONSTRAINT "provinces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" VARCHAR(15) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "province_id" TEXT,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sectors" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "zone" geometry(Polygon, 4326),
    "facility_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "barangays" (
    "id" VARCHAR(15) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "city_id" TEXT NOT NULL,
    "sector_id" INTEGER,

    CONSTRAINT "barangays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "address" TEXT NOT NULL,
    "location" geometry(Point, 4326),
    "type" "facility_type" NOT NULL,
    "parent_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connected_facilities" (
    "id" SERIAL NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "connected_to_facility_id" INTEGER NOT NULL,

    CONSTRAINT "connected_facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_schedules" (
    "id" SERIAL NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "opening_time" TIME NOT NULL,
    "closing_time" TIME NOT NULL,
    "cut_off_time" TIME NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "network_legs" (
    "id" SERIAL NOT NULL,
    "source_facility_id" INTEGER NOT NULL,
    "destination_facility_id" INTEGER NOT NULL,
    "lane_code" VARCHAR(20) NOT NULL,
    "route" geometry(LineString, 4326) NOT NULL,
    "distance_mtr" INTEGER NOT NULL,
    "vehicle_profile" TEXT NOT NULL,
    "base_transit_duration" INTEGER NOT NULL,
    "mode" "transit_mode" NOT NULL,
    "cut_off_time" TIME NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "network_legs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_matrices" (
    "id" SERIAL NOT NULL,
    "origin_facility_id" INTEGER NOT NULL,
    "destination_facility_id" INTEGER NOT NULL,
    "routing_pipeline" TEXT NOT NULL,
    "total_distance_mtr" INTEGER NOT NULL,
    "total_transit_seconds" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transit_matrices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fleet_transports" (
    "id" SERIAL NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "courier_id" INTEGER,
    "vehicle_id" INTEGER NOT NULL,
    "network_leg_id" INTEGER,
    "scheduledFor" "FleetTransportType" NOT NULL DEFAULT 'manifest',
    "scheduled_time" TIMESTAMP(3) NOT NULL,
    "route" JSONB,
    "dispatched_at" TIMESTAMP(3),
    "arrived_at" TIMESTAMP(3),
    "returned_at" TIMESTAMP(3),
    "offloaded_at" TIMESTAMP(3),
    "scheduled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fleet_transports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manifests" (
    "id" SERIAL NOT NULL,
    "sector_id" INTEGER NOT NULL,
    "fleet_transport_id" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "status" "ManifestStatus" NOT NULL DEFAULT 'scheduled',
    "total_weight_grams" INTEGER NOT NULL DEFAULT 0,
    "total_volume_cbm" DOUBLE PRECISION NOT NULL DEFAULT 0.00,
    "total_declared_value" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_parcels" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manifests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manifest_logs" (
    "id" SERIAL NOT NULL,
    "manifest_id" INTEGER NOT NULL,
    "status" "ManifestStatus" NOT NULL DEFAULT 'scheduled',
    "description" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manifest_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "linehauls" (
    "id" SERIAL NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "fleet_transport_id" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "status" "LinehaulStatus" NOT NULL DEFAULT 'scheduled',
    "total_weight_grams" INTEGER NOT NULL DEFAULT 0,
    "total_volume_cbm" DOUBLE PRECISION NOT NULL DEFAULT 0.00,
    "total_declared_value" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_parcels" INTEGER NOT NULL DEFAULT 0,
    "total_barcodes" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "linehauls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "linehaul_logs" (
    "id" SERIAL NOT NULL,
    "linehaul_id" INTEGER NOT NULL,
    "status" "LinehaulStatus" NOT NULL DEFAULT 'scheduled',
    "description" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "linehaul_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorting_batches" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "start_time" TIMESTAMP(3),
    "end_time" TIMESTAMP(3),
    "cut_off_time" TIME NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "status" "SortingBatchStatus" NOT NULL DEFAULT 'scheduled',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sorting_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorting_batch_logs" (
    "id" SERIAL NOT NULL,
    "sorting_batch_id" INTEGER NOT NULL,
    "status" "SortingBatchStatus" NOT NULL DEFAULT 'scheduled',
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sorting_batch_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_profiles" (
    "id" SERIAL NOT NULL,
    "brand" VARCHAR(50) NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "variant" VARCHAR(50) NOT NULL,
    "max_weight_grams" INTEGER NOT NULL,
    "max_volume_cbm" DOUBLE PRECISION NOT NULL,
    "length_cm" DOUBLE PRECISION NOT NULL,
    "width_cm" DOUBLE PRECISION NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "container_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "containers" (
    "id" SERIAL NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "current_facility_id" INTEGER NOT NULL,
    "next_facility_id" INTEGER,
    "target_sector_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "containers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_barcodes" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "container_id" INTEGER NOT NULL,
    "sorting_batch_id" INTEGER,
    "fleet_transport_id" INTEGER,
    "status" "ContainerStatus" NOT NULL DEFAULT 'open',
    "total_weight_grams" INTEGER NOT NULL DEFAULT 0,
    "total_volume_cbm" DOUBLE PRECISION NOT NULL DEFAULT 0.00,
    "total_declared_value" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_parcels" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "container_barcodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_barcode_logs" (
    "id" SERIAL NOT NULL,
    "barcode_id" INTEGER NOT NULL,
    "status" "ContainerStatus" NOT NULL DEFAULT 'open',
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "container_barcode_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" SERIAL NOT NULL,
    "sector_id" INTEGER NOT NULL,
    "fleet_transport_id" INTEGER,
    "code" TEXT NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'scheduled',
    "total_weight_grams" INTEGER NOT NULL DEFAULT 0,
    "total_volume_cbm" DOUBLE PRECISION NOT NULL DEFAULT 0.00,
    "total_declared_value" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_parcels" INTEGER NOT NULL DEFAULT 0,
    "total_remaning_parcels" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_logs" (
    "id" SERIAL NOT NULL,
    "delivery_id" INTEGER NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'scheduled',
    "description" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "assigned_facility_id" INTEGER,
    "role" "UserRole" NOT NULL DEFAULT 'courier',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "couriers" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "phone_number" VARCHAR(20) NOT NULL,
    "vehicle_type" VARCHAR(50) NOT NULL,
    "status" "CourierStatus" NOT NULL DEFAULT 'available',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "couriers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courier_logs" (
    "id" SERIAL NOT NULL,
    "courier_id" INTEGER NOT NULL,
    "status" "CourierStatus" NOT NULL DEFAULT 'available',
    "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "courier_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "api_key" TEXT NOT NULL,
    "api_secret" TEXT NOT NULL,
    "webhook_url" TEXT NOT NULL,
    "webhook_secret" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_numbers" (
    "id" SERIAL NOT NULL,
    "number" VARCHAR(50) NOT NULL,
    "client_id" INTEGER,
    "is_assigned" BOOLEAN NOT NULL DEFAULT false,
    "assigned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracking_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" SERIAL NOT NULL,
    "client_id" INTEGER NOT NULL,
    "external_facility_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "contact_number" TEXT NOT NULL,
    "street_address" TEXT NOT NULL,
    "barangay_id" TEXT NOT NULL,
    "location" geometry(Point, 4326),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "contactNumber" TEXT NOT NULL,
    "street_address" TEXT NOT NULL,
    "barangay_id" TEXT NOT NULL,
    "location" geometry(Point, 4326),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcels" (
    "id" SERIAL NOT NULL,
    "tracking_number" VARCHAR(50) NOT NULL,
    "external_order_id" TEXT,
    "store_id" INTEGER,
    "customer_id" INTEGER,
    "weight_grams" INTEGER NOT NULL,
    "length_cm" DOUBLE PRECISION NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "width_cm" DOUBLE PRECISION NOT NULL,
    "calculated_cbm" DOUBLE PRECISION NOT NULL,
    "declared_value" DECIMAL(10,2) NOT NULL,
    "shipping_service_type" "ShippingServiceType" NOT NULL DEFAULT 'regular',
    "origin_sector_id" INTEGER NOT NULL,
    "current_sector_id" INTEGER,
    "destination_sector_id" INTEGER NOT NULL,
    "origin_facility_id" INTEGER,
    "current_facility_id" INTEGER,
    "destination_facility_id" INTEGER,
    "sorting_code" VARCHAR(50) NOT NULL,
    "routing_pipeline" TEXT NOT NULL,
    "recipient_name" TEXT NOT NULL,
    "recipient_phone" TEXT NOT NULL,
    "recipient_address" TEXT NOT NULL,
    "recipient_barangay_id" TEXT NOT NULL,
    "recipient_location" geometry(Point, 4326),
    "handoff_type" "HandoffType" NOT NULL DEFAULT 'undecided',
    "assigned_courier_id" INTEGER,
    "status" "parcel_status" NOT NULL DEFAULT 'pending_pickup',
    "manifest_id" INTEGER,
    "linehaul_id" INTEGER,
    "delivery_id" INTEGER,
    "container_barcode_id" INTEGER,
    "sorting_batch_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcel_logs" (
    "id" SERIAL NOT NULL,
    "parcel_id" INTEGER NOT NULL,
    "status" "parcel_status" NOT NULL,
    "description" TEXT NOT NULL,
    "facility_id" INTEGER,
    "courier_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcel_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcel_audit_logs" (
    "id" SERIAL NOT NULL,
    "parcel_id" INTEGER NOT NULL,
    "weight_grams" INTEGER NOT NULL,
    "length_cm" DOUBLE PRECISION NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "width_cm" DOUBLE PRECISION NOT NULL,
    "calculated_cbm" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcel_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcel_facility_pipelines" (
    "id" SERIAL NOT NULL,
    "parcel_id" INTEGER NOT NULL,
    "facility_id" INTEGER NOT NULL,
    "sequence_order" INTEGER NOT NULL DEFAULT 1,
    "status" "PipelineStatus" NOT NULL DEFAULT 'incoming',
    "arrived_at" TIMESTAMP(3),
    "departed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parcel_facility_pipelines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_profiles" (
    "id" SERIAL NOT NULL,
    "brand" VARCHAR(50) NOT NULL,
    "model_name" VARCHAR(50) NOT NULL,
    "variant" VARCHAR(50) NOT NULL,
    "max_weight_capacity_g" INTEGER NOT NULL,
    "max_usable_volume_cbm" DOUBLE PRECISION NOT NULL,
    "allocation_volume_target" DOUBLE PRECISION NOT NULL,
    "length_mm" INTEGER NOT NULL,
    "width_mm" INTEGER NOT NULL,
    "height_mm" INTEGER NOT NULL,
    "type" "VehicleType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_vehicles" (
    "id" SERIAL NOT NULL,
    "vehicle_profile_id" INTEGER NOT NULL,
    "assigned_facility_id" INTEGER,
    "status" "PhysicalVehicleStatus" NOT NULL DEFAULT 'available',
    "plate_number" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "physical_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_vehicle_logs" (
    "id" SERIAL NOT NULL,
    "physical_vehicle_id" INTEGER NOT NULL,
    "status" "PhysicalVehicleStatus" NOT NULL DEFAULT 'available',
    "logged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "physical_vehicle_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_location_logs" (
    "id" SERIAL NOT NULL,
    "physical_vehicle_id" INTEGER NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_location_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sectors_code_key" ON "sectors"("code");

-- CreateIndex
CREATE UNIQUE INDEX "connected_facilities_facility_id_connected_to_facility_id_key" ON "connected_facilities"("facility_id", "connected_to_facility_id");

-- CreateIndex
CREATE UNIQUE INDEX "facility_schedules_facility_id_key" ON "facility_schedules"("facility_id");

-- CreateIndex
CREATE UNIQUE INDEX "transit_matrices_origin_facility_id_destination_facility_id_key" ON "transit_matrices"("origin_facility_id", "destination_facility_id");

-- CreateIndex
CREATE UNIQUE INDEX "manifests_fleet_transport_id_key" ON "manifests"("fleet_transport_id");

-- CreateIndex
CREATE UNIQUE INDEX "manifests_code_key" ON "manifests"("code");

-- CreateIndex
CREATE UNIQUE INDEX "linehauls_fleet_transport_id_key" ON "linehauls"("fleet_transport_id");

-- CreateIndex
CREATE UNIQUE INDEX "linehauls_code_key" ON "linehauls"("code");

-- CreateIndex
CREATE UNIQUE INDEX "containers_target_sector_id_key" ON "containers"("target_sector_id");

-- CreateIndex
CREATE UNIQUE INDEX "container_barcodes_code_key" ON "container_barcodes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_fleet_transport_id_key" ON "deliveries"("fleet_transport_id");

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_code_key" ON "deliveries"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "couriers_user_id_key" ON "couriers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "couriers_phone_number_key" ON "couriers"("phone_number");

-- CreateIndex
CREATE UNIQUE INDEX "clients_name_key" ON "clients"("name");

-- CreateIndex
CREATE UNIQUE INDEX "clients_api_key_key" ON "clients"("api_key");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_numbers_number_key" ON "tracking_numbers"("number");

-- CreateIndex
CREATE UNIQUE INDEX "stores_client_id_external_facility_id_key" ON "stores"("client_id", "external_facility_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_user_id_key" ON "customers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "parcels_tracking_number_key" ON "parcels"("tracking_number");

-- CreateIndex
CREATE UNIQUE INDEX "parcels_external_order_id_key" ON "parcels"("external_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "parcel_audit_logs_parcel_id_key" ON "parcel_audit_logs"("parcel_id");

-- CreateIndex
CREATE UNIQUE INDEX "parcel_facility_pipelines_parcel_id_facility_id_status_key" ON "parcel_facility_pipelines"("parcel_id", "facility_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "physical_vehicles_plate_number_key" ON "physical_vehicles"("plate_number");

-- AddForeignKey
ALTER TABLE "provinces" ADD CONSTRAINT "provinces_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cities" ADD CONSTRAINT "cities_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sectors" ADD CONSTRAINT "sectors_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "barangays" ADD CONSTRAINT "barangays_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "barangays" ADD CONSTRAINT "barangays_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connected_facilities" ADD CONSTRAINT "connected_facilities_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connected_facilities" ADD CONSTRAINT "connected_facilities_connected_to_facility_id_fkey" FOREIGN KEY ("connected_to_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_schedules" ADD CONSTRAINT "facility_schedules_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "network_legs" ADD CONSTRAINT "network_legs_source_facility_id_fkey" FOREIGN KEY ("source_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "network_legs" ADD CONSTRAINT "network_legs_destination_facility_id_fkey" FOREIGN KEY ("destination_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transit_matrices" ADD CONSTRAINT "transit_matrices_origin_facility_id_fkey" FOREIGN KEY ("origin_facility_id") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transit_matrices" ADD CONSTRAINT "transit_matrices_destination_facility_id_fkey" FOREIGN KEY ("destination_facility_id") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_transports" ADD CONSTRAINT "fleet_transports_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_transports" ADD CONSTRAINT "fleet_transports_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "couriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_transports" ADD CONSTRAINT "fleet_transports_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "physical_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fleet_transports" ADD CONSTRAINT "fleet_transports_network_leg_id_fkey" FOREIGN KEY ("network_leg_id") REFERENCES "network_legs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manifests" ADD CONSTRAINT "manifests_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manifests" ADD CONSTRAINT "manifests_fleet_transport_id_fkey" FOREIGN KEY ("fleet_transport_id") REFERENCES "fleet_transports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manifest_logs" ADD CONSTRAINT "manifest_logs_manifest_id_fkey" FOREIGN KEY ("manifest_id") REFERENCES "manifests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linehauls" ADD CONSTRAINT "linehauls_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linehauls" ADD CONSTRAINT "linehauls_fleet_transport_id_fkey" FOREIGN KEY ("fleet_transport_id") REFERENCES "fleet_transports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linehaul_logs" ADD CONSTRAINT "linehaul_logs_linehaul_id_fkey" FOREIGN KEY ("linehaul_id") REFERENCES "linehauls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sorting_batches" ADD CONSTRAINT "sorting_batches_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sorting_batch_logs" ADD CONSTRAINT "sorting_batch_logs_sorting_batch_id_fkey" FOREIGN KEY ("sorting_batch_id") REFERENCES "sorting_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "containers" ADD CONSTRAINT "containers_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "container_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "containers" ADD CONSTRAINT "containers_current_facility_id_fkey" FOREIGN KEY ("current_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "containers" ADD CONSTRAINT "containers_next_facility_id_fkey" FOREIGN KEY ("next_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "containers" ADD CONSTRAINT "containers_target_sector_id_fkey" FOREIGN KEY ("target_sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_barcodes" ADD CONSTRAINT "container_barcodes_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_barcodes" ADD CONSTRAINT "container_barcodes_sorting_batch_id_fkey" FOREIGN KEY ("sorting_batch_id") REFERENCES "sorting_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_barcodes" ADD CONSTRAINT "container_barcodes_fleet_transport_id_fkey" FOREIGN KEY ("fleet_transport_id") REFERENCES "fleet_transports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "container_barcode_logs" ADD CONSTRAINT "container_barcode_logs_barcode_id_fkey" FOREIGN KEY ("barcode_id") REFERENCES "container_barcodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_fleet_transport_id_fkey" FOREIGN KEY ("fleet_transport_id") REFERENCES "fleet_transports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_logs" ADD CONSTRAINT "delivery_logs_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_assigned_facility_id_fkey" FOREIGN KEY ("assigned_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "couriers" ADD CONSTRAINT "couriers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courier_logs" ADD CONSTRAINT "courier_logs_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "couriers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_numbers" ADD CONSTRAINT "tracking_numbers_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_barangay_id_fkey" FOREIGN KEY ("barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_tracking_number_fkey" FOREIGN KEY ("tracking_number") REFERENCES "tracking_numbers"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_origin_sector_id_fkey" FOREIGN KEY ("origin_sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_current_sector_id_fkey" FOREIGN KEY ("current_sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_destination_sector_id_fkey" FOREIGN KEY ("destination_sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_origin_facility_id_fkey" FOREIGN KEY ("origin_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_current_facility_id_fkey" FOREIGN KEY ("current_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_destination_facility_id_fkey" FOREIGN KEY ("destination_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_recipient_barangay_id_fkey" FOREIGN KEY ("recipient_barangay_id") REFERENCES "barangays"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_assigned_courier_id_fkey" FOREIGN KEY ("assigned_courier_id") REFERENCES "couriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_manifest_id_fkey" FOREIGN KEY ("manifest_id") REFERENCES "manifests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_linehaul_id_fkey" FOREIGN KEY ("linehaul_id") REFERENCES "linehauls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_container_barcode_id_fkey" FOREIGN KEY ("container_barcode_id") REFERENCES "container_barcodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_sorting_batch_id_fkey" FOREIGN KEY ("sorting_batch_id") REFERENCES "sorting_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_logs" ADD CONSTRAINT "parcel_logs_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_logs" ADD CONSTRAINT "parcel_logs_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_logs" ADD CONSTRAINT "parcel_logs_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "couriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_audit_logs" ADD CONSTRAINT "parcel_audit_logs_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_facility_pipelines" ADD CONSTRAINT "parcel_facility_pipelines_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcel_facility_pipelines" ADD CONSTRAINT "parcel_facility_pipelines_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_vehicles" ADD CONSTRAINT "physical_vehicles_vehicle_profile_id_fkey" FOREIGN KEY ("vehicle_profile_id") REFERENCES "vehicle_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_vehicles" ADD CONSTRAINT "physical_vehicles_assigned_facility_id_fkey" FOREIGN KEY ("assigned_facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_vehicle_logs" ADD CONSTRAINT "physical_vehicle_logs_physical_vehicle_id_fkey" FOREIGN KEY ("physical_vehicle_id") REFERENCES "physical_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_location_logs" ADD CONSTRAINT "vehicle_location_logs_physical_vehicle_id_fkey" FOREIGN KEY ("physical_vehicle_id") REFERENCES "physical_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
