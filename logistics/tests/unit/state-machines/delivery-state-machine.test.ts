import { DeliveryStatus } from '@prisma/client'
import { describe, expect, test } from 'vitest'
import {
  canDeliveryTransitionTo,
  assertDeliveryTransition,
  generateDeliveryEventDescription
} from '#modules/deliveries/state-machine.js'

describe('Delivery State Machine Matrix', () => {
  describe('canDeliveryTransitionTo()', () => {
    test('allows valid transitions from Scheduled', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Distributing
        )
      ).toBe(true)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Cancelled
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Scheduled', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Completed
        )
      ).toBe(false)
    })

    test('allows valid transitions from Distributing', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Distributing,
          DeliveryStatus.Scheduled
        )
      ).toBe(true)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Distributing,
          DeliveryStatus.Completed
        )
      ).toBe(true)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Distributing,
          DeliveryStatus.Cancelled
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Distributing', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Distributing,
          DeliveryStatus.Distributing
        )
      ).toBe(false)
    })

    test('Completed (Terminal State)', () => {
      expect(DeliveryStatus.Completed).toBe(DeliveryStatus.Completed)
    })

    test('rejects invalid transitions from Completed (Terminal State)', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Completed,
          DeliveryStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Completed,
          DeliveryStatus.Distributing
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Completed,
          DeliveryStatus.Completed
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Completed,
          DeliveryStatus.Cancelled
        )
      ).toBe(false)
    })

    test('Cancelled (Terminal State)', () => {
      expect(DeliveryStatus.Cancelled).toBe(DeliveryStatus.Cancelled)
    })

    test('rejects invalid transitions from Cancelled (Terminal State)', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Cancelled,
          DeliveryStatus.Scheduled
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Cancelled,
          DeliveryStatus.Distributing
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Cancelled,
          DeliveryStatus.Completed
        )
      ).toBe(false)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Cancelled,
          DeliveryStatus.Cancelled
        )
      ).toBe(false)
    })

    test('allows full happy path from Scheduled -> Distributing -> Completed', () => {
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Distributing
        )
      ).toBe(true)
      expect(
        canDeliveryTransitionTo(
          DeliveryStatus.Distributing,
          DeliveryStatus.Completed
        )
      ).toBe(true)
    })
  })

  describe('assertDeliveryTransition()', () => {
    test('does not throw an error on valid transition', () => {
      expect(() => {
        assertDeliveryTransition(
          DeliveryStatus.Scheduled,
          DeliveryStatus.Distributing,
          'DEL-001'
        )
        assertDeliveryTransition(
          DeliveryStatus.Distributing,
          DeliveryStatus.Completed,
          'DEL-001'
        )
      }).not.toThrow()
    })

    test('throws a descriptive domain error on invalid transition', () => {
      expect(() => {
        assertDeliveryTransition(
          DeliveryStatus.Completed,
          DeliveryStatus.Distributing,
          'DEL-001'
        )
      }).toThrow(
        "Invalid State Transition: Delivery 'DEL-001' cannot transition from 'Completed' to 'Distributing'."
      )

      expect(() => {
        assertDeliveryTransition(
          DeliveryStatus.Distributing,
          DeliveryStatus.Distributing,
          'DEL-001'
        )
      }).toThrow(
        "Invalid State Transition: Delivery 'DEL-001' cannot transition from 'Distributing' to 'Distributing'."
      )
    })
  })

  describe('Delivery Event Description Generator', () => {
    test('generates correct description for Scheduled with sector code', () => {
      const desc = generateDeliveryEventDescription({
        status: DeliveryStatus.Scheduled,
        sectorCode: 'SEC-03-BUL'
      })
      expect(desc).toBe(
        'Last-mile delivery run for sector SEC-03-BUL has been scheduled.'
      )

      const descMinimal = generateDeliveryEventDescription({
        status: DeliveryStatus.Scheduled
      })
      expect(descMinimal).toBe('Last-mile delivery run has been scheduled.')
    })

    test('generates correct description for Distributing with parcels and weight', () => {
      const desc = generateDeliveryEventDescription({
        status: DeliveryStatus.Distributing,
        totalParcels: 35,
        currentWeightGrams: 24500
      })
      expect(desc).toBe(
        'Delivery vehicle is currently being loaded with 35 parcels (24500g).'
      )

      const descMinimal = generateDeliveryEventDescription({
        status: DeliveryStatus.Distributing
      })
      expect(descMinimal).toBe(
        'Delivery vehicle is currently being loaded with multiple parcels (0g).'
      )
    })

    test('generates correct description for Completed with total delivered count', () => {
      const desc = generateDeliveryEventDescription({
        status: DeliveryStatus.Completed,
        totalDelivered: 32
      })
      expect(desc).toBe(
        'Delivery run successfully completed. 32 parcels dropped off.'
      )

      const descMinimal = generateDeliveryEventDescription({
        status: DeliveryStatus.Completed
      })
      expect(descMinimal).toBe('Delivery run successfully completed. ')
    })
  })
})
