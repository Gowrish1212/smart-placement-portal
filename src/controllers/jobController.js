const db = require('../config/db');

// Get all active jobs (Public / Student view)
exports.getAllJobs = async (req, res) => {
  try {
    const query = `
      SELECT 
        j.id, 
        j.title, 
        j.description, 
        j.eligibility_cgpa, 
        j.ctc_lpa, 
        j.deadline, 
        j.status,
        c.company_name, 
        c.industry, 
        c.website
      FROM jobs j
      JOIN companies c ON j.company_id = c.id
      WHERE j.status = 'active'
      ORDER BY j.created_at DESC;
    `;
    const result = await db.query(query);
    res.status(200).json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    console.error('Fetch Jobs Error:', error.message);
    res.status(500).json({ error: 'Failed to retrieve jobs.' });
  }
};

// Create a new job posting (Recruiter / Admin only)
exports.createJob = async (req, res) => {
  const { title, description, eligibility_cgpa, ctc_lpa, deadline } = req.body;

  if (!title || !ctc_lpa || !deadline) {
    return res.status(400).json({ error: 'Title, CTC, and application deadline are required.' });
  }

  try {
    // Resolve company_id for the logged-in user
    let companyId;
    if (req.user.role === 'recruiter') {
      const companyRes = await db.query('SELECT id FROM companies WHERE user_id = $1', [req.user.id]);
      if (companyRes.rows.length === 0) {
        return res.status(404).json({ error: 'Company profile not found for this account.' });
      }
      companyId = companyRes.rows[0].id;
    } else {
      // Default fallback for admin testing
      companyId = 1;
    }

    const insertQuery = `
      INSERT INTO jobs (company_id, title, description, eligibility_cgpa, ctc_lpa, deadline)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *;
    `;
    const values = [companyId, title, description || '', eligibility_cgpa || 0.0, ctc_lpa, deadline];
    const result = await db.query(insertQuery, values);

    res.status(201).json({ success: true, message: 'Job posted successfully', job: result.rows[0] });
  } catch (error) {
    console.error('Create Job Error:', error.message);
    res.status(500).json({ error: 'Failed to create job posting.' });
  }
};