import JsBarcode from 'jsbarcode'
import { DOMImplementation, XMLSerializer } from '@xmldom/xmldom'
import type { Prisma } from '@prisma/client'

type ContainerBarcodeWithLabelRelations = Prisma.ContainerBarcodeGetPayload<{
  include: {
    container: {
      include: {
        currentFacility: true
        nextFacility: true
      }
    }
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

export function renderLabelContainerBarcode(
  containerBarcode: ContainerBarcodeWithLabelRelations
): string {
  const xmlSerializer = new XMLSerializer()
  const document = new DOMImplementation().createDocument(
    'http://w3.org',
    'html',
    null
  )
  const svgNode = document.createElementNS('http://w3.org', 'svg')

  JsBarcode(svgNode, containerBarcode.code, {
    xmlDocument: document as unknown as Document,
    format: 'CODE128',
    width: 4,
    height: 100,
    displayValue: false
  })

  const barcodeSvgHtml = xmlSerializer.serializeToString(svgNode)

  const batchCode = containerBarcode.sortingBatch?.code ?? 'N/A'
  const originName = containerBarcode.container?.currentFacility?.name ?? 'N/A'
  const destinationName =
    containerBarcode.container?.nextFacility?.name ?? 'N/A'

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Container Barcode Label - ${escapeHtml(containerBarcode.code)}</title>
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
          <span>CONTAINER BARCODE</span>
          <span>BATCH: ${escapeHtml(batchCode)}</span>
        </div>

        <div class="barcode-section">
          ${barcodeSvgHtml}
          <div class="code-text">${escapeHtml(containerBarcode.code)}</div>
        </div>

        <div class="footer-grid">
          <div class="grid-item">
            <strong>Origin:</strong> ${escapeHtml(originName)}<br>
            <strong>Destination:</strong> ${escapeHtml(destinationName)}
          </div>
          <div class="grid-item" style="text-align: right;">
            <strong>Status:</strong> ${escapeHtml(containerBarcode.status)}<br>
            <strong>Created:</strong> ${new Date(containerBarcode.createdAt).toLocaleDateString()}
          </div>
        </div>
      </div>
    </body>
    </html>
  `
}
