const mongoose = require('mongoose');

module.exports = (Model) => async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid audit log ID' });
    const log = await Model.findById(req.params.id).select('+actor.profilePicture');
    const match = log?.actor?.profilePicture?.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/i);
    if (!match) return res.status(404).json({ message: 'Profile snapshot unavailable' });
    res.set('Cache-Control', 'private, no-store');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type(match[1]).send(Buffer.from(match[2], 'base64'));
  } catch (err) {
    console.error('Error fetching audit profile snapshot:', err);
    res.status(500).json({ message: 'Failed to fetch profile snapshot' });
  }
};
