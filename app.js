// ═══════════════════════════════════════════════════════
// InfoSec — Digital Intelligence Dashboard (app.js)
// ═══════════════════════════════════════════════════════

const API_BASE = 'https://intelx-paid-numinfo.vercel.app/';
const API_KEY = 'Project2_0';
const CORS_PROXIES = [
  url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  url => `https://corsproxy.io/?${encodeURIComponent(url)}`,
  url => url
];

let searchHistory = [];
let selectedForCompare = new Set();
let currentRecords = [];
let chartDonut = null;
let chartRadar = null;
let leafletMap = null;
let leafletMarker = null;

// ═══════════ THEME ═══════════
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('infosec-theme', next);
  const label = document.getElementById('themeLabel');
  if (label) label.textContent = next === 'dark' ? 'Dark Mode' : 'Light Mode';
}

function loadTheme() {
  const saved = localStorage.getItem('infosec-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  const label = document.getElementById('themeLabel');
  if (label) label.textContent = saved === 'dark' ? 'Dark Mode' : 'Light Mode';
}

// ═══════════ SIDEBAR ═══════════
function toggleSidebar() {
  document.querySelector('.sidebar').classList.toggle('open');
}

// ═══════════ ADDRESS PARSER ═══════════
function parseAddress(raw) {
  if (!raw) return { relation: '—', area: '—', locality: '—', city: '—', district: '—', state: '—', pin: '—' };
  const p = raw.split('!');
  return {
    relation: (p[0] || '').trim() || '—',
    area: (p[1] || '').trim() || '—',
    locality: (p[2] || '').trim() || '—',
    city: (p[3] || '').trim() || '—',
    district: (p[4] || '').trim() || '—',
    state: (p[5] || p[6] || '').trim() || '—',
    pin: (p[p.length - 1] || '').trim() || '—'
  };
}

function maskId(id) {
  if (!id) return '—';
  const s = String(id);
  if (s.length <= 4) return s;
  return '•'.repeat(s.length - 4) + s.slice(-4);
}

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard'));
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

// ═══════════ API FETCH ═══════════
async function doSearch() {
  const input = document.getElementById('phoneInput');
  const btn = document.getElementById('searchBtn');
  const spinner = btn.querySelector('.spinner');
  const errBox = document.getElementById('errorMsg');
  const number = input.value.replace(/\D/g, '').trim();

  errBox.classList.remove('active');
  errBox.textContent = '';

  if (!number || number.length < 10) {
    errBox.textContent = '⚠ Enter a valid 10+ digit phone number.';
    errBox.classList.add('active');
    return;
  }

  btn.disabled = true;
  spinner.classList.add('active');
  btn.querySelector('.btn-text').textContent = 'Searching…';

  const url = `${API_BASE}?key=${API_KEY}&number=${number}`;
  let data = null;

  for (const proxy of CORS_PROXIES) {
    try {
      const res = await fetch(proxy(url), { signal: AbortSignal.timeout(12000) });
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json) && json.length > 0) { data = json; break; }
    } catch { /* try next */ }
  }

  btn.disabled = false;
  spinner.classList.remove('active');
  btn.querySelector('.btn-text').textContent = 'Extract';

  if (!data || data.length === 0) {
    errBox.textContent = '✗ No records found for this number.';
    errBox.classList.add('active');
    return;
  }

  currentRecords = data;
  addToHistory(number, data);
  renderDashboard(data);
}

// ═══════════ RENDER DASHBOARD ═══════════
function renderDashboard(records) {
  const dash = document.getElementById('dashboard');
  dash.classList.add('active');

  const d = records[0];
  const a = parseAddress(d.address);

  // Stats
  const fields = ['name','fname','mobile','alt','email','id','circle','address'];
  const filled = fields.filter(f => d[f] && d[f] !== 'null').length;

  document.getElementById('statRecords').textContent = records.length;
  document.getElementById('statFields').textContent = `${filled}/${fields.length}`;
  document.getElementById('statCircle').textContent = d.circle || '—';
  document.getElementById('statState').textContent = a.state !== '—' ? a.state.split(' ').slice(0,2).join(' ') : '—';

  // Identity Card
  document.getElementById('idName').textContent = d.name || 'Unknown';
  document.getElementById('idFather').textContent = d.fname || '—';
  document.getElementById('idEmail').textContent = d.email || 'Not Available';
  document.getElementById('idEmail').className = 'data-val' + (d.email ? ' accent' : '');
  document.getElementById('idNumber').textContent = maskId(d.id);

  // Phone Card
  document.getElementById('phMobile').textContent = d.mobile || '—';
  document.getElementById('phAlt').textContent = d.alt || '—';
  document.getElementById('phCircle').textContent = d.circle || '—';

  // Address Card
  document.getElementById('addrRelation').textContent = a.relation;
  document.getElementById('addrArea').textContent = a.area;
  document.getElementById('addrLocality').textContent = a.locality;
  document.getElementById('addrCity').textContent = a.city;
  document.getElementById('addrDistrict').textContent = a.district;
  document.getElementById('addrState').textContent = a.state;
  document.getElementById('addrPin').textContent = a.pin;

  // Charts
  renderCharts(d, fields, filled);

  // Map
  renderMap(a);

  // All Records
  renderAllRecords(records);

  // Scroll to dashboard
  dash.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ═══════════ CHARTS ═══════════
function renderCharts(d, fields, filled) {
  const missing = fields.length - filled;

  // Donut
  const ctxD = document.getElementById('chartDonut').getContext('2d');
  if (chartDonut) chartDonut.destroy();
  chartDonut = new Chart(ctxD, {
    type: 'doughnut',
    data: {
      labels: ['Available', 'Missing'],
      datasets: [{
        data: [filled, missing],
        backgroundColor: ['rgba(245,158,11,0.7)', 'rgba(100,80,60,0.25)'],
        borderColor: ['rgba(245,158,11,1)', 'rgba(100,80,60,0.4)'],
        borderWidth: 1,
        hoverOffset: 6
      }]
    },
    options: {
      cutout: '70%',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#9a8e80', padding: 16, font: { size: 11 } } }
      }
    }
  });

  // Radar
  const ctxR = document.getElementById('chartRadar').getContext('2d');
  if (chartRadar) chartRadar.destroy();
  const radarFields = ['Name','Father','Mobile','Alt','Email','ID','Circle','Address'];
  const radarVals = [d.name, d.fname, d.mobile, d.alt, d.email, d.id, d.circle, d.address]
    .map(v => (v && v !== 'null') ? 1 : 0);

  chartRadar = new Chart(ctxR, {
    type: 'radar',
    data: {
      labels: radarFields,
      datasets: [{
        label: 'Data Points',
        data: radarVals,
        backgroundColor: 'rgba(245,158,11,0.12)',
        borderColor: 'rgba(245,158,11,0.7)',
        pointBackgroundColor: 'rgba(245,158,11,1)',
        pointRadius: 4,
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          beginAtZero: true,
          max: 1,
          ticks: { display: false, stepSize: 0.5 },
          grid: { color: 'rgba(200,150,80,0.1)' },
          pointLabels: { color: '#9a8e80', font: { size: 10 } },
          angleLines: { color: 'rgba(200,150,80,0.08)' }
        }
      },
      plugins: { legend: { display: false } }
    }
  });
}

// ═══════════ MAP ═══════════
function renderMap(addr) {
  const q = [addr.city, addr.district, addr.state].filter(v => v !== '—').join(', ');
  const mapEl = document.getElementById('map');
  const mapOverlay = document.getElementById('mapOverlay');

  if (!leafletMap) {
    leafletMap = L.map('map', { zoomControl: false }).setView([22.5, 78.9], 5);
    L.control.zoom({ position: 'topright' }).addTo(leafletMap);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '© OpenStreetMap © CARTO',
      maxZoom: 18
    }).addTo(leafletMap);
  }

  if (!q) {
    mapOverlay.textContent = 'Location: unavailable';
    return;
  }

  fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`)
    .then(r => r.json())
    .then(results => {
      if (results.length === 0) {
        mapOverlay.textContent = `Query: ${q} — not found`;
        return;
      }
      const { lat, lon, display_name } = results[0];
      const pos = [parseFloat(lat), parseFloat(lon)];
      leafletMap.flyTo(pos, 10, { duration: 1.5 });

      if (leafletMarker) leafletMap.removeLayer(leafletMarker);

      const icon = L.divIcon({
        html: `<div style="width:16px;height:16px;background:var(--accent-amber);border-radius:50%;border:3px solid rgba(245,158,11,0.3);box-shadow:0 0 16px rgba(245,158,11,0.4);"></div>`,
        className: '',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });

      leafletMarker = L.marker(pos, { icon }).addTo(leafletMap);
      L.circle(pos, { radius: 15000, color: 'rgba(245,158,11,0.35)', fillColor: 'rgba(245,158,11,0.08)', fillOpacity: 0.5 }).addTo(leafletMap);

      mapOverlay.textContent = `📍 ${display_name.split(',').slice(0, 3).join(',')}`;
    })
    .catch(() => { mapOverlay.textContent = `Query: ${q} — geocode failed`; });
}

// ═══════════ ALL RECORDS ═══════════
function renderAllRecords(records) {
  const sec = document.getElementById('recordsSection');
  const container = document.getElementById('recordsList');
  if (records.length <= 1) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';
  document.getElementById('recordsCount').textContent = records.length;

  container.innerHTML = records.map((r, i) => {
    const a = parseAddress(r.address);
    return `
    <div class="record-expand-card" style="animation-delay:${i*0.08}s">
      <div class="rec-header" onclick="this.closest('.record-expand-card').classList.toggle('open')">
        <div class="rec-header-left">
          <div class="rec-num-badge">${i + 1}</div>
          <h4>${r.name || 'Unknown'} <span>— ${r.mobile || '—'}</span></h4>
        </div>
        <span class="rec-chevron">▼</span>
      </div>
      <div class="rec-body">
        <div class="rec-data-grid">
          <div class="rec-data-group">
            <h5>👤 Identity</h5>
            <div class="data-row"><span class="data-key">Full Name</span><span class="data-val">${r.name || '—'}</span></div>
            <div class="data-row"><span class="data-key">Father's Name</span><span class="data-val">${r.fname || '—'}</span></div>
            <div class="data-row"><span class="data-key">Email</span><span class="data-val ${r.email ? 'accent':''}">${r.email || 'N/A'}</span></div>
            <div class="data-row"><span class="data-key">ID Number</span><span class="data-val mono">${maskId(r.id)}</span></div>
          </div>
          <div class="rec-data-group">
            <h5>📱 Phone & Telecom</h5>
            <div class="data-row"><span class="data-key">Mobile</span><span class="data-val mono accent">${r.mobile || '—'}</span></div>
            <div class="data-row"><span class="data-key">Alt Number</span><span class="data-val mono">${r.alt || '—'}</span></div>
            <div class="data-row"><span class="data-key">Circle</span><span class="data-val"><span class="tag cyan">${r.circle || '—'}</span></span></div>
          </div>
          <div class="rec-data-group">
            <h5>📍 Address</h5>
            <div class="data-row"><span class="data-key">City</span><span class="data-val">${a.city}</span></div>
            <div class="data-row"><span class="data-key">District</span><span class="data-val">${a.district}</span></div>
            <div class="data-row"><span class="data-key">State</span><span class="data-val"><span class="tag purple">${a.state}</span></span></div>
            <div class="data-row"><span class="data-key">PIN</span><span class="data-val mono">${a.pin}</span></div>
          </div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ═══════════ EXPORT ═══════════
function toggleExport() {
  document.getElementById('exportMenu').classList.toggle('open');
}

function exportCSV() {
  if (currentRecords.length === 0) { showToast('No data to export'); return; }
  const headers = ['Name','Father','Mobile','Alt','Email','ID','Circle','Relation','Area','City','District','State','PIN'];
  const rows = currentRecords.map(r => {
    const a = parseAddress(r.address);
    return [r.name,r.fname,r.mobile,r.alt,r.email||'',r.id,r.circle,a.relation,a.area,a.city,a.district,a.state,a.pin]
      .map(v => `"${(v||'').replace(/"/g,'""')}"`).join(',');
  });
  const csv = [headers.join(','), ...rows].join('\n');
  downloadFile(csv, 'infosec-export.csv', 'text/csv');
  document.getElementById('exportMenu').classList.remove('open');
  showToast('CSV exported successfully');
}

function exportJSON() {
  if (currentRecords.length === 0) { showToast('No data to export'); return; }
  const enriched = currentRecords.map(r => {
    const a = parseAddress(r.address);
    return { ...r, parsedAddress: a };
  });
  const json = JSON.stringify(enriched, null, 2);
  downloadFile(json, 'infosec-export.json', 'application/json');
  document.getElementById('exportMenu').classList.remove('open');
  showToast('JSON exported successfully');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ═══════════ HISTORY ═══════════
function addToHistory(number, records) {
  const existing = searchHistory.find(h => h.number === number);
  if (existing) {
    existing.records = records;
    existing.timestamp = Date.now();
  } else {
    searchHistory.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      number,
      timestamp: Date.now(),
      records
    });
  }
  renderHistoryPanel();
}

function renderHistoryPanel() {
  const list = document.getElementById('historyList');
  if (!list) return;
  const empty = document.getElementById('historyEmpty');
  const badge = document.getElementById('historyBadge');

  if (searchHistory.length === 0) {
    if (empty) empty.style.display = 'block';
    if (badge) badge.classList.remove('active');
    list.innerHTML = '';
    return;
  }

  if (empty) empty.style.display = 'none';
  if (badge) { badge.textContent = searchHistory.length; badge.classList.add('active'); }

  list.innerHTML = searchHistory.slice().reverse().map(h => {
    const d = h.records[0];
    const addr = parseAddress(d.address);
    const time = new Date(h.timestamp).toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit'});
    const sel = selectedForCompare.has(h.id);
    return `
    <div class="history-item ${sel?'selected':''}" onclick="toggleSelectHistory('${h.id}')">
      <div class="hi-top">
        <span class="hi-number">${h.number}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="hi-time">${time}</span>
          <div class="hi-check">${sel?'✓':''}</div>
        </div>
      </div>
      <div class="hi-name">${d.name||'Unknown'}</div>
      <div class="hi-meta">
        <span>📋 ${h.records.length} record${h.records.length>1?'s':''}</span>
        <span>📡 ${d.circle||'—'}</span>
        <span>📍 ${addr.state!=='—'?addr.state.split(' ')[0]:'—'}</span>
      </div>
    </div>`;
  }).join('');

  const cBtn = document.getElementById('compareBtn');
  if (cBtn) cBtn.disabled = selectedForCompare.size < 2;
}

function toggleSelectHistory(id) {
  selectedForCompare.has(id) ? selectedForCompare.delete(id) : selectedForCompare.add(id);
  renderHistoryPanel();
}

function toggleHistory() {
  document.getElementById('historyPanel').classList.toggle('open');
  document.getElementById('historyBackdrop').classList.toggle('active');
}

function clearHistory() {
  if (searchHistory.length === 0) return;
  searchHistory = [];
  selectedForCompare.clear();
  renderHistoryPanel();
}

// ═══════════ COMPARISON ═══════════
function compareSelected() {
  if (selectedForCompare.size < 2) return;
  const items = searchHistory.filter(h => selectedForCompare.has(h.id));

  document.getElementById('historyPanel').classList.remove('open');
  document.getElementById('historyBackdrop').classList.remove('active');
  document.getElementById('dashboard').classList.remove('active');

  const compView = document.getElementById('comparisonView');
  compView.classList.add('active');

  const cols = ['var(--accent-amber)','var(--accent-purple)','var(--accent-green)','var(--accent-orange)','var(--accent-cyan)'];
  document.getElementById('compareCards').innerHTML = items.map((h, idx) => {
    const d = h.records[0];
    const a = parseAddress(d.address);
    const col = cols[idx % cols.length];
    return `
    <div class="compare-card" style="animation-delay:${idx*0.15}s">
      <div class="cc-header">
        <div class="cc-badge" style="background:linear-gradient(135deg,${col},rgba(0,0,0,0.3));">${idx+1}</div>
        <div class="cc-header-info">
          <h4>${d.name||'Unknown'}</h4>
          <p>${h.number}</p>
        </div>
      </div>
      <div class="cc-body">
        <div class="data-row"><span class="data-key">Father</span><span class="data-val">${d.fname||'—'}</span></div>
        <div class="data-row"><span class="data-key">Email</span><span class="data-val ${d.email?'accent':''}">${d.email||'N/A'}</span></div>
        <div class="data-row"><span class="data-key">ID</span><span class="data-val mono">${maskId(d.id)}</span></div>
        <div class="data-row"><span class="data-key">Circle</span><span class="data-val"><span class="tag amber">${d.circle||'—'}</span></span></div>
        <div class="data-row"><span class="data-key">State</span><span class="data-val"><span class="tag purple">${a.state}</span></span></div>
        <div class="data-row"><span class="data-key">City</span><span class="data-val">${a.city}</span></div>
        <div class="data-row"><span class="data-key">Records</span><span class="data-val"><span class="tag green">${h.records.length}</span></span></div>
      </div>
    </div>`;
  }).join('');

  const compFields = [
    { label: 'Full Name', extract: d => d.name||'—' },
    { label: "Father's Name", extract: d => d.fname||'—' },
    { label: 'Mobile', extract: d => d.mobile||'—' },
    { label: 'Alt Number', extract: d => d.alt||'—' },
    { label: 'Email', extract: d => d.email||'N/A' },
    { label: 'ID Number', extract: d => maskId(d.id) },
    { label: 'Circle', extract: d => d.circle||'—' },
    { label: 'State', extract: d => { const a = parseAddress(d.address); return a.state; } },
    { label: 'City', extract: d => { const a = parseAddress(d.address); return a.city; } },
    { label: 'Records', extract: (d,h) => h.records.length },
  ];

  const table = document.getElementById('compareSummaryTable');
  table.innerHTML = `
  <thead><tr><th>Field</th>${items.map((h,i) => `<th style="color:${cols[i%cols.length]}">${h.number}</th>`).join('')}<th>Match</th></tr></thead>
  <tbody>${compFields.map(f => {
    const vals = items.map(h => f.extract(h.records[0], h));
    const allSame = vals.every(v => String(v) === String(vals[0]));
    return `<tr><td class="field-label">${f.label}</td>${vals.map(v => `<td>${v}</td>`).join('')}<td><span class="${allSame?'match':'mismatch'}">${allSame?'✓ Match':'✗ Differs'}</span></td></tr>`;
  }).join('')}</tbody>`;

  compView.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeComparison() {
  document.getElementById('comparisonView').classList.remove('active');
  document.getElementById('dashboard').classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ═══════════ CLOSE EXPORT ON CLICK OUTSIDE ═══════════
document.addEventListener('click', e => {
  const wrap = document.querySelector('.export-wrap');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('exportMenu').classList.remove('open');
  }
});

// ═══════════ ENTER KEY ═══════════
document.addEventListener('DOMContentLoaded', () => {
  loadTheme();
  const input = document.getElementById('phoneInput');
  if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
});
