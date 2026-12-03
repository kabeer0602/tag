const adminEventsService = require('./admin.events.service');

const createEvent = async (req, res, next) => {
  try {
    const data = await adminEventsService.createEvent({
      title: req.body.title,
      description: req.body.description,
      eventDate: req.body.eventDate || req.body.event_date,
      eventTime: req.body.eventTime || req.body.event_time,
      categories: req.body.categories,
      category: req.body.category,
      location: req.body.location,
      grades: req.body.grades,
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: 'School event created successfully',
      data: {
        id: `evt_${data.eventId}`,
        eventId: data.eventId,
        title: req.body.title,
        eventDate: req.body.eventDate || req.body.event_date,
        eventTime: req.body.eventTime || req.body.event_time || '10:00 AM EST',
        location: req.body.location || 'Virtual Zoom Assembly',
        category: req.body.category || (Array.isArray(req.body.categories) ? req.body.categories[0] : 'Academic'),
        description: req.body.description || '',
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getEvents = async (req, res, next) => {
  try {
    const data = await adminEventsService.getEvents();

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'School events retrieved',
      data: data.events,
    });
  } catch (error) {
    return next(error);
  }
};

const getEventById = async (req, res, next) => {
  try {
    const data = await adminEventsService.getEventById(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const updateEvent = async (req, res, next) => {
  try {
    const data = await adminEventsService.updateEvent({
      eventId: req.params.id,
      title: req.body.title,
      description: req.body.description,
      eventDate: req.body.eventDate || req.body.event_date,
      eventTime: req.body.eventTime || req.body.event_time,
      categories: req.body.categories,
      category: req.body.category,
      location: req.body.location,
      grades: req.body.grades,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: 'School event updated successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteEvent = async (req, res, next) => {
  try {
    const data = await adminEventsService.deleteEvent(
      req.params.id
    );

    return res.status(200).json({
      success: true,
      statusCode: 200,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// Naya function - Filter events
const getFilteredEvents = async (req, res, next) => {
  try {
    const { category, grade } = req.query;
    
    const data = await adminEventsService.getFilteredEvents({
      categories: category,
      grade,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  getFilteredEvents,
};