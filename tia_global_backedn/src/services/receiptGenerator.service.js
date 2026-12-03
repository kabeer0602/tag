const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { pool } = require('../config/db');

const RECEIPTS_DIR = path.join(__dirname, '../../public/uploads/receipts');
if (!fs.existsSync(RECEIPTS_DIR)) {
  fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
}

class ReceiptGeneratorService {
  /**
   * Generate official PDF receipt for an invoice and save to disk
   * @param {string|number} invoiceIdOrNumber
   * @returns {Promise<string>} File path
   */
  static async generateReceiptPdf(invoiceIdOrNumber) {
    const cleanId = String(invoiceIdOrNumber).replace(/\.pdf$/i, '').trim();

    // 1. Fetch invoice and related data
    const [invRows] = await pool.execute(
      `
      SELECT
        si.id,
        si.invoice_number,
        si.student_id,
        si.parent_id,
        si.grand_total,
        si.subtotal,
        si.discount,
        si.tax,
        si.currency,
        si.invoice_status,
        si.due_date,
        si.paid_at,
        si.created_at,
        s.first_name AS student_first_name,
        s.last_name AS student_last_name,
        s.grade_level,
        s.academy,
        p.first_name AS parent_first_name,
        p.last_name AS parent_last_name,
        p.email AS parent_email,
        pt.provider AS payment_provider,
        pt.transaction_reference,
        pt.payment_date
      FROM student_invoice si
      LEFT JOIN students s ON s.id = si.student_id
      LEFT JOIN users p ON p.id = si.parent_id
      LEFT JOIN payment_transactions pt ON pt.invoice_id = si.id
      WHERE si.id = ? OR si.invoice_number = ?
      ORDER BY pt.id DESC
      LIMIT 1
      `,
      [isNaN(Number(cleanId)) ? -1 : Number(cleanId), cleanId]
    );

    if (invRows.length === 0) {
      throw new Error(`Invoice with ID or Number '${cleanId}' not found in database.`);
    }

    const inv = invRows[0];
    const invoiceNumber = inv.invoice_number || `INV-${inv.id}`;
    const filePath = path.join(RECEIPTS_DIR, `${invoiceNumber}.pdf`);

    // 2. Fetch invoice items
    const [items] = await pool.execute(
      `SELECT item_name, amount, quantity, total FROM student_invoice_items WHERE invoice_id = ?`,
      [inv.id]
    );

    const invoiceItems = items.length > 0 ? items : [
      {
        item_name: `Tuition Fee (${inv.grade_level || 'Grade Level'})`,
        amount: inv.grand_total,
        quantity: 1,
        total: inv.grand_total,
      }
    ];

    // 3. Create PDF Document
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    const primaryColor = '#F26E22'; // TIAG Orange
    const darkColor = '#1F2937';
    const grayColor = '#6B7280';
    const lightBg = '#F9FAFB';

    // Header Branding
    doc.rect(0, 0, 595.28, 110).fill('#18181B'); // Dark Top Bar

    doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('TIA GLOBAL ACADEMY', 40, 30);
    doc.fillColor('#F97316').fontSize(11).font('Helvetica').text('Excellence in Education & Character', 40, 56);
    doc.fillColor('#9CA3AF').fontSize(9).text('Email: info@tiaglobal.org | Web: www.tiaglobal.org', 40, 72);

    doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('OFFICIAL RECEIPT', 380, 35, { align: 'right' });
    const statusText = (inv.invoice_status || 'PAID').toUpperCase();
    doc.fillColor(statusText === 'PAID' ? '#10B981' : '#F59E0B').fontSize(12).font('Helvetica-Bold').text(`STATUS: ${statusText}`, 380, 60, { align: 'right' });

    doc.moveDown(4);

    // Info Grid
    const startY = 135;
    doc.roundedRect(40, startY, 250, 95, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
    doc.roundedRect(305, startY, 250, 95, 6).fillAndStroke('#F8FAFC', '#E2E8F0');

    // Left: Billed To
    doc.fillColor(darkColor).fontSize(10).font('Helvetica-Bold').text('BILLED TO (PARENT / STUDENT):', 52, startY + 12);
    doc.font('Helvetica').fontSize(9).fillColor(darkColor);
    doc.text(`Parent: ${inv.parent_first_name || ''} ${inv.parent_last_name || 'Valued Parent'}`, 52, startY + 28);
    doc.text(`Email: ${inv.parent_email || 'parent@tiaglobal.org'}`, 52, startY + 42);
    doc.text(`Student: ${inv.student_first_name || ''} ${inv.student_last_name || 'Student'}`, 52, startY + 56);
    doc.text(`Grade: ${inv.grade_level || '1st Grade'} | Academy: ${inv.academy || 'Global Academy'}`, 52, startY + 70);

    // Right: Payment Details
    const paidDate = inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const dueDate = inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A';

    doc.fillColor(darkColor).fontSize(10).font('Helvetica-Bold').text('PAYMENT DETAILS:', 317, startY + 12);
    doc.font('Helvetica').fontSize(9).fillColor(darkColor);
    doc.text(`Receipt No: REC-${invoiceNumber.replace('INV-', '')}`, 317, startY + 28);
    doc.text(`Invoice No: ${invoiceNumber}`, 317, startY + 42);
    doc.text(`Payment Date: ${paidDate}`, 317, startY + 56);
    doc.text(`Payment Method: ${inv.payment_provider ? (inv.payment_provider === 'stripe' ? 'Stripe (Card)' : inv.payment_provider) : 'Credit Card / Stripe'}`, 317, startY + 70);

    // Table Header
    const tableTop = 250;
    doc.rect(40, tableTop, 515, 24).fill('#F26E22');
    doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
    doc.text('DESCRIPTION / FEE COMPONENT', 50, tableTop + 7);
    doc.text('QTY', 340, tableTop + 7, { width: 40, align: 'center' });
    doc.text('UNIT PRICE', 390, tableTop + 7, { width: 70, align: 'right' });
    doc.text('AMOUNT', 470, tableTop + 7, { width: 75, align: 'right' });

    // Table Rows
    let curY = tableTop + 24;
    doc.font('Helvetica').fontSize(9).fillColor(darkColor);

    invoiceItems.forEach((item, index) => {
      const bg = index % 2 === 0 ? '#FFFFFF' : '#F9FAFB';
      doc.rect(40, curY, 515, 22).fill(bg);
      doc.fillColor(darkColor);
      doc.text(item.item_name || 'Tuition Fee', 50, curY + 6);
      doc.text(String(item.quantity || 1), 340, curY + 6, { width: 40, align: 'center' });
      doc.text(`$${parseFloat(item.amount || 0).toFixed(2)}`, 390, curY + 6, { width: 70, align: 'right' });
      doc.text(`$${parseFloat(item.total || item.amount || 0).toFixed(2)}`, 470, curY + 6, { width: 75, align: 'right' });
      curY += 22;
    });

    // Summary Box
    curY += 15;
    doc.roundedRect(320, curY, 235, 80, 4).fillAndStroke('#F8FAFC', '#E2E8F0');
    doc.fillColor(darkColor).fontSize(9);

    const grandTotal = parseFloat(Number(inv.grand_total || 0).toFixed(2));
    const subtotal = parseFloat(Number(inv.subtotal || grandTotal).toFixed(2));

    doc.text('Subtotal:', 335, curY + 12);
    doc.text(`$${subtotal.toFixed(2)} ${inv.currency || 'USD'}`, 440, curY + 12, { align: 'right', width: 100 });

    doc.text('Discounts / Adjustments:', 335, curY + 28);
    doc.text(`$${parseFloat(Number(inv.discount || 0)).toFixed(2)}`, 440, curY + 28, { align: 'right', width: 100 });

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#F26E22');
    doc.text('Total Amount Paid:', 335, curY + 48);
    doc.text(`$${grandTotal.toFixed(2)} ${inv.currency || 'USD'}`, 440, curY + 48, { align: 'right', width: 100 });

    // Official Stamp & Verification
    doc.roundedRect(40, curY, 260, 80, 4).fillAndStroke('#ECFDF5', '#A7F3D0');
    doc.fillColor('#065F46').fontSize(10).font('Helvetica-Bold').text('✓ OFFICIAL VERIFIED RECEIPT', 52, curY + 14);
    doc.fillColor('#047857').fontSize(8).font('Helvetica');
    doc.text('This receipt confirms that the payment has been received and processed in full by TIA Global Academy.', 52, curY + 30, { width: 235 });
    doc.text(`Transaction Ref: ${inv.transaction_reference || 'TXN-STRIPE-' + inv.id}`, 52, curY + 58);

    // Footer
    doc.rect(40, 750, 515, 1).fill('#E5E7EB');
    doc.fillColor(grayColor).fontSize(8).font('Helvetica');
    doc.text('Thank you for choosing TIA Global Academy for your child’s educational journey.', 40, 760, { align: 'center', width: 515 });
    doc.text('For any billing inquiries or assistance, please contact finance@tiaglobal.org', 40, 772, { align: 'center', width: 515 });

    doc.end();

    return new Promise((resolve, reject) => {
      writeStream.on('finish', () => resolve(filePath));
      writeStream.on('error', (err) => reject(err));
    });
  }
}

module.exports = ReceiptGeneratorService;
