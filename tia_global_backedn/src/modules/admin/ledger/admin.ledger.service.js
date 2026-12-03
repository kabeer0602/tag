const AdminLedgerModel = require('./admin.ledger.model');
const ApiError = require('../../../utils/apiError');

const formatMonth = (date) => {
  if (!date) return 'September 2026';
  const d = new Date(date);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
};

const formatDate = (date) => {
  if (!date) return '2026-09-10';
  const d = new Date(date);
  return d.toISOString().split('T')[0];
};

const AdminLedgerService = {
  getFeePayments: async ({ query, req }) => {
    const { page = 1, limit = 50, status, search, year } = query;
    const offset = (Math.max(Number(page), 1) - 1) * Number(limit);
    const targetYear = parseInt(year, 10) || new Date().getFullYear();

    const summaryData = await AdminLedgerModel.getSummaryStats();
    const totalInvoices = Number(summaryData.totalInvoicesCount) || 0;
    const paidInvoices = Number(summaryData.paidInvoicesCount) || 0;
    const pendingInvoices = Number(summaryData.pendingInvoicesCount) || 0;
    const overdueInvoices = Number(summaryData.overdueInvoicesCount) || 0;
    const totalCollectedUSD = parseFloat(Number(summaryData.totalCollectedUSD || 0).toFixed(2));
    const totalOutstandingUSD = parseFloat(Number(summaryData.totalOutstandingUSD || 0).toFixed(2));

    const stats = {
      currency: 'USD',
      currencySymbol: '$',

      total_invoices: totalInvoices,
      totalInvoices: totalInvoices,
      totalInvoicesCount: totalInvoices,
      total: totalInvoices,

      paid_invoices: paidInvoices,
      paidInvoices: paidInvoices,
      paidInvoicesCount: paidInvoices,
      paid: paidInvoices,

      pending_invoices: pendingInvoices,
      pendingInvoices: pendingInvoices,
      pendingInvoicesCount: pendingInvoices,
      pending: pendingInvoices,

      overdue_invoices: overdueInvoices,
      overdueInvoices: overdueInvoices,
      overdueInvoicesCount: overdueInvoices,
      overdue: overdueInvoices,

      total_collected: totalCollectedUSD,
      totalCollected: totalCollectedUSD,
      totalCollectedUSD: totalCollectedUSD,

      total_outstanding: totalOutstandingUSD,
      totalOutstanding: totalOutstandingUSD,
      totalOutstandingUSD: totalOutstandingUSD,
    };

    const monthlyRows = await AdminLedgerModel.getMonthlyCollection(targetYear);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthMap = {};
    monthlyRows.forEach((r) => {
      monthMap[r.month_num] = parseFloat(Number(r.paid_total || 0).toFixed(2));
    });

    const feesCollection = monthNames.map((m, idx) => ({
      month: m,
      monthIndex: idx + 1,
      amount: monthMap[idx + 1] || 0,
      formattedAmount: `$${(monthMap[idx + 1] || 0).toFixed(2)}`,
    }));

    const chartSeries = feesCollection.map((f) => f.amount);

    const rows = await AdminLedgerModel.getTransactions({
      status,
      search,
      limit,
      offset,
    });

    const protocol = req.protocol;
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;

    const transactions = rows.map((r, idx) => {
      const amountUSD = parseFloat(Number(r.grand_total || 0).toFixed(2));
      const txnId = r.invoice_number || `txn_${String(r.id).padStart(3, '0')}`;
      const studentName = r.student_name?.trim() || 'Student';
      const parentName = r.parent_name?.trim() || 'Parent';
      const invoiceMonth = formatMonth(r.created_at);
      const dueDate = formatDate(r.due_date);

      return {
        s_no: idx + 1,
        sNo: idx + 1,
        id: txnId,
        numericId: r.id,
        invoice_id: r.id,
        invoiceId: r.id,
        invoice_number: r.invoice_number,
        invoiceNumber: r.invoice_number,

        student_name: studentName,
        studentName,
        parent_name: parentName,
        parentName,
        grade: r.grade_level || '1st Grade',
        grade_level: r.grade_level || '1st Grade',
        gradeLevel: r.grade_level || '1st Grade',

        inv_month: invoiceMonth,
        invoice_month: invoiceMonth,
        invoiceMonth,

        total: amountUSD,
        amount: amountUSD,
        amountUSD,
        formatted_amount: `$${amountUSD.toFixed(2)}`,
        formattedAmount: `$${amountUSD.toFixed(2)}`,

        due_date: dueDate,
        dueDate,

        status: (r.invoice_status || 'PENDING').toUpperCase(),
        raw_status: (r.invoice_status || 'pending').toLowerCase(),

        payment_method: r.payment_method ? (r.payment_method.toLowerCase() === 'manual' ? 'Zelle' : r.payment_method) : 'Zelle / Card',
        paymentMethod: r.payment_method ? (r.payment_method.toLowerCase() === 'manual' ? 'Zelle' : r.payment_method) : 'Zelle / Card',
        receipt_url: `${baseUrl}/uploads/receipts/${txnId}.pdf`,
        receiptUrl: `${baseUrl}/uploads/receipts/${txnId}.pdf`,
        created_at: r.created_at,
      };
    });

    return {
      stats,
      targetYear,
      monthNames,
      chartSeries,
      feesCollection,
      transactions,
    };
  },

  updatePaymentStatus: async ({ id, status, paymentMethod }) => {
    if (!status) {
      throw new ApiError(400, 'status is required (PAID, PENDING, OVERDUE, CANCELLED)');
    }

    const normalizedStatus = status.toLowerCase();
    const invoice = await AdminLedgerModel.findInvoiceByIdOrNumber(id);

    if (!invoice) {
      throw new ApiError(404, `Invoice / Transaction ${id} not found`);
    }

    await AdminLedgerModel.updateInvoicePaymentStatus(invoice.id, normalizedStatus);

    if (paymentMethod) {
      const mappedProvider = ['stripe', 'paypal', 'razorpay'].includes(String(paymentMethod).toLowerCase())
        ? String(paymentMethod).toLowerCase()
        : 'manual';

      const mappedTxnStatus = normalizedStatus === 'paid' ? 'success' : normalizedStatus === 'overdue' ? 'failed' : 'pending';

      await AdminLedgerModel.upsertPaymentTransaction({
        invoiceId: invoice.id,
        studentId: invoice.student_id,
        parentId: invoice.parent_id,
        provider: mappedProvider,
        paymentStatus: mappedTxnStatus,
        amount: invoice.grand_total,
      });
    }

    return {
      id,
      status: status.toUpperCase(),
      paymentMethod: paymentMethod || 'Zelle / Card',
      updatedAt: new Date().toISOString(),
    };
  }
};

module.exports = AdminLedgerService;
