import { userAuth } from '#commons/middlewares/user-auth.js'
import {
  CreateMasterBagSchema,
  UpdateMasterBagSchema,
  DeleteMasterBagSchema,
  ShowMasterBagSchema,
  SealMasterBagSchema,
  DispatchMasterBagSchema,
  DeliverMasterBagSchema,
  UnbagMasterBagSchema,
  LabelMasterBagSchema
} from '../schemas/master-bag.schema.js'
import { masterBags } from '../paths/master-bag.path.js'
import {
  deleteMasterBagHandler,
  deliverMasterBagHandler,
  dispatchMasterBagHandler,
  indexMasterBagHandler,
  labelMasterBagHandler,
  sealMasterBagHandler,
  showMasterBagHandler,
  storeMasterBagHandler,
  unbagMasterBagHandler,
  updateMasterBagHandler
} from '../controllers/master-bag.controller.js'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'

const masterBagRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    masterBags.index,
    { preHandler: [userAuth] },
    indexMasterBagHandler
  )

  fastify.post(
    masterBags.store,
    {
      schema: CreateMasterBagSchema,
      preHandler: [userAuth]
    },
    storeMasterBagHandler
  )

  fastify.get(
    masterBags.show.url,
    {
      schema: ShowMasterBagSchema,
      preHandler: [userAuth]
    },
    showMasterBagHandler
  )

  fastify.put(
    masterBags.update.url,
    {
      schema: UpdateMasterBagSchema,
      preHandler: [userAuth]
    },
    updateMasterBagHandler
  )

  fastify.delete(
    masterBags.delete.url,
    {
      schema: DeleteMasterBagSchema,
      preHandler: [userAuth]
    },
    deleteMasterBagHandler
  )

  fastify.patch(
    masterBags.seal.url,
    { schema: SealMasterBagSchema, preHandler: [userAuth] },
    sealMasterBagHandler
  )

  fastify.patch(
    masterBags.dispatch.url,
    {
      schema: DispatchMasterBagSchema,
      preHandler: [userAuth]
    },
    dispatchMasterBagHandler
  )

  fastify.patch(
    masterBags.deliver.url,
    {
      schema: DeliverMasterBagSchema,
      preHandler: [userAuth]
    },
    deliverMasterBagHandler
  )

  fastify.patch(
    masterBags.unbag.url,
    {
      schema: UnbagMasterBagSchema,
      preHandler: [userAuth]
    },
    unbagMasterBagHandler
  )

  fastify.get(
    masterBags.label.url,
    {
      schema: LabelMasterBagSchema,
      preHandler: [userAuth]
    },
    labelMasterBagHandler
  )

  // fastify.get(masterBags.label.url, async (req, rep) => {
  //   const { code } = req.params as { code: string }

  //   const masterBag = await fastify.prisma.masterBag.findUniqueOrThrow({
  //     where: { code: code },
  //     include: {
  //       currentFacility: true,
  //       nextFacility: true,
  //       sortingBatch: true
  //     }
  //   })

  //   // Vector SVG barcode
  //   const xmlSerializer = new XMLSerializer()
  //   const document = new DOMImplementation().createDocument(
  //     'http://w3.org',
  //     'html',
  //     null
  //   )
  //   const svgNode = document.createElementNS('http://w3.org', 'svg')

  //   JsBarcode(svgNode, masterBag.code, {
  //     xmlDocument: document as any,
  //     format: 'CODE128',
  //     width: 4,
  //     height: 100,
  //     displayValue: false
  //   })

  //   const barcodeSvgHtml = xmlSerializer.serializeToString(svgNode)

  //   // HTML layout (e.g., 100mm x 100mm label size)
  //   return rep.type('text/html').send(`
  //     <!DOCTYPE html>
  //     <html lang="en">
  //     <head>
  //       <meta charset="UTF-8">
  //       <title>Master Bag Label - ${masterBag.code}</title>
  //       <style>
  //         body { width: 100mm; height: 100mm; margin: 0; padding: 4mm; font-family: Arial; box-sizing: border-box; }
  //         .label-box { border: 2px solid #000; height: 100%; display: flex; flex-direction: column; padding: 3mm; justify-content: space-between; }
  //         .header { display: flex; justify-content: space-between; font-weight: bold; font-size: 16px; border-bottom: 2px solid #000; padding-bottom: 2mm; }
  //         .barcode-section { text-align: center; margin: 2mm 0; }
  //         .barcode-section svg { width: 100% !important; height: 50px !important; }
  //         .code-text { font-size: 20px; font-weight: bold; text-align: center; letter-spacing: 1px; }
  //         .footer-grid { display: flex; border-top: 1px solid #000; padding-top: 2mm; font-size: 12px; }
  //         .grid-item { flex: 1; }
  //       </style>
  //     </head>
  //     <body>
  //       <div class="label-box">
  //         <div class="header">
  //           <span>MASTER BAG</span>
  //           <span>BATCH: ${masterBag.sortingBatch.code}</span>
  //         </div>

  //         <div class="barcode-section">
  //           ${barcodeSvgHtml}
  //           <div class="code-text">${masterBag.code}</div>
  //         </div>

  //         <div class="footer-grid">
  //           <div class="grid-item">
  //             <strong>Origin:</strong> ${masterBag.currentFacility.name}<br>
  //             <strong>Destination:</strong> ${masterBag.nextFacility.name}
  //           </div>
  //           <div class="grid-item" style="text-align: right;">
  //             <strong>Status:</strong> ${masterBag.status}<br>
  //             <strong>Created:</strong> ${new Date(masterBag.createdAt).toLocaleDateString()}
  //           </div>
  //         </div>
  //       </div>
  //     </body>
  //     </html>
  //   `)
  // })
}

export default masterBagRoutes
