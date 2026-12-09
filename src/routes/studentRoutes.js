const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Local fallback receiver (no Bearer header sent so it mirrors S3 Pre-Signed PUT behavior)
router.put(
  '/local-resume-upload/:fileName',
  express.raw({ type: 'application/pdf', limit: '5mb' }),
  studentController.uploadResumeLocally
);

// All authenticated student routes
router.use(authenticateToken, authorizeRoles('student'));

router.post('/apply', studentController.applyForJob);
router.get('/my-applications', studentController.getMyApplications);

// Resume Upload Pipeline
router.post('/resume-upload-url', studentController.getResumeUploadUrl);
router.post('/resume-confirm', studentController.confirmResumeUpload);

module.exports = router;