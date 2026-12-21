require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Redis } = require('@upstash/redis');
const { Ratelimit } = require('@upstash/ratelimit');
const Event = require('./models/Event');
const Booking = require('./models/Booking');

const app = express();
app.use(cors());
app.use(express.json());

// 1. Initialize Upstash Redis & Sliding Window Rate Limiter
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// Allow max 10 booking attempts per 10 seconds per IP
const bookingRateLimiter = new Ratelimit({
  redis: redis,
  limiter: Ratelimit.slidingWindow(10, '10 s'),
  analytics: true,
  prefix: 'flashsale:ratelimit',
});

const EVENTS_CACHE_KEY = 'events:all';

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Connected to MongoDB!'))
  .catch(err => console.error('MongoDB connection error:', err));

// Rate-limiting middleware for booking endpoint
const rateLimitMiddleware = async (req, res, next) => {
  try {
    // Allow stress-test bypass if header is passed (useful for Day 10 simulator)
    if (req.headers['x-bypass-ratelimit'] === 'true') {
      return next();
    }

    const identifier = req.ip || req.headers['x-forwarded-for'] || 'local-user';
    const { success, limit, remaining } = await bookingRateLimiter.limit(identifier);

    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', remaining);

    if (!success) {
      return res.status(429).json({
        message: 'Too many booking requests! Blocked by Redis rate limiter (max 10 per 10s).'
      });
    }

    next();
  } catch (error) {
    console.error('Rate limiter error:', error);
    next(); // Fail open if Redis hiccups
  }
};

// 1. Create a new event & clear Redis cache
app.post('/api/events', async (req, res) => {
  try {
    const { name, totalTickets } = req.body;
    const event = await Event.create({
      name,
      totalTickets,
      availableTickets: totalTickets
    });

    await redis.del(EVENTS_CACHE_KEY); // Invalidate stale cache
    res.status(201).json(event);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 2. Get all events (Cached in Redis for 15s + tracks response latency)
app.get('/api/events', async (req, res) => {
  const startTime = performance.now();

  try {
    const cachedEvents = await redis.get(EVENTS_CACHE_KEY);

    if (cachedEvents) {
      const responseTimeMs = Number((performance.now() - startTime).toFixed(2));
      return res.json({
        source: 'redis-cache',
        responseTimeMs,
        data: cachedEvents
      });
    }

    const events = await Event.find();
    await redis.set(EVENTS_CACHE_KEY, events, { ex: 15 });

    const responseTimeMs = Number((performance.now() - startTime).toFixed(2));
    res.json({
      source: 'mongodb',
      responseTimeMs,
      data: events
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 3. Reserve 1 ticket atomically (Rate-limited + invalidates cache)
app.post('/api/events/:id/book', rateLimitMiddleware, async (req, res) => {
  try {
    const { userName, userEmail } = req.body;
    if (!userName || !userEmail) {
      return res.status(400).json({ message: "userName and userEmail are required" });
    }

    const event = await Event.findOneAndUpdate(
      { _id: req.params.id, availableTickets: { $gt: 0 } },
      { $inc: { availableTickets: -1 } },
      { returnDocument: 'after' }
    );

    if (!event) {
      return res.status(400).json({ message: "Sold out or event not found!" });
    }

    await redis.del(EVENTS_CACHE_KEY); // Ticket count changed -> clear cache

    const expiresAt = new Date(Date.now() + 30 * 1000);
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
      { returnDocument: 'after' }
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

// 6. Background worker: release expired reservations & invalidate cache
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
        await redis.del(EVENTS_CACHE_KEY); // Ticket refunded -> clear cache
        console.log(`Released expired ticket for ${b.eventName}`);
      }
    }
  } catch (err) {
    console.error('Expiry cleanup error:', err);
  }
}, 5000);

app.listen(5000, () => console.log('Server running on http://localhost:5000'));
