require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const Event = require('./models/Event');
const Booking = require('./models/Booking');

const app = express();
app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Connected to MongoDB!'))
  .catch(err => console.error('MongoDB connection error:', err));

// 1. Create a new event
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

// 2. Get all events
app.get('/api/events', async (req, res) => {
  const events = await Event.find();
  res.json(events);
});

// 3. Book 1 ticket & save a booking receipt
app.post('/api/events/:id/book', async (req, res) => {
  try {
    const { userName, userEmail } = req.body;
    if (!userName || !userEmail) {
      return res.status(400).json({ message: "userName and userEmail are required" });
    }

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found" });
    if (event.availableTickets <= 0) return res.status(400).json({ message: "Sold out!" });

    event.availableTickets -= 1;
    await event.save();

    const booking = await Booking.create({
      eventId: event._id,
      eventName: event.name,
      userName,
      userEmail
    });

    res.status(201).json({ message: "Ticket booked!", booking, remainingTickets: event.availableTickets });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. View all bookings
app.get('/api/bookings', async (req, res) => {
  const bookings = await Booking.find().sort({ bookedAt: -1 });
  res.json(bookings);
});

app.listen(5000, () => console.log('Server running on http://localhost:5000'));
