import {
  canContainerBarcodeTransitionTo,
  assertContainerBarcodeTransition,
  generateContainerBarcodeEventDescription
} from '#modules/containers/container-barcode.state.js'
import { ContainerStatus } from '@prisma/client'
import { describe, expect, test } from 'vitest'

describe('Container Barcode State Machine Matrix', () => {
  describe('canContainerBarcodeTransitionTo()', () => {
    test('allows valid transitions from Open', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Full
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Sealed
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Open', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Open
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.InCargo
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Delivered
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Unbagged
        )
      ).toBe(false)
    })

    test('allows valid transitions from Full', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.Sealed
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.Open
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Full', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.Full
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.InCargo
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.Delivered
        )
      ).toBe(false)
    })

    test('allows valid transitions from Sealed', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.InCargo
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.Open
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Sealed', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.Sealed
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.Full
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.Delivered
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.Unbagged
        )
      ).toBe(false)
    })

    test('allows valid transitions from Delivered', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Unbagged
        )
      ).toBe(true)
    })

    test('rejects invalid transitions from Delivered', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Delivered
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Open
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Full
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Sealed
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.InCargo
        )
      ).toBe(false)
    })

    test('rejects invalid transitions from Unbagged (Terminal State)', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Unbagged,
          ContainerStatus.Open
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Unbagged,
          ContainerStatus.Full
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Unbagged,
          ContainerStatus.Sealed
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Unbagged,
          ContainerStatus.InCargo
        )
      ).toBe(false)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Unbagged,
          ContainerStatus.Delivered
        )
      ).toBe(false)
    })

    test('allows full happy path from Open -> Full -> Sealed -> InCargo -> Delivered -> Unbagged', () => {
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Open,
          ContainerStatus.Full
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Full,
          ContainerStatus.Sealed
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Sealed,
          ContainerStatus.InCargo
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.InCargo,
          ContainerStatus.Delivered
        )
      ).toBe(true)
      expect(
        canContainerBarcodeTransitionTo(
          ContainerStatus.Delivered,
          ContainerStatus.Unbagged
        )
      ).toBe(true)
    })
  })

  describe('assertContainerBarcodeTransition()', () => {
    test('does not throw an error on valid transition', () => {
      expect(() => {
        assertContainerBarcodeTransition(
          ContainerStatus.Open,
          ContainerStatus.Full,
          'CB-001'
        )
        assertContainerBarcodeTransition(
          ContainerStatus.Full,
          ContainerStatus.Sealed,
          'CB-001'
        )
        assertContainerBarcodeTransition(
          ContainerStatus.Sealed,
          ContainerStatus.InCargo,
          'CB-001'
        )
        assertContainerBarcodeTransition(
          ContainerStatus.InCargo,
          ContainerStatus.Delivered,
          'CB-001'
        )
        assertContainerBarcodeTransition(
          ContainerStatus.Delivered,
          ContainerStatus.Unbagged,
          'CB-001'
        )
      }).not.toThrow()
    })

    test('throws a descriptive domain error on invalid transition', () => {
      expect(() => {
        assertContainerBarcodeTransition(
          ContainerStatus.Delivered,
          ContainerStatus.Open,
          'CB-001'
        )
      }).toThrow(
        "Invalid State Transition: Container Barcode 'CB-001' cannot transition from 'Delivered' to 'Open'."
      )

      expect(() => {
        assertContainerBarcodeTransition(
          ContainerStatus.Unbagged,
          ContainerStatus.Sealed,
          'CB-001'
        )
      }).toThrow(
        "Invalid State Transition: Container Barcode 'CB-001' cannot transition from 'Unbagged' to 'Sealed'."
      )
    })
  })

  describe('Container Barcode Event Description Generator', () => {
    test('generates correct description for Open with facility name', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.Open,
        facilityName: 'Manila Mega Gateway'
      })
      expect(desc).toBe(
        'Container barcode has been created and is open for parcel consolidation at Manila Mega Gateway.'
      )
    })

    test('generates correct description for Full with parcels and weight', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.Full,
        totalParcels: 25,
        totalWeightGrams: 12500
      })
      expect(desc).toBe(
        'Container barcode has reached capacity limit with 25 parcels (12500g) and is ready for sealing.'
      )
    })

    test('generates correct description for Sealed with barcodeCode', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.Sealed,
        barcodeCode: 'CB-2026-001'
      })
      expect(desc).toBe(
        'Container barcode CB-2026-001 has been securely sealed and is ready for transit.'
      )
    })

    test('generates correct description for InCargo with barcodeCode', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.InCargo,
        transportCode: 'TRNSPRT-2026-001',
        vehiclePlate: 'VHCL-2026-001'
      })
      expect(desc).toBe(
        'Container barcode has been loaded into cargo transport (TRNSPRT-2026-001) using vehicle VHCL-2026-001.'
      )
    })

    test('generates correct description for Delivered with facility name', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.Delivered,
        facilityName: 'Davao Hub'
      })
      expect(desc).toBe(
        'Container barcode has arrived and been received successfully at destination facility (Davao Hub).'
      )
    })

    test('generates correct description for Unbagged with facility name', () => {
      const desc = generateContainerBarcodeEventDescription({
        status: ContainerStatus.Unbagged,
        facilityName: 'San Jose Local Branch'
      })
      expect(desc).toBe(
        'Container barcode contents have been unbagged and processed for sorting/last-mile delivery at San Jose Local Branch.'
      )
    })
  })
})
