import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { createDb } from '../server/db.js';

// Spin up the app on an in-memory database and a random port so tests are
// isolated and never touch the persistent data directory.
function startServer() {
  const db = createDb(':memory:');
  const app = createApp(db);
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

test('health endpoint reports ok', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  } finally {
    server.close();
  }
});

test('seeds courts on first boot', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/courts`);
    assert.equal(res.status, 200);
    const courts = await res.json();
    assert.ok(courts.length >= 4, 'expected seed courts');
    assert.ok(courts.every((c) => typeof c.price_per_hour === 'number'));
  } finally {
    server.close();
  }
});

test('creates a booking end-to-end', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courtId: 1,
        playerName: 'Red Dragons',
        date: '2026-08-10',
        startTime: '18:00',
        durationHours: 1.5
      })
    });
    assert.equal(res.status, 201);
    const booking = await res.json();
    assert.equal(booking.player_name, 'Red Dragons');
    assert.equal(booking.court_name, 'Center Court');

    const list = await (await fetch(`${base}/api/bookings`)).json();
    assert.equal(list.length, 1);
  } finally {
    server.close();
  }
});

test('rejects overlapping bookings on the same court', async () => {
  const { server, base } = await startServer();
  try {
    const make = (startTime) =>
      fetch(`${base}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courtId: 2,
          playerName: 'Team',
          date: '2026-08-10',
          startTime,
          durationHours: 1
        })
      });

    assert.equal((await make('20:00')).status, 201);
    const conflict = await make('20:30');
    assert.equal(conflict.status, 409);
    const body = await conflict.json();
    assert.equal(body.error, 'Time slot already booked');
  } finally {
    server.close();
  }
});

test('validates booking input', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courtId: 1, playerName: '', date: 'nope', startTime: '99:99' })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(Array.isArray(body.details) && body.details.length > 0);
  } finally {
    server.close();
  }
});

test('cancels a booking', async () => {
  const { server, base } = await startServer();
  try {
    const created = await (
      await fetch(`${base}/api/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courtId: 3,
          playerName: 'To Cancel',
          date: '2026-08-11',
          startTime: '10:00',
          durationHours: 1
        })
      })
    ).json();

    const del = await fetch(`${base}/api/bookings/${created.id}`, { method: 'DELETE' });
    assert.equal(del.status, 204);

    const list = await (await fetch(`${base}/api/bookings`)).json();
    assert.equal(list.length, 0);
  } finally {
    server.close();
  }
});
