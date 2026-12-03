const ApiError = require('../../../utils/apiError');
const AdminEventsModel = require('./admin.events.model');
const NotificationService = require('../../notifications/notification.service');

const ALLOWED_CATEGORIES = ['ALL', 'TEACHER', 'STUDENT', 'PARENT', 'Orientation', 'Academic', 'School Event', 'General', 'Competition'];

const ALLOWED_GRADES = [
  'Pre-K',
  'Kindergarten',
  '1st Grade',
  '2nd Grade',
  '3rd Grade',
  '4th Grade',
  'Adult',
];

const formatEvent = (event, grades = []) => {
  const code = event.event_code || `evt_${event.id}`;
  const catArray = event.categories
    ? (Array.isArray(event.categories) ? event.categories : String(event.categories).split(',').map((c) => c.trim()))
    : ['ALL'];

  return {
    id: code,
    numericId: event.id,
    title: event.title,
    description: event.description || '',
    eventDate: event.event_date ? new Date(event.event_date).toISOString().split('T')[0] : event.event_date,
    eventTime: event.event_time || '10:00 AM EST',
    location: event.location || 'Virtual Zoom Assembly',
    category: catArray[0] || 'Academic',
    categories: catArray,
    grades,
    createdAt: event.created_at,
    updatedAt: event.updated_at,
  };
};

const createEvent = async ({
  title,
  description,
  eventDate,
  eventTime,
  categories,
  category,
  location,
  grades,
}) => {
  if (!title?.trim()) {
    throw new ApiError(400, 'Title is required');
  }

  if (!eventDate) {
    throw new ApiError(400, 'Event date is required');
  }

  let finalCategories = ['ALL'];
  if (Array.isArray(categories) && categories.length > 0) {
    finalCategories = categories;
  } else if (typeof categories === 'string' && categories.trim()) {
    finalCategories = [categories.trim()];
  } else if (category && typeof category === 'string' && category.trim()) {
    finalCategories = [category.trim()];
  }

  if (finalCategories.includes('STUDENT')) {
    if (!Array.isArray(grades) || grades.length === 0) {
      throw new ApiError(
        400,
        'Please select at least one student grade'
      );
    }
  }

  if (Array.isArray(grades) && grades.length > 0) {
    for (const grade of grades) {
      if (!ALLOWED_GRADES.includes(grade)) {
        throw new ApiError(400, `Invalid grade : ${grade}`);
      }
    }
  }

  const eventId = await AdminEventsModel.createEvent({
    title: title.trim(),
    description: description?.trim(),
    eventDate,
    eventTime: eventTime || '10:00 AM EST',
    location: location || 'Virtual Zoom Assembly',
    categories: finalCategories,
  });

  if (Array.isArray(grades) && grades.length > 0) {
    for (const grade of grades) {
      await AdminEventsModel.addStudentGrade({
        eventId,
        grade,
      });
    }
  }

  // Trigger real-time & push notifications for target groups
  try {
    const formattedDate = eventDate ? new Date(eventDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    const notifBody = `${title.trim()} has been scheduled for ${formattedDate}${eventTime ? ` at ${eventTime}` : ''}.`;

    if (finalCategories.includes('ALL')) {
      NotificationService.notifyRole('parent', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
      NotificationService.notifyRole('teacher', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
      NotificationService.notifyRole('student', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
    } else {
      if (finalCategories.includes('PARENT')) {
        NotificationService.notifyRole('parent', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
      }
      if (finalCategories.includes('TEACHER')) {
        NotificationService.notifyRole('teacher', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
      }
      if (finalCategories.includes('STUDENT')) {
        if (Array.isArray(grades) && grades.length > 0) {
          for (const g of grades) {
            NotificationService.notifyGradeStudentsAndParents(g, { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
          }
        } else {
          NotificationService.notifyRole('student', { title: `New Event: ${title.trim()} 📅`, body: notifBody, type: 'event', dataPayload: { eventId: String(eventId) } }).catch(() => {});
        }
      }
    }
  } catch (err) {
    console.error('[EVENT_NOTIF_ERROR]:', err.message);
  }

  return {
    message: 'Event created successfully',
    eventId,
  };
};

const getEvents = async () => {
  const events = await AdminEventsModel.getAllEvents();

  const response = [];

  for (const event of events) {
    const grades = await AdminEventsModel.findGradesByEventId(event.id);

    response.push(
      formatEvent(
        event,
        grades.map((g) => g.grade)
      )
    );
  }

  return {
    events: response,
  };
};

const getEventById = async (eventId) => {
  const event = await AdminEventsModel.findEventById(eventId);

  if (!event) {
    throw new ApiError(404, 'Event not found');
  }

  const grades = await AdminEventsModel.findGradesByEventId(event.id);

  return {
    event: formatEvent(
      event,
      grades.map((g) => g.grade)
    ),
  };
};

const updateEvent = async ({
  eventId,
  title,
  description,
  eventDate,
  eventTime,
  categories,
  category,
  location,
  grades,
}) => {
  const event = await AdminEventsModel.findEventById(eventId);

  if (!event) {
    throw new ApiError(404, 'Event not found');
  }

  let finalCategories = event.categories;
  if (categories) {
    finalCategories = Array.isArray(categories) ? categories : [categories];
  } else if (category) {
    finalCategories = [category];
  }

  await AdminEventsModel.updateEvent({
    eventId: event.id,
    title: title !== undefined ? title.trim() : event.title,
    description: description !== undefined ? description?.trim() : event.description,
    eventDate: eventDate !== undefined ? eventDate : event.event_date,
    eventTime: eventTime !== undefined ? eventTime : event.event_time,
    categories: finalCategories,
    location: location !== undefined ? location : event.location,
  });

  if (Array.isArray(grades)) {
    await AdminEventsModel.deleteStudentGrades(event.id);
    for (const grade of grades) {
      await AdminEventsModel.addStudentGrade({
        eventId: event.id,
        grade,
      });
    }
  }

  return {
    message: 'Event updated successfully',
  };
};

const deleteEvent = async (eventId) => {
  const event = await AdminEventsModel.findEventById(eventId);

  if (!event) {
    throw new ApiError(404, 'Event not found');
  }

  await AdminEventsModel.softDeleteEvent(event.id);

  return {
    message: 'Event deleted successfully',
  };
};


// Naya function - Filter events service
const getFilteredEvents = async ({ categories, grade }) => {
  const events = await AdminEventsModel.getFilteredEvents({ categories, grade });

  const response = [];

  for (const event of events) {
    const grades = await AdminEventsModel.findGradesByEventId(event.id);

    response.push(
      formatEvent(
        event,
        grades.map((g) => g.grade)
      )
    );
  }

  return {
    events: response,
    filters: {
      categories: categories || null,
      grade: grade || null,
    },
    total: response.length,
  };
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  getFilteredEvents,
};