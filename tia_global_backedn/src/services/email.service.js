const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const env = require('../config/env');
const { renderTemplate } = require('../utils/templateRenderer');

const logoPath = path.join(__dirname, '../../public/Tarbiytul ilm logo 1.png');

const isSmtpConfigured = () =>
  Boolean(env.smtp.host && env.smtp.user && env.smtp.password && env.smtp.from);

let cachedTransporter = null;

const createTransporter = () => {
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      requireTLS: env.smtp.port === 587,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.password,
      },
      tls: {
        servername: env.smtp.host,
      },
    });
  }
  return cachedTransporter;
};

const sendEmail = async ({ to, subject, text, html, attachments = [] }) => {
  console.log(`\n\x1b[33m[EMAIL] Initializing email dispatch...\x1b[0m`);
  console.log(`  Recipient : ${to}`);
  console.log(`  Subject   : ${subject}`);

  if (!isSmtpConfigured()) {
    console.warn(`\x1b[31m[EMAIL] [WARNING] SMTP is not fully configured!\x1b[0m`);
    console.log(`  Config check: host="${env.smtp.host}", user="${env.smtp.user}", hasPassword=${!!env.smtp.password}, from="${env.smtp.from}"`);
    return;
  }

  const transporter = createTransporter();

  const allAttachments = [...attachments];
  if (fs.existsSync(logoPath)) {
    allAttachments.push({
      filename: 'logo.png',
      path: logoPath,
      cid: 'tialogo',
    });
  }

  try {
    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html,
      attachments: allAttachments,
    });
    console.log(`\x1b[32m[EMAIL] [SUCCESS] Email sent successfully!\x1b[0m`);
    console.log(`  Message ID: ${info.messageId}`);
    if (info.response) {
      console.log(`  Response  : ${info.response}`);
    }
    console.log('');
  } catch (error) {
    console.error(`\x1b[31m[EMAIL] [ERROR] Failed to send email to ${to}!\x1b[0m`);
    console.error(`  Error Message: ${error.message}`);
    if (error.stack) {
      console.error(error.stack);
    }
    console.log('');
    throw error;
  }
};

const sendParentWelcomeEmail = async ({ to, firstName, students = [] }) => {
  const studentItems = (students || []).length
    ? students
        .map((s) => {
          const name = `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student';
          const details = [
            s.gradeLevel ? `Grade: ${s.gradeLevel}` : null,
            s.academy ? `Academy: ${s.academy}` : null,
          ]
            .filter(Boolean)
            .join(' • ');

          return `
            <div style="padding: 12px 14px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; margin-bottom: 10px;">
              <table cellpadding="0" cellspacing="0" border="0" style="width: 100%;">
                <tr>
                  <td style="width: 32px; vertical-align: middle;">
                    <div style="width: 28px; height: 28px; background: #fff7ed; border-radius: 50%; text-align: center; line-height: 28px; font-size: 14px;">🎓</div>
                  </td>
                  <td style="vertical-align: middle; padding-left: 8px;">
                    <strong style="color: #111827; font-size: 14px; display: block;">${name}</strong>
                    ${details ? `<span style="font-size: 12px; color: #6b7280;">${details}</span>` : ''}
                  </td>
                </tr>
              </table>
            </div>
          `;
        })
        .join('')
    : '<div style="color: #6b7280; font-size: 14px; padding: 8px 0;">Student profile submitted</div>';

  const studentTextList = (students || []).length
    ? students
        .map((s) => `- ${s.firstName || ''} ${s.lastName || ''}`.trim())
        .filter(Boolean)
        .join('\n')
    : '- Student profile submitted';

  const html = renderTemplate('parentWelcome', {
    firstName: firstName || 'Parent',
    studentItems,
  });

  await sendEmail({
    to,
    subject: 'Welcome to TIA Global - Parent Registration Received',
    text: `Hello ${firstName || 'Parent'},

Thank you for registering with TIA Global!

Your parent account has been created and is currently under admin review.

Enrolled Student(s):
${studentTextList}

What Happens Next:
1. Profile Verification: Our academic team reviews the registration details and grade placement.
2. Account Activation: Once approved, your student(s) will receive their login credentials.
3. Access Portal: Log in to view academic schedules, assignments, and track student progress.

Portal Login:
http://72.60.203.98/tarbiyatul/login

Best regards,
Team TIA Global`,
    html,
  });
};

const sendStudentRegistrationReceivedEmail = async ({ to, firstName, academy, gradeLevel }) => {
  const metaItems = [
    academy ? `Academy: <strong>${academy}</strong>` : null,
    gradeLevel ? `Grade Level: <strong>${gradeLevel}</strong>` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const metaBox = metaItems
    ? `<div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 18px; margin: 18px 0; font-size: 14px; color: #4b5563;">
        ${metaItems}
       </div>`
    : '';

  const html = renderTemplate('studentRegistrationReceived', {
    firstName: firstName || 'Student',
    metaBox,
  });

  await sendEmail({
    to,
    subject: 'Welcome to TIA Global - Student Registration Received',
    text: `Hello ${firstName || 'Student'},

Welcome to TIA Global!

Your student registration has been received successfully.
${metaItems ? `Details: ${metaItems.replace(/<[^>]+>/g, '')}\n` : ''}
Status: Pending Admin Approval.
Once our administration approves your enrollment, your temporary password and login credentials will be emailed to you.

Portal Login:
http://72.60.203.98/tarbiyatul/login

Best regards,
Team TIA Global`,
    html,
  });
};

const sendStudentApprovedEmail = async ({ to, firstName, password }) => {
  const html = renderTemplate('studentApproved', {
    firstName: firstName || 'Student',
    to,
    password,
  });

  await sendEmail({
    to,
    subject: 'Congratulations! Your TIA Global Student Account is Approved 🎉',
    text: `Hello ${firstName || 'Student'},

Congratulations! Your TIA Global student account has been approved.

Login Email: ${to}
Temporary Password: ${password}

Please log in and change your password:
http://72.60.203.98/tarbiyatul/login

Best regards,
Team TIA Global`,
    html,
  });
};

const sendTeacherWelcomeEmail = async ({ to, firstName, teachingGrade, specialization }) => {
  const gradeLine = teachingGrade
    ? `Selected teaching grade: ${teachingGrade}`
    : 'Selected teaching grade is under review';

  const detailsHtml = `${gradeLine}${specialization ? `<br>Specialization: <strong>${specialization}</strong>` : ''}`;

  const html = renderTemplate('teacherWelcome', {
    firstName: firstName || 'Teacher',
    detailsHtml,
  });

  await sendEmail({
    to,
    subject: 'Welcome to TIA Global - Teacher Profile Under Review',
    text: `Hi ${firstName || 'Teacher'},

Welcome to TIA Global!

Your teacher registration has been submitted successfully and is currently under admin review.

${gradeLine}
${specialization ? `Specialization: ${specialization}\n` : ''}
What Happens Next:
1. Academic Verification: Our administration reviews your qualifications and experience details.
2. Account Activation: Once approved, your teacher account will be activated.
3. Portal Access: You will receive confirmation and onboarding steps to access classroom management tools.

Portal Login:
http://72.60.203.98/tarbiyatul/login

Thank you for joining TIA Global.

Best regards,
Team TIA Global`,
    html,
  });
};

const sendTutoringWelcomeEmail = async ({ to, firstName, students = [], subject }) => {
  const learnerNames = (students || [])
    .map((s) => `${s.firstName || ''} ${s.lastName || ''}`.trim())
    .filter(Boolean)
    .join(', ');

  const detailsHtml = `
    ${subject ? `Subject Focus: <strong>${subject}</strong><br>` : ''}
    ${learnerNames ? `Learner: <strong>${learnerNames}</strong><br>` : ''}
  `;

  const html = renderTemplate('tutoringWelcome', {
    firstName: firstName || 'Learner',
    detailsHtml,
  });

  await sendEmail({
    to,
    subject: 'Welcome to TIA Global - Tutoring Enrollment Received',
    text: `Hello ${firstName || 'Learner'},

Thank you for enrolling in TIA Global Tutoring & Adult Learning Program!

Your enrollment application has been received and is currently under review.
${subject ? `Subject: ${subject}\n` : ''}
${learnerNames ? `Learner(s): ${learnerNames}\n` : ''}
What Happens Next:
1. Learning Needs Assessment: We review your learning preferences and course objectives.
2. Tutor Matching: A qualified tutor will be paired with you based on your subject and schedule.
3. Session Scheduling: You will receive confirmation to begin your 1-on-1 tutoring sessions.

Portal Login:
http://72.60.203.98/tarbiyatul/login

Best regards,
Team TIA Global`,
    html,
  });
};

const sendPasswordResetLinkEmail = async ({ to, token, expiresAt }) => {
  const resetUrl = `${env.frontend.resetPasswordUrl}?token=${token}`;
  const html = renderTemplate('passwordResetLink', {
    to,
    resetUrl,
  });

  await sendEmail({
    to,
    subject: 'TIA Global - Password Reset Request',
    text: `Hello,

We received a request to reset your password for your TIA Global account.

Click the link below to set a new password:
${resetUrl}

This link is valid for 15 minutes.

If you did not request this password reset, please ignore this email.

Best regards,
Team TIA Global`,
    html,
  });
};

const sendAdminPasswordResetLinkEmail = async ({ to, token, expiresAt }) => {
  const resetUrl = `${env.frontend.resetPasswordUrl}?token=${token}&type=admin`;
  const html = renderTemplate('adminPasswordResetLink', {
    to,
    resetUrl,
  });

  await sendEmail({
    to,
    subject: 'TIA Global Admin - Password Reset Request',
    text: `Hello Admin,

A password reset request was initiated for your TIA Global administrator account.

Click the link below to set a new password:
${resetUrl}

This link is valid for 15 minutes.

If you did not request this password reset, please review system audit logs immediately.

Best regards,
Team TIA Global`,
    html,
  });
};

const sendUserApprovalStatusEmail = async ({ to, firstName, role, status, notes }) => {
  const isApproved = status === 'active';
  const roleLabel = role ? role.charAt(0).toUpperCase() + role.slice(1) : 'User';
  const statusText = isApproved ? 'Approved ✅' : 'Rejected ❌';

  const badgeBg = isApproved ? '#f0fdf4' : '#fef2f2';
  const badgeColor = isApproved ? '#15803d' : '#b91c1c';
  const badgeBorder = isApproved ? '#bbf7d0' : '#fecaca';
  const statusBg = isApproved ? '#f0fdf4' : '#fef2f2';
  const statusBorder = isApproved ? '#22c55e' : '#ef4444';
  const statusTextColor = isApproved ? '#14532d' : '#7f1d1d';

  const notesHtml = notes
    ? `<div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 16px; margin: 16px 0; font-size: 14px; color: #4b5563;">
        <strong>Admin Notes:</strong> ${notes}
       </div>`
    : '';

  const html = renderTemplate('userApprovalStatus', {
    firstName: firstName || 'User',
    roleLabel,
    badgeBg,
    badgeColor,
    badgeBorder,
    statusBg,
    statusBorder,
    statusTextColor,
    statusText,
    notesHtml,
  });

  await sendEmail({
    to,
    subject: `TIA Global - Your ${roleLabel} Account Status Update`,
    text: `Hello ${firstName || 'User'},

Your ${roleLabel} account status on TIA Global has been updated to: ${statusText}
${notes ? `\nNotes: ${notes}\n` : ''}
Log in to your portal:
http://72.60.203.98/tarbiyatul/login

Best regards,
Team TIA Global`,
    html,
  });
};

module.exports = {
  sendEmail,
  sendParentWelcomeEmail,
  sendStudentRegistrationReceivedEmail,
  sendStudentApprovedEmail,
  sendTeacherWelcomeEmail,
  sendTutoringWelcomeEmail,
  sendPasswordResetLinkEmail,
  sendAdminPasswordResetLinkEmail,
  sendUserApprovalStatusEmail,
};
