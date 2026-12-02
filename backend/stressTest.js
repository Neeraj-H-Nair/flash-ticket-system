const EVENT_ID = process.argv[2];

if (!EVENT_ID) {
  console.log('Usage: node stressTest.js <EVENT_ID>');
  process.exit(1);
}

async function runStressTest() {
  console.log(`Firing 50 simultaneous booking requests for event ${EVENT_ID}...`);

  const requests = [];
  for (let i = 1; i <= 50; i++) {
    requests.push(
      fetch(`http://localhost:5000/api/events/${EVENT_ID}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: `Bot User ${i}`,
          userEmail: `bot${i}@test.com`
        })
      }).then(async res => ({ status: res.status, data: await res.json() }))
    );
  }

  const results = await Promise.all(requests);
  const succeeded = results.filter(r => r.status === 201).length;
  const failed = results.filter(r => r.status !== 201).length;

  console.log(`✅ Succeeded: ${succeeded}`);
  console.log(`❌ Rejected (Sold Out): ${failed}`);
}

runStressTest();
