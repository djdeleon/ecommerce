import { ParcelStatus } from '@prisma/client'

/**
 * Define allowed state transitions map for Parcel Status Lifecycle (Happy Path & Exceptions)
 */
/**
 * How to find the Routes for the Sender and Receiver Coordinates
 * - From Sender LocalBranch, do the Vertical Search up to its Parent Node.
 * - From Receiver LocalBranch, do the same Vertical Search
 * - If both is under the same Parent Node, the route is traced.
 * - If not then do the Horizontal Search (Parent to its connected Parent Nodes)
 * - - The horizontal search query will happen on the Network Leg
 * - I think we can add another column in the Facility Table called Root Node.
 * - - So it is going to have Parent Node (parent_id) and Root Node (root_node)
 */
/**
 * Routing Type
 * - I think we can do this statically.
 * - For example, to determine if the TransitMode is RoRo, we can add key_area field on the Facility Table
 * - - Luzon (North Luzon, South Luzon), Visayas, Mindanao
 * - NETWORK LEG is the one responsible here
 * - - Two Ways to connect Facility A to Facility B
 * - - - Manual (Seed Backend)
 * - - - Automatic (Admin Frontend UI)
 * - - - - Dropdown for Facility A
 * - - - - Dropdown for Facility B
 * - - - - Dropdown for Vehicle Profile (Car, Truck)
 * - - - - Button "Connect Facility"
 * - - - - - OSRM is triggered, if the JSON Response contains of "mode": "ferry", this is stored in a column in Network Leg
 * - - - - - - The Column name is segment_metadata so we can store something like this
 *
 * - we can add macro_group in the Facility Table
 * - North Luzon, South Luzon, Western Visayas, Central Visayas, Eastern Visayas, Northern Mindanao, Southern Mindanao
 * - - Then we can have Transition Routing Type similar to Transition State
 * NorthLuzon
 * - [NorthLuzon]: [NorthLuzon, SouthLuzon] = LandShuttle
 *
 * WesternVisayas
 * - [WesternVisayas]: [WesternVisayas] = LandShuttle
 * - [WesternVisayas]: [CentralVisayas, EasternVisayas, SouthernLuzon, CentralLuzon, NorthernLuzon, Northern Mindanao, Southern Mindanao] = RoRo
 * - [WesternVisayas]: [Japan] = AirFreight
 *
 * CentralVisayas
 * - [CentralVisayas]: [CentralVisayas] = LandShuttle
 * - [CentralVisayas]: [WesternVisayas, EasternVisayas, SouthernLuzon, CentralLuzon, NorthernLuzon, Northern Mindanao, Southern Mindanao] = RoRo
 * - [CentralVisayas]: [Japan] = AirFreight
 *
 * EasternVisayas
 * - [EasternVisayas]: [EasternVisayas] = LandShuttle
 * - [EasternVisayas]: [WesternVisayas, CentralVisayas, SouthernLuzon, CentralLuzon, NorthernLuzon, Northern Mindanao, Southern Mindanao] = RoRo
 * - [EasternVisayas]: [Japan] = AirFreight
 *
 * Palawan (Special Case)
 * - [Palawan]: [Palawan] = LandShuttle
 * - [Palawan]: [Mindoro, Marinduque, Northern Mindanao, Southern Mindanao] = Roro
 *
 * Mindoro (Special Case)
 *
 * Marinduque (Special Case)
 */
/**
 * What if we plan a PARCEL_TRANSITION_MATRIX based on its cases? So this way it is organized and we know what to expect making the parcel status deterministic
 * - I think based on the RoutingPipelineCache
 * - - I think we have to add a RoutingType column on the Parcel table
 * - - - so for the RouteingPipelineCache ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01") its RoutingType would be "Three Way"
 * - - - - and based on the Three Way Routing Type we can predict the Parcel Status Matrix for it
 * Three Way Routing Type Happy Path LIfecycle ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
 * [DistributionCenter, MegaGateway] to [DistributionCenter, MegaGateway] to Local Branch
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]
 * - - Booked -> PendingPickup -> ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [Online] - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn, Online] - HandoffType [CourierPickup]
 * - - ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 * Local Branch to [DistributionCenter, MegaGateway] to [DistributionCenter, MegaGateway]
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub  -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtHub -> Sorting -> Bagged -> InCargo -> DepartedFromHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 *
 * Two Way Routing Type Happy Path LIfecycle
 * Mega Gateway to Local Branch
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]
 * - - Booked -> PendingPickup -> ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [Online] - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn, Online] - HandoffType [CourierPickup]
 * - - ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 * [Distribution Center to Mega Gateway, Mega Gateway to Distribution Center]
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]
 * - - Booked -> PendingPickup -> ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [Online] - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn, Online] - HandoffType [CourierPickup]
 * - - ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 * Local Branch to [Distribution Center, Mega Gateway]
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]
 * - - Booked -> PendingPickup -> ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [Online] - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn, Online] - HandoffType [CourierPickup]
 * - - ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Sorting -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 * Local Branch to Local Branch
 * - Ecommerce Client Vendor (sender) - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Ecommerce Client Vendor (sender) - HandoffType [CourierPickup]
 * - - Booked -> PendingPickup -> ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn] - HandoffType [SenderDropoff]
 * - - Booked -> DroppedAtOriginHub -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 * - Customer Platform (sender) [WalkIn, Online] - HandoffType [CourierPickup]
 * - - ReadyForPickup -> PickedUp -> ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub -> ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
 *
 * Four Way Routing (Origin Hub -> Facility Hub -> Facility Hub -> Destination Hub)
 *
 */
const PARCEL_TRANSITION_MATRIX: Record<ParcelStatus, ParcelStatus[]> = {
  [ParcelStatus.Booked]: [
    ParcelStatus.ReadyForPickup,
    ParcelStatus.DroppedAtOriginHub
  ],

  [ParcelStatus.DroppedAtOriginHub]: [
    // For Distribution Center and Mega Gateway Facilities [Automatic Sorting]
    ParcelStatus.Sorting,

    // For Local Branch Facilities [Manual Sorting]
    ParcelStatus.Bagged
  ],

  // First-Mile Lifecycle
  [ParcelStatus.PendingPickup]: [
    ParcelStatus.ReadyForPickup,
    ParcelStatus.Rejected
  ],
  [ParcelStatus.ReadyForPickup]: [ParcelStatus.PickedUp, ParcelStatus.Rejected],
  [ParcelStatus.PickedUp]: [ParcelStatus.ArrivedAtOriginHub],
  [ParcelStatus.ArrivedAtOriginHub]: [ParcelStatus.Offloaded],
  /**
   * TODO:
   * I am thinking of adding Loose Parcel Status for Linehaul
   * - when the containers arrive at destination hub it is set to Delivered and the parcels are set to Offload
   * - - if I set the Container Barcodes to Unbagged, the side effect of it to the Parcels will be the Loose
   * 
   * is this also the same concern for Manifest?
   * - I don't think so, because when the vehicle returns, the manifest is already set to Completed and the allocated Parcels are set to ArrivedAtOriginHub
   * - - ArrivedAtOriginHub already tells us that the parcels are sitting in the hub waiting for some change.
   * - I think the Offloaded Parcel and Offload Fleet Transport is overlapping.
   * - - when the
   */
  [ParcelStatus.Offloaded]: [
    // For Distribution Center and Mega Gateway Facilities [Automatic Sorting]
    ParcelStatus.Sorting,

    // For Local Branch Facilities [Manual Sorting]
    ParcelStatus.Bagged
  ],
  [ParcelStatus.Sorting]: [ParcelStatus.Bagged],
  [ParcelStatus.Bagged]: [
    ParcelStatus.InCargo,
    ParcelStatus.DepartedFromOriginHub,
    ParcelStatus.DepartedFromHub
  ],
  [ParcelStatus.InCargo]: [
    ParcelStatus.DepartedFromOriginHub,
    ParcelStatus.DepartedFromHub,
    ParcelStatus.OutForDelivery
  ],
  [ParcelStatus.DepartedFromOriginHub]: [
    ParcelStatus.ArrivedAtHub,
    ParcelStatus.ArrivedAtDestinationHub,
    ParcelStatus.Sorting
  ],
  [ParcelStatus.DepartedFromHub]: [
    ParcelStatus.ArrivedAtHub,
    ParcelStatus.ArrivedAtDestinationHub
  ],
  [ParcelStatus.OutForDelivery]: [
    ParcelStatus.Delivered,
    ParcelStatus.FailedDelivery,
    ParcelStatus.Rejected
  ],

  // Mid-Mile Lifecycle
  [ParcelStatus.ArrivedAtHub]: [ParcelStatus.Sorting],

  [ParcelStatus.ArrivedAtDestinationHub]: [ParcelStatus.OutForDelivery],

  // Last-Mile Lifecycle
  [ParcelStatus.FailedDelivery]: [
    ParcelStatus.OutForDelivery,
    ParcelStatus.Rejected
  ],
  [ParcelStatus.Delivered]: [],
  [ParcelStatus.Rejected]: []
}

/**
 * Pure function to validate if a transition from current status to target status is legal.
 */
export function canParcelTransitionTo(
  currentStatus: ParcelStatus,
  targetStatus: ParcelStatus
): boolean {
  const allowedNextStates = PARCEL_TRANSITION_MATRIX[currentStatus] || []
  return allowedNextStates.includes(targetStatus)
}

/**
 * Helper that throws a clean domain error if transition is invalid.
 */
export function assertParcelTransition(
  currentStatus: ParcelStatus,
  targetStatus: ParcelStatus,
  trackingNumber: string
) {
  if (!canParcelTransitionTo(currentStatus, targetStatus)) {
    throw new Error(
      `Invalid State Transition: Parcel '${trackingNumber}' cannot transition from '${currentStatus}' to '${targetStatus}'.`
    )
  }
}

export type TrackingEventPayload =
  | { status: 'Booked' }
  | { status: 'ReadyForPickup' }
  | { status: 'PickedUp'; courierName?: string; plateNumber?: string }
  | { status: 'ArrivedAtOriginHub'; hubName?: string }
  | { status: 'DroppedAtOriginHub'; hubName?: string }
  | { status: 'DepartedFromOriginHub'; hubName?: string }
  | { status: 'ArrivedAtHub'; hubName?: string }
  | { status: 'Offloaded'; hubName?: string }
  | { status: 'Sorting'; hubName?: string }
  | { status: 'Bagged'; bagCode?: string; hubName?: string }
  | { status: 'InCargo'; hubName?: string }
  | { status: 'DepartedFromHub'; hubName?: string }
  | { status: 'ArrivedAtDestinationHub'; hubName?: string }
  | { status: 'OutForDelivery'; courierName?: string }
  | { status: 'Delivered'; recipientName: string }
  | { status: 'FailedDelivery'; reason?: string }
  | { status: 'Rejected'; reason?: string }

export function generateParcelEventDescription(payload: TrackingEventPayload) {
  switch (payload.status) {
    case ParcelStatus.Booked:
      return 'Parcel order created. Awaiting package preparation by the merchant.'

    case ParcelStatus.ReadyForPickup:
      return 'Parcel has been packed and is awaiting courier pickup.'

    case ParcelStatus.PickedUp:
      return `Parcel successfully picked up by courier${payload.courierName ? ` (${payload.courierName}${payload.plateNumber ? ` - ${payload.plateNumber}` : ''})` : ''}.`

    case ParcelStatus.ArrivedAtOriginHub:
      return `Parcel has arrived at origin facility: ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.DroppedAtOriginHub:
      return `Parcel has been dropped off at origin facility: ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.DepartedFromOriginHub:
      return `Parcel has departed from origin facility (${payload.hubName ?? 'Mega Gateway'}) and is en route to the transit network.`

    case ParcelStatus.ArrivedAtHub:
      return `Parcel has arrived and is undergoing processing at transit facility: ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.Offloaded:
      return `Parcel has been offloaded at facility: ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.Sorting:
      return `Parcel has completed sorting operations and departed from ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.Bagged:
      return `Parcel has been securely consolidated into master bag${payload.bagCode ? ` (${payload.bagCode})` : ''} at ${payload.hubName ?? 'FSTFY Facility Hub'} and is awaiting dispatch.`

    case ParcelStatus.InCargo:
      return `Parcel has been loaded into cargo at ${payload.hubName ?? 'FSTFY Facility Hub'} and is ready for transit.`

    case ParcelStatus.DepartedFromHub:
      return `Parcel has departed from: ${payload.hubName ?? 'FSTFY Facility Hub'}.`

    case ParcelStatus.ArrivedAtDestinationHub:
      return `Parcel has arrived at destination branch (${payload.hubName ?? 'FSTFY Facility Hub'}) and is being prepared for last-mile delivery.`

    case ParcelStatus.OutForDelivery:
      return `Parcel is out for delivery. Assigned courier${payload.courierName ? ` (${payload.courierName})` : ''} is on the way to complete drop-off today.`

    case ParcelStatus.Delivered:
      return `Parcel has been delivered successfully${payload.recipientName ? ` to ${payload.recipientName}` : ''}.`

    case ParcelStatus.FailedDelivery:
      return `Delivery attempt unsuccessful. Reason: ${payload.reason}. A retry will be scheduled.`

    case ParcelStatus.Rejected:
      return `Parcel rejected by facility/courier. Reason: ${payload.reason}. Order returning to merchant.`

    default:
      return 'Parcel processing state updated.'
  }
}
