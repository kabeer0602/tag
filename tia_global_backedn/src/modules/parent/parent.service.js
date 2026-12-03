const path = require('path');
const fs = require('fs');
const ParentModel = require('./parent.model');
const ApiError = require('../../utils/apiError');
const env = require('../../config/env');

const formatMonthYear = (date) => {
  if (!date) return 'May 2025';
  const d = new Date(date);
  const months = ['Jan', 'Feb', 'Mar', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
};

const formatFullDate = (date) => {
  if (!date) return 'May 20, 2025';
  const d = new Date(date);
  const months = ['Jan', 'Feb', 'Mar', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const getBaseUrl = (req) => {
  if (env.baseUrl && env.baseUrl.trim()) return env.baseUrl.trim().replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
};

const ParentService = {
  getParentOverview: async (parentId) => {
    const parentUser = await ParentModel.findParentById(parentId);
    if (!parentUser) {
      throw new ApiError(404, 'Parent account not found');
    }

    const parent = {
      id: `usr_p_${parentUser.id}`,
      numericId: parentUser.id,
      fullName: `${parentUser.first_name || ''} ${parentUser.last_name || ''}`.trim(),
      email: parentUser.email,
      phone: parentUser.phone,
    };

    const childrenRows = await ParentModel.findChildrenWithTuition(parentId);

    let totalDueUSD = 0;
    const children = childrenRows.map((c) => {
      const tuitionUSD = parseFloat(Number(c.tuition_amount || 350.00).toFixed(2));
      const statusUpper = (c.tuition_status || 'PAID').toUpperCase();

      if (statusUpper !== 'PAID') {
        totalDueUSD += tuitionUSD;
      }

      return {
        studentId: `std_${c.student_id}`,
        numericId: c.student_id,
        name: `${c.first_name || ''} ${c.last_name || ''}`.trim(),
        gradeLevel: c.grade_level || '1st Grade',
        academy: c.academy || 'Global Academy',
        monthlyTuitionUSD: tuitionUSD,
        formattedTuition: `$${tuitionUSD.toFixed(2)}`,
        tuitionStatus: statusUpper,
      };
    });

    const billingSummary = {
      currency: 'USD',
      totalDueUSD: parseFloat(totalDueUSD.toFixed(2)),
      formattedTotalDue: `$${totalDueUSD.toFixed(2)}`,
    };

    return {
      parent,
      children,
      billingSummary,
    };
  },

  getParentPayments: async (parentId, query, req) => {
    const { student_id, studentId, child_id, status, year } = query;
    const filterStudentId = student_id || studentId || child_id;

    const childrenRows = await ParentModel.findChildrenList(parentId);

    if (childrenRows.length === 0) {
      return {
        childrenFormatted: [],
        selectedStudentPayload: null,
        stats: {
          outstanding_balance: 0,
          formatted_outstanding_balance: '$0.00',
          total_paid_this_year: 0,
          formatted_total_paid: '$0.00',
          next_due_date: 'N/A',
        },
        payments: [],
        isEmpty: true,
      };
    }

    let selectedStudent = null;
    if (filterStudentId) {
      selectedStudent = childrenRows.find((c) => String(c.id) === String(filterStudentId));
    }
    if (!selectedStudent) {
      selectedStudent = childrenRows[0];
    }

    const activeStudentId = selectedStudent ? selectedStudent.id : null;

    if (activeStudentId) {
      try {
        const hasInv = await ParentModel.hasExistingInvoice(activeStudentId);
        if (!hasInv) {
          const InvoiceService = require('../../services/invoice.service');
          await InvoiceService.generateInvoiceForStudent(activeStudentId).catch(() => null);
        }
      } catch (e) {
        console.error(`[AUTO_INVOICE_GEN_ERR] student ${activeStudentId}:`, e.message);
      }
    }

    const rows = await ParentModel.findParentInvoices({
      parentId,
      studentId: activeStudentId,
      status,
      year,
    });

    const invoiceIds = rows.map((r) => r.id);
    const itemsRows = await ParentModel.findInvoiceItems(invoiceIds);
    const itemsMap = {};
    itemsRows.forEach((item) => {
      if (!itemsMap[item.invoice_id]) itemsMap[item.invoice_id] = [];
      itemsMap[item.invoice_id].push(item);
    });

    const baseUrl = getBaseUrl(req);

    let outstandingBalance = 0;
    let totalPaidThisYear = 0;
    let paidCount = 0;
    let nextDueDate = null;

    const payments = rows.map((r, idx) => {
      const totalUSD = parseFloat(Number(r.grand_total || 0).toFixed(2));
      const rawStatus = (r.invoice_status || 'pending').toLowerCase();
      const statusTitle = rawStatus === 'paid' ? 'Paid' : rawStatus === 'overdue' ? 'Overdue' : 'Pending';
      const txnId = r.invoice_number || `txn_${String(r.id).padStart(3, '0')}`;

      const invItems = itemsMap[r.id] || [];
      let tuitionFee = 0;
      let bookFee = 0;

      if (invItems.length > 0) {
        invItems.forEach((it) => {
          const nameLower = (it.item_name || '').toLowerCase();
          const amt = parseFloat(it.amount || 0);
          if (nameLower.includes('tuition')) {
            tuitionFee += amt;
          } else {
            bookFee += amt;
          }
        });
      }

      if (tuitionFee === 0 && bookFee === 0) {
        if (totalUSD > 50) {
          tuitionFee = totalUSD - 50;
          bookFee = 50;
        } else {
          tuitionFee = totalUSD;
          bookFee = 0;
        }
      }

      if (rawStatus === 'paid') {
        totalPaidThisYear += totalUSD;
        paidCount += 1;
      } else {
        outstandingBalance += totalUSD;
        if (!nextDueDate && r.due_date) {
          nextDueDate = r.due_date;
        }
      }

      const formattedDueDate = formatFullDate(r.due_date);
      const invoiceMonth = formatMonthYear(r.due_date || r.created_at);

      return {
        s_no: idx + 1,
        id: txnId,
        invoice_id: r.id,
        invoiceId: r.id,
        invoice_number: r.invoice_number,
        student_id: r.student_id,
        student_name: r.student_name,
        grade: r.grade_level,

        month: invoiceMonth,
        invoice_month: invoiceMonth,
        inv_month: invoiceMonth,

        tuition_fee: parseFloat(tuitionFee.toFixed(2)),
        tuitionFee: parseFloat(tuitionFee.toFixed(2)),
        formatted_tuition_fee: `$${tuitionFee.toFixed(0)}`,
        formattedTuitionFee: `$${tuitionFee.toFixed(0)}`,

        book_fee: parseFloat(bookFee.toFixed(2)),
        bookFee: parseFloat(bookFee.toFixed(2)),
        formatted_book_fee: `$${bookFee.toFixed(0)}`,
        formattedBookFee: `$${bookFee.toFixed(0)}`,

        total: totalUSD,
        grand_total: totalUSD,
        amountUSD: totalUSD,
        formatted_total: `$${totalUSD.toFixed(0)}`,
        formattedTotal: `$${totalUSD.toFixed(0)}`,
        formattedAmount: `$${totalUSD.toFixed(2)}`,

        status: statusTitle,
        raw_status: rawStatus,

        due_date: formattedDueDate,
        dueDate: formattedDueDate,
        raw_due_date: r.due_date,

        action: rawStatus === 'paid' ? 'Download Receipt' : 'Pay Now',
        can_pay: rawStatus !== 'paid',
        is_paid: rawStatus === 'paid',
        receipt_url: `${baseUrl}/uploads/receipts/${txnId}.pdf`,
        receiptUrl: `${baseUrl}/uploads/receipts/${txnId}.pdf`,
        payment_method: r.payment_method || 'Zelle / Card',
        created_at: r.created_at,
      };
    });

    const nextDueDateFormatted = nextDueDate ? formatFullDate(nextDueDate) : '31 May 2025';

    const stats = {
      outstanding_balance: parseFloat(outstandingBalance.toFixed(2)),
      outstandingBalance: parseFloat(outstandingBalance.toFixed(2)),
      outstandingTuitionBalance: parseFloat(outstandingBalance.toFixed(2)),
      formatted_outstanding_balance: `$${outstandingBalance.toFixed(2)}`,
      formattedOutstandingBalance: `$${outstandingBalance.toFixed(2)}`,

      total_paid_this_year: paidCount || parseFloat(totalPaidThisYear.toFixed(2)),
      totalPaidThisYear: paidCount || parseFloat(totalPaidThisYear.toFixed(2)),
      total_paid_amount: parseFloat(totalPaidThisYear.toFixed(2)),
      formatted_total_paid: `$${totalPaidThisYear.toFixed(2)}`,

      next_due_date: nextDueDateFormatted,
      nextDueDate: nextDueDateFormatted,
      currency: 'USD',
      currencySymbol: '$',
    };

    const childrenFormatted = childrenRows.map((c) => ({
      id: c.id,
      name: c.name?.trim() || `${c.first_name || ''} ${c.last_name || ''}`.trim(),
      firstName: c.first_name,
      lastName: c.last_name,
      gradeLevel: c.grade_level || '1st Grade',
      academy: c.academy || 'Global Academy',
      profileImage: c.profile_image,
      isSelected: String(c.id) === String(activeStudentId),
    }));

    const selectedStudentPayload = {
      id: selectedStudent.id,
      name: selectedStudent.name?.trim() || `${selectedStudent.first_name || ''} ${selectedStudent.last_name || ''}`.trim(),
      gradeLevel: selectedStudent.grade_level || '1st Grade',
      academy: selectedStudent.academy || 'Global Academy',
    };

    return {
      childrenFormatted,
      selectedStudentPayload,
      stats,
      payments,
      isEmpty: false,
    };
  },

  getParentHandbook: async (parentId, req) => {
    const invoiceRows = await ParentModel.findParentInvoiceStatuses(parentId);
    const hasOverdue = invoiceRows.some((i) => i.invoice_status === 'overdue');
    const isUnlocked = !hasOverdue;

    const handbook = (await ParentModel.findLatestHandbook()) || {
      id: 1,
      title: 'TIA Global Student & Parent Handbook 2026-2027',
      file_url: '/uploads/handbooks/student_handbook_2026.pdf',
      file_name: 'student_handbook_2026.pdf',
    };

    const baseUrl = getBaseUrl(req);
    const fullFileUrl = handbook.file_url.startsWith('http') ? handbook.file_url : `${baseUrl}${handbook.file_url}`;
    const downloadUrl = `${baseUrl}/api/parent/handbook/download`;

    if (isUnlocked) {
      return {
        isUnlocked: true,
        data: {
          id: handbook.id,
          isUnlocked: true,
          is_unlocked: true,
          unlocked: true,
          title: handbook.title,
          description: 'School Policies, Guidelines and Important Information',
          fileUrl: downloadUrl,
          file_url: downloadUrl,
          staticUrl: fullFileUrl,
          downloadUrl: downloadUrl,
          download_url: downloadUrl,
          url: downloadUrl,
          directDownloadUrl: `${baseUrl}/api/handbooks/download/${handbook.id}`,
          fileName: handbook.file_name || 'handbook.pdf',
          file_name: handbook.file_name || 'handbook.pdf',
          fileSize: '3.4 MB',
          file_size: '3.4 MB',
        },
      };
    }

    return {
      isUnlocked: false,
      data: {
        id: handbook.id,
        isUnlocked: false,
        is_unlocked: false,
        unlocked: false,
        title: handbook.title,
      },
    };
  },

  getHandbookFilePath: async () => {
    const handbook = await ParentModel.findLatestHandbook();
    if (!handbook) {
      throw new ApiError(404, 'No handbook available to download');
    }

    const filename = path.basename(handbook.file_url);
    let filePath = path.join(__dirname, '../../../public/uploads/handbooks', filename);

    if (!fs.existsSync(filePath)) {
      const folders = ['forms', 'general', 'handbooks', 'assignments', 'profiles'];
      for (const f of folders) {
        const candidate = path.join(__dirname, '../../../public/uploads', f, filename);
        if (fs.existsSync(candidate)) {
          filePath = candidate;
          break;
        }
      }
    }

    if (!fs.existsSync(filePath)) {
      throw new ApiError(404, 'Handbook file not found on server');
    }

    const downloadName = handbook.file_name || `${handbook.title || 'Handbook'}.pdf`;
    return { filePath, downloadName };
  }
};

module.exports = ParentService;
