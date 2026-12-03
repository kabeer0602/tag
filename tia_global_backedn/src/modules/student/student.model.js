const { pool } = require('../../config/db');

const StudentModel = {
  findStudentGrade: async (studentId) => {
    const [rows] = await pool.execute('SELECT grade_level FROM students WHERE id = ?', [studentId]);
    return rows[0]?.grade_level || '1st Grade';
  },

  findStudentBooks: async (gradeLevel) => {
    const [rows] = await pool.execute(
      `
      SELECT
        id,
        title,
        grade_level,
        subject,
        book_title,
        book_cover_url,
        required_reading,
        reading_instructions,
        due_date
      FROM assignments
      WHERE grade_level = ? AND (book_title IS NOT NULL AND book_title != '')
      ORDER BY created_at DESC
      `,
      [gradeLevel]
    );
    return rows;
  },

  findLearnerStudentId: async (parentId) => {
    const [rows] = await pool.execute(
      'SELECT student_id FROM parent_students WHERE parent_id = ? ORDER BY student_id ASC LIMIT 1',
      [parentId]
    );
    return rows[0]?.student_id || null;
  }
};

module.exports = StudentModel;
