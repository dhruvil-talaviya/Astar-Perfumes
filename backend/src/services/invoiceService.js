import PDFDocument from 'pdfkit';
import { getActiveTaxSetting, round2 } from './taxService.js';
import { formatISTDateTime } from '../utils/dateIST.js';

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

    // Star-A Perfume Emblem cleanly bounded inside left header area (approx 46x40pt)
    doc.save().translate(52, 52).scale(0.24);
    doc
      .path(
        'M116 20 L144 82 C131 85 119 91 108 99 L116 54 L92 94 L40 90 L82 117 L50 180 L76 146 C96 122 122 99 154 84 C172 76 189 72 204 71 C174 79 144 96 116 126 L132 126 L149 167 L124 148 L88 148 L50 180 L88 119 L59 99 L98 99 L116 20 Z'
      )
      .fill('#111111');
    doc.rect(137, 59, 16, 8).fill('#111111');
    doc.rect(139, 45, 12, 12).fill('#111111');
    doc.restore();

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
    const shipPartner = String(shipment?.provider || 'shipmozo').toUpperCase();
    doc
      .font('Helvetica-Bold')
      .fontSize(14.5)
      .fillColor('#FFFFFF')
      .text(`${shipPartner} DISPATCH & PACKING SLIP — ASTAR PERFUMES`, LEFT + 16, 50);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#E8E3DA')
      .text(
        `Order: ${order.orderNumber}   |   Shipmozo Ref: ${shipment?.shipmozoOrderId || order.orderNumber}   |   Date: ${formatISTDateTime(
          order.placedAt || order.createdAt
        )}`,
        LEFT + 16,
        75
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
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#8A6A34').text('SHIPMOZO COURIER SLIP DETAILS', shipX, y + 10);
    const providerLabel = String(shipment?.provider || 'shipmozo').toUpperCase();
    const shipLines = [
      `Partner: ${providerLabel}${shipment?.shipmozoWarehouseId ? ` (WH: ${shipment.shipmozoWarehouseId})` : ''}`,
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
