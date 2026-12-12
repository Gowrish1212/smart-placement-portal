const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const db = require('../config/db');

const AWS_REGION = process.env.AWS_REGION || 'ap-south-1';
const S3_BUCKET = process.env.S3_BUCKET_NAME || '';

const s3Client = S3_BUCKET
  ? new S3Client({
      region: AWS_REGION,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    })
  : null;

// Helper: Resolve stored S3 key or local path into a viewable URL
async function resolveResumeViewUrl(storedValue) {
  if (!storedValue) return null;
  if (storedValue.startsWith('http://') || storedValue.startsWith('https://') || storedValue.startsWith('/uploads/')) {
    return storedValue;
  }
  // If storedValue is an S3 object key (e.g., resumes/student-2-abc.pdf), generate a 1-hour Pre-Signed GET URL
  if (s3Client && S3_BUCKET) {
    try {
      const command = new GetObjectCommand({ Bucket: S3_BUCKET, Key: storedValue });
      return await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    } catch (err) {
      console.error('S3 Signed GET Error:', err.message);
      return null;
    }
  }
  return storedValue;
}

// Apply for a job opening
exports.applyForJob = async (req, res) => {
  const { jobId } = req.body;
  const userId = req.user.id;

  if (!jobId) {
    return res.status(400).json({ error: 'Job ID is required.' });
  }

  try {
    const studentRes = await db.query('SELECT id, cgpa FROM students WHERE user_id = $1', [userId]);
    if (studentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const student = studentRes.rows[0];

    const jobRes = await db.query(
      `SELECT j.id, j.title, c.company_name, COALESCE(j.eligibility_cgpa, 0) AS min_cgpa, j.status, j.deadline
       FROM jobs j
       JOIN companies c ON j.company_id = c.id
       WHERE j.id = $1`,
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

    if (student.cgpa && job.min_cgpa && parseFloat(student.cgpa) < parseFloat(job.min_cgpa)) {
      return res.status(403).json({
        error: `Ineligible: Your CGPA (${student.cgpa}) is below the required ${job.min_cgpa}.`,
      });
    }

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
    res.status(500).json({ error: error.message || 'Failed to submit application.' });
  }
};

// Get all applications submitted by the logged-in student
exports.getMyApplications = async (req, res) => {
  const userId = req.user.id;

  try {
    const studentRes = await db.query(
      'SELECT id, roll_number, department, cgpa, resume_url FROM students WHERE user_id = $1',
      [userId]
    );
    if (studentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const student = studentRes.rows[0];
    student.resume_url = await resolveResumeViewUrl(student.resume_url);

    const query = `
      SELECT 
        a.id AS application_id,
        a.status,
        a.applied_at,
        j.id AS job_id,
        j.title,
        c.company_name,
        j.ctc_lpa
      FROM applications a
      JOIN jobs j ON a.job_id = j.id
      JOIN companies c ON j.company_id = c.id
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
    res.status(500).json({ error: error.message || 'Failed to fetch applications.' });
  }
};

// 1. Generate S3 Pre-Signed PUT URL (or local upload URL if S3_BUCKET_NAME is unset)
exports.getResumeUploadUrl = async (req, res) => {
  const { fileName, fileType } = req.body;
  const userId = req.user.id;

  if (fileType !== 'application/pdf') {
    return res.status(400).json({ error: 'Only PDF resumes are supported.' });
  }

  try {
    const studentRes = await db.query('SELECT id FROM students WHERE user_id = $1', [userId]);
    if (studentRes.rows.length === 0) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }
    const studentId = studentRes.rows[0].id;
    const uniqueSuffix = crypto.randomBytes(6).toString('hex');
    const safeName = (fileName || 'resume.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectFileName = `student-${studentId}-${uniqueSuffix}-${safeName}`;

    // Cloud S3 Mode
    if (s3Client && S3_BUCKET) {
      const fileKey = `resumes/${objectFileName}`;
      const command = new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: fileKey,
      });

      const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
      const viewUrl = await resolveResumeViewUrl(fileKey);

      return res.status(200).json({
        success: true,
        storage: 's3',
        uploadUrl,
        fileKey,
        publicUrl: viewUrl,
      });
    }

    // Local Development Fallback Mode
    const localKey = `/uploads/resumes/${objectFileName}`;
    return res.status(200).json({
      success: true,
      storage: 'local',
      uploadUrl: `/api/student/local-resume-upload/${encodeURIComponent(objectFileName)}`,
      fileKey: localKey,
      publicUrl: localKey,
    });
  } catch (error) {
    console.error('Pre-Signed URL Error:', error);
    res.status(500).json({ error: 'Failed to initialize resume upload.' });
  }
};

// 2. Local fallback PUT receiver (used only when S3_BUCKET_NAME is not configured)
exports.uploadResumeLocally = async (req, res) => {
  try {
    const safeFileName = path.basename(req.params.fileName);
    const uploadDir = path.join(__dirname, '../../public/uploads/resumes');
    fs.mkdirSync(uploadDir, { recursive: true });

    const filePath = path.join(uploadDir, safeFileName);
    fs.writeFileSync(filePath, req.body);

    res.status(200).json({ success: true, message: 'PDF stored locally.' });
  } catch (error) {
    console.error('Local Resume Write Error:', error);
    res.status(500).json({ error: 'Failed to save PDF locally.' });
  }
};

// 3. Save S3 object key or local URL to PostgreSQL students.resume_url
exports.confirmResumeUpload = async (req, res) => {
  const { fileKey } = req.body;
  const userId = req.user.id;

  if (!fileKey) {
    return res.status(400).json({ error: 'fileKey is required.' });
  }

  try {
    await db.query('UPDATE students SET resume_url = $1 WHERE user_id = $2', [fileKey, userId]);
    const resumeUrl = await resolveResumeViewUrl(fileKey);

    res.status(200).json({
      success: true,
      message: 'Resume linked to student profile.',
      resumeUrl,
    });
  } catch (error) {
    console.error('Confirm Resume Error:', error);
    res.status(500).json({ error: 'Failed to update student resume record.' });
  }
};