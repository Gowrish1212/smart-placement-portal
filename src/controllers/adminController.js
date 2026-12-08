const db = require('../config/db');

// Overall Placement Stats for Admin Dashboard
exports.getDashboardStats = async (req, res) => {
  try {
    const statsQuery = `
      SELECT
        (SELECT COUNT(*) FROM students) AS total_students,
        (SELECT COUNT(*) FROM students WHERE placement_status = 'placed') AS placed_students,
        (SELECT COUNT(*) FROM jobs WHERE status = 'active') AS active_jobs,
        (SELECT COUNT(*) FROM companies) AS total_companies,
        (SELECT COALESCE(ROUND(AVG(ctc_lpa), 2), 0) FROM jobs) AS avg_ctc,
        (SELECT COALESCE(MAX(ctc_lpa), 0) FROM jobs) AS highest_ctc;
    `;
    const result = await db.query(statsQuery);

    const stats = result.rows[0];
    const total = parseInt(stats.total_students, 10);
    const placed = parseInt(stats.placed_students, 10);
    const placementRate = total > 0 ? ((placed / total) * 100).toFixed(1) : 0;

    res.status(200).json({
      success: true,
      data: {
        totalStudents: total,
        placedStudents: placed,
        placementRate: `${placementRate}%`,
        activeJobs: parseInt(stats.active_jobs, 10),
        totalCompanies: parseInt(stats.total_companies, 10),
        avgCtc: `${stats.avg_ctc} LPA`,
        highestCtc: `${stats.highest_ctc} LPA`,
      },
    });
  } catch (error) {
    console.error('Fetch Stats Error:', error.message);
    res.status(500).json({ error: 'Failed to retrieve placement statistics.' });
  }
};

// View all student applications across all drives
exports.getAllApplications = async (req, res) => {
  try {
    const query = `
      SELECT 
        a.id AS application_id,
        a.status AS application_status,
        a.applied_at,
        u.name AS student_name,
        u.email AS student_email,
        s.roll_number,
        s.department,
        s.cgpa,
        j.id AS job_id,
        j.title AS job_title,
        j.ctc_lpa,
        c.company_name
      FROM applications a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN jobs j ON a.job_id = j.id
      JOIN companies c ON j.company_id = c.id
      ORDER BY a.applied_at DESC;
    `;
    const result = await db.query(query);

    res.status(200).json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    console.error('Fetch All Applications Error:', error.message);
    res.status(500).json({ error: 'Failed to retrieve applications.' });
  }
};

// Update an applicant's status (shortlisted, interview, placed, rejected)
exports.updateApplicationStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['applied', 'shortlisted', 'interview', 'placed', 'rejected'];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Choose from: ${validStatuses.join(', ')}` });
  }

  try {
    const updateResult = await db.query(
      'UPDATE applications SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );

    if (updateResult.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const application = updateResult.rows[0];

    // If marked placed, synchronize student profile status
    if (status === 'placed') {
      await db.query(
        "UPDATE students SET placement_status = 'placed' WHERE id = $1",
        [application.student_id]
      );
    }

    res.status(200).json({
      success: true,
      message: `Application marked as ${status}`,
      application,
    });
  } catch (error) {
    console.error('Update Application Status Error:', error.message);
    res.status(500).json({ error: 'Failed to update application status.' });
  }
};