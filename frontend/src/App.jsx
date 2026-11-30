import { useEffect, useState } from 'react';

function App() {
  const [events, setEvents] = useState([]);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchEvents = () => {
    fetch('http://localhost:5000/api/events')
      .then(res => res.json())
      .then(data => {
        setEvents(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching events:', err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const handleBook = async (eventId) => {
    if (!userName.trim() || !userEmail.trim()) {
      setMessage('Please enter both your name and email first.');
      return;
    }

    setMessage('Booking your ticket...');
    try {
      const res = await fetch(`http://localhost:5000/api/events/${eventId}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userName, userEmail })
      });
      const data = await res.json();

      if (!res.ok) {
        setMessage(`❌ ${data.message}`);
      } else {
        setMessage(`✅ ${data.message} Receipt saved for ${userName}.`);
        fetchEvents(); // Refresh ticket count immediately
      }
    } catch (err) {
      setMessage('❌ Server error while booking.');
    }
  };

  return (
    <div style={{ maxWidth: '600px', margin: '40px auto', fontFamily: 'sans-serif', padding: '0 20px' }}>
      <h1>🎟️ Flash Ticket System</h1>

      <div style={{ background: '#f8f9fa', padding: '16px', borderRadius: '8px', marginBottom: '20px' }}>
        <h3 style={{ marginTop: 0 }}>Buyer Details</h3>
        <input
          type="text"
          placeholder="Your Name"
          value={userName}
          onChange={e => setUserName(e.target.value)}
          style={{ width: '100%', padding: '8px', marginBottom: '10px', boxSizing: 'border-box' }}
        />
        <input
          type="email"
          placeholder="Your Email"
          value={userEmail}
          onChange={e => setUserEmail(e.target.value)}
          style={{ width: '100%', padding: '8px', boxSizing: 'border-box' }}
        />
      </div>

      {message && (
        <p style={{ padding: '10px', background: '#eef', borderRadius: '6px', fontWeight: 'bold' }}>
          {message}
        </p>
      )}

      {loading ? (
        <p>Loading events...</p>
      ) : (
        events.map(event => (
          <div
            key={event._id}
            style={{
              border: '1px solid #ddd',
              borderRadius: '8px',
              padding: '16px',
              marginBottom: '16px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
            }}
          >
            <h2 style={{ margin: '0 0 8px 0' }}>{event.name}</h2>
            <p style={{ margin: '4px 0 12px 0' }}>
              <strong>Tickets Left:</strong> {event.availableTickets} / {event.totalTickets}
            </p>
            <button
              onClick={() => handleBook(event._id)}
              disabled={event.availableTickets <= 0}
              style={{
                padding: '10px 16px',
                background: event.availableTickets > 0 ? '#111' : '#999',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: event.availableTickets > 0 ? 'pointer' : 'not-allowed'
              }}
            >
              {event.availableTickets > 0 ? 'Book 1 Ticket' : 'Sold Out'}
            </button>
          </div>
        ))
      )}
    </div>
  );
}

export default App;
