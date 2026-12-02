import { createCourier, createFacility, createParcel } from '#factory'
import {
  ParcelStatus,
  ManifestStatus,
  UserRole,
  Courier,
  FleetTransportType,
  SortingBatchStatus,
  MasterBagStatus,
  FacilityType,
  VehicleType,
  PhysicalVehicleStatus
} from '@prisma/client'
import { FastifyInstance } from 'fastify'
import { describe, beforeEach, test, expect } from 'vitest'
import { seedMasterInfrustructure } from '../../../prisma/seeders/tests/master-infrastructure-tests.seed.js'
import { fleetTransports } from '#modules/fleet-transports/paths.js'
import { parcels } from '#modules/parcels/paths.js'
import { sortingBatches } from '#modules/fulfillment-sortation/paths/sorting-batch.path.js'
import { createFleetTransport } from '#factory/fleet-transport.factory.js'
import { createManifest } from '#factory/manifest.factory.js'
import { createUser } from '#factory/user.factory.js'
import { createSortingBatch } from '#factory/sorting-batch.factory.js'
import { createMasterBag } from '#factory/master-bag.factory.js'
import { createSector } from '#factory/sector.factory.js'
import { createNetworkLeg } from '#factory/network-leg.factory.js'

describe('Sorting Batch Management', () => {
  let app: FastifyInstance
  let headers: Record<string, string> = {}
  let adminToken: string
  let origBranch: any
  let courier: any
  let vehicle: any
  let networkLeg: any

  beforeEach(async () => {
    app = globalThis.app
    const admin = await createUser(app, UserRole.Manager)
    headers = { authorization: `Bearer ${admin.token}` }
  })

  async function facilityToFacilityRoutingPipelineSeed() {
    // Origin Facility (PAR) -> Facility (MNL) -> Destination Facility (MAR)
    /**
     * Manila Facility
     */
    const mnlBranch = await createFacility(app, {
      name: 'Manila Sorting Gateway',
      code: 'GW-MNL-01',
      address:
        '659 A. Antonio Villegas St, Ermita, Manila, 1000 Metro Manila, Philippines',
      type: FacilityType.MegaGateway,
      longitude: 120.981105,
      latitude: 14.590152,
      parentId: null
    })

    // Hierarchical PH Address (Origin)
    // Region
    await app.prisma.region.create({
      data: {
        id: '1300000000',
        name: 'National Capital Region (NCR)',
        code: 'NCR'
      }
    })
    // Province (null)
    // City
    const mnlCity = await app.prisma.city.create({
      data: {
        id: '1380600000',
        name: 'City of Manila',
        code: 'MNL',
        provinceId: null
      }
    })
    // Barangay
    await app.prisma.barangay.create({
      data: {
        id: '1380601148',
        name: 'Barangay 148',
        code: 'NCR-MTR-MNL-148',
        cityId: mnlCity.id
      }
    })

    await createSector(app, {
      code: 'NCR-MTR-MNL-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [120.997335, 14.618191],
            [120.996161, 14.620762],
            [120.993822, 14.622563],
            [120.992624, 14.623468],
            [120.990515, 14.625138],
            [120.993059, 14.635933],
            [120.986756, 14.630045],
            [120.98416, 14.630203],
            [120.983397, 14.631246],
            [120.981065, 14.630995],
            [120.981462, 14.634183],
            [120.982329, 14.636257],
            [120.981839, 14.638013],
            [120.981441, 14.638564],
            [120.979039, 14.637893],
            [120.979709, 14.635522],
            [120.977955, 14.63553],
            [120.976568, 14.635175],
            [120.973495, 14.63288],
            [120.968625, 14.635591],
            [120.966723, 14.635124],
            [120.963338, 14.635905],
            [120.960971, 14.635985],
            [120.961357, 14.629692],
            [120.957068, 14.633312],
            [120.941395, 14.634231],
            [120.959373, 14.629056],
            [120.959942, 14.626081],
            [120.955452, 14.61921],
            [120.956795, 14.61437],
            [120.957451, 14.611794],
            [120.959763, 14.611374],
            [120.962971, 14.609596],
            [120.964269, 14.608686],
            [120.966686, 14.608671],
            [120.966701, 14.607737],
            [120.967222, 14.607249],
            [120.970213, 14.605748],
            [120.971737, 14.603624],
            [120.973861, 14.60178],
            [120.975703, 14.60305],
            [120.975355, 14.604802],
            [120.975829, 14.605573],
            [120.977192, 14.607016],
            [120.979001, 14.608776],
            [120.980097, 14.608849],
            [120.980508, 14.609865],
            [120.986321, 14.609856],
            [120.990724, 14.61182],
            [120.997335, 14.618191]
          ]
        ]
      },
      barangayIds: [
        '1380601148' // Selected Barangay 148
      ],
      facilityId: mnlBranch.id
    })

    /**
     * Parañaque Facility
     */
    origBranch = await createFacility(app, {
      name: 'Parañaque DC',
      code: 'DC-PAR-01',
      address:
        'Dr. Santos Avenue (Sucat Road), Barangay San Dionisio, Parañaque City, 1700 Metro Manila, Philippines',
      type: FacilityType.DistributionCenter,
      longitude: 120.991452,
      latitude: 14.50058,
      parentId: mnlBranch.id
    })

    // Hierarchical PH Address (Origin)
    // Region (already created)
    // Province (null)
    // City
    const origCity = await app.prisma.city.create({
      data: {
        id: '1381000000',
        name: 'City of Parañaque',
        code: 'PAR',
        provinceId: null
      }
    })
    // Barangay
    await app.prisma.barangay.create({
      data: {
        id: '1381000010',
        name: 'Merville',
        code: 'NCR-MTR-PAR-010',
        cityId: origCity.id
      }
    })

    await createSector(app, {
      code: 'NCR-MTR-PAR-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [120.997152, 14.533138],
            [120.979134, 14.52958],
            [120.979361, 14.523837],
            [120.977339, 14.513372],
            [120.974225, 14.508088],
            [120.981756, 14.501984],
            [120.981902, 14.498177],
            [120.976262, 14.490112],
            [120.982824, 14.49128],
            [120.999519, 14.470425],
            [121.001596, 14.460918],
            [121.001572, 14.454077],
            [121.011211, 14.452593],
            [121.020761, 14.435283],
            [121.041415, 14.443858],
            [121.04471, 14.453892],
            [121.04527, 14.457472],
            [121.047313, 14.496013],
            [121.036549, 14.503924],
            [121.034127, 14.506817],
            [121.01707, 14.50262],
            [121.014424, 14.504181],
            [121.009856, 14.508157],
            [121.007656, 14.510651],
            [121.006082, 14.508694],
            [120.999217, 14.512475],
            [120.99431, 14.523463],
            [120.998944, 14.523327],
            [120.997152, 14.533138]
          ]
        ]
      },
      barangayIds: [
        '1381000010' // Selected Barangay Merville
      ],
      facilityId: origBranch.id
    })

    /**
     * Marikina Facility
     */
    const destBranch = await createFacility(app, {
      name: 'FSTFY Marikina Hub',
      code: 'BR-MAR-01',
      address:
        'Sumulong Highway cor. Shoe Avenue, Barangay Santo Niño / Santa Elena, Marikina City, 1800 Metro Manila, Philippines',
      type: FacilityType.LocalBranch,
      longitude: 121.09961,
      latitude: 14.633084,
      parentId: mnlBranch.id
    })

    // Hierarchical PH Address (Destination)
    // Region (already created)
    // Province (null)
    // City
    const destCity = await app.prisma.city.create({
      data: {
        id: '1380700000',
        name: 'City of Marikina',
        code: 'MAR',
        provinceId: null
      }
    })
    // Barangay
    await app.prisma.barangay.create({
      data: {
        id: '1380700001',
        name: 'Barangka',
        code: 'NCR-MTR-MAR-001',
        cityId: destCity.id
      }
    })

    await createSector(app, {
      code: 'NCR-MTR-MAR-S01',
      zone: {
        type: 'Polygon',
        coordinates: [
          [
            [121.079017, 14.618],
            [121.081742, 14.623036],
            [121.097633, 14.619783],
            [121.10496, 14.621358],
            [121.104989, 14.629395],
            [121.108693, 14.636472],
            [121.100845, 14.644581],
            [121.089698, 14.646052],
            [121.088456, 14.644246],
            [121.07733, 14.635216],
            [121.07438, 14.628329],
            [121.079017, 14.618]
          ]
        ]
      },
      barangayIds: [
        '1380700001' // Barangay Barangka
      ],
      facilityId: destBranch.id
    })

    const admin = await createUser(app, UserRole.Admin, {
      assignedFacilityId: origBranch.id
    })
    adminToken = admin.token

    const courierSetup = await createCourier(app, {
      currentFacilityId: origBranch.id
    })
    courier = courierSetup.courier

    const vehicleProfile = await app.prisma.vehicleProfile.create({
      data: {
        brand: 'Mitsubishi',
        modelName: 'L300',
        variant: 'Van',
        maxWeightCapacityG: 1000000,
        maxUsableVolumeCbm: 3.3,
        allocationVolumeTarget: 0.75,
        lengthMm: 4000,
        widthMm: 1700,
        heightMm: 1800,
        type: VehicleType.Van
      }
    })

    vehicle = await app.prisma.physicalVehicle.create({
      data: {
        vehicleProfileId: vehicleProfile.id,
        assignedFacilityId: origBranch.id,
        status: PhysicalVehicleStatus.Available,
        plateNumber: 'FM-1234'
      }
    })

    // Network Leg
    const networkLegData = {
      sourceFacilityId: origBranch.id,
      destinationFacilityId: mnlBranch.id,
      laneCode: 'LEG-PAR-MNL-OUT',
      route: {
        type: 'LineString',
        coordinates: [
          [120.98091, 14.59009],
          [120.98082, 14.59038],
          [120.98056, 14.59115],
          [120.98052, 14.59126],
          [120.98052, 14.59126],
          [120.98049, 14.59147],
          [120.9804, 14.59182],
          [120.98032, 14.59207],
          [120.98025, 14.59227],
          [120.98023, 14.59233],
          [120.9802, 14.59242],
          [120.98018, 14.59246],
          [120.98018, 14.59246],
          [120.9802, 14.5928],
          [120.98018, 14.59292],
          [120.98002, 14.59347],
          [120.97999, 14.59364],
          [120.97996, 14.59375],
          [120.97996, 14.59379],
          [120.97995, 14.59384],
          [120.97995, 14.59387],
          [120.97996, 14.5939],
          [120.97996, 14.59395],
          [120.97998, 14.59402],
          [120.97999, 14.59407],
          [120.98001, 14.59412],
          [120.98003, 14.59416],
          [120.98006, 14.5942],
          [120.9801, 14.59423],
          [120.98014, 14.59426],
          [120.98019, 14.5943],
          [120.98059, 14.59456],
          [120.9808, 14.5947],
          [120.98093, 14.59479],
          [120.98114, 14.59493],
          [120.98117, 14.59495],
          [120.9816, 14.59522],
          [120.98189, 14.59539],
          [120.98255, 14.59583],
          [120.98365, 14.59655],
          [120.98373, 14.59663],
          [120.98377, 14.5967],
          [120.98381, 14.59679],
          [120.98384, 14.59689],
          [120.98394, 14.59738],
          [120.98404, 14.59789],
          [120.98423, 14.59886],
          [120.9844, 14.59973],
          [120.98451, 14.60029],
          [120.98455, 14.60049],
          [120.98458, 14.60065],
          [120.98469, 14.60121],
          [120.98482, 14.60185],
          [120.98503, 14.60288],
          [120.98505, 14.60299],
          [120.98512, 14.60336],
          [120.98539, 14.6046],
          [120.98539, 14.6046],
          [120.98545, 14.60465],
          [120.98549, 14.60469],
          [120.98554, 14.60472],
          [120.98561, 14.60475],
          [120.98699, 14.60509],
          [120.98737, 14.60514],
          [120.98781, 14.60525],
          [120.98791, 14.60527],
          [120.98802, 14.6053],
          [120.98802, 14.6053],
          [120.98843, 14.60564],
          [120.98899, 14.60614],
          [120.98923, 14.60635],
          [120.98947, 14.60658],
          [120.98953, 14.60663],
          [120.9896, 14.6067],
          [120.99006, 14.60712],
          [120.99059, 14.60761],
          [120.99086, 14.60785],
          [120.99113, 14.60811],
          [120.99141, 14.60836],
          [120.99143, 14.60837],
          [120.99157, 14.60851],
          [120.99162, 14.60855],
          [120.99168, 14.60861],
          [120.99203, 14.60892],
          [120.99222, 14.6091],
          [120.99245, 14.60931],
          [120.99254, 14.6094],
          [120.99273, 14.60956],
          [120.99282, 14.60965],
          [120.9929, 14.60971],
          [120.99296, 14.60977],
          [120.99336, 14.61014],
          [120.99347, 14.61024],
          [120.99374, 14.61046],
          [120.99402, 14.61072],
          [120.99429, 14.61097],
          [120.99451, 14.61116],
          [120.99456, 14.6112],
          [120.99464, 14.61127],
          [120.99482, 14.61145],
          [120.99505, 14.61165],
          [120.99511, 14.61171],
          [120.99518, 14.61177],
          [120.99537, 14.61195],
          [120.99564, 14.61219],
          [120.99592, 14.61244],
          [120.99619, 14.61268],
          [120.99628, 14.61276],
          [120.9963, 14.61278],
          [120.99633, 14.6128],
          [120.99637, 14.61284],
          [120.99646, 14.61293],
          [120.99673, 14.61316],
          [120.997, 14.61341],
          [120.99707, 14.61348],
          [120.99712, 14.61352],
          [120.99718, 14.61358],
          [120.99724, 14.61365],
          [120.99751, 14.61389],
          [120.99778, 14.61413],
          [120.99798, 14.61431],
          [120.99807, 14.61439],
          [120.99815, 14.61447],
          [120.99818, 14.61449],
          [120.99834, 14.61464],
          [120.9986, 14.61488],
          [120.99886, 14.61511],
          [120.99891, 14.61516],
          [120.99903, 14.61527],
          [120.99914, 14.61537],
          [120.99923, 14.61545],
          [120.99933, 14.61554],
          [120.99987, 14.61604],
          [121.00011, 14.61626],
          [121.00064, 14.61673],
          [121.00079, 14.61686],
          [121.00143, 14.61741],
          [121.00155, 14.61751],
          [121.00167, 14.61758],
          [121.00167, 14.61758],
          [121.00172, 14.61758],
          [121.00176, 14.61759],
          [121.0018, 14.61762],
          [121.00182, 14.61763],
          [121.00184, 14.61765],
          [121.00184, 14.61765],
          [121.00195, 14.61768],
          [121.00204, 14.6177],
          [121.00231, 14.61777],
          [121.00261, 14.61786],
          [121.0028, 14.61788],
          [121.00306, 14.6179],
          [121.00387, 14.61796],
          [121.00401, 14.61798],
          [121.00407, 14.61798],
          [121.00429, 14.61801],
          [121.0049, 14.61805],
          [121.00503, 14.61806],
          [121.00528, 14.61808],
          [121.00549, 14.6181],
          [121.00685, 14.61821],
          [121.00702, 14.61823],
          [121.00722, 14.61824],
          [121.00779, 14.61829],
          [121.00788, 14.61829],
          [121.00796, 14.6183],
          [121.00839, 14.61834],
          [121.00867, 14.61837],
          [121.00871, 14.61837],
          [121.00906, 14.61841],
          [121.0094, 14.61843],
          [121.0097, 14.61845],
          [121.00983, 14.61846],
          [121.00995, 14.61847],
          [121.01014, 14.61848],
          [121.0103, 14.61849],
          [121.01049, 14.61847],
          [121.01173, 14.61856],
          [121.01251, 14.61862],
          [121.01352, 14.6187],
          [121.01423, 14.61876],
          [121.0147, 14.61879],
          [121.0148, 14.6188],
          [121.015, 14.61883],
          [121.01508, 14.61885],
          [121.01559, 14.61908],
          [121.0158, 14.61914],
          [121.016, 14.6192],
          [121.01602, 14.61921],
          [121.01606, 14.61922],
          [121.01608, 14.61923],
          [121.01644, 14.61933],
          [121.01651, 14.61936],
          [121.01716, 14.61956],
          [121.0172, 14.61957],
          [121.0173, 14.61961],
          [121.01741, 14.61964],
          [121.01788, 14.6198],
          [121.01792, 14.61981],
          [121.01825, 14.61991],
          [121.01926, 14.62023],
          [121.01955, 14.62032],
          [121.0196, 14.62034],
          [121.01965, 14.62035],
          [121.0203, 14.62056],
          [121.02048, 14.62061],
          [121.02056, 14.62064],
          [121.02074, 14.62069],
          [121.02134, 14.62088],
          [121.02144, 14.62091],
          [121.02154, 14.62094],
          [121.02159, 14.62096],
          [121.02164, 14.62097],
          [121.02207, 14.6211],
          [121.02215, 14.62112],
          [121.02226, 14.62116],
          [121.02239, 14.6212],
          [121.02241, 14.62121],
          [121.02247, 14.62123],
          [121.02287, 14.62135],
          [121.02297, 14.62138],
          [121.02301, 14.62139],
          [121.02317, 14.62144],
          [121.02319, 14.62145],
          [121.02328, 14.62148],
          [121.02368, 14.6216],
          [121.02384, 14.62162],
          [121.02402, 14.62168],
          [121.02408, 14.6217],
          [121.02442, 14.6218],
          [121.02459, 14.62185],
          [121.02469, 14.62192],
          [121.02475, 14.62193],
          [121.02495, 14.62199],
          [121.02506, 14.62203],
          [121.02548, 14.62217],
          [121.02579, 14.62226],
          [121.02603, 14.62233],
          [121.02611, 14.62236],
          [121.02613, 14.62236],
          [121.02626, 14.6224],
          [121.0263, 14.62241],
          [121.02643, 14.62246],
          [121.02655, 14.6225],
          [121.02686, 14.62259],
          [121.02701, 14.62264],
          [121.02716, 14.62269],
          [121.02778, 14.62288],
          [121.02805, 14.62297],
          [121.02811, 14.62299],
          [121.02816, 14.623],
          [121.02846, 14.6231],
          [121.02862, 14.62315],
          [121.02886, 14.62323],
          [121.02897, 14.62326],
          [121.02911, 14.6233],
          [121.03046, 14.62372],
          [121.03056, 14.62376],
          [121.03097, 14.62388],
          [121.03119, 14.62394],
          [121.03138, 14.62398],
          [121.03148, 14.62399],
          [121.03158, 14.624],
          [121.0317, 14.62401],
          [121.03201, 14.62403],
          [121.03213, 14.62404],
          [121.03256, 14.62407],
          [121.03277, 14.62409],
          [121.03296, 14.6241],
          [121.03302, 14.62411],
          [121.03313, 14.62411],
          [121.03335, 14.62413],
          [121.03351, 14.62414],
          [121.03368, 14.62416],
          [121.03387, 14.62417],
          [121.03399, 14.62418],
          [121.0341, 14.62419],
          [121.0342, 14.6242],
          [121.03426, 14.6242],
          [121.03434, 14.62421],
          [121.03477, 14.62424],
          [121.03501, 14.62426],
          [121.03512, 14.62427],
          [121.03517, 14.62427],
          [121.0352, 14.62427],
          [121.03532, 14.62428],
          [121.03552, 14.6243],
          [121.03569, 14.62431],
          [121.0361, 14.62434],
          [121.03659, 14.62438],
          [121.03672, 14.62439],
          [121.03693, 14.62441],
          [121.03708, 14.62442],
          [121.03739, 14.62444],
          [121.03748, 14.62445],
          [121.03757, 14.62446],
          [121.03786, 14.62448],
          [121.03828, 14.62451],
          [121.03864, 14.62454],
          [121.0387, 14.62454],
          [121.03876, 14.62455],
          [121.03897, 14.62456],
          [121.03909, 14.62457],
          [121.03934, 14.62459],
          [121.03936, 14.62459],
          [121.03969, 14.62462],
          [121.03976, 14.62462],
          [121.03984, 14.62463],
          [121.03994, 14.62464],
          [121.04009, 14.62465],
          [121.04015, 14.62465],
          [121.04023, 14.62466],
          [121.0404, 14.62467],
          [121.04066, 14.6247],
          [121.0409, 14.62471],
          [121.04115, 14.62471],
          [121.04133, 14.62471],
          [121.04152, 14.62468],
          [121.04166, 14.62466],
          [121.04191, 14.62461],
          [121.04208, 14.62458],
          [121.04214, 14.62456],
          [121.04231, 14.6245],
          [121.04244, 14.62445],
          [121.04256, 14.6244],
          [121.04262, 14.62438],
          [121.04284, 14.62427],
          [121.04319, 14.62409],
          [121.04327, 14.62405],
          [121.04329, 14.62404],
          [121.04379, 14.62378],
          [121.04421, 14.62357],
          [121.04439, 14.62348],
          [121.0445, 14.62342],
          [121.04499, 14.62317],
          [121.04508, 14.62312],
          [121.04514, 14.62309],
          [121.04544, 14.62294],
          [121.04584, 14.62274],
          [121.04587, 14.62272],
          [121.04605, 14.62263],
          [121.04626, 14.62252],
          [121.04628, 14.62251],
          [121.04635, 14.62247],
          [121.04662, 14.62234],
          [121.04672, 14.62229],
          [121.04696, 14.62216],
          [121.04748, 14.6219],
          [121.04767, 14.6218],
          [121.0478, 14.62173],
          [121.04815, 14.62155],
          [121.04823, 14.62147],
          [121.0484, 14.62136],
          [121.04851, 14.62127],
          [121.04859, 14.6212],
          [121.04863, 14.62116],
          [121.04871, 14.62111],
          [121.04879, 14.62108],
          [121.04884, 14.62106],
          [121.04888, 14.62105],
          [121.04893, 14.62104],
          [121.04898, 14.62104],
          [121.04903, 14.62105],
          [121.04922, 14.62112],
          [121.04939, 14.6212],
          [121.04952, 14.62122],
          [121.04952, 14.62122],
          [121.04954, 14.62123],
          [121.04965, 14.62129],
          [121.04991, 14.62142],
          [121.05, 14.62147],
          [121.05029, 14.6216],
          [121.05094, 14.62187],
          [121.05119, 14.62198],
          [121.05141, 14.62207],
          [121.05164, 14.62217],
          [121.0517, 14.6222],
          [121.05173, 14.62221],
          [121.05218, 14.62242],
          [121.05233, 14.62249],
          [121.05288, 14.62276],
          [121.05308, 14.62286],
          [121.05309, 14.62286],
          [121.05322, 14.62292],
          [121.05325, 14.62293],
          [121.05335, 14.62298],
          [121.05353, 14.62307],
          [121.05391, 14.62327],
          [121.05411, 14.62336],
          [121.05498, 14.62377],
          [121.05538, 14.62396],
          [121.05544, 14.62399],
          [121.05601, 14.62426],
          [121.0566, 14.62454],
          [121.0572, 14.62484],
          [121.05772, 14.6251],
          [121.05792, 14.6252],
          [121.05805, 14.62527],
          [121.05822, 14.62536],
          [121.05874, 14.62562],
          [121.05887, 14.62568],
          [121.05893, 14.62571],
          [121.05946, 14.62598],
          [121.05951, 14.626],
          [121.05953, 14.62601],
          [121.05981, 14.62615],
          [121.05988, 14.62618],
          [121.06019, 14.62633],
          [121.06044, 14.62646],
          [121.0605, 14.62649],
          [121.06051, 14.62649],
          [121.06085, 14.62666],
          [121.06124, 14.62686],
          [121.06137, 14.62692],
          [121.06145, 14.62696],
          [121.06152, 14.627],
          [121.06204, 14.62725],
          [121.06212, 14.62728],
          [121.06236, 14.6274],
          [121.06241, 14.62742],
          [121.06257, 14.6275],
          [121.06263, 14.62753],
          [121.06273, 14.62756],
          [121.063, 14.62765],
          [121.06324, 14.62772],
          [121.06328, 14.62772],
          [121.06356, 14.62777],
          [121.06404, 14.62785],
          [121.06419, 14.62788],
          [121.06509, 14.62803],
          [121.06563, 14.62811],
          [121.06648, 14.62825],
          [121.06683, 14.6283],
          [121.06708, 14.62836],
          [121.06735, 14.62844],
          [121.06752, 14.62851],
          [121.06759, 14.62853],
          [121.06773, 14.62859],
          [121.06777, 14.62861],
          [121.06794, 14.62869],
          [121.068, 14.62872],
          [121.0681, 14.62876],
          [121.0683, 14.62885],
          [121.06841, 14.6289],
          [121.0685, 14.62894],
          [121.06856, 14.62897],
          [121.06892, 14.62913],
          [121.0693, 14.62931],
          [121.06936, 14.62933],
          [121.06944, 14.62937],
          [121.06951, 14.6294],
          [121.06968, 14.62948],
          [121.06991, 14.62958],
          [121.07053, 14.62987],
          [121.07118, 14.63016],
          [121.07148, 14.6303],
          [121.07156, 14.63034],
          [121.0717, 14.63041],
          [121.07214, 14.63062],
          [121.07239, 14.63074],
          [121.07246, 14.63077],
          [121.07282, 14.63095],
          [121.07347, 14.63128],
          [121.07406, 14.6316],
          [121.07423, 14.63169],
          [121.07433, 14.63173],
          [121.07447, 14.63182],
          [121.07464, 14.63191],
          [121.07498, 14.63209],
          [121.07523, 14.63222],
          [121.07543, 14.63233],
          [121.07565, 14.63244],
          [121.07581, 14.63251],
          [121.07581, 14.63251],
          [121.07588, 14.63257],
          [121.07611, 14.63266],
          [121.07629, 14.63268],
          [121.07642, 14.63268],
          [121.07659, 14.63266],
          [121.07688, 14.63259],
          [121.07721, 14.63248],
          [121.07749, 14.63235],
          [121.07782, 14.63213],
          [121.07802, 14.63203],
          [121.07821, 14.63198],
          [121.07844, 14.63197],
          [121.07874, 14.63201],
          [121.07956, 14.63215],
          [121.08006, 14.63221],
          [121.08006, 14.63221],
          [121.08009, 14.63222],
          [121.08018, 14.63224],
          [121.08045, 14.6323],
          [121.08048, 14.63231],
          [121.08118, 14.63245],
          [121.08151, 14.63252],
          [121.08156, 14.63253],
          [121.08178, 14.63259],
          [121.08191, 14.63263],
          [121.08198, 14.63265],
          [121.08203, 14.63267],
          [121.08213, 14.63269],
          [121.08218, 14.63271],
          [121.0823, 14.63274],
          [121.08238, 14.63277],
          [121.08268, 14.63286],
          [121.08273, 14.63288],
          [121.0828, 14.6329],
          [121.08285, 14.63292],
          [121.08299, 14.63296],
          [121.08332, 14.63306],
          [121.08372, 14.63319],
          [121.08405, 14.63328],
          [121.08415, 14.63332],
          [121.08426, 14.63336],
          [121.0844, 14.6334],
          [121.08472, 14.6335],
          [121.08496, 14.63357],
          [121.085, 14.63359],
          [121.08501, 14.63359],
          [121.08514, 14.63364],
          [121.08523, 14.63368],
          [121.08539, 14.63375],
          [121.08551, 14.63381],
          [121.08574, 14.63392],
          [121.08617, 14.63412],
          [121.0862, 14.63413],
          [121.08637, 14.63422],
          [121.0864, 14.63423],
          [121.08663, 14.63435],
          [121.0867, 14.63438],
          [121.08674, 14.6344],
          [121.08741, 14.63473],
          [121.08761, 14.63483],
          [121.08783, 14.63494],
          [121.08788, 14.63497],
          [121.08848, 14.63526],
          [121.08863, 14.63534],
          [121.08879, 14.63542],
          [121.08886, 14.63545],
          [121.08921, 14.63562],
          [121.08943, 14.63572],
          [121.08957, 14.63579],
          [121.08975, 14.63588],
          [121.08993, 14.63597],
          [121.08999, 14.636],
          [121.0901, 14.63605],
          [121.09041, 14.63619],
          [121.09044, 14.6362],
          [121.09047, 14.6362],
          [121.0905, 14.63621],
          [121.09053, 14.63621],
          [121.09055, 14.63622],
          [121.09059, 14.63621],
          [121.09062, 14.63621],
          [121.09077, 14.6362],
          [121.09092, 14.63619],
          [121.09107, 14.63618],
          [121.09152, 14.63615],
          [121.09193, 14.63612],
          [121.09208, 14.63606],
          [121.0922, 14.63605],
          [121.09326, 14.63596],
          [121.09379, 14.63593],
          [121.09431, 14.63587],
          [121.09443, 14.63591],
          [121.09443, 14.63591],
          [121.09489, 14.63588],
          [121.09495, 14.63587],
          [121.09517, 14.63586],
          [121.09546, 14.63583],
          [121.09568, 14.63582],
          [121.09576, 14.63581],
          [121.09621, 14.63577],
          [121.09628, 14.63577],
          [121.09679, 14.63573],
          [121.09686, 14.63572],
          [121.09694, 14.63572],
          [121.09723, 14.6357],
          [121.09738, 14.63568],
          [121.09755, 14.63567],
          [121.09786, 14.63565],
          [121.09791, 14.63564],
          [121.09813, 14.63563],
          [121.09868, 14.63558],
          [121.09873, 14.63558],
          [121.09916, 14.63552],
          [121.09921, 14.63552],
          [121.0993, 14.6355],
          [121.0993, 14.6355],
          [121.09931, 14.63536],
          [121.09931, 14.63532],
          [121.09934, 14.63508],
          [121.09937, 14.6349],
          [121.09944, 14.63427],
          [121.09948, 14.63393],
          [121.09949, 14.6339],
          [121.09948, 14.6338],
          [121.09952, 14.63366],
          [121.09952, 14.63362],
          [121.09955, 14.63341],
          [121.09955, 14.63338],
          [121.09958, 14.63313],
          [121.09959, 14.63308],
          [121.09959, 14.63308]
        ]
      },
      distanceMtr: 16000,
      vehicleProfile: 'car',
      baseTransitDuration: 1320,
      mode: 'LandShuttle',
      cutOffTime: '18:00:00',
      courierSchedules: []
    }

    networkLeg = await createNetworkLeg(app, networkLegData)
  }

  describe('Two Ways of Sortation', () => {
    /**
     * Manual Sortation doesn't need Sorting Batch. It works with Master Bag
     */

    /**
     * For Manual Sorting
     * - [Manifest]: ArrivedAtOriginHub -> Offloaded -> Bagged -> InCargo -> DepartedFromOriginHub
     * - [Delivery]: ArrivedAtDestinationHub -> Offloaded -> Bagged -> InCargo -> OutForDelivery -> Delivered
     */
    test.only('Manual Sortation (Local Branch Facility)', async () => {
      const parcel = await createParcel(app, {
        weightGrams: 2000,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 10,
        status: ParcelStatus.ArrivedAtHub
      })
      const parcelLogs = await app.prisma.parcelLog.findMany({
        where: { id: parcel.id }
      })
      console.log({ parcelLogs })
      const masterBag = await createMasterBag(app)
      console.log({ parcel, masterBag })
    })

    /**
     * For Automatic Sorting
     * - ArrivedAtHub -> Offloaded -> Sorting -> Bagged -> InCargo -> DepartedFromHub
     */

    test.skip('arrived parcels can be set to bagged', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.bagged(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel is bagged successfully.')
      expect(data.status).toBe(ParcelStatus.Bagged)

      const parcelLog = await app.prisma.parcelLog.findFirst({
        where: {
          parcelId: selectedParcel.id,
          status: ParcelStatus.Bagged
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(parcelLog).toBeDefined()
      expect(parcelLog?.parcelId).toBe(selectedParcel.id)
      expect(parcelLog?.status).toBe(ParcelStatus.Bagged)
      expect(parcelLog?.description).toBeDefined()
    })

    test.skip('bagged parcels can be scheduled to move on to the next facility', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const {
        id: facilityId,
        sectors,
        vehicles: vehicleList,
        users: couriers,
        sourceLegs
      } = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' },
        include: {
          sectors: true,
          vehicles: true,
          users: {
            where: { role: UserRole.Courier },
            include: { courier: true }
          },
          sourceLegs: true
        }
      })
      const selectedVehicle = vehicleList[0]
      const selectedCourier = couriers[0].courier as Courier
      const selectedNetworkLeg = sourceLegs[0] // 'LEG-PAR-MNL-IN'
      const { token } = await createUser(app, UserRole.Manager, {
        assignedFacilityId: facilityId
      })

      const payload = {
        courierId: selectedCourier.id,
        vehicleId: selectedVehicle.id,
        networkLegId: selectedNetworkLeg.id,
        scheduledFor: FleetTransportType.LineHaul,
        scheduledTime: '2026-10-23T08:00:00.000Z'
      }
      const response = await app.inject({
        method: 'POST',
        url: fleetTransports.store,
        headers: {
          authorization: `Bearer ${token}`
        },
        body: payload
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Fleet Transport created successfully.')

      expect(data.id).toBeDefined()
      expect(data.courierId).toBe(selectedCourier.id)
      expect(data.vehicleId).toBe(selectedVehicle.id)
      expect(data.networkLegId).toBe(selectedNetworkLeg.id)
    })

    test.skip('bagged parcels can be set to departed from hub', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.Bagged },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.departedFromHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel is departed from hub successfully.')
      expect(data.status).toBe(ParcelStatus.DepartedFromHub)

      const parcelLog = await app.prisma.parcelLog.findFirst({
        where: {
          parcelId: selectedParcel.id,
          status: ParcelStatus.DepartedFromHub
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(parcelLog).toBeDefined()
      expect(parcelLog?.parcelId).toBe(selectedParcel.id)
      expect(parcelLog?.status).toBe(ParcelStatus.DepartedFromHub)
      expect(parcelLog?.description).toBeDefined()
    })

    test.skip('a departed parcel can be set to arrived at hub', async () => {
      await seedMasterInfrustructure(app)

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.DepartedFromHub,
          originFacilityId: originFacility.id,
          currentFacilityId: originFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.arrivedAtHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body
      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Parcel has arrived at hub successfully.')
      expect(data.status).toBe(ParcelStatus.ArrivedAtHub)

      expect(data.originFacilityId).toBe(2)
      expect(data.currentFacilityId).toBe(1)
      expect(data.destinationFacilityId).toBe(3)
    })

    // Reserved for GPS Simulation (Both Arrive and Dispatch need an endpoint)
    test.skip('a bagged parcel and sealed master bag can depart from hub', async () => {
      await seedMasterInfrustructure(app)

      const result = await createManifest(app, {
        parcelOverrides: { status: ParcelStatus.ArrivedAtOriginHub },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const {
        id: facilityId,
        sectors,
        vehicles,
        users: couriers,
        sourceLegs
      } = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'GW-MNL-01' },
        include: {
          sectors: true,
          vehicles: true,
          users: {
            where: { role: UserRole.Courier },
            include: { courier: true }
          },
          sourceLegs: true
        }
      })
      const selectedVehicle = vehicles[0]
      const selectedCourier = couriers[0].courier as Courier
      const selectedNetworkLeg = sourceLegs[1] // 'LEG-MNL-MAR-OUT'

      const courierSchedule = await createFleetTransport(app, {
        scheduledFor: FleetTransportType.LineHaul,
        courierId: selectedCourier.id,
        vehicleId: selectedVehicle.id,
        networkLegId: selectedNetworkLeg.id
      })

      // Now, this is where the driver is going to scan the master bag to dispatch
      // - we gonna hit another master bag endpoint
      const masterBag = await createMasterBag(app, {
        status: MasterBagStatus.Sealed
      })

      /**
       * GeoFencing
       * - This is where we gonna integrate the gps (VehicleLocationLogs)
       */

      // From coordsPointA to coordsPointB is 123.74meters (Haversine)
      const coordsPointA = [120.98091, 14.59009]
      const coordsPointB = [120.98056, 14.59115]
      const longitudeDiff = 0.00035 // 120.98091 - 120.98056
      const latitudeDiff = -0.00106 // 14.59009 - 14.59115
      // so to move the Dot from Point A to Point B (Simulating the Vehicle GPS Movement)
      // First the Longitude of Point A should get from 120.98091 to 120.98056
      // - which we can subtract Point A's Longitude to Point B's Longitude which is 0.00035
      // - - We can use this longitudeDiff to decrementally subtract the Point A' Longitude
      // Second the Latitude
      // - we need to incrementally add the latitudeDiff
    })

    test.skip('a bagged parcel and sealed master bag can arrive at the destination hub', async () => {})

    test.skip('a bagged parcel and sealed master bag at the destination hub can be sorted to their designated sectors', async () => {
      await seedMasterInfrustructure(app)

      await createSortingBatch(app, { status: SortingBatchStatus.Active })

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.DepartedFromHub,
          originFacilityId: originFacility.id,
          currentFacilityId: originFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const sortingCodeSegments = selectedParcel.sortingCodeCache.split('-')
      const sectorKey = sortingCodeSegments[sortingCodeSegments.length - 1]
      console.log(sectorKey)

      const destinationSector = await app.prisma.sector.findUniqueOrThrow({
        where: { id: selectedParcel.destinationSectorId }
      })
      console.log(destinationSector)
      return

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.tunnelScan(selectedParcel.trackingNumber)
      })
    })

    test.skip('an arrived at hub parcel can be moved to the next destination facility', async () => {
      await seedMasterInfrustructure(app)

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })
      const currentFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'GW-MNL-01' } // Parcel is currently at MNL Gateway
      })

      const result = await createManifest(app, {
        parcelOverrides: {
          status: ParcelStatus.ArrivedAtHub,
          originFacilityId: originFacility.id,
          currentFacilityId: currentFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const sortingBatch = await createSortingBatch(app, {
        status: SortingBatchStatus.Active // simulates the running of the Converyor Belt
      })
      console.log({ selectedParcel, sortingBatch })
      return

      /**
       * This is now where we have sorting batch
       * - I think the next parcel status transition would be 'Sorted'
       * - when do we begin the Sortation?
       * - - I think we can virtually think that a facility has a "Sorting Machine" that runs thrice a day.
       * - - this runs in schedule.
       * - - let's add some constraints
       * - - - in the morning, it only runs when there are 3 or more
       * - - - it runs again in the morning when the other batch of 3 or more parcels are ready to be sorted
       * - - - it runs the last time in the afternoon for the last sortation of the day.
       */

      /**
       * Based on Falcon's YT Video
       * 1. Bulk Random Parcels feeding the Sorting Machine
       * - at this point there's no tracking needed for the parcel status
       * 2. Orientation
       * - For the parcel to face the Barcode Scanner in the middle of the Sorting Machine
       * - But I'll go with Multi-Sided Barcode Scanners so it doesn't matter where the parcel is facing
       * 3. Weighing
       * 4. Spacing
       * 5. Tunnel Scan (Barcode and Dimension)
       * - the parcel is scanned ('Sorting')
       * 6. Sorting into Collection Chutes
       * - no need to have a schema for the chutes, it is the physical representation of a facility
       * 7. Secondary Sorting into Master Bags (With Master Barcode)
       * - the parcel is scanned ('Bagged')
       *
       * next would be scheduling the outbound. MNL to MAR
       *
       * TODO: DO THE SIMULATION HARDWARE SENDOR ENDPOINTS (TUNNEL BARCODE SCAN, WEIGH, DIMENSION)
       * - For Parcel Attribute Audit
       */

      const response = await app.inject({
        method: 'PATCH',
        url: parcels.arrivedAtHub(selectedParcel.trackingNumber)
      })

      const body = response.json()
      const data = body.data ?? body
    })
  })

  describe('Sorting Batch Domain - Module Management', () => {
    test('GET /sorting-batches (Index): successfully retrieves all sorting batches with facility relations and status types', async () => {
      const { token } = await createUser(app, UserRole.Manager)
      await createSortingBatch(app)

      const response = await app.inject({
        method: 'GET',
        url: sortingBatches.index,
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batches retrieved successfully.')
      expect(body.data).toHaveProperty('sortingBatches')
      expect(Array.isArray(body.data.sortingBatches)).toBe(true)
      expect(body.data.sortingBatches.length).toBeGreaterThan(0)
      expect(body.data.sortingBatches[0]).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        facilityId: expect.any(Number),
        status: expect.any(String),
        facility: expect.any(Object),
        _count: expect.any(Object)
      })
    })

    test('POST /sorting-batches (Store): successfully creates a new sorting batch with generated shift code', async () => {
      const facility = await createFacility(app)

      const { token } = await createUser(app, UserRole.Manager, {
        assignedFacilityId: facility.id
      })

      const payload = {
        startTime: '1970-01-01T18:00:00Z',
        endTime: '1970-01-01T04:00:00Z',
        cutOffTime: '1970-01-01T23:00:00Z',
        facilityId: facility.id
      }

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.store,
        headers: {
          authorization: `Bearer ${token}`
        },
        body: payload
      })

      const body = response.json()

      expect(response.statusCode).toBe(201)
      expect(body.message).toBe('Sorting Batch created successfully.')
      expect(body.data.status).toBe(SortingBatchStatus.Scheduled)
      expect(body.data).toMatchObject({
        id: expect.any(Number),
        code: expect.any(String),
        facilityId: payload.facilityId,
        cutOffTime: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String)
      })
    })

    test('GET /sorting-batches/:id (Show): successfully retrieves a single sorting batch with facility, master bags, and loose parcels', async () => {
      const { token } = await createUser(app, UserRole.Manager)
      const createdBatch = await createSortingBatch(app)

      const response = await app.inject({
        method: 'GET',
        url: sortingBatches.show(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch retrieved successfully.')
      expect(body.data).toMatchObject({
        id: createdBatch.id,
        code: createdBatch.code,
        facilityId: createdBatch.facilityId,
        facility: expect.any(Object),
        masterBags: expect.any(Array),
        looseParcels: expect.any(Array)
      })
    })

    test('PUT /sorting-batches/:id (Update): successfully updates sorting batch status and shift timestamps', async () => {
      const { token } = await createUser(app, UserRole.Manager)

      const createdBatch = await createSortingBatch(app)

      const updatePayload = {
        status: SortingBatchStatus.Active
      }

      const response = await app.inject({
        method: 'PUT',
        url: sortingBatches.update(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        },
        body: updatePayload
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch updated successfully.')
      expect(body.data).toMatchObject({
        id: createdBatch.id,
        status: updatePayload.status
      })
    })

    test('DELETE /sorting-batches/:id (Delete): successfully deletes a sorting batch', async () => {
      const { token } = await createUser(app, UserRole.Manager)

      const createdBatch = await createSortingBatch(app)

      const response = await app.inject({
        method: 'DELETE',
        url: sortingBatches.delete(createdBatch.id),
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch deleted successfully.')

      const deletedRecord = await app.prisma.sortingBatch.findUnique({
        where: { id: createdBatch.id }
      })
      expect(deletedRecord).toBeNull()
    })
  })

  describe('Sorting Batch Domain - State Transitions', () => {
    test('PATCH /sorting-batches/:id/active: successfully activates a Scheduled sorting batch, sets startTime, and logs transition', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Scheduled
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.active(batch.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch activated successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Active,
        startTime: expect.any(String)
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Active
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain(batch.code)
    })

    test('PATCH /sorting-batches/:id/complete: successfully completes an Active sorting batch, sets completedAt, and logs total processed parcels', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Active
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.complete(batch.id),
        headers
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch completed successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Completed,
        completedAt: expect.any(String),
        endTime: expect.any(String)
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Completed
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain(batch.code)
    })

    test('PATCH /sorting-batches/:id/cancel: successfully cancels a sorting batch with reason and logs transition', async () => {
      const batch = await createSortingBatch(app, {
        status: SortingBatchStatus.Scheduled
      })

      const response = await app.inject({
        method: 'PATCH',
        url: sortingBatches.cancel(batch.id),
        headers,
        body: {
          reason: 'Power interruption at sorting hub'
        }
      })

      const body = response.json()

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch cancelled successfully.')
      expect(body.data).toMatchObject({
        id: batch.id,
        status: SortingBatchStatus.Cancelled
      })

      const log = await app.prisma.sortingBatchLog.findFirst({
        where: {
          sortingBatchId: batch.id,
          status: SortingBatchStatus.Cancelled
        }
      })
      expect(log).not.toBeNull()
      expect(log?.description).toContain('Power interruption at sorting hub')
    })
  })

  describe('Sorting Batch Domain - Tunnel Scanner Pass', () => {
    test('POST /sorting-batches/tunnel-scan/:trackingNumber: successfully audits parcel dimensions, assigns active master bag, and transitions parcel to Sorting', async () => {
      await facilityToFacilityRoutingPipelineSeed()

      await createSortingBatch(app, { status: SortingBatchStatus.Active })

      // Static Routing Pipeline ("DC-PAR-01 > GW-MNL-01 > BR-MAR-01")
      const originFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'DC-PAR-01' }
      })
      const destinationFacility = await app.prisma.facility.findFirstOrThrow({
        where: { code: 'BR-MAR-01' } // Final Destination not the next one
      })

      const { token } = await createUser(app, UserRole.Manager, {
        assignedFacilityId: originFacility.id
      })

      const result = await createManifest(app, {
        facilityId: originFacility.id,
        parcelOverrides: {
          status: ParcelStatus.DepartedFromHub,
          originFacilityId: originFacility.id,
          currentFacilityId: originFacility.id,
          destinationFacilityId: destinationFacility.id,
          sortingCodeCache: 'NCR-MTR-MAR-S01',
          routingPipelineCache: 'DC-PAR-01 > GW-MNL-01 > BR-MAR-01'
        },
        manifestOverrides: { status: ManifestStatus.Arrived }
      })

      const selectedParcel = await app.prisma.parcel.findUniqueOrThrow({
        where: { id: result.parcelIds[0] }
      })

      const response = await app.inject({
        method: 'POST',
        url: sortingBatches.tunnelScan(selectedParcel.trackingNumber),
        headers: {
          authorization: `Bearer ${token}`
        }
      })

      const body = response.json()
      const data = body.data ?? body
      const { auditedParcel, nextFacilityCode } = data.data

      expect(response.statusCode).toBe(200)
      expect(body.message).toBe('Sorting Batch Parcel scanned successfully.')

      expect(data.tunnelSensorStatus).toBe('SUCCESS')
      expect(data.hardwareMessage).toBeDefined()

      expect(nextFacilityCode).toBe('GW-MNL-01')
      expect(auditedParcel).toBeDefined()
      expect(auditedParcel.parcelId).toBe(selectedParcel.id)
      expect(auditedParcel.weightGrams).toBeGreaterThan(0)
      expect(auditedParcel.calculatedCbm).toBeGreaterThan(0)

      const updatedParcel = await app.prisma.parcel.findUnique({
        where: { id: selectedParcel.id }
      })
      expect(updatedParcel?.status).toBe(ParcelStatus.Sorting)

      const auditLog = await app.prisma.parcelAuditLog.findUnique({
        where: { parcelId: selectedParcel.id }
      })
      expect(auditLog).toBeDefined()
      expect(auditLog?.weightGrams).toBe(auditedParcel.weightGrams)

      const parcelLog = await app.prisma.parcelLog.findFirst({
        where: {
          parcelId: selectedParcel.id,
          status: ParcelStatus.Sorting
        },
        orderBy: { createdAt: 'desc' }
      })
      expect(parcelLog).toBeDefined()
      expect(parcelLog?.description).toContain(
        'Parcel has completed sorting operations and departed from Parañaque DC.'
      )
    })
  })
})
