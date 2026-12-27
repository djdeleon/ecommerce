import { ContainerStatus } from '@prisma/client'

/**
 * Define allowed state transitions map for Container Barcode Lifecycle
 */
const CONTAINER_BARCODE_TRANSITION_MATRIX: Record<
  ContainerStatus,
  ContainerStatus[]
> = {
  [ContainerStatus.Open]: [ContainerStatus.Full, ContainerStatus.Sealed],
  [ContainerStatus.Full]: [ContainerStatus.Sealed, ContainerStatus.Open],
  [ContainerStatus.Sealed]: [ContainerStatus.InCargo, ContainerStatus.Open], // Allow re-opening if sealed by mistake
  [ContainerStatus.InCargo]: [ContainerStatus.Delivered],
  [ContainerStatus.Delivered]: [ContainerStatus.Unbagged],
  [ContainerStatus.Unbagged]: []
}

/**
 * Pure function to validate if a transition from current status to target status is legal.
 */
export function canContainerBarcodeTransitionTo(
  currentStatus: ContainerStatus,
  targetStatus: ContainerStatus
): boolean {
  const allowedNextStates =
    CONTAINER_BARCODE_TRANSITION_MATRIX[currentStatus] || []
  return allowedNextStates.includes(targetStatus)
}

/**
 * Helper that throws a clean domain error if transition is invalid.
 */
export function assertContainerBarcodeTransition(
  currentStatus: ContainerStatus,
  targetStatus: ContainerStatus,
  barcodeCode: string
) {
  if (!canContainerBarcodeTransitionTo(currentStatus, targetStatus)) {
    throw new Error(
      `Invalid State Transition: Container Barcode '${barcodeCode}' cannot transition from '${currentStatus}' to '${targetStatus}'.`
    )
  }
}

type ContainerBarcodeEventPayload =
  | { status: 'Open'; facilityName?: string }
  | { status: 'Full'; totalParcels?: number; totalWeightGrams?: number }
  | { status: 'Sealed'; barcodeCode?: string; sealedAt?: Date }
  | { status: 'InCargo'; transportCode?: string; vehiclePlate?: string }
  | { status: 'Delivered'; facilityName?: string }
  | { status: 'Unbagged'; facilityName?: string }

export function generateContainerBarcodeEventDescription(
  payload: ContainerBarcodeEventPayload
): string {
  switch (payload.status) {
    case ContainerStatus.Open:
      return `Container barcode has been created and is open for parcel consolidation${payload.facilityName ? ` at ${payload.facilityName}` : ''}.`

    case ContainerStatus.Full:
      return `Container barcode has reached capacity limit with ${payload.totalParcels ?? 'multiple'} parcels (${payload.totalWeightGrams ?? 0}g) and is ready for sealing.`

    case ContainerStatus.Sealed:
      return `Container barcode ${payload.barcodeCode ?? ''} has been securely sealed and is ready for transit.`

    case ContainerStatus.InCargo:
      return `Container barcode has been loaded into cargo transport${payload.transportCode ? ` (${payload.transportCode})` : ''}${payload.vehiclePlate ? ` using vehicle ${payload.vehiclePlate}` : ''}.`

    case ContainerStatus.Delivered:
      return `Container barcode has arrived and been received successfully at destination facility${payload.facilityName ? ` (${payload.facilityName})` : ''}.`

    case ContainerStatus.Unbagged:
      return `Container barcode contents have been unbagged and processed for sorting/last-mile delivery at ${payload.facilityName ?? 'Facility Hub'}.`

    default:
      return 'Container barcode processing state updated.'
  }
}
