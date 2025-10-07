const express = require('express');
const router = express.Router();
const Contact = require('../models/Contact');
const { protect } = require('../middlewares/auth');

router.use(protect);

// Get all contacts for a user
router.get('/', async (req, res) => {
  try {
    const contacts = await Contact.find({ userId: req.user.id });
    res.json(contacts);
  } catch (error) {
    console.error('GET /contacts error:', error);
    res.status(500).json({ message: error.message });
  }
});

// Create a new contact
router.post('/', async (req, res) => {
  try {
    const contact = new Contact({
      ...req.body,
      userId: req.user.id 
    });
    const newContact = await contact.save();
    res.status(201).json(newContact);
  } catch (error) {
    console.error('POST /contacts error:', error);
    res.status(400).json({ message: error.message });
  }
});

// Update a contact
router.put('/:id', async (req, res) => {
  try {
    const contact = await Contact.findByIdAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      req.body,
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

// Delete a contact
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Contact.findByIdAndDelete( {_id: req.params.id, userId: req.user.id} );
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
