const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// All student routes require authentication and the student role
router.use(authenticateToken, authorizeRoles('student'));

router.post('/apply', studentController.applyForJob);
router.get('/my-applications', studentController.getMyApplications);

module.exports = router;