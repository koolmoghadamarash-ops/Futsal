const els = {
  status: document.getElementById('apiStatus'),
  courtSelect: document.getElementById('courtId'),
  form: document.getElementById('bookingForm'),
  submitBtn: document.getElementById('submitBtn'),
  message: document.getElementById('formMessage'),
  date: document.getElementById('date'),
  filterDate: document.getElementById('filterDate'),
  list: document.getElementById('bookingsList'),
  empty: document.getElementById('bookingsEmpty'),
  template: document.getElementById('bookingItemTemplate')
};

const courtsById = new Map();

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

async function api(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const body = isJson ? await res.json() : null;
  if (!res.ok) {
    const err = new Error((body && body.error) || `Request failed (${res.status})`);
    err.body = body;
    throw err;
  }
  return body;
}

function setStatus(ok) {
  els.status.classList.toggle('ok', ok);
  els.status.classList.toggle('down', !ok);
  els.status.lastChild.textContent = ok ? ' online' : ' offline';
}

function formatWhen(booking) {
  const end = addHours(booking.start_time, booking.duration_hours);
  return `${booking.date} · ${booking.start_time}–${end}`;
}

function addHours(time, hours) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + hours * 60;
  const hh = String(Math.floor((total / 60) % 24)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

async function loadCourts() {
  const courts = await api('/api/courts');
  courtsById.clear();
  els.courtSelect.innerHTML = '';
  for (const court of courts) {
    courtsById.set(court.id, court);
    const opt = document.createElement('option');
    opt.value = court.id;
    opt.textContent = `${court.name} — $${court.price_per_hour}/hr (${court.surface})`;
    els.courtSelect.appendChild(opt);
  }
}

async function loadBookings() {
  const filter = els.filterDate.value;
  const query = filter ? `?date=${encodeURIComponent(filter)}` : '';
  const bookings = await api(`/api/bookings${query}`);
  renderBookings(bookings);
}

function renderBookings(bookings) {
  els.list.innerHTML = '';
  els.empty.classList.toggle('hidden', bookings.length > 0);
  for (const booking of bookings) {
    const node = els.template.content.firstElementChild.cloneNode(true);
    node.querySelector('.court-name').textContent = booking.court_name;
    node.querySelector('.surface').textContent = booking.court_surface;
    node.querySelector('.player').textContent = booking.player_name;
    node.querySelector('.when').textContent = formatWhen(booking);
    const cost = (booking.price_per_hour * booking.duration_hours).toFixed(0);
    node.querySelector('.price').textContent = `$${cost}`;
    node.querySelector('.cancel').addEventListener('click', () => cancelBooking(booking.id));
    els.list.appendChild(node);
  }
}

function showMessage(text, kind) {
  els.message.textContent = text;
  els.message.className = `form-message ${kind}`;
}

async function submitBooking(event) {
  event.preventDefault();
  showMessage('', '');
  els.submitBtn.disabled = true;

  const payload = {
    courtId: Number(els.courtSelect.value),
    playerName: document.getElementById('playerName').value.trim(),
    date: els.date.value,
    startTime: document.getElementById('startTime').value,
    durationHours: Number(document.getElementById('durationHours').value)
  };

  try {
    const created = await api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    showMessage(`Booked ${created.court_name} for ${created.player_name}!`, 'success');
    els.form.reset();
    els.date.value = payload.date;
    document.getElementById('durationHours').value = '1';
    await loadBookings();
  } catch (err) {
    const detail = err.body && err.body.details ? `: ${err.body.details.join(', ')}` : '';
    showMessage(`${err.message}${detail}`, 'error');
  } finally {
    els.submitBtn.disabled = false;
  }
}

async function cancelBooking(id) {
  try {
    await api(`/api/bookings/${id}`, { method: 'DELETE' });
    await loadBookings();
  } catch (err) {
    showMessage(err.message, 'error');
  }
}

async function checkHealth() {
  try {
    await api('/api/health');
    setStatus(true);
  } catch {
    setStatus(false);
  }
}

async function init() {
  els.date.value = todayISO();
  els.form.addEventListener('submit', submitBooking);
  els.filterDate.addEventListener('change', loadBookings);
  await checkHealth();
  try {
    await loadCourts();
    await loadBookings();
  } catch (err) {
    showMessage(`Failed to load data: ${err.message}`, 'error');
  }
}

init();
