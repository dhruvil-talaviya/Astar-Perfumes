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

function drawVectorBarcode(doc, value, x, y, width, height) {
  const codeStr = String(value || 'AST-000000').toUpperCase();
  const bars = [];
  for (let i = 0; i < codeStr.length; i++) {
    const ch = codeStr.charCodeAt(i);
    bars.push(1.4, 0.9, ch % 2 === 0 ? 2.1 : 1.1, 0.9, ch % 3 === 0 ? 1.8 : 1.0, 1.1);
  }
  const totalUnits = bars.reduce((a, b) => a + b, 0) || 1;
  const scale = width / totalUnits;
  let cx = x;
  for (let i = 0; i < bars.length; i++) {
    const bw = bars[i] * scale;
    if (i % 2 === 0) {
      doc.rect(cx, y, Math.max(0.6, bw), height).fill('#111111');
    }
    cx += bw;
  }
}

export async function buildOrderPackingSlipPdfBuffer(order, orderItems = [], shipment = null) {
  const taxSetting = await getActiveTaxSetting();

  return new Promise((resolve, reject) => {
    // Standard 4x6 inch (100x150 mm) printable thermal parcel label size: 288 x 432 pt (100% pure white background)
    const LABEL_W = 288;
    const LABEL_H = 432;
    const PAD = 8;
    const INNER_W = LABEL_W - PAD * 2; // 272 pt

    const doc = new PDFDocument({ margin: PAD, size: [LABEL_W, LABEL_H], autoFirstPage: true });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawFrame = () => {
      doc.rect(PAD, PAD, INNER_W, LABEL_H - PAD * 2).lineWidth(0.9).fillAndStroke('#FFFFFF', '#111111');
    };

    drawFrame();

    const rawProvider = String(shipment?.provider || 'ithink_logistics').toLowerCase();
    const shipPartner = rawProvider.includes('ilogistic') || rawProvider.includes('ithink')
      ? 'ITHINK LOGISTICS'
      : rawProvider.toUpperCase();
    const warehouseId = shipment?.ilogisticsWarehouseId || shipment?.shipmozoWarehouseId || '';
    const awbValue = shipment?.awbCode || order.orderNumber || 'PENDING';
    const paymentLabel = order.paymentStatus === 'cod' ? 'COD' : 'PREPAID';

    // 1. Clean White Header Box (y = 8 .. 46) — zero dark ink fill
    doc.rect(PAD, PAD, INNER_W, 38).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
    drawAstarBrandLogo(doc, PAD + 6, PAD + 6, 26, { borderColor: '#111111' });
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#111111')
      .text('ASTAR PERFUME', PAD + 37, PAD + 7, { width: 152, lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(6.3)
      .fillColor('#222222')
      .text(
        `${shipPartner} • PARCEL SLIP${warehouseId ? ` (WH ${warehouseId})` : ''}`,
        PAD + 37,
        PAD + 18.5,
        { width: 156, lineBreak: false, ellipsis: true }
      );
    doc
      .font('Helvetica')
      .fontSize(6.1)
      .fillColor('#333333')
      .text(`Order: ${order.orderNumber}  |  ${formatISTDateTime(order.placedAt || order.createdAt)}`, PAD + 37, PAD + 28, {
        width: 156,
        lineBreak: false
      });

    // Clean Outlined Payment Badge on Top Right
    doc.roundedRect(PAD + INNER_W - 76, PAD + 7, 70, 24, 3).lineWidth(0.9).fillAndStroke('#FFFFFF', '#111111');
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor('#111111')
      .text(paymentLabel, PAD + INNER_W - 74, PAD + 10, { width: 66, align: 'center' });
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#111111')
      .text(formatRs(order.totalAmount), PAD + INNER_W - 74, PAD + 20, { width: 66, align: 'center' });

    // 2. Courier, Barcode & Parcel Spec Row (y = 46 .. 94)
    let y = PAD + 38;
    const metaH = 48;
    doc.rect(PAD, y, 174, metaH).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
    doc.rect(PAD + 174, y, INNER_W - 174, metaH).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');

    doc
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .fillColor('#111111')
      .text(`AWB: ${shipment?.awbCode || 'Pending AWB'}`, PAD + 6, y + 4.5, { width: 162, lineBreak: false, ellipsis: true });
    drawVectorBarcode(doc, awbValue, PAD + 6, y + 15, 160, 19);
    doc
      .font('Helvetica')
      .fontSize(6.4)
      .fillColor('#222222')
      .text(`Courier: ${shipment?.courierName || 'Auto Surface / Lowest Cost'}`, PAD + 6, y + 37.5, {
        width: 162,
        lineBreak: false,
        ellipsis: true
      });

    const dim = shipment?.dimensionsCm || {};
    doc.font('Helvetica-Bold').fontSize(6.2).fillColor('#444444').text('PARCEL SPEC', PAD + 180, y + 5, { width: 86 });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor('#111111')
      .text(`Wt: ${shipment?.weightKg || 0.4} kg`, PAD + 180, y + 15, { width: 86 });
    doc
      .font('Helvetica')
      .fontSize(6.7)
      .fillColor('#222222')
      .text(`${dim.length || 14}x${dim.breadth || 10}x${dim.height || 18} cm`, PAD + 180, y + 26, { width: 86 });
    doc
      .font('Helvetica')
      .fontSize(5.9)
      .fillColor('#444444')
      .text(formatISTDateTime(order.placedAt || order.createdAt), PAD + 180, y + 37, {
        width: 86,
        lineBreak: false,
        ellipsis: true
      });

    // 3. Deliver To (Customer) Block (y = 94 .. 176)
    y += metaH;
    const shipBoxH = 80;
    doc.rect(PAD, y, INNER_W, shipBoxH).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
    const addr = order.shippingAddress || {};
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#444444').text('DELIVER TO:', PAD + 6, y + 5);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#111111')
      .text(addr.fullName || 'Customer', PAD + 52, y + 4, { width: INNER_W - 58, ellipsis: true, lineBreak: false });

    const streetLine = [addr.line1, addr.line2, addr.landmark ? `Near ${addr.landmark}` : '']
      .filter(Boolean)
      .join(', ');
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor('#111111')
      .text(streetLine || '-', PAD + 6, y + 17, { width: INNER_W - 12, height: 28, ellipsis: true });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .fillColor('#111111')
      .text(
        `${addr.city || ''}${addr.state ? `, ${addr.state}` : ''}  —  PIN: ${addr.pincode || ''}`,
        PAD + 6,
        y + 49,
        { width: INNER_W - 12, lineBreak: false, ellipsis: true }
      );

    doc
      .font('Helvetica-Bold')
      .fontSize(7.4)
      .fillColor('#111111')
      .text(`Mobile: ${order.customerPhone || addr.phone || '-'}`, PAD + 6, y + 64, { width: 120, lineBreak: false })
      .font('Helvetica')
      .fontSize(6.5)
      .fillColor('#333333')
      .text(order.customerEmail || '', PAD + 126, y + 64.5, { width: INNER_W - 132, align: 'right', ellipsis: true, lineBreak: false });

    // 4. Clean White Packing Checklist Table (zero dark fills)
    y += shipBoxH;
    const drawTableHeader = (topY) => {
      doc.rect(PAD, topY, INNER_W, 15).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
      doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#111111');
      doc.text('PACK', PAD + 5, topY + 4.5, { width: 20 });
      doc.text('SKU', PAD + 26, topY + 4.5, { width: 52 });
      doc.text('PERFUME / SIZE', PAD + 80, topY + 4.5, { width: 154 });
      doc.text('QTY', PAD + 236, topY + 4.5, { width: 28, align: 'right' });
      return topY + 15;
    };

    y = drawTableHeader(y);
    const FOOTER_H = 58;
    const MAX_TABLE_BOTTOM = LABEL_H - PAD - FOOTER_H;
    let totalUnits = 0;

    for (let i = 0; i < orderItems.length; i++) {
      const item = orderItems[i];
      totalUnits += Number(item.quantity || 1);
      if (y + 18 > MAX_TABLE_BOTTOM) {
        doc.addPage({ margin: PAD, size: [LABEL_W, LABEL_H] });
        drawFrame();
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor('#111111')
          .text(`${order.orderNumber} (Continued)`, PAD + 7, PAD + 6);
        y = drawTableHeader(PAD + 20);
      }

      doc.rect(PAD, y, INNER_W, 18).lineWidth(0.5).fillAndStroke('#FFFFFF', '#CCCCCC');
      doc.rect(PAD + 7, y + 5.5, 7, 7).lineWidth(0.7).stroke('#111111');
      doc
        .font('Helvetica')
        .fontSize(6.1)
        .fillColor('#222222')
        .text(item.sku || '-', PAD + 26, y + 5.5, { width: 52, lineBreak: false, ellipsis: true });
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#111111')
        .text(`${item.productName || ''} (${item.sizeLabel || '-'})`, PAD + 80, y + 5, {
          width: 154,
          lineBreak: false,
          ellipsis: true
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#111111')
        .text(String(item.quantity || 1), PAD + 236, y + 4.5, { width: 28, align: 'right' });
      y += 18;
    }

    // 5. Clean White Return Address & Fragile Footer Box
    const footerY = LABEL_H - PAD - FOOTER_H;
    doc.rect(PAD, footerY, INNER_W, 16).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#111111')
      .text(`TOTAL UNITS: ${totalUnits}`, PAD + 6, footerY + 4.5, { width: 92 });
    doc
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor('#111111')
      .text('HANDLE WITH CARE • FRAGILE GLASS', PAD + 98, footerY + 4.5, { width: 168, align: 'right' });

    const returnY = footerY + 16;
    doc.rect(PAD, returnY, INNER_W, 42).lineWidth(0.8).fillAndStroke('#FFFFFF', '#111111');
    const storeName = taxSetting.legalName || 'Astar Perfumes';
    const storeAddr =
      taxSetting.registeredAddress || 'Surat, Gujarat - 395006, India';
    const storePhone = taxSetting.supportPhone || '8200198926';
    doc
      .font('Helvetica-Bold')
      .fontSize(6.1)
      .fillColor('#444444')
      .text('SHIPPED BY / IF UNDELIVERED, RETURN TO:', PAD + 6, returnY + 4.5);
    doc
      .font('Helvetica-Bold')
      .fontSize(7.2)
      .fillColor('#111111')
      .text(`${storeName}  |  Ph: ${storePhone}`, PAD + 6, returnY + 13.5, { width: INNER_W - 12, lineBreak: false, ellipsis: true });
    doc
      .font('Helvetica')
      .fontSize(6.4)
      .fillColor('#222222')
      .text(storeAddr, PAD + 6, returnY + 23.5, { width: INNER_W - 12, height: 16, ellipsis: true });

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
