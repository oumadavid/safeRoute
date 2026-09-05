const express = require('express');
const router = express.Router();
const Contact = require('../models/Contact');
const { protect } = require('../middlewares/auth');
const { toE164Kenya } = require('../services/smsService');

router.use(protect);

const ownerId = (req) => String(req.user._id || req.user.id);
const MAX_CONTACTS = 5;

router.get('/', async (req, res) => {
  try {
    const contacts = await Contact.find({ userId: ownerId(req) }).sort({ createdAt: 1 });
    res.json(contacts);
  } catch (error) {
    console.error('GET /contacts error:', error);
    res.status(500).json({ message: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const userId = ownerId(req);
    const count = await Contact.countDocuments({ userId });
    if (count >= MAX_CONTACTS) {
      return res.status(400).json({ message: `You can save up to ${MAX_CONTACTS} emergency contacts.` });
    }

    const name = String(req.body.name || '').trim();
    const phone = toE164Kenya(req.body.phone || '');
    const email = String(req.body.email || '').trim() || undefined;
    const relationship = String(req.body.relationship || '').trim() || undefined;

    if (!name || !phone) {
      return res.status(400).json({ message: 'Name and phone number are required.' });
    }

    const duplicate = await Contact.findOne({ userId, phone });
    if (duplicate) {
      return res.status(400).json({ message: 'That phone number is already in your emergency contacts.' });
    }

    const newContact = await Contact.create({ userId, name, phone, email, relationship });
    res.status(201).json(newContact);
  } catch (error) {
    console.error('POST /contacts error:', error);
    res.status(400).json({ message: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
    if (req.body.phone !== undefined) updates.phone = toE164Kenya(req.body.phone);
    if (req.body.email !== undefined) updates.email = String(req.body.email).trim() || undefined;
    if (req.body.relationship !== undefined) {
      updates.relationship = String(req.body.relationship).trim() || undefined;
    }
    const contact = await Contact.findOneAndUpdate(
      { _id: req.params.id, userId: ownerId(req) },
      updates,
      { new: true }
    );
    if (!contact) {
      return res.status(404).json({ message: 'Contact not found' });
    }
    res.json(contact);
  } catch (error) {
    console.error(`PUT /contacts/${req.params.id} error:`, error);
    res.status(400).json({ message: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Contact.findOneAndDelete({ _id: req.params.id, userId: ownerId(req) });
    if (!deleted) {
      return res.status(404).json({ message: 'Contact not found or unauthorized' });
    }
    res.json({ message: 'Contact deleted successfully' });
  } catch (error) {
    console.error(`DELETE /contacts/${req.params.id} error:`, error);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
