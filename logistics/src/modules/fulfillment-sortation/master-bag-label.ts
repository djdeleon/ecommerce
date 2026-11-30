import JsBarcode from 'jsbarcode'
import { DOMImplementation, XMLSerializer } from '@xmldom/xmldom'
import type { Prisma } from '@prisma/client'

type MasterBagWithLabelRelations = Prisma.MasterBagGetPayload<{
  include: {
    currentFacility: true
    nextFacility: true
    sortingBatch: true
  }
}>

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function renderMasterBagLabelHtml(
  masterBag: MasterBagWithLabelRelations
): string {
  const xmlSerializer = new XMLSerializer()
  const document = new DOMImplementation().createDocument(
    'http://w3.org',
    'html',
    null
  )
  const svgNode = document.createElementNS('http://w3.org', 'svg')

  JsBarcode(svgNode, masterBag.code, {
    xmlDocument: document as unknown as Document,
    format: 'CODE128',
    width: 4,
    height: 100,
    displayValue: false
  })

  const barcodeSvgHtml = xmlSerializer.serializeToString(svgNode)

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Master Bag Label - ${escapeHtml(masterBag.code)}</title>
      <style>
        body { width: 100mm; height: 100mm; margin: 0; padding: 4mm; font-family: Arial, sans-serif; box-sizing: border-box; }
        .label-box { border: 2px solid #000; height: 100%; display: flex; flex-direction: column; padding: 3mm; justify-content: space-between; }
        .header { display: flex; justify-content: space-between; font-weight: bold; font-size: 16px; border-bottom: 2px solid #000; padding-bottom: 2mm; }
        .barcode-section { text-align: center; margin: 2mm 0; }
        .barcode-section svg { width: 100% !important; height: 50px !important; }
        .code-text { font-size: 20px; font-weight: bold; text-align: center; letter-spacing: 1px; }
        .footer-grid { display: flex; border-top: 1px solid #000; padding-top: 2mm; font-size: 12px; }
        .grid-item { flex: 1; }
      </style>
    </head>
    <body>
      <div class="label-box">
        <div class="header">
          <span>MASTER BAG</span>
          <span>BATCH: ${escapeHtml(masterBag.sortingBatch.code)}</span>
        </div>

        <div class="barcode-section">
          ${barcodeSvgHtml}
          <div class="code-text">${escapeHtml(masterBag.code)}</div>
        </div>

        <div class="footer-grid">
          <div class="grid-item">
            <strong>Origin:</strong> ${escapeHtml(masterBag.currentFacility.name)}<br>
            <strong>Destination:</strong> ${escapeHtml(masterBag.nextFacility.name)}
          </div>
          <div class="grid-item" style="text-align: right;">
            <strong>Status:</strong> ${escapeHtml(masterBag.status)}<br>
            <strong>Created:</strong> ${new Date(masterBag.createdAt).toLocaleDateString()}
          </div>
        </div>
      </div>
    </body>
    </html>
  `
}
