import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import express from 'express';
import { createDb } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function validateBooking(body) {
  const errors = [];
  const courtId = Number(body.courtId);
  const playerName = typeof body.playerName === 'string' ? body.playerName.trim() : '';
  const date = body.date;
  const startTime = body.startTime;
  const durationHours = Number(body.durationHours);

  if (!Number.isInteger(courtId) || courtId <= 0) errors.push('courtId must be a positive integer');
  if (!playerName) errors.push('playerName is required');
  if (!DATE_RE.test(date ?? '')) errors.push('date must be in YYYY-MM-DD format');
  if (!TIME_RE.test(startTime ?? '')) errors.push('startTime must be in HH:MM (24h) format');
  if (!(durationHours > 0) || durationHours > 6) errors.push('durationHours must be between 0 and 6');

  return { errors, value: { courtId, playerName, date, startTime, durationHours } };
}

export function createApp(db = createDb()) {
  const app = express();
  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.get('/api/courts', (_req, res) => {
    const courts = db.prepare('SELECT * FROM courts ORDER BY name').all();
    res.json(courts);
  });

  app.get('/api/bookings', (req, res) => {
    const { date } = req.query;
    const sql = `
      SELECT b.*, c.name AS court_name, c.surface AS court_surface, c.price_per_hour
      FROM bookings b
      JOIN courts c ON c.id = b.court_id
      ${date ? 'WHERE b.date = ?' : ''}
      ORDER BY b.date, b.start_time
    `;
    const rows = date ? db.prepare(sql).all(date) : db.prepare(sql).all();
    res.json(rows);
  });

  app.post('/api/bookings', (req, res) => {
    const { errors, value } = validateBooking(req.body ?? {});
    if (errors.length > 0) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    const court = db.prepare('SELECT * FROM courts WHERE id = ?').get(value.courtId);
    if (!court) {
      return res.status(404).json({ error: `Court ${value.courtId} not found` });
    }

    // Reject overlapping bookings on the same court and date.
    const newStart = toMinutes(value.startTime);
    const newEnd = newStart + value.durationHours * 60;
    const sameDay = db
      .prepare('SELECT * FROM bookings WHERE court_id = ? AND date = ?')
      .all(value.courtId, value.date);
    const conflict = sameDay.find((b) => {
      const existingStart = toMinutes(b.start_time);
      const existingEnd = existingStart + b.duration_hours * 60;
      return newStart < existingEnd && existingStart < newEnd;
    });
    if (conflict) {
      return res.status(409).json({
        error: 'Time slot already booked',
        conflictsWith: {
          id: conflict.id,
          playerName: conflict.player_name,
          startTime: conflict.start_time,
          durationHours: conflict.duration_hours
        }
      });
    }

    const info = db
      .prepare(
        `INSERT INTO bookings (court_id, player_name, date, start_time, duration_hours)
         VALUES (@courtId, @playerName, @date, @startTime, @durationHours)`
      )
      .run(value);

    const created = db
      .prepare(
        `SELECT b.*, c.name AS court_name, c.surface AS court_surface, c.price_per_hour
         FROM bookings b JOIN courts c ON c.id = b.court_id WHERE b.id = ?`
      )
      .get(info.lastInsertRowid);

    res.status(201).json(created);
  });

  app.delete('/api/bookings/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid booking id' });
    }
    const info = db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: `Booking ${id} not found` });
    }
    res.status(204).end();
  });

  return app;
}
