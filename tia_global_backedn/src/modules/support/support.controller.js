const SupportService = require('./support.service');

exports.createTicket = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role || 'parent';
    const { subject, category, priority, message, student_id, studentId, attachment_url } = req.body;

    const attachmentUrl = req.file ? `/uploads/general/${req.file.filename}` : (attachment_url || null);

    const ticket = await SupportService.createTicket({
      userId,
      userRole,
      studentId: student_id || studentId || null,
      subject,
      category,
      priority,
      message,
      attachmentUrl,
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'Support ticket created successfully',
      data: ticket,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getUserTickets = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role || 'parent';
    const result = await SupportService.getUserTickets(userId, userRole, req.query);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getTicketDetails = async (req, res, next) => {
  try {
    const ticketId = req.params.id || req.params.ticketId;
    const userContext = req.user || req.admin;
    const ticket = await SupportService.getTicketDetails(ticketId, userContext);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: ticket,
    });
  } catch (error) {
    return next(error);
  }
};

exports.sendReply = async (req, res, next) => {
  try {
    const ticketId = req.params.id || req.params.ticketId;
    const userContext = req.user || req.admin;
    const { message, statusUpdate, attachment_url, is_internal_note } = req.body;

    const attachmentUrl = req.file ? `/uploads/general/${req.file.filename}` : (attachment_url || null);

    const updatedTicket = await SupportService.sendReply({
      ticketId,
      senderId: userContext.id,
      senderRole: userContext.role,
      message,
      attachmentUrl,
      isInternalNote: !!is_internal_note,
      statusUpdate,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'Reply sent successfully',
      data: updatedTicket,
    });
  } catch (error) {
    return next(error);
  }
};

// ==========================================
// ADMIN CONTROLLER METHODS
// ==========================================

exports.getAdminTickets = async (req, res, next) => {
  try {
    const result = await SupportService.getAdminTickets(req.query);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateTicketStatus = async (req, res, next) => {
  try {
    const ticketId = req.params.id || req.params.ticketId;
    const { status } = req.body;

    const result = await SupportService.updateTicketStatus(ticketId, status);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};
