const { pool } = require('../../config/db');

// Ensure academic_dates_config table exists with default seed
(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS academic_dates_config (
        id INT PRIMARY KEY DEFAULT 1,
        academic_year VARCHAR(50) NOT NULL DEFAULT '2025 - 2026',
        first_day_of_school_day VARCHAR(50) NOT NULL DEFAULT 'Wednesday',
        first_day_of_school_date VARCHAR(100) NOT NULL DEFAULT 'September 10, 2025',
        first_day_of_school_text VARCHAR(200) NOT NULL DEFAULT 'Wednesday, September 10, 2025',
        open_house_day VARCHAR(50) NOT NULL DEFAULT 'Wednesday',
        open_house_date VARCHAR(100) NOT NULL DEFAULT 'September 3, 2025',
        open_house_text VARCHAR(200) NOT NULL DEFAULT 'September 3, 2025',
        registration_deadline VARCHAR(100) NOT NULL DEFAULT 'August 29, 2025',
        orientation_date VARCHAR(100) NOT NULL DEFAULT 'September 5, 2025',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [rows] = await pool.query('SELECT COUNT(*) AS count FROM academic_dates_config WHERE id = 1');
    if (rows[0].count === 0) {
      await pool.query(`
        INSERT INTO academic_dates_config (id, academic_year, first_day_of_school_day, first_day_of_school_date, first_day_of_school_text, open_house_day, open_house_date, open_house_text, registration_deadline, orientation_date)
        VALUES (1, '2025 - 2026', 'Wednesday', 'September 10, 2025', 'Wednesday, September 10, 2025', 'Wednesday', 'September 3, 2025', 'September 3, 2025', 'August 29, 2025', 'September 5, 2025')
      `);
      console.log('✅ academic_dates_config initialized with default seed');
    }
  } catch (err) {
    console.error('Error initializing academic_dates_config:', err.message);
  }
})();

const mapRow = (row) => {
  if (!row) {
    return {
      academicYear: '2025 - 2026',
      firstDayOfSchoolDay: 'Wednesday',
      firstDayOfSchoolDate: 'September 10, 2025',
      firstDayOfSchoolText: 'Wednesday, September 10, 2025',
      openHouseDay: 'Wednesday',
      openHouseDate: 'September 3, 2025',
      registrationDeadline: 'August 29, 2025',
      orientationDate: 'September 5, 2025',
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    academicYear: row.academic_year,
    firstDayOfSchoolDay: row.first_day_of_school_day,
    firstDayOfSchoolDate: row.first_day_of_school_date,
    firstDayOfSchoolText: row.first_day_of_school_text,
    openHouseDay: row.open_house_day,
    openHouseDate: row.open_house_date,
    registrationDeadline: row.registration_deadline,
    orientationDate: row.orientation_date,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
};

exports.getAcademicDates = async () => {
  const [rows] = await pool.query('SELECT * FROM academic_dates_config WHERE id = 1 LIMIT 1');
  return mapRow(rows[0]);
};

exports.updateAcademicDates = async (payload) => {
  const current = await exports.getAcademicDates();

  const academicYear = payload.academicYear || payload.academic_year || current.academicYear;
  const firstDayOfSchoolDay = payload.firstDayOfSchoolDay || payload.first_day_of_school_day || current.firstDayOfSchoolDay;
  const firstDayOfSchoolDate = payload.firstDayOfSchoolDate || payload.first_day_of_school_date || current.firstDayOfSchoolDate;
  const firstDayOfSchoolText = payload.firstDayOfSchoolText || payload.first_day_of_school_text || `${firstDayOfSchoolDay}, ${firstDayOfSchoolDate}`;

  const openHouseDay = payload.openHouseDay || payload.open_house_day || payload.virtualOpenHouseDay || payload.virtual_open_house_day || current.openHouseDay;
  const openHouseDate = payload.openHouseDate || payload.open_house_date || payload.virtualOpenHouseDate || payload.virtual_open_house_date || current.openHouseDate;
  const openHouseText = payload.openHouseText || payload.open_house_text || openHouseDate;

  const registrationDeadline = payload.registrationDeadline || payload.registration_deadline || payload.registrationDownPaymentDeadline || payload.registration_down_payment_deadline || current.registrationDeadline;
  const orientationDate = payload.orientationDate || payload.orientation_date || payload.studentOrientationDate || payload.student_orientation_date || payload.studentOrientationMaterialsPickupDate || payload.student_orientation_materials_pickup_date || current.orientationDate;

  await pool.execute(
    `INSERT INTO academic_dates_config
       (id, academic_year, first_day_of_school_day, first_day_of_school_date, first_day_of_school_text, open_house_day, open_house_date, open_house_text, registration_deadline, orientation_date)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       academic_year = VALUES(academic_year),
       first_day_of_school_day = VALUES(first_day_of_school_day),
       first_day_of_school_date = VALUES(first_day_of_school_date),
       first_day_of_school_text = VALUES(first_day_of_school_text),
       open_house_day = VALUES(open_house_day),
       open_house_date = VALUES(open_house_date),
       open_house_text = VALUES(open_house_text),
       registration_deadline = VALUES(registration_deadline),
       orientation_date = VALUES(orientation_date),
       updated_at = CURRENT_TIMESTAMP`,
    [
      academicYear,
      firstDayOfSchoolDay,
      firstDayOfSchoolDate,
      firstDayOfSchoolText,
      openHouseDay,
      openHouseDate,
      openHouseText,
      registrationDeadline,
      orientationDate,
    ]
  );

  return exports.getAcademicDates();
};
