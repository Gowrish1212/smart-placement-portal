const express = require('express');
const router = express.Router();
const jobController = require('../controllers/jobController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Public route to view active jobs
router.get('/', jobController.getAllJobs);

// Protected route for recruiters and admins to post new openings
router.post('/', authenticateToken, authorizeRoles('recruiter', 'admin'), jobController.createJob);

module.exports = router;