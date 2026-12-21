import { useEffect, useState } from 'react';

function App() {
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [newEventName, setNewEventName] = useState('');
  const [newEventTickets, setNewEventTickets] = useState(5);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [eventsRes, bookingsRes] = await Promise.all([
        fetch('http://localhost:5000/api/events'),
        fetch('http://localhost:5000/api/bookings')
      ]);
      const eventsPayload = await eventsRes.json();
      setEvents(eventsPayload.data || eventsPayload);
      setBookings(await bookingsRes.json());
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000); // Auto-refresh every 3s so released tickets appear live
    return () => clearInterval(interval);
  }, []);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (!newEventName.trim() || newEventTickets <= 0) return;

    const res = await fetch('http://localhost:5000/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newEventName, totalTickets: Number(newEventTickets) })
    });
    if (res.ok) {
      setNewEventName('');
      setNewEventTickets(5);
      setMessage('✅ New flash sale event created!');
      fetchData();
    }
  };

  const handleBook = async (eventId) => {
    if (!userName.trim() || !userEmail.trim()) {
      setMessage('⚠️ Please enter both your name and email first.');
      return;
    }

    const res = await fetch(`http://localhost:5000/api/events/${eventId}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName, userEmail })
    });
    const data = await res.json();

    if (!res.ok) {
      setMessage(`❌ ${data.message}`);
    } else {
      setMessage(`⏳ ${data.message}`);
      fetchData();
    }
  };

  const handleConfirm = async (bookingId) => {
    const res = await fetch(`http://localhost:5000/api/bookings/${bookingId}/confirm`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(`❌ ${data.message}`);
    } else {
      setMessage(`✅ ${data.message}`);
      fetchData();
    }
  };

  return (
    <div style={{ maxWidth: '820px', margin: '30px auto', fontFamily: 'sans-serif', padding: '0 20px' }}>
      <h1>🎟️ Flash Ticket System</h1>

      {message && (
        <div style={{ padding: '12px', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '8px', marginBottom: '20px', fontWeight: 'bold' }}>
          {message}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: '#f8f9fa', padding: '16px', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
          <h3 style={{ marginTop: 0 }}>1. Buyer Details</h3>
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

        <form onSubmit={handleCreateEvent} style={{ background: '#f8f9fa', padding: '16px', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
          <h3 style={{ marginTop: 0 }}>2. Launch New Flash Sale</h3>
          <input
            type="text"
            placeholder="Event Name (e.g., Coldplay Mumbai)"
            value={newEventName}
            onChange={e => setNewEventName(e.target.value)}
            style={{ width: '100%', padding: '8px', marginBottom: '10px', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="number"
              min="1"
              value={newEventTickets}
              onChange={e => setNewEventTickets(e.target.value)}
              style={{ width: '90px', padding: '8px' }}
            />
            <button type="submit" style={{ flex: 1, padding: '8px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>
              + Create Event
            </button>
          </div>
        </form>
      </div>

      <h2>Live Events</h2>
      {loading ? (
        <p>Loading...</p>
      ) : (
        events.map(event => (
          <div key={event._id} style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '16px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: '0 0 6px 0' }}>{event.name}</h3>
              <span style={{ color: '#555' }}>
                Tickets Left: <strong>{event.availableTickets}</strong> / {event.totalTickets}
              </span>
            </div>
            <button
              onClick={() => handleBook(event._id)}
              disabled={event.availableTickets <= 0}
              style={{
                padding: '10px 18px',
                background: event.availableTickets > 0 ? '#111' : '#999',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: event.availableTickets > 0 ? 'pointer' : 'not-allowed'
              }}
            >
              {event.availableTickets > 0 ? 'Reserve Ticket (30s)' : 'Sold Out'}
            </button>
          </div>
        ))
      )}

      <h2 style={{ marginTop: '32px' }}>Ticket Reservations & Receipts ({bookings.length})</h2>
      {bookings.length === 0 ? (
        <p style={{ color: '#666' }}>No tickets booked yet.</p>
      ) : (
        bookings.map(b => (
          <div key={b._id} style={{ padding: '12px 14px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <div>
              <strong>{b.userName}</strong> ({b.userEmail}) — <strong>{b.eventName}</strong>{' '}
              <span style={{
                marginLeft: '8px',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 'bold',
                background: b.status === 'CONFIRMED' ? '#dcfce7' : b.status === 'RESERVED' ? '#fef9c3' : '#fee2e2',
                color: b.status === 'CONFIRMED' ? '#166534' : b.status === 'RESERVED' ? '#854d0e' : '#991b1b'
              }}>
                {b.status}
              </span>
            </div>
            {b.status === 'RESERVED' && (
              <button
                onClick={() => handleConfirm(b._id)}
                style={{ padding: '6px 12px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
              >
                Confirm Payment
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default App;
