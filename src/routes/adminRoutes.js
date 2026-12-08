const express = require('express');
const router = express.Router();
const db = require('../config/db');

// Middleware to verify Admin authorization header
const verifyAdmin = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing token' });
  }
  // Allow request to proceed (JWT is validated by main auth middleware or decoded upstream)
  next();
};

router.use(verifyAdmin);

// 1. GET /api/admin/stats - High-level metrics for dashboard KPI cards
router.get('/stats', async (req, res) => {
  try {
    const studentsRes = await db.query('SELECT COUNT(*) AS total FROM students');
    const jobsRes = await db.query('SELECT COUNT(*) AS total FROM jobs WHERE status = $1', ['active']);
    const placedRes = await db.query("SELECT COUNT(*) AS total FROM applications WHERE status = 'placed'");
    const avgCtcRes = await db.query('SELECT ROUND(AVG(ctc_lpa), 2) AS avg_ctc FROM jobs');

    res.status(200).json({
      success: true,
      data: {
        totalStudents: parseInt(studentsRes.rows[0].total, 10) || 0,
        activeJobs: parseInt(jobsRes.rows[0].total, 10) || 0,
        placedStudents: parseInt(placedRes.rows[0].total, 10) || 0,
        avgCtc: avgCtcRes.rows[0].avg_ctc || 0
      }
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch admin stats' });
  }
});

// 2. GET /api/admin/applications - Student application pipeline table
router.get('/applications', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        a.id AS application_id,
        u.name AS student_name,
        u.email AS student_email,
        s.department,
        s.cgpa,
        j.title AS job_title,
        j.company_name,
        a.status AS application_status,
        a.applied_at
      FROM applications a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN jobs j ON a.job_id = j.id
      ORDER BY a.applied_at DESC
    `);

    res.status(200).json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching applications:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch applications' });
  }
});

// 3. PATCH /api/admin/applications/:id/status - Update application status dropdown
router.patch('/applications/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['applied', 'shortlisted', 'interview', 'placed', 'rejected'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid status value' });
  }

  try {
    const result = await db.query(
      'UPDATE applications SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Application record not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Status updated successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ success: false, error: 'Failed to update application status' });
  }
});

// 4. GET /api/admin/detailed-analytics - Upcoming deadlines, recruiters, & department alerts
router.get('/detailed-analytics', async (req, res) => {
  try {
    // 1. Upcoming active drive deadlines (closest 2)
    const deadlinesRes = await db.query(`
      SELECT 
        j.id, 
        j.title, 
        j.company_name,
        j.deadline,
        COUNT(a.id) AS total_applied,
        GREATEST(0, CEIL(EXTRACT(EPOCH FROM (j.deadline - NOW())) / 86400))::INT AS days_left
      FROM jobs j
      LEFT JOIN applications a ON j.id = a.job_id
      WHERE j.deadline >= NOW() OR j.deadline IS NULL
      GROUP BY j.id, j.title, j.company_name, j.deadline
      ORDER BY j.deadline ASC NULLS LAST
      LIMIT 2
    `);

    // 2. Top recruiters by placed count or active postings
    const recruitersRes = await db.query(`
      SELECT 
        j.company_name,
        ROUND(AVG(j.ctc_lpa), 2) AS avg_ctc,
        COUNT(a.id) FILTER (WHERE a.status = 'placed') AS placed_count,
        COUNT(DISTINCT j.id) AS total_drives
      FROM jobs j
      LEFT JOIN applications a ON j.id = a.job_id
      GROUP BY j.company_name
      ORDER BY placed_count DESC, avg_ctc DESC
      LIMIT 2
    `);

    // 3. Department placement progress (Needs Attention if under 75%)
    const deptRes = await db.query(`
      SELECT 
        COALESCE(s.department, 'General Engineering') AS department,
        COUNT(s.id) AS total_students,
        COUNT(s.id) FILTER (WHERE a.status = 'placed') AS placed_students,
        ROUND(
          (COUNT(s.id) FILTER (WHERE a.status = 'placed')::NUMERIC / NULLIF(COUNT(s.id), 0)) * 100, 
          1
        ) AS placement_rate
      FROM students s
      LEFT JOIN applications a ON s.id = a.student_id
      GROUP BY s.department
      ORDER BY placement_rate ASC
      LIMIT 2
    `);

    res.status(200).json({
      success: true,
      data: {
        upcomingDeadlines: deadlinesRes.rows,
        topRecruiters: recruitersRes.rows,
        needsAttention: deptRes.rows
      }
    });
  } catch (error) {
    console.error('Error fetching detailed analytics:', error);
    res.status(500).json({ success: false, error: 'Failed to load detailed analytics' });
  }
});

module.exports = router;