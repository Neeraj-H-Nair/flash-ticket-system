require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const Event = require('./models/Event');

const app = express();
app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Connected to MongoDB!'))
  .catch(err => console.error('MongoDB connection error:', err));

// 1. Create a new event in MongoDB
app.post('/api/events', async (req, res) => {
  try {
    const { name, totalTickets } = req.body;
    const event = await Event.create({
      name,
      totalTickets,
      availableTickets: totalTickets
    });
    res.status(201).json(event);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 2. Get all events from MongoDB
app.get('/api/events', async (req, res) => {
  const events = await Event.find();
  res.json(events);
});

// 3. Book 1 ticket (using MongoDB's _id)
app.post('/api/events/:id/book', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found" });
    if (event.availableTickets <= 0) return res.status(400).json({ message: "Sold out!" });

    event.availableTickets -= 1;
    await event.save();

    res.json({ message: "Ticket booked!", event });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.listen(5000, () => console.log('Server running on http://localhost:5000'));
