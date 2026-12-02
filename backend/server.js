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

// 3. Reserve 1 ticket atomically for 30 seconds
app.post('/api/events/:id/book', async (req, res) => {
  try {
    const { userName, userEmail } = req.body;
    if (!userName || !userEmail) {
      return res.status(400).json({ message: "userName and userEmail are required" });
    }

    const event = await Event.findOneAndUpdate(
      { _id: req.params.id, availableTickets: { $gt: 0 } },
      { $inc: { availableTickets: -1 } },
      { new: true }
    );

    if (!event) {
      return res.status(400).json({ message: "Sold out or event not found!" });
    }

    const expiresAt = new Date(Date.now() + 30 * 1000); // 30-second hold
    const booking = await Booking.create({
      eventId: event._id,
      eventName: event.name,
      userName,
      userEmail,
      status: 'RESERVED',
      expiresAt
    });

    res.status(201).json({
      message: "Ticket reserved for 30 seconds! Confirm payment before it expires.",
      booking,
      remainingTickets: event.availableTickets
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. Confirm payment for a reserved ticket
app.post('/api/bookings/:id/confirm', async (req, res) => {
  try {
    const booking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: 'RESERVED', expiresAt: { $gt: new Date() } },
      { status: 'CONFIRMED' },
      { new: true }
    );

    if (!booking) {
      return res.status(400).json({ message: "Reservation expired or already confirmed!" });
    }

    res.json({ message: "Payment confirmed! Ticket is yours.", booking });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 5. View all bookings
app.get('/api/bookings', async (req, res) => {
  const bookings = await Booking.find().sort({ bookedAt: -1 });
  res.json(bookings);
});

// 6. Background worker: every 5 seconds, release expired reservations back to availableTickets
setInterval(async () => {
  try {
    const expiredBookings = await Booking.find({
      status: 'RESERVED',
      expiresAt: { $lte: new Date() }
    });

    for (const b of expiredBookings) {
      const updated = await Booking.findOneAndUpdate(
        { _id: b._id, status: 'RESERVED' },
        { status: 'EXPIRED' }
      );
      if (updated) {
        await Event.findByIdAndUpdate(b.eventId, { $inc: { availableTickets: 1 } });
        console.log(`Released expired ticket for ${b.eventName}`);
      }
    }
  } catch (err) {
    console.error('Expiry cleanup error:', err);
  }
}, 5000);

app.listen(5000, () => console.log('Server running on http://localhost:5000'));
