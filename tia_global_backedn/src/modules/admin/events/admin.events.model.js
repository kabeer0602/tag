const { pool } = require('../../../config/db');

exports.createEvent = async ({
  title,
  description,
  eventDate,
  eventTime,
  categories,
  location,
  eventCode,
}) => {
  const code = eventCode || `evt_${Date.now().toString(36)}`;
  const categoryStr = Array.isArray(categories) ? categories.join(',') : (categories || 'ALL');

  const [result] = await pool.execute(
    `
      INSERT INTO events (
        event_code,
        title,
        description,
        event_date,
        event_time,
        location,
        category
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [code, title, description || null, eventDate, eventTime || null, location || 'Virtual Zoom Assembly', categoryStr]
  );

  return result.insertId;
};

exports.addStudentGrade = async ({ eventId, grade }) => {
  await pool.execute(
    `
      INSERT INTO event_student_grades (
        event_id,
        grade
      )
      VALUES (?, ?)
    `,
    [eventId, grade]
  );
};

exports.findEventById = async (eventId) => {
  const numericId = parseInt(String(eventId).replace(/\D/g, ''), 10) || -1;
  const [rows] = await pool.execute(
    `
      SELECT
        id,
        event_code,
        title,
        description,
        event_date,
        event_time,
        location,
        category AS categories,
        created_at,
        updated_at
      FROM events
      WHERE (id = ? OR event_code = ?)
        AND deleted_at IS NULL
      LIMIT 1
    `,
    [numericId, String(eventId)]
  );

  return rows[0] || null;
};

exports.findGradesByEventId = async (eventId) => {
  const [rows] = await pool.execute(
    `
      SELECT
        grade
      FROM event_student_grades
      WHERE event_id = ?
    `,
    [eventId]
  );

  return rows;
};

exports.getAllEvents = async () => {
  const [rows] = await pool.execute(
    `
      SELECT
        id,
        event_code,
        title,
        description,
        event_date,
        event_time,
        location,
        category AS categories,
        created_at,
        updated_at
      FROM events
      WHERE deleted_at IS NULL
      ORDER BY event_date DESC, event_time ASC
    `
  );

  return rows;
};

exports.deleteStudentGrades = async (eventId) => {
  await pool.execute(
    `
      DELETE FROM event_student_grades
      WHERE event_id = ?
    `,
    [eventId]
  );
};

exports.updateEvent = async ({
  eventId,
  title,
  description,
  eventDate,
  eventTime,
  categories,
  location,
}) => {
  const existing = await exports.findEventById(eventId);
  if (!existing) return 0;

  const targetTitle = title !== undefined ? title : existing.title;
  const targetDesc = description !== undefined ? description : existing.description;
  const targetDate = eventDate !== undefined ? eventDate : existing.event_date;
  const targetTime = eventTime !== undefined ? eventTime : existing.event_time;
  const targetLoc = location !== undefined ? location : (existing.location || 'Virtual Zoom Assembly');
  const targetCat = categories !== undefined
    ? (Array.isArray(categories) ? categories.join(',') : categories)
    : (existing.categories || 'ALL');

  const [result] = await pool.execute(
    `
      UPDATE events
      SET
        title = ?,
        description = ?,
        event_date = ?,
        event_time = ?,
        location = ?,
        category = ?
      WHERE id = ?
        AND deleted_at IS NULL
    `,
    [
      targetTitle,
      targetDesc || null,
      targetDate,
      targetTime || null,
      targetLoc,
      targetCat,
      existing.id,
    ]
  );

  return result.affectedRows;
};

exports.softDeleteEvent = async (eventId) => {
  const [result] = await pool.execute(
    `
      UPDATE events
      SET deleted_at = NOW()
      WHERE id = ?
        AND deleted_at IS NULL
    `,
    [eventId]
  );

  return result.affectedRows;
};

// Naya function - Filter events with category and grade
exports.getFilteredEvents = async ({ categories, grade }) => {
  
  let query = `
    SELECT DISTINCT
      e.id,
      e.title,
      e.description,
      e.event_date,
      e.event_time,
      e.category AS categories,
      e.created_at,
      e.updated_at
    FROM events e
    WHERE e.deleted_at IS NULL
  `;
  
  const params = [];

  // Category filter
 if (categories) {
  query += `
    AND (
      FIND_IN_SET(?, REPLACE(e.category,' ',''))
      OR FIND_IN_SET('ALL', REPLACE(e.category,' ',''))
    )
  `;

  params.push(categories);
}

  // Grade filter (only for STUDENT category events)
  if (grade) {
    query += `
      AND (
        NOT FIND_IN_SET('STUDENT', REPLACE(e.category,' ',''))
        OR e.id IN (
          SELECT event_id 
          FROM event_student_grades 
          WHERE grade = ?
        )
      )
    `;
    params.push(grade);
  }

  query += ` ORDER BY e.event_date DESC, e.event_time ASC`;

  const [rows] = await pool.execute(query, params);
  return rows;
};