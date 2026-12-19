const express = require('express');
const { getPasswordPolicy } = require('../utils/passwordValidator');

const router = express.Router();

router.get('/password-policy', async (req, res) => {
  try {
    res.json(await getPasswordPolicy());
  } catch (error) {
    console.error('Error fetching password policy:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch password policy' });
  }
});

module.exports = router;
