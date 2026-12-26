const express = require('express');

const router = express.Router();

router.use((req, res) => {
  res.status(410).json({
    success: false,
    error: 'Task invitations are no longer available. Contact your administrator for access.',
  });
});

module.exports = router;
