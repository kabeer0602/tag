const router = require('express').Router();

const adminEventsRoutes = require('../modules/admin/events/admin.events.routes');
const adminAuthRoutes = require('../modules/admin/auth/admin.auth.routes');
const adminUsersRoutes = require('../modules/admin/users/admin.users.routes');
const authRoutes = require('../modules/users/auth/auth.routes');
const assignmentRoutes = require('../modules/assignments/assignment.routes');
const dashboardRoutes = require('../modules/dashboard/dashboard.routes');
const paymentRoutes = require('../modules/payment/payment.routes');
const userEventsRoutes = require('../modules/events/user.events.routes');
const chatRoutes = require('../modules/chat/chat.routes');
const handbookRoutes = require('../modules/handbooks/handbook.routes');
const notificationRoutes = require('../modules/notifications/notification.routes');
const formsRoutes = require('../modules/forms/forms.routes');
const adminFormsRoutes = require('../modules/forms/admin.forms.routes');
const academicDatesRoutes = require('../modules/academicDates/academicDates.routes');
const adminAcademicDatesRoutes = require('../modules/academicDates/admin.academicDates.routes');

const adminLedgerRoutes = require('../modules/admin/ledger/admin.ledger.routes');
const announcementsRoutes = require('../modules/announcements/announcements.routes');
const adminAnnouncementsRoutes = require('../modules/announcements/admin.announcements.routes');
const adminTeacherEnrollmentsRoutes = require('../modules/admin/teacherEnrollments/admin.teacherEnrollments.routes');
const parentRoutes = require('../modules/parent/parent.routes');
const studentRoutes = require('../modules/student/student.routes');
const teacherRoutes = require('../modules/teacher/teacher.routes');
const tutoringRoutes = require('../modules/tutoring/tutoring.routes');
const uploadRoutes = require('../modules/upload/upload.routes');

const adminHandbookRoutes = require('../modules/handbooks/admin.handbook.routes');
const supportRoutes = require('../modules/support/support.routes');
const adminSupportRoutes = require('../modules/support/admin.support.routes');

// Admin Routes
router.use('/admin/auth', adminAuthRoutes);
router.use('/admin', adminUsersRoutes);
router.use('/admin/events', adminEventsRoutes);
router.use('/admin/school-events', adminEventsRoutes);
router.use('/admin/forms', adminFormsRoutes);
router.use('/admin/academic-dates', adminAcademicDatesRoutes);
router.use('/admin/fee-payments', adminLedgerRoutes);
router.use('/admin/fee-payment', adminLedgerRoutes);
router.use('/admin/ledger', adminLedgerRoutes);
router.use('/admin/payments', adminLedgerRoutes);
router.use('/admin/invoices', adminLedgerRoutes);
router.use('/admin/announcements', adminAnnouncementsRoutes);
router.use('/admin/teacher-enrollments', adminTeacherEnrollmentsRoutes);
router.use('/admin/handbooks', adminHandbookRoutes);
router.use('/admin/support', adminSupportRoutes);
router.use('/admin/helpdesk', adminSupportRoutes);

// User / Portal Routes
router.use('/users/auth', authRoutes);
router.use('/parent', parentRoutes);
router.use('/student', studentRoutes);
router.use('/teacher', teacherRoutes);
router.use('/tutoring', tutoringRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/payment', paymentRoutes);
router.use('/payments', paymentRoutes);
router.use('/invoices', paymentRoutes);
router.use('/events', userEventsRoutes);
router.use('/school-events', userEventsRoutes);
router.use('/chat', chatRoutes);
router.use('/handbooks', handbookRoutes);
router.use('/notifications', notificationRoutes);
router.use('/support', supportRoutes);
router.use('/helpdesk', supportRoutes);

// Public / Common Routes
router.use('/forms', formsRoutes);
router.use('/public/forms', formsRoutes);
router.use('/academic-dates', academicDatesRoutes);
router.use('/public/academic-dates', academicDatesRoutes);
router.use('/announcements', announcementsRoutes);
router.use('/upload', uploadRoutes);

module.exports = router;
