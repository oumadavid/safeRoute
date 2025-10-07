const SupportTicket = require('../models/SupportTicket');

exports.createTicket = async (req, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) return res.status(400).json({ message: 'Subject and message are required' });

  const ticket = await SupportTicket.create({
    userId: req.user._id,
    subject,
    message,
  });

  res.status(201).json(ticket);
};
