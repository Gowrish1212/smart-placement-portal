const db = require('../config/db');

// Apply for a job opening
exports.applyForJob = async (req, res) => {
  const { jobId } = req.body;
  const userId = req.user.id;

  if (!jobId) {
    return res.status(400).json({ error: 'Job ID is required.' });
  }

  try {
    // 1. Get student details
    const studentRes = await db.query('SELECT id, cgpa FROM students WHERE user_id = $1', [userId]);
    if (studentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const student = studentRes.rows[0];

    // 2. Get job criteria (handles both min_cgpa and eligibility_cgpa safely)
    const jobRes = await db.query(
      'SELECT id, title, company_name, COALESCE(min_cgpa, eligibility_cgpa, 0) AS min_cgpa, status, deadline FROM jobs WHERE id = $1',
      [jobId]
    );
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    const job = jobRes.rows[0];

    if (job.status && job.status !== 'active') {
      return res.status(400).json({ error: 'This job posting is closed.' });
    }

    if (job.deadline && new Date(job.deadline) < new Date()) {
      return res.status(400).json({ error: 'The application deadline has passed.' });
    }

    // 3. Verify CGPA eligibility
    if (student.cgpa && job.min_cgpa && parseFloat(student.cgpa) < parseFloat(job.min_cgpa)) {
      return res.status(403).json({
        error: `Ineligible: Your CGPA (${student.cgpa}) is below the required ${job.min_cgpa}.`,
      });
    }

    // 4. Create application record
    const insertApp = `
      INSERT INTO applications (job_id, student_id, status, applied_at)
      VALUES ($1, $2, 'applied', NOW())
      RETURNING id, job_id, student_id, status, applied_at;
    `;
    const appResult = await db.query(insertApp, [jobId, student.id]);

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      application: appResult.rows[0],
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'You have already applied for this job.' });
    }
    console.error('Job Application Error:', error);
    res.status(500).json({ error: 'Failed to submit application.' });
  }
};

// Get all applications submitted by the logged-in student
exports.getMyApplications = async (req, res) => {
  const userId = req.user.id;

  try {
    const studentRes = await db.query('SELECT id, department, cgpa FROM students WHERE user_id = $1', [userId]);
    if (studentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const student = studentRes.rows[0];

    // Joined directly with jobs using j.company_name
    const query = `
      SELECT 
        a.id AS application_id,
        a.status,
        a.applied_at,
        j.id AS job_id,
        j.title,
        j.company_name,
        j.ctc_lpa
      FROM applications a
      JOIN jobs j ON a.job_id = j.id
      WHERE a.student_id = $1
      ORDER BY a.applied_at DESC;
    `;
    const result = await db.query(query, [student.id]);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      studentProfile: student,
      data: result.rows
    });
  } catch (error) {
    console.error('Fetch Student Applications Error:', error);
    res.status(500).json({ error: 'Failed to fetch applications.' });
  }
};