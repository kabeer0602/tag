const bcrypt = require('bcrypt');
const TutoringModel = require('./tutoring.model');
const ApiError = require('../../utils/apiError');

const getBaseUrl = (req) => {
  return `${req.protocol}://${req.get('host')}`;
};

const TutoringService = {
  getTutoringProfile: async (userId, req) => {
    const u = await TutoringModel.findTutoringUserById(userId);
    if (!u) {
      throw new ApiError(404, 'Tutoring account not found');
    }

    const baseUrl = getBaseUrl(req);
    const profileImage = u.profile_image
      ? (u.profile_image.startsWith('http') ? u.profile_image : `${baseUrl}${u.profile_image}`)
      : null;

    const learner = (await TutoringModel.findLinkedLearner(userId)) || {};

    return {
      id: `tut_${u.id}`,
      numericId: u.id,
      role: u.role,
      firstName: u.first_name || '',
      lastName: u.last_name || '',
      fullName: `${u.first_name || ''} ${u.last_name || ''}`.trim(),
      email: u.email,
      phone: u.phone || '',
      profileImage,
      approvalStatus: (u.approval_status || 'PENDING').toUpperCase(),
      createdAt: u.created_at,
      learner: {
        id: learner.id ? `std_${learner.id}` : null,
        firstName: learner.first_name || u.first_name || '',
        lastName: learner.last_name || u.last_name || '',
        fullName: `${learner.first_name || u.first_name || ''} ${learner.last_name || u.last_name || ''}`.trim(),
        email: learner.email || u.email,
        gradeLevel: learner.grade_level || 'Adult',
        academy: learner.academy || 'Adult Learning & Tutoring',
        subject: 'Quran Recitation & Tajweed',
      },
    };
  },

  updateTutoringProfile: async (userId, body, file, req) => {
    const {
      firstName,
      lastName,
      phone,
      learnerFirstName,
      learnerLastName,
      gradeLevel,
      academy,
      profileImage: profileImageBody,
    } = body;

    const profileImage = file ? `/uploads/profiles/${file.filename}` : profileImageBody;

    const userUpdates = [];
    const userParams = [];

    const fName = firstName || learnerFirstName;
    const lName = lastName || learnerLastName;

    if (fName !== undefined) {
      userUpdates.push('first_name = ?');
      userParams.push(fName ? fName.trim() : '');
    }
    if (lName !== undefined) {
      userUpdates.push('last_name = ?');
      userParams.push(lName ? lName.trim() : '');
    }
    if (phone !== undefined) {
      userUpdates.push('phone = ?');
      userParams.push(phone ? phone.trim() : null);
    }
    if (profileImage !== undefined) {
      userUpdates.push('profile_image = ?');
      userParams.push(profileImage);
    }

    if (userUpdates.length > 0) {
      await TutoringModel.updateUserFields(userId, userUpdates, userParams);
    }

    const learner = await TutoringModel.findLinkedLearner(userId);
    if (learner && learner.id) {
      const stdUpdates = [];
      const stdParams = [];

      if (fName !== undefined) {
        stdUpdates.push('first_name = ?');
        stdParams.push(fName ? fName.trim() : '');
      }
      if (lName !== undefined) {
        stdUpdates.push('last_name = ?');
        stdParams.push(lName ? lName.trim() : '');
      }
      if (gradeLevel !== undefined) {
        const cleanGrade = String(gradeLevel).trim().toLowerCase();
        const norm = (cleanGrade.includes('adult') || cleanGrade.includes('tutoring')) ? 'Adult' : gradeLevel;
        stdUpdates.push('grade_level = ?');
        stdParams.push(norm);
      }
      if (academy !== undefined) {
        stdUpdates.push('academy = ?');
        stdParams.push(academy);
      }
      if (profileImage !== undefined) {
        stdUpdates.push('profile_image = ?');
        stdParams.push(profileImage);
      }

      if (stdUpdates.length > 0) {
        await TutoringModel.updateStudentFields(learner.id, stdUpdates, stdParams);
      }
    }

    return TutoringService.getTutoringProfile(userId, req);
  },

  changeTutoringPassword: async (userId, oldPassword, newPassword) => {
    if (!oldPassword || !newPassword) {
      throw new ApiError(400, 'oldPassword and newPassword are required');
    }

    const user = await TutoringModel.findUserPassword(userId);
    if (!user || !user.password) {
      throw new ApiError(404, 'User not found');
    }

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) {
      throw new ApiError(400, 'Old password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await TutoringModel.updatePassword(userId, hashedPassword);
  },

  getTutoringPayments: async (userId, query, req) => {
    const { status, year } = query;
    const baseUrl = getBaseUrl(req);

    const learner = await TutoringModel.findLinkedLearner(userId);
    let studentId = learner ? learner.id : null;
    const learnerName = learner
      ? `${learner.first_name || ''} ${learner.last_name || ''}`.trim()
      : 'Learner';
    const gradeLevel = learner?.grade_level || 'Adult';

    if (studentId) {
      try {
        const hasInv = await TutoringModel.hasExistingInvoice(studentId);
        if (!hasInv) {
          const InvoiceService = require('../../services/invoice.service');
          await InvoiceService.generateInvoiceForStudent(studentId).catch(() => null);
        }
      } catch (e) {
        console.error(`[TUTORING_AUTO_INV_ERR] student ${studentId}:`, e.message);
      }
    }

    const rows = await TutoringModel.findTutoringInvoices({
      userId,
      studentId,
      status,
      year,
    });

    let currentBalanceDue = 0;
    let totalPaidThisYear = 0;
    let paidCyclesCount = 0;
    let earliestDueDate = null;
    let monthlyPlanRate = 250;

    const currentYear = new Date().getFullYear();

    const formattedStatements = rows.map((r, index) => {
      const isPaid = String(r.invoice_status).toLowerCase() === 'paid';
      const grandTotal = parseFloat(Number(r.grand_total || 0).toFixed(2));
      const invoiceDate = r.created_at ? new Date(r.created_at) : new Date();
      const dueDateObj = r.due_date ? new Date(r.due_date) : null;

      if (isPaid) {
        if (!r.paid_at || new Date(r.paid_at).getFullYear() === currentYear) {
          totalPaidThisYear += grandTotal;
        }
        paidCyclesCount += 1;
      } else {
        currentBalanceDue += grandTotal;
        if (!earliestDueDate && dueDateObj) {
          earliestDueDate = dueDateObj;
        }
      }

      if (grandTotal > 0 && monthlyPlanRate === 250) {
        monthlyPlanRate = grandTotal;
      }

      const invMonth = invoiceDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
      const formattedDueDate = dueDateObj
        ? dueDateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : 'N/A';

      const programService = 'Adult Math & English Tutoring (Monthly)';
      const txnId = r.invoice_number || `INV-${r.id}`;
      const receiptUrl = `${baseUrl}/uploads/receipts/${txnId}.pdf`;
      const displayStatus = isPaid ? 'Paid' : 'Pending';

      return {
        s_no: index + 1,
        id: txnId,
        invoice_id: r.id,
        invoiceId: r.id,
        invoice_number: txnId,
        month: invMonth,
        billing_cycle: invMonth,
        billingCycle: invMonth,
        program_service: programService,
        programAndService: programService,
        amount: grandTotal,
        amountUSD: grandTotal,
        formatted_amount: `$${grandTotal.toFixed(2)}`,
        formattedAmount: `$${grandTotal.toFixed(2)}`,
        status: displayStatus,
        raw_status: r.invoice_status,
        due_date: formattedDueDate,
        dueDate: formattedDueDate,
        raw_due_date: r.due_date,
        action: isPaid ? 'Download Receipt' : 'Pay Now',
        can_pay: !isPaid,
        is_paid: isPaid,
        receipt_url: receiptUrl,
        receiptUrl: receiptUrl,
        payment_method: r.payment_method || 'stripe',
        created_at: r.created_at,
      };
    });

    const dueDateText = earliestDueDate
      ? `Due by ${earliestDueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
      : 'All payments up to date';

    const stats = {
      current_balance_due: parseFloat(currentBalanceDue.toFixed(2)),
      currentBalanceDue: parseFloat(currentBalanceDue.toFixed(2)),
      formatted_balance_due: `$${currentBalanceDue.toFixed(2)}`,
      formattedBalanceDue: `$${currentBalanceDue.toFixed(2)}`,
      due_date_text: dueDateText,
      dueDateText: dueDateText,
      total_paid_this_year: parseFloat(totalPaidThisYear.toFixed(2)),
      totalPaidThisYear: parseFloat(totalPaidThisYear.toFixed(2)),
      formatted_total_paid: `$${totalPaidThisYear.toFixed(2)}`,
      formattedTotalPaid: `$${totalPaidThisYear.toFixed(2)}`,
      paid_cycles_count: paidCyclesCount,
      paidCyclesCount: paidCyclesCount,
      paid_cycles_text: `${paidCyclesCount} Monthly Cycles Paid`,
      paidCyclesText: `${paidCyclesCount} Monthly Cycles Paid`,
      monthly_plan_rate: parseFloat(monthlyPlanRate.toFixed(2)),
      monthlyPlanRate: parseFloat(monthlyPlanRate.toFixed(2)),
      formatted_plan_rate: `$${monthlyPlanRate.toFixed(2)} /mo`,
      formattedPlanRate: `$${monthlyPlanRate.toFixed(2)} /mo`,
      plan_description: 'Adult Math & English 1-on-1',
      planDescription: 'Adult Math & English 1-on-1',
      currency: 'USD',
      currencySymbol: '$',
    };

    return {
      learner: {
        id: userId,
        student_id: studentId,
        name: learnerName,
        grade_level: gradeLevel,
        program: 'Adult Math & English Tutoring (Monthly)',
      },
      stats,
      formattedStatements,
    };
  }
};

module.exports = TutoringService;
