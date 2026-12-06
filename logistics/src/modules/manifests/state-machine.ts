import { ManifestStatus } from '@prisma/client'

/**
 * Define allowed state transitions map
 */
const MANIFEST_TRANSITION_MATRIX: Record<ManifestStatus, ManifestStatus[]> = {
  [ManifestStatus.Scheduled]: [
    ManifestStatus.Accumulating,
    ManifestStatus.Cancelled
  ],
  [ManifestStatus.Accumulating]: [
    ManifestStatus.Scheduled,
    ManifestStatus.Completed,
    ManifestStatus.Cancelled
  ],
  [ManifestStatus.Completed]: [],
  [ManifestStatus.Cancelled]: []
}

/**
 * Pure function to validate if a transition from current status to target status is legal.
 */
export function canManifestTransitionTo(
  currentStatus: ManifestStatus,
  targetStatus: ManifestStatus
): boolean {
  const allowedNextStates = MANIFEST_TRANSITION_MATRIX[currentStatus] || []
  return allowedNextStates.includes(targetStatus)
}

/**
 * Helper that throws a clean domain error if transition is invalid.
 */
export function assertManifestTransition(
  currentStatus: ManifestStatus,
  targetStatus: ManifestStatus,
  manifestCode: string
) {
  if (!canManifestTransitionTo(currentStatus, targetStatus)) {
    throw new Error(
      `Invalid State Transition: Manifest '${manifestCode}' cannot transition from '${currentStatus}' to '${targetStatus}'.`
    )
  }
}

type ManifestEventPayload =
  | { status: 'Scheduled'; sectorCode?: string; transportCode?: string }
  | {
      status: 'Accumulating'
      totalWeightGrams?: number
      totalVolumeCbm?: number
    }
  | { status: 'Completed'; manifestCode?: string }
  | { status: 'Cancelled'; reason?: string }

export function generateManifestEventDescription(
  payload: ManifestEventPayload
): string {
  switch (payload.status) {
    case ManifestStatus.Scheduled:
      return `Manifest has been scheduled${payload.sectorCode ? ` for sector ${payload.sectorCode}` : ''}${payload.transportCode ? ` using transport ${payload.transportCode}` : ''}.`

    case ManifestStatus.Accumulating:
      return `Manifest is actively accumulating cargo${payload.totalWeightGrams ? ` (${payload.totalWeightGrams}g` : ''}${payload.totalVolumeCbm ? `, ${payload.totalVolumeCbm} cbm)` : ''}.`

    case ManifestStatus.Completed:
      return `Manifest ${payload.manifestCode ?? ''} has completed loading/processing successfully.`

    case ManifestStatus.Cancelled:
      return `Manifest was cancelled. Reason: ${payload.reason ?? 'Operational update'}.`

    default:
      return 'Manifest status updated.'
  }
}
