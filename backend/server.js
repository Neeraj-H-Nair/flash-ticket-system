const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const events = [
  { id: 1, name: "Coldplay Concert Mumbai", totalTickets: 100, availableTickets: 100 }
];

app.get('/api/events', (req, res) => {
  res.json(events);
});

app.listen(5000, () => {
  console.log('Server running on http://localhost:5000');
});
