const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

let events = [
  { id: 1, name: "Coldplay Concert Mumbai", totalTickets: 5, availableTickets: 5 }
];

// 1. View all events
app.get('/api/events', (req, res) => {
  res.json(events);
});

// 2. Book 1 ticket for an event
app.post('/api/events/:id/book', (req, res) => {
  const eventId = parseInt(req.params.id);
  const event = events.find(e => e.id === eventId);

  if (!event) {
    return res.status(404).json({ message: "Event not found" });
  }

  if (event.availableTickets <= 0) {
    return res.status(400).json({ message: "Sold out!" });
  }

  event.availableTickets -= 1;

  res.json({
    message: "Ticket booked successfully!",
    event: event
  });
});

app.listen(5000, () => {
  console.log('Server running on http://localhost:5000');
});
