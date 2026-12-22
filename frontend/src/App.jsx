import { useEffect, useState } from 'react';

function App() {
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [cacheSource, setCacheSource] = useState('loading...');
  const [latencyMs, setLatencyMs] = useState(0);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [newEventName, setNewEventName] = useState('');
  const [newEventTickets, setNewEventTickets] = useState(10);
  const [message, setMessage] = useState('');
  const [simResult, setSimResult] = useState(null);
  const [simRunning, setSimRunning] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [eventsRes, bookingsRes] = await Promise.all([
        fetch('http://localhost:5000/api/events'),
        fetch('http://localhost:5000/api/bookings')
      ]);
      const eventsPayload = await eventsRes.json();

      if (eventsPayload.data) {
        setEvents(eventsPayload.data);
        setCacheSource(eventsPayload.source);
        setLatencyMs(eventsPayload.responseTimeMs);
      } else {
        setEvents(eventsPayload);
      }

      setBookings(await bookingsRes.json());
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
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
      setNewEventTickets(10);
      setMessage('New flash sale event created (Redis cache invalidated)!');
      fetchData();
    }
  };

  const handleBook = async (eventId) => {
    if (!userName.trim() || !userEmail.trim()) {
      setMessage('Please enter both your name and email first.');
      return;
    }

    const res = await fetch(`http://localhost:5000/api/events/${eventId}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName, userEmail })
    });
    const data = await res.json();

    if (!res.ok) {
      setMessage(data.message);
    } else {
      setMessage(data.message);
      fetchData();
    }
  };

  const handleConfirm = async (bookingId) => {
    const res = await fetch(`http://localhost:5000/api/bookings/${bookingId}/confirm`, {
      method: 'POST'
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.message);
    } else {
      setMessage(data.message);
      fetchData();
    }
  };

  const runBotSimulation = async (eventId, bypassRateLimit) => {
    const count = bypassRateLimit ? 50 : 20;
    setSimRunning(true);
    setSimResult(null);
    const start = performance.now();

    const headers = { 'Content-Type': 'application/json' };
    if (bypassRateLimit) {
      headers['x-bypass-ratelimit'] = 'true';
    }

    const requests = Array.from({ length: count }, (_, i) =>
      fetch(`http://localhost:5000/api/events/${eventId}/book`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userName: `Bot #${i + 1}`,
          userEmail: `bot${i + 1}@flashsale.test`
        })
      }).then(res => res.status)
    );

    const statuses = await Promise.all(requests);
    const totalTimeMs = Number((performance.now() - start).toFixed(0));

    setSimResult({
      mode: bypassRateLimit
        ? '50-Bot Concurrency Stress Test (Atomic Lock)'
        : '20-Bot Spam Flood (Redis Rate Limiter)',
      total: count,
      booked: statuses.filter(s => s === 201).length,
      soldOut: statuses.filter(s => s === 400).length,
      rateLimited: statuses.filter(s => s === 429).length,
      totalTimeMs
    });

    setSimRunning(false);
    fetchData();
  };

  const confirmedCount = bookings.filter(b => b.status === 'CONFIRMED').length;
  const reservedCount = bookings.filter(b => b.status === 'RESERVED').length;
  const expiredCount = bookings.filter(b => b.status === 'EXPIRED').length;

  return (
    <div style={{ maxWidth: '880px', margin: '24px auto', fontFamily: 'sans-serif', padding: '0 20px' }}>
      <h1>High-Concurrency Flash Sale System</h1>

      {/* Live System Telemetry Bar */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '12px',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: '#111827',
        color: '#fff',
        padding: '12px 16px',
        borderRadius: '8px',
        marginBottom: '20px',
        fontSize: '14px'
      }}>
        <div>
          <strong>Read Source: </strong>
          <span style={{
            padding: '3px 8px',
            borderRadius: '6px',
            fontWeight: 'bold',
            background: cacheSource === 'redis-cache' ? '#16a34a' : '#d97706'
          }}>
            {cacheSource.toUpperCase()}
          </span>
        </div>
        <div><strong>API Latency:</strong> {latencyMs} ms</div>
        <div><strong>Confirmed:</strong> {confirmedCount}</div>
        <div><strong>Held (30s):</strong> {reservedCount}</div>
        <div><strong>Expired:</strong> {expiredCount}</div>
      </div>

      {message && (
        <div style={{ padding: '12px', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '8px', marginBottom: '20px', fontWeight: 'bold' }}>
          {message}
        </div>
      )}

      {/* Simulation Results Banner */}
      {simResult && (
        <div style={{ padding: '14px', background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: '8px', marginBottom: '20px' }}>
          <h4 style={{ margin: '0 0 8px 0' }}>{simResult.mode} — Finished in {simResult.totalTimeMs} ms</h4>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '14px' }}>
            <span><strong>Total Requests:</strong> {simResult.total}</span>
            <span style={{ color: '#15803d' }}><strong>Reserved (201):</strong> {simResult.booked}</span>
            <span style={{ color: '#b45309' }}><strong>Sold Out Rejected (400):</strong> {simResult.soldOut}</span>
            <span style={{ color: '#b91c1c' }}><strong>Rate-Limited (429):</strong> {simResult.rateLimited}</span>
          </div>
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

      <h2>Live Events & Concurrency Tests</h2>
      {loading ? (
        <p>Loading...</p>
      ) : (
        events.map(event => (
          <div key={event._id} style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '16px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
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

            <div style={{ display: 'flex', gap: '10px', paddingTop: '10px', borderTop: '1px dashed #e5e7eb' }}>
              <button
                onClick={() => runBotSimulation(event._id, false)}
                disabled={simRunning}
                style={{ padding: '6px 12px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}
              >
                Test Rate Limiter (20 Bots)
              </button>
              <button
                onClick={() => runBotSimulation(event._id, true)}
                disabled={simRunning}
                style={{ padding: '6px 12px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}
              >
                Stress Test Atomic Lock (50 Bots)
              </button>
            </div>
          </div>
        ))
      )}

      <h2 style={{ marginTop: '32px' }}>Ticket Reservations & Receipts ({bookings.length})</h2>
      {bookings.length === 0 ? (
        <p>No tickets booked yet.</p>
      ) : (
        bookings.map(b => (
          <div key={b._id} style={{ padding: '12px 14px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
            <div>
              <strong>{b.userName}</strong> ({b.userEmail}) — {b.eventName}{' '}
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