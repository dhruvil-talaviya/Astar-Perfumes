import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { getActiveTaxSetting, round2 } from './taxService.js';
import { formatISTDateTime } from '../utils/dateIST.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let ASTAR_LOGO_BUFFER = null;
try {
  ASTAR_LOGO_BUFFER = fs.readFileSync(path.resolve(__dirname, '../assets/astar-emblem.png'));
} catch {
  ASTAR_LOGO_BUFFER = null;
}

function drawAstarBrandLogo(doc, x, y, size = 48, { borderColor = '#E8E3DA' } = {}) {
  doc.save();
  doc.roundedRect(x, y, size, size, 6).fillAndStroke('#FFFFFF', borderColor);
  if (ASTAR_LOGO_BUFFER) {
    const pad = Math.max(3, Math.round(size * 0.08));
    doc.image(ASTAR_LOGO_BUFFER, x + pad, y + pad, {
      fit: [size - pad * 2, size - pad * 2],
      align: 'center',
      valign: 'center'
    });
  }
  doc.restore();
}

function formatRs(amount) {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export async function buildOrderInvoicePdfBuffer(order, orderItems = []) {
  const taxSetting = await getActiveTaxSetting();

  // Only render GST details if GST was enabled on the order (or taxAmount > 0 historically)
  const hasExplicitGstFlag = typeof order.gstEnabled === 'boolean';
  const showGst = hasExplicitGstFlag
    ? Boolean(order.gstEnabled && (order.taxAmount > 0 || order.taxRate > 0))
    : Boolean(taxSetting.gstEnabled && order.taxAmount > 0);

  const effectiveRate = order.taxRate ?? taxSetting.gstRate ?? 18;
  const isInclusive = order.taxInclusive ?? taxSetting.isInclusive !== false;
  const gstAmount = showGst
    ? round2(
        order.taxAmount > 0
          ? order.taxAmount
          : isInclusive
          ? (order.totalAmount * effectiveRate) / (100 + effectiveRate)
          : (Math.max(0, order.subtotal - (order.discountAmount || 0) + (order.shippingCharge || 0)) * effectiveRate) / 100
      )
    : 0;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PAGE_LEFT = 40;
    const PAGE_WIDTH = 515;
    const PAGE_RIGHT = PAGE_LEFT + PAGE_WIDTH;

    // 1. HEADER BOX (y = 36 .. 128)
    const headerTop = 36;
    const headerHeight = 92;
    doc.rect(PAGE_LEFT, headerTop, PAGE_WIDTH, headerHeight).fillAndStroke('#F8F6F1', '#E8E3DA');
    doc.rect(PAGE_LEFT, headerTop, PAGE_WIDTH, 3).fill('#C6A46A');

    // Real ASTAR PERFUME Emblem cleanly framed on left header area
    drawAstarBrandLogo(doc, 52, 56, 50, { borderColor: '#E2D8C7' });

    // Brand Title & Registered Business Info
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#111111').text('ASTAR PERFUMES', 114, 50, { width: 255 });
    doc.font('Helvetica').fontSize(7.5).fillColor('#9E7E49').text('DISCOVER YOUR SIGNATURE SCENT', 114, 69, { width: 255 });

    const businessLine = `${taxSetting.legalBusinessName || 'Astar Perfumes Retail Pvt. Ltd.'} | ${
      taxSetting.businessAddress || 'India'
    }`;
    doc.font('Helvetica').fontSize(7.5).fillColor('#555555').text(businessLine, 114, 83, { width: 255 });

    if (showGst) {
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#555555')
        .text(`GSTIN: ${taxSetting.gstin || 'Configured in Tax Settings'} | HSN: ${taxSetting.hsnCode || '33030050'}`, 114, 106, {
          width: 255
        });
    }

    // Right side Invoice Label & Number inside Header Box
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#111111')
      .text(showGst ? 'TAX INVOICE' : 'ORDER INVOICE', 370, 50, { width: 172, align: 'right' });
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#9E7E49')
      .text(order.orderNumber, 370, 68, { width: 172, align: 'right' });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#555555')
      .text(`Date (IST): ${formatISTDateTime(order.placedAt)}`, 370, 83, { width: 172, align: 'right' });

    // 2. TWO-COLUMN INFO BOXES (Billed To + Order/Payment Info)
    const infoTop = headerTop + headerHeight + 14;
    const colGap = 15;
    const boxWidth = (PAGE_WIDTH - colGap) / 2; // 250pt each
    const leftX = PAGE_LEFT;
    const rightX = PAGE_LEFT + boxWidth + colGap;

    const addr = order.shippingAddress || {};
    const addressLines = [
      `${addr.line1 || ''}${addr.line2 ? `, ${addr.line2}` : ''}`,
      `${addr.city || ''}, ${addr.state || ''} - ${addr.pincode || ''}`,
      `Phone: ${order.customerPhone || addr.phone || '-'}`,
      `Email: ${order.customerEmail || addr.email || '-'}`
    ]
      .filter(Boolean)
      .join('\n');

    doc.font('Helvetica').fontSize(8.5);
    const addrTextHeight = doc.heightOfString(addressLines, { width: boxWidth - 24, lineGap: 2 });
    const leftBoxHeight = 32 + 16 + addrTextHeight + 12;

    const paymentLines = [
      `Order Number: ${order.orderNumber}`,
      `Order Status: ${order.orderStatus}`,
      `Payment Status: ${(order.paymentStatus || 'pending').toUpperCase()}`,
      `Payment Method: Razorpay`,
      `Transaction ID: ${order.razorpayPaymentId || 'N/A'}`
    ].join('\n');
    const payTextHeight = doc.heightOfString(paymentLines, { width: boxWidth - 24, lineGap: 2 });
    const infoBoxHeight = Math.max(leftBoxHeight, 32 + payTextHeight + 14, 108);

    // Draw Left Box
    doc.rect(leftX, infoTop, boxWidth, infoBoxHeight).fillAndStroke('#FFFFFF', '#E8E3DA');
    doc.rect(leftX, infoTop, boxWidth, 22).fill('#F8F6F1');
    doc.moveTo(leftX, infoTop + 22).lineTo(leftX + boxWidth, infoTop + 22).stroke('#E8E3DA');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#111111').text('BILLED & SHIPPED TO', leftX + 12, infoTop + 7);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#111111').text(addr.fullName || 'Customer', leftX + 12, infoTop + 30, {
      width: boxWidth - 24
    });
    doc.font('Helvetica').fontSize(8.5).fillColor('#444444').text(addressLines, leftX + 12, infoTop + 44, {
      width: boxWidth - 24,
      lineGap: 2
    });

    // Draw Right Box
    doc.rect(rightX, infoTop, boxWidth, infoBoxHeight).fillAndStroke('#FFFFFF', '#E8E3DA');
    doc.rect(rightX, infoTop, boxWidth, 22).fill('#F8F6F1');
    doc.moveTo(rightX, infoTop + 22).lineTo(rightX + boxWidth, infoTop + 22).stroke('#E8E3DA');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#111111').text('ORDER & PAYMENT DETAILS', rightX + 12, infoTop + 7);
    doc.font('Helvetica').fontSize(8.5).fillColor('#444444').text(paymentLines, rightX + 12, infoTop + 30, {
      width: boxWidth - 24,
      lineGap: 2
    });

    // 3. LINE-ITEMS TABLE BOX
    let y = infoTop + infoBoxHeight + 16;

    const drawTableHeader = (startY) => {
      doc.rect(PAGE_LEFT, startY, PAGE_WIDTH, 24).fill('#111111');
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
      doc.text('#', PAGE_LEFT + 10, startY + 8, { width: 18 });
      doc.text('PRODUCT / FRAGRANCE', PAGE_LEFT + 32, startY + 8, { width: 205 });
      doc.text('SIZE', PAGE_LEFT + 242, startY + 8, { width: 105 });
      doc.text('QTY', PAGE_LEFT + 350, startY + 8, { width: 28, align: 'right' });
      doc.text('RATE', PAGE_LEFT + 382, startY + 8, { width: 60, align: 'right' });
      doc.text('TOTAL', PAGE_LEFT + 446, startY + 8, { width: 59, align: 'right' });
      return startY + 24;
    };

    const tableTop = y;
    y = drawTableHeader(y);

    doc.font('Helvetica').fontSize(8.5);
    orderItems.forEach((item, index) => {
      const titleText = `${item.brandName} - ${item.productName}`;
      const sizeText = item.sizeLabel || 'Standard';
      const titleHeight = doc.heightOfString(titleText, { width: 205 });
      const sizeHeight = doc.heightOfString(sizeText, { width: 105 });
      const rowHeight = Math.max(26, Math.max(titleHeight, sizeHeight) + 12);

      if (y + rowHeight > 745) {
        doc.rect(PAGE_LEFT, tableTop, PAGE_WIDTH, y - tableTop).stroke('#E8E3DA');
        doc.addPage();
        y = drawTableHeader(40);
      }

      if (index % 2 === 1) {
        doc.rect(PAGE_LEFT, y, PAGE_WIDTH, rowHeight).fill('#FAF9F6');
      } else {
        doc.rect(PAGE_LEFT, y, PAGE_WIDTH, rowHeight).fill('#FFFFFF');
      }

      doc.font('Helvetica').fontSize(8.5).fillColor('#222222');
      doc.text(String(index + 1), PAGE_LEFT + 10, y + 7, { width: 18 });
      doc.font('Helvetica-Bold').text(titleText, PAGE_LEFT + 32, y + 7, { width: 205 });
      doc.font('Helvetica').fillColor('#555555').text(sizeText, PAGE_LEFT + 242, y + 7, { width: 105 });
      doc.fillColor('#222222').text(String(item.quantity), PAGE_LEFT + 350, y + 7, { width: 28, align: 'right' });
      doc.text(formatRs(item.unitSellingPrice), PAGE_LEFT + 382, y + 7, { width: 60, align: 'right' });
      doc.font('Helvetica-Bold').text(formatRs(item.lineTotal), PAGE_LEFT + 446, y + 7, { width: 59, align: 'right' });

      y += rowHeight;
      doc.moveTo(PAGE_LEFT, y).lineTo(PAGE_RIGHT, y).stroke('#EFEAE0');
    });

    // Outer table border
    doc.rect(PAGE_LEFT, tableTop, PAGE_WIDTH, y - tableTop).stroke('#E8E3DA');

    // 4. SUMMARY BOX & DECLARATION SECTION
    y += 16;
    const summaryRows = [
      { label: 'Subtotal', value: formatRs(order.subtotal) }
    ];
    if (order.discountAmount > 0) {
      summaryRows.push({
        label: `Discount (${order.couponCode || 'Promo'})`,
        value: `- ${formatRs(order.discountAmount)}`
      });
    }
    summaryRows.push({
      label: 'Shipping',
      value: Number(order.shippingCharge || 0) === 0 ? 'FREE' : formatRs(order.shippingCharge)
    });
    if (showGst) {
      const gstPrefix = isInclusive ? 'Inclusive GST' : 'GST';
      summaryRows.push({
        label: `${gstPrefix} (${effectiveRate}%)`,
        value: formatRs(gstAmount)
      });
      if (order.cgstAmount > 0 || order.sgstAmount > 0) {
        summaryRows.push({
          label: 'CGST + SGST Split',
          value: `${formatRs(order.cgstAmount)} + ${formatRs(order.sgstAmount)}`,
          sub: true
        });
      } else if (order.igstAmount > 0) {
        summaryRows.push({
          label: 'IGST',
          value: formatRs(order.igstAmount),
          sub: true
        });
      }
    }

    const summaryWidth = 235;
    const noteBoxWidth = PAGE_WIDTH - summaryWidth - 15;
    const policyText =
      'All fragrances sold by ASTAR PERFUMES are 100% genuine, factory-sealed originals procured from authorized brand houses and distributors.\n\nNo-Return Policy: Opened or unsealed perfumes are non-returnable due to hygiene and seal integrity. Claims for damaged, wrong, missing, or defective items must be submitted within 48 hours of delivery. Statutory consumer rights under Indian law remain unaffected.';

    doc.font('Helvetica').fontSize(7.5);
    const policyTextHeight = doc.heightOfString(policyText, { width: noteBoxWidth - 24, lineGap: 1.8 });
    const summaryHeight = Math.max(summaryRows.length * 18 + 42, 26 + policyTextHeight + 14);
    if (y + summaryHeight + 50 > 800) {
      doc.addPage();
      y = 40;
    }

    const summaryX = PAGE_RIGHT - summaryWidth;

    doc.rect(summaryX, y, summaryWidth, summaryHeight).fillAndStroke('#FAF9F6', '#E8E3DA');

    let sy = y + 10;
    for (const row of summaryRows) {
      doc
        .font('Helvetica')
        .fontSize(row.sub ? 7.5 : 8.5)
        .fillColor(row.sub ? '#666666' : '#333333')
        .text(row.label, summaryX + 12, sy, { width: 118 });
      doc
        .font(row.sub ? 'Helvetica' : 'Helvetica-Bold')
        .fontSize(row.sub ? 7.5 : 8.5)
        .fillColor(row.sub ? '#666666' : '#111111')
        .text(row.value, summaryX + 128, sy, { width: 95, align: 'right' });
      sy += 18;
    }

    // Grand Total Bar at bottom of Summary Box
    const grandTop = y + summaryHeight - 28;
    doc.rect(summaryX, grandTop, summaryWidth, 28).fill('#111111');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF').text('Grand Total', summaryX + 12, grandTop + 9, { width: 90 });
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#C6A46A')
      .text(formatRs(order.totalAmount), summaryX + 105, grandTop + 8.5, { width: 118, align: 'right' });

    // Left Note Box alongside Summary
    doc.rect(PAGE_LEFT, y, noteBoxWidth, summaryHeight).fillAndStroke('#FFFFFF', '#E8E3DA');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#111111').text('AUTHENTICITY & POLICY', PAGE_LEFT + 12, y + 10);
    doc.font('Helvetica').fontSize(7.5).fillColor('#555555').text(policyText, PAGE_LEFT + 12, y + 24, {
      width: noteBoxWidth - 24,
      lineGap: 1.8
    });

    // 5. FOOTER LINE
    const footerY = y + summaryHeight + 18;
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#777777')
      .text('Thank you for shopping with ASTAR PERFUMES. This is a computer-generated invoice and does not require a physical signature.', PAGE_LEFT, footerY, {
        width: PAGE_WIDTH,
        align: 'center'
      });

    doc.end();
  });
}

export async function buildOrderPackingSlipPdfBuffer(order, orderItems = [], shipment = null) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const LEFT = 40;
    const WIDTH = 515;

    // Header
    doc.rect(LEFT, 36, WIDTH, 72).fillAndStroke('#111111', '#111111');
    doc.rect(LEFT, 36, WIDTH, 3).fill('#C6A46A');
    drawAstarBrandLogo(doc, LEFT + 14, 49, 48, { borderColor: '#C6A46A' });
    const shipPartner = String(shipment?.provider || 'ilogistics').toUpperCase();
    doc
      .font('Helvetica-Bold')
      .fontSize(13.5)
      .fillColor('#FFFFFF')
      .text(`${shipPartner} DISPATCH & PACKING SLIP — ASTAR PERFUMES`, LEFT + 72, 50, { width: WIDTH - 84 });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#E8E3DA')
      .text(
        `Order: ${order.orderNumber}   |   Partner Ref: ${shipment?.ilogisticsRefNo || shipment?.shipmozoOrderId || order.orderNumber}   |   Date: ${formatISTDateTime(
          order.placedAt || order.createdAt
        )}`,
        LEFT + 72,
        74,
        { width: WIDTH - 84 }
      );

    // Ship To + Logistics Box
    let y = 118;
    const boxH = 112;
    doc.rect(LEFT, y, 295, boxH).fillAndStroke('#F8F6F1', '#E8E3DA');
    doc.rect(LEFT + 305, y, WIDTH - 305, boxH).fillAndStroke('#FFFFFF', '#E8E3DA');

    const addr = order.shippingAddress || {};
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#8A6A34').text('DELIVER TO (CUSTOMER DETAILS)', LEFT + 12, y + 10);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111111').text(addr.fullName || 'Customer', LEFT + 12, y + 25, { width: 270 });
    const addrLines = [
      addr.line1,
      addr.line2,
      addr.landmark ? `Landmark: ${addr.landmark}` : '',
      `${addr.city || ''}, ${addr.state || ''} - ${addr.pincode || ''}`
    ]
      .filter(Boolean)
      .join('\n');
    doc.font('Helvetica').fontSize(8.5).fillColor('#333333').text(addrLines, LEFT + 12, y + 40, { width: 270, lineGap: 1.5 });
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#111111')
      .text(`Mobile: ${order.customerPhone || addr.phone || '-'}   |   Email: ${order.customerEmail || '-'}`, LEFT + 12, y + 92, {
        width: 270
      });

    const shipX = LEFT + 317;
    const providerLabel = String(shipment?.provider || 'ilogistics').toUpperCase();
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#8A6A34').text(`${providerLabel} COURIER SLIP DETAILS`, shipX, y + 10);
    const warehouseId = shipment?.ilogisticsWarehouseId || shipment?.shipmozoWarehouseId || '';
    const shipLines = [
      `Partner: ${providerLabel}${warehouseId ? ` (WH: ${warehouseId})` : ''}`,
      `Courier: ${shipment?.courierName || 'Auto Surface / Pending'}`,
      `AWB: ${shipment?.awbCode || 'Pending AWB'}`,
      `Weight: ${shipment?.weightKg || 0.4} kg (${shipment?.dimensionsCm?.length || 14}x${shipment?.dimensionsCm?.breadth || 10}x${shipment?.dimensionsCm?.height || 18} cm)`,
      `Mode: PREPAID • ${formatRs(order.totalAmount)}`
    ].join('\n');
    doc.font('Helvetica').fontSize(8.3).fillColor('#222222').text(shipLines, shipX, y + 26, { width: 185, lineGap: 2.5 });

    // Items Checklist Table
    y += boxH + 18;
    doc.rect(LEFT, y, WIDTH, 24).fill('#111111');
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
    doc.text('PACK', LEFT + 10, y + 8, { width: 35 });
    doc.text('PERFUME / BRAND', LEFT + 48, y + 8, { width: 230 });
    doc.text('SIZE', LEFT + 285, y + 8, { width: 55 });
    doc.text('SKU', LEFT + 342, y + 8, { width: 75 });
    doc.text('QTY', LEFT + 422, y + 8, { width: 35, align: 'center' });
    doc.text('TOTAL', LEFT + 460, y + 8, { width: 45, align: 'right' });

    y += 28;
    let totalUnits = 0;
    for (let i = 0; i < orderItems.length; i++) {
      const item = orderItems[i];
      totalUnits += Number(item.quantity || 1);
      if (y > 720) {
        doc.addPage();
        y = 40;
      }
      doc.rect(LEFT, y - 3, WIDTH, 26).fillAndStroke(i % 2 === 0 ? '#FFFFFF' : '#FAF9F6', '#ECE6DC');
      doc.rect(LEFT + 14, y + 4, 11, 11).stroke('#111111');
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#111111')
        .text(`${item.brandName ? `${item.brandName} — ` : ''}${item.productName || ''}`, LEFT + 48, y + 5, { width: 230 });
      doc.font('Helvetica').fontSize(8.5).fillColor('#333333').text(item.sizeLabel || '-', LEFT + 285, y + 5, { width: 55 });
      doc.font('Helvetica').fontSize(7.5).fillColor('#555555').text(item.sku || '-', LEFT + 342, y + 6, { width: 75 });
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#111111').text(String(item.quantity || 1), LEFT + 422, y + 5, { width: 35, align: 'center' });
      doc.font('Helvetica').fontSize(8.5).fillColor('#111111').text(formatRs(item.lineTotal), LEFT + 455, y + 5, { width: 50, align: 'right' });
      y += 28;
    }

    y += 10;
    doc.rect(LEFT, y, WIDTH, 44).fillAndStroke('#F8F6F1', '#E8E3DA');
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#111111')
      .text(`Total Units to Pack: ${totalUnits}`, LEFT + 14, y + 10)
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#555555')
      .text('Checklist: [ ] Bottle seal intact   [ ] Fragile bubble-wrap applied   [ ] Invoice / Label enclosed', LEFT + 14, y + 25);

    doc.end();
  });
}

export async function buildSupplierOrderListPdfBuffer(report) {
  const taxSetting = await getActiveTaxSetting();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const LEFT = 36;
    const WIDTH = 523;
    let y = 34;

    // 1. Header Banner
    doc.rect(LEFT, y, WIDTH, 76).fillAndStroke('#F8F6F1', '#E8E3DA');
    doc.rect(LEFT, y, WIDTH, 3).fill('#C6A46A');
    drawAstarBrandLogo(doc, LEFT + 12, y + 14, 48, { borderColor: '#E2D8C7' });

    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor('#111111')
      .text('ASTAR PERFUMES — SUPPLIER PURCHASE SHEET', LEFT + 70, y + 15, { width: 270 });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#8A6A34')
      .text(taxSetting.legalBusinessName || 'Astar Perfumes Retail Pvt. Ltd.', LEFT + 70, y + 34, { width: 270 });
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor('#555555')
      .text(report.filterSummary || 'Active Paid Customer Orders', LEFT + 70, y + 48, { width: 270 });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#111111')
      .text('PURCHASE / RESTOCK SUMMARY', LEFT + 345, y + 16, { width: 164, align: 'right' });
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#666666')
      .text(`Generated (IST):\n${report.generatedAtIST || formatISTDateTime(new Date())}`, LEFT + 345, y + 32, {
        width: 164,
        align: 'right',
        lineGap: 2
      });

    y += 88;

    // 2. Top 4 KPI Summary Strip
    const s = report.summary || { totalOrders: 0, totalUnitsOrdered: 0, uniqueProducts: 0, totalBuyCost: 0 };
    const cardGap = 9;
    const cardW = (WIDTH - cardGap * 3) / 4;
    const kpiItems = [
      { label: 'ACTIVE ORDERS', value: String(s.totalOrders || 0), dark: false },
      { label: 'TOTAL BOTTLES NEEDED', value: String(s.totalUnitsOrdered || 0), dark: false },
      { label: 'UNIQUE PRODUCTS', value: String(s.uniqueProducts || 0), dark: false },
      { label: 'EST. SUPPLIER COST', value: formatRs(s.totalBuyCost || 0), dark: true }
    ];

    kpiItems.forEach((card, idx) => {
      const cx = LEFT + idx * (cardW + cardGap);
      doc
        .rect(cx, y, cardW, 44)
        .fillAndStroke(card.dark ? '#171717' : '#FFFFFF', card.dark ? '#171717' : '#E8E3DA');
      doc
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .fillColor(card.dark ? '#C6A46A' : '#777777')
        .text(card.label, cx + 8, y + 8, { width: cardW - 16 });
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(card.dark ? '#FFFFFF' : '#111111')
        .text(card.value, cx + 8, y + 21, { width: cardW - 16 });
    });

    y += 58;

    const suppliers = report.suppliers || [];
    if (suppliers.length === 0) {
      doc.rect(LEFT, y, WIDTH, 56).fillAndStroke('#FAF9F6', '#E8E3DA');
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#111111')
        .text('No paid active orders matched your filter.', LEFT + 16, y + 16)
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#666666')
        .text('Failed, cancelled, and refunded orders are excluded so you never over-order inventory.', LEFT + 16, y + 32);
      doc.end();
      return;
    }

    const drawTableHeader = (topY) => {
      doc.rect(LEFT, topY, WIDTH, 21).fill('#171717');
      doc.font('Helvetica-Bold').fontSize(7.2).fillColor('#FFFFFF');
      doc.text('#', LEFT + 6, topY + 7, { width: 18 });
      doc.text('PERFUME / BRAND', LEFT + 26, topY + 7, { width: 175 });
      doc.text('SIZE', LEFT + 205, topY + 7, { width: 42 });
      doc.text('SKU', LEFT + 250, topY + 7, { width: 68 });
      doc.text('ORDERS', LEFT + 320, topY + 7, { width: 38, align: 'center' });
      doc.text('BUY QTY', LEFT + 360, topY + 7, { width: 42, align: 'center' });
      doc.text('STOCK', LEFT + 404, topY + 7, { width: 34, align: 'center' });
      doc.text('UNIT COST', LEFT + 440, topY + 7, { width: 40, align: 'right' });
      doc.text('TOTAL', LEFT + 482, topY + 7, { width: 36, align: 'right' });
      return topY + 23;
    };

    for (const sup of suppliers) {
      if (y > 685) {
        doc.addPage();
        y = 36;
      }

      // Supplier Banner Header
      doc.rect(LEFT, y, WIDTH, 26).fill('#F3ECE0').stroke('#DECBA8');
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#111111')
        .text(`SUPPLIER: ${sup.supplierName}`, LEFT + 10, y + 5, { width: 290 });
      const contactInfo = [sup.contactPerson, sup.phone].filter(Boolean).join(' • ') || 'Contact not set in Suppliers';
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#6F675C')
        .text(contactInfo, LEFT + 10, y + 16, { width: 290 });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.2)
        .fillColor('#8A6A34')
        .text(`${sup.subtotalQty} bottles  |  ${formatRs(sup.subtotalCost)}`, LEFT + 310, y + 9, {
          width: 202,
          align: 'right'
        });

      y += 28;
      y = drawTableHeader(y);

      const items = sup.items || [];
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        const titleStr = `${it.brandName ? `${it.brandName} — ` : ''}${it.productName || ''}`;
        doc.font('Helvetica-Bold').fontSize(7.8);
        const titleH = doc.heightOfString(titleStr, { width: 175 });
        const rowH = Math.max(22, titleH + 10);

        if (y + rowH > 775) {
          doc.addPage();
          y = 36;
          y = drawTableHeader(y);
        }

        doc.rect(LEFT, y, WIDTH, rowH).fillAndStroke(idx % 2 === 0 ? '#FFFFFF' : '#FAF9F6', '#ECE6DC');
        doc.font('Helvetica').fontSize(7.5).fillColor('#555555').text(String(idx + 1), LEFT + 6, y + 6, { width: 18 });
        doc.font('Helvetica-Bold').fontSize(7.8).fillColor('#111111').text(titleStr, LEFT + 26, y + 6, { width: 175 });
        doc.font('Helvetica').fontSize(7.5).fillColor('#222222').text(it.sizeLabel || '-', LEFT + 205, y + 6, { width: 42 });
        doc.font('Helvetica').fontSize(6.8).fillColor('#666666').text(it.sku || '-', LEFT + 250, y + 7, { width: 68 });
        doc.font('Helvetica').fontSize(7.8).fillColor('#111111').text(String(it.orderCount || 1), LEFT + 320, y + 6, {
          width: 38,
          align: 'center'
        });
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#8A6A34').text(String(it.qtyOrdered || 0), LEFT + 360, y + 6, {
          width: 42,
          align: 'center'
        });
        doc.font('Helvetica').fontSize(7.5).fillColor('#444444').text(String(it.stockOnHand ?? 0), LEFT + 404, y + 6, {
          width: 34,
          align: 'center'
        });
        doc.font('Helvetica').fontSize(7.5).fillColor('#222222').text(formatRs(it.unitCost || 0), LEFT + 434, y + 6, {
          width: 46,
          align: 'right'
        });
        doc.font('Helvetica-Bold').fontSize(7.8).fillColor('#111111').text(formatRs(it.totalCost || 0), LEFT + 480, y + 6, {
          width: 39,
          align: 'right'
        });
        y += rowH;
      }

      y += 12;
    }

    if (y > 725) {
      doc.addPage();
      y = 36;
    }

    // Grand Total Footer
    const orderNumsLine = (report.orderNumbers || []).slice(0, 18).join(', ');
    const extraCount = Math.max(0, (report.orderNumbers || []).length - 18);
    doc.rect(LEFT, y, WIDTH, 48).fillAndStroke('#F8F6F1', '#DECBA8');
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#111111')
      .text(
        `Grand Total: ${s.totalUnitsOrdered} bottles across ${s.totalOrders} customer order(s)  |  Est. Purchase Value: ${formatRs(
          s.totalBuyCost
        )}`,
        LEFT + 12,
        y + 10,
        { width: WIDTH - 24 }
      );
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor('#555555')
      .text(
        `Included Orders: ${orderNumsLine || 'None'}${extraCount > 0 ? ` (+${extraCount} more)` : ''}`,
        LEFT + 12,
        y + 27,
        { width: WIDTH - 24 }
      );

    doc.end();
  });
}
