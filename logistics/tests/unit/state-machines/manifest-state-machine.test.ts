import { ManifestStatus } from '@prisma/client'
import { describe, expect, test } from 'vitest'
import {
  canManifestTransitionTo,
  assertManifestTransition,
  generateManifestEventDescription
} from '#modules/manifests/state-machine.js'

describe('Manifest State Machine Matrix', () => {
  describe('canManifestTransitionTo()', () => {
    test('allows valid transitions from Scheduled', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Scheduled,
          ManifestStatus.Accumulating
        )
      ).toBe(true)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Scheduled,
          ManifestStatus.Cancelled
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Scheduled', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Scheduled,
          ManifestStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Scheduled,
          ManifestStatus.Completed
        )
      ).toBe(false)
    })

    test('allows valid transitions from Accumulating', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Accumulating,
          ManifestStatus.Scheduled
        )
      ).toBe(true)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Accumulating,
          ManifestStatus.Completed
        )
      ).toBe(true)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Accumulating,
          ManifestStatus.Cancelled
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Accumulating', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Accumulating,
          ManifestStatus.Accumulating
        )
      ).toBe(false)
    })

    test('Completed (Terminal State)', () => {
      expect(ManifestStatus.Completed).toBe(ManifestStatus.Completed)
    })

    test('rejects invalid transitions from Completed (Terminal State)', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Completed,
          ManifestStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Completed,
          ManifestStatus.Accumulating
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Completed,
          ManifestStatus.Completed
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Completed,
          ManifestStatus.Completed
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Completed,
          ManifestStatus.Cancelled
        )
      ).toBe(false)
    })

    test('Cancelled (Terminal State)', () => {
      expect(ManifestStatus.Cancelled).toBe(ManifestStatus.Cancelled)
    })

    test('rejects invalid transitions from Cancelled (Terminal State)', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Cancelled,
          ManifestStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Cancelled,
          ManifestStatus.Accumulating
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Cancelled,
          ManifestStatus.Completed
        )
      ).toBe(false)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Cancelled,
          ManifestStatus.Cancelled
        )
      ).toBe(false)
    })

    test('allows full happy path from Scheduled -> Accumulating -> Completed', () => {
      expect(
        canManifestTransitionTo(
          ManifestStatus.Scheduled,
          ManifestStatus.Accumulating
        )
      ).toBe(true)
      expect(
        canManifestTransitionTo(
          ManifestStatus.Accumulating,
          ManifestStatus.Completed
        )
      ).toBe(true)
    })
  })

  describe('assertManifestTransition()', () => {
    test('does not throw an error on valid transition', () => {
      expect(() => {
        assertManifestTransition(
          ManifestStatus.Scheduled,
          ManifestStatus.Accumulating,
          'MNF-20260331-001'
        )
        assertManifestTransition(
          ManifestStatus.Scheduled,
          ManifestStatus.Cancelled,
          'MNF-20260331-001'
        )
        assertManifestTransition(
          ManifestStatus.Accumulating,
          ManifestStatus.Completed,
          'MNF-20260331-001'
        )
        assertManifestTransition(
          ManifestStatus.Accumulating,
          ManifestStatus.Cancelled,
          'MNF-20260331-001'
        )
      }).not.toThrow()
    })

    test('throws a descriptive domain error on invalid transition', () => {
      expect(() => {
        assertManifestTransition(
          ManifestStatus.Completed,
          ManifestStatus.Accumulating,
          'MNF-20260331-001'
        )
      }).toThrow(
        "Invalid State Transition: Manifest 'MNF-20260331-001' cannot transition from 'Completed' to 'Accumulating'."
      )

      expect(() => {
        assertManifestTransition(
          ManifestStatus.Cancelled,
          ManifestStatus.Scheduled,
          'MNF-20260331-001'
        )
      }).toThrow(
        "Invalid State Transition: Manifest 'MNF-20260331-001' cannot transition from 'Cancelled' to 'Scheduled'."
      )

      expect(() => {
        assertManifestTransition(
          ManifestStatus.Cancelled,
          ManifestStatus.Accumulating,
          'MNF-20260331-001'
        )
      }).toThrow(
        "Invalid State Transition: Manifest 'MNF-20260331-001' cannot transition from 'Cancelled' to 'Accumulating'."
      )
    })
  })

  describe('Manifest Event Description Generator', () => {
    test('generates correct description for Scheduled with sector and transport code', () => {
      const desc = generateManifestEventDescription({
        status: ManifestStatus.Scheduled,
        sectorCode: 'SEC-01',
        transportCode: 'TR-100'
      })
      expect(desc).toBe(
        'Manifest has been scheduled for sector SEC-01 using transport TR-100.'
      )

      const descMinimal = generateManifestEventDescription({
        status: ManifestStatus.Scheduled
      })
      expect(descMinimal).toBe('Manifest has been scheduled.')
    })

    test('generates correct description for Accumulating with weight and volume', () => {
      const desc = generateManifestEventDescription({
        status: ManifestStatus.Accumulating,
        totalWeightGrams: 15000,
        totalVolumeCbm: 1.25
      })
      expect(desc).toBe(
        'Manifest is actively accumulating cargo (15000g, 1.25 cbm).'
      )

      const descMinimal = generateManifestEventDescription({
        status: ManifestStatus.Accumulating
      })
      expect(descMinimal).toBe('Manifest is actively accumulating cargo.')
    })

    test('generates correct description for Completed with manifest code', () => {
      const desc = generateManifestEventDescription({
        status: ManifestStatus.Completed,
        manifestCode: 'MNF-2026-001'
      })
      expect(desc).toBe(
        'Manifest MNF-2026-001 has completed loading/processing successfully.'
      )
    })

    test('generates correct description for Cancelled with reason', () => {
      const desc = generateManifestEventDescription({
        status: ManifestStatus.Cancelled,
        reason: 'Vehicle breakdown'
      })
      expect(desc).toBe('Manifest was cancelled. Reason: Vehicle breakdown.')

      const descDefaultReason = generateManifestEventDescription({
        status: ManifestStatus.Cancelled
      })
      expect(descDefaultReason).toBe(
        'Manifest was cancelled. Reason: Operational update.'
      )
    })
  })
})
