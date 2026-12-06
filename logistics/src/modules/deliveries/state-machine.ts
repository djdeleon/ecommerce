import { DeliveryStatus } from '@prisma/client'

/**
 * Define allowed state transitions map for Last-Mile Delivery Lifecycle
 */
const DELIVERY_TRANSITION_MATRIX: Record<DeliveryStatus, DeliveryStatus[]> = {
  [DeliveryStatus.Scheduled]: [
    DeliveryStatus.Distributing,
    DeliveryStatus.Cancelled
  ],
  [DeliveryStatus.Distributing]: [
    DeliveryStatus.Scheduled,
    DeliveryStatus.Completed,
    DeliveryStatus.Cancelled
  ],
  [DeliveryStatus.Completed]: [],
  [DeliveryStatus.Cancelled]: []
}

/**
 * Pure function to validate if a transition from current status to target status is legal.
 */
export function canDeliveryTransitionTo(
  currentStatus: DeliveryStatus,
  targetStatus: DeliveryStatus
): boolean {
  const allowedNextStates = DELIVERY_TRANSITION_MATRIX[currentStatus] || []
  return allowedNextStates.includes(targetStatus)
}

/**
 * Helper that throws a clean domain error if transition is invalid.
 */
export function assertDeliveryTransition(
  currentStatus: DeliveryStatus,
  targetStatus: DeliveryStatus,
  deliveryCode: string
) {
  if (!canDeliveryTransitionTo(currentStatus, targetStatus)) {
    const error = new Error(
      `Invalid State Transition: Delivery '${deliveryCode}' cannot transition from '${currentStatus}' to '${targetStatus}'.`
    ) as Error & { statusCode: number }
    error.statusCode = 400
    throw error
  }
}

type DeliveryEventPayload =
  | { status: 'Scheduled'; sectorCode?: string }
  | {
      status: 'Distributing'
      totalParcels?: number
      currentWeightGrams?: number
    }
  | { status: 'Completed'; totalDelivered?: number }
  | { status: 'Cancelled'; reason?: string }

export function generateDeliveryEventDescription(
  payload: DeliveryEventPayload
): string {
  switch (payload.status) {
    case DeliveryStatus.Scheduled:
      return `Last-mile delivery run${payload.sectorCode ? ` for sector ${payload.sectorCode}` : ''} has been scheduled.`

    case DeliveryStatus.Distributing:
      return `Delivery vehicle is currently being loaded with ${payload.totalParcels ?? 'multiple'} parcels (${payload.currentWeightGrams ?? 0}g).`

    case DeliveryStatus.Completed:
      return `Delivery run successfully completed. ${payload.totalDelivered ? `${payload.totalDelivered} parcels dropped off.` : ''}`

    case DeliveryStatus.Cancelled:
      return `Delivery was cancelled. Reason: ${payload.reason ?? 'Operational update'}.`

    default:
      return 'Delivery status updated.'
  }
}
