'use strict';

const CAT_COLORS  = ['#378ADD','#1D9E75','#BA7517','#D85A30','#7F77DD','#D4537E','#639922'];
let charts = {};
let currentSource = 'builtin';
let lastPayload = null;

/* ─── Formatters ─── */
function fmtMoney(n) {
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return '$' + (n / 1_000).toFixed(0) + 'K';
  return '$' + Math.round(n).toLocaleString();
}
function fmtFull(n) { return '$' + Math.round(n).toLocaleString(); }

/* ─── Loading state ─── */
function setLoading(on) {
  document.getElementById('loading').classList.toggle('active', on);
}

/* ─── Filter helpers ─── */
function populateSelect(id, values, allLabel) {
  const sel = document.getElementById(id);
  const cur = sel.value;
  sel.innerHTML = `<option value="all">${allLabel}</option>` +
    values.map(v => `<option value="${v}">${v}</option>`).join('');
  if (values.includes(cur)) sel.value = cur;
}

function getFilters() {
  return {
    region:   document.getElementById('fRegion').value,
    category: document.getElementById('fCat').value,
    year:     document.getElementById('fYear').value,
  };
}

function resetFilters() {
  ['fRegion','fCat','fYear'].forEach(id => document.getElementById(id).value = 'all');
  fetchData();
}

/* ─── Chart helpers ─── */
function destroyAll() {
  Object.values(charts).forEach(c => c && c.destroy());
  charts = {};
}

function buildLegend(containerId, labels, colors) {
  document.getElementById(containerId).innerHTML = labels.map((l, i) =>
    `<span class="leg-item"><span class="leg-sq" style="background:${colors[i % colors.length]}"></span>${l}</span>`
  ).join('');
}

/* ─── Render KPIs ─── */
function renderKPIs(data) {
  const { kpis, category } = data;
  document.getElementById('kRevenue').textContent = fmtMoney(kpis.revenue);
  document.getElementById('kOrders').textContent  = Math.round(kpis.orders).toLocaleString();
  document.getElementById('kAOV').textContent     = fmtFull(kpis.aov);
  document.getElementById('kRevTrend').textContent  = 'Total across filtered period';
  document.getElementById('kOrdTrend').textContent  = 'Total orders placed';
  document.getElementById('kAOVTrend').textContent  = 'Revenue ÷ orders';
  if (category.labels.length) {
    document.getElementById('kTopCat').textContent  = category.labels[0];
    document.getElementById('kCatRev').textContent  = fmtMoney(category.values[0]) + ' revenue';
  }
}

/* ─── Monthly Revenue Bar ─── */
function renderRevenue(data) {
  const ctx = document.getElementById('cRevenue');
  if (charts.rev) charts.rev.destroy();
  buildLegend('legRevenue', ['Monthly revenue'], ['#378ADD']);
  charts.rev = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.monthly.labels,
      datasets: [{
        data: data.monthly.revenue,
        backgroundColor: '#378ADD',
        borderRadius: 4,
        barPercentage: 0.65,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => fmtMoney(c.raw) } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#9b9b97', autoSkip: false, maxRotation: 0 } },
        y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 }, color: '#9b9b97', callback: v => fmtMoney(v) } }
      }
    }
  });
}

/* ─── Donut ─── */
function renderDonut(data) {
  const ctx = document.getElementById('cDonut');
  if (charts.donut) charts.donut.destroy();
  const colors = data.category.labels.map((_, i) => CAT_COLORS[i % CAT_COLORS.length]);
  const total  = data.category.values.reduce((a, b) => a + b, 0) || 1;
  buildLegend('legCat',
    data.category.labels.map((l, i) => `${l} ${Math.round(data.category.values[i] / total * 100)}%`),
    colors
  );
  charts.donut = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.category.labels,
      datasets: [{ data: data.category.values, backgroundColor: colors, borderWidth: 2, borderColor: '#fff' }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '62%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => c.label + ': ' + fmtMoney(c.raw) } }
      }
    }
  });
}

/* ─── Line: Orders + AOV ─── */
function renderLine(data) {
  const ctx = document.getElementById('cLine');
  if (charts.line) charts.line.destroy();
  buildLegend('legLine', ['Orders', 'AOV'], ['#378ADD', '#1D9E75']);
  charts.line = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.monthly.labels,
      datasets: [
        {
          label: 'Orders', data: data.monthly.orders, yAxisID: 'y',
          borderColor: '#378ADD', backgroundColor: 'rgba(55,138,221,0.08)',
          fill: true, tension: 0.35, pointRadius: 2,
        },
        {
          label: 'AOV', data: data.monthly.aov.map(v => Math.round(v)), yAxisID: 'y1',
          borderColor: '#1D9E75', backgroundColor: 'transparent',
          tension: 0.35, pointRadius: 2, borderDash: [4, 3],
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: c => c.dataset.label === 'AOV'
              ? 'AOV: ' + fmtFull(c.raw)
              : 'Orders: ' + Math.round(c.raw).toLocaleString()
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#9b9b97', autoSkip: false, maxRotation: 0 } },
        y:  { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 }, color: '#378ADD' } },
        y1: { position: 'right', grid: { display: false }, ticks: { font: { size: 10 }, color: '#1D9E75', callback: v => fmtFull(v) } }
      }
    }
  });
}

/* ─── Region Bar ─── */
function renderRegion(data) {
  const ctx = document.getElementById('cRegion');
  if (charts.region) charts.region.destroy();
  const colors = data.region.labels.map((_, i) => CAT_COLORS[i % CAT_COLORS.length]);
  charts.region = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.region.labels,
      datasets: [{
        data: data.region.values,
        backgroundColor: colors,
        borderRadius: 5,
        barPercentage: 0.5,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => fmtMoney(c.raw) } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#9b9b97' } },
        y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 }, color: '#9b9b97', callback: v => fmtMoney(v) } }
      }
    }
  });
}

/* ─── Table ─── */
function renderTable(data) {
  const products = data.products;
  const maxRev   = products.length ? products[0].revenue : 1;
  document.getElementById('tBody').innerHTML = products.map(p => {
    const pct = Math.round(p.revenue / maxRev * 100);
    return `<tr>
      <td style="font-weight:500">${p.product}</td>
      <td>${fmtMoney(p.revenue)}</td>
      <td>${Math.round(p.orders).toLocaleString()}</td>
      <td>${fmtFull(p.aov)}</td>
      <td>
        <div class="bar-wrap">
          <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-pct">${pct}%</span>
        </div>
      </td>
    </tr>`;
  }).join('');
}

/* ─── Render all ─── */
function renderAll(data) {
  lastPayload = data;
  renderKPIs(data);
  renderRevenue(data);
  renderDonut(data);
  renderLine(data);
  renderRegion(data);
  renderTable(data);
}

/* ─── Fetch (built-in) ─── */
async function fetchData() {
  setLoading(true);
  const { region, category, year } = getFilters();
  try {
    const url = new URL('/api/builtin', location.href);
    url.searchParams.set('region',   region);
    url.searchParams.set('category', category);
    url.searchParams.set('year',     year);
    const res  = await fetch(url);
    const data = await res.json();
    populateFilters(data.filters);
    renderAll(data);
  } catch(e) {
    alert('Error loading data: ' + e.message);
  } finally {
    setLoading(false);
  }
}

/* ─── Populate dropdowns ─── */
function populateFilters(filters) {
  populateSelect('fRegion', filters.regions,    'All regions');
  populateSelect('fCat',    filters.categories, 'All categories');
  populateSelect('fYear',   filters.years,      'All years');
}

/* ─── Apply filters ─── */
async function applyFilters() {
  setLoading(true);
  const { region, category, year } = getFilters();
  try {
    const res  = await fetch('/api/filter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ region, category, year, source: currentSource })
    });
    const data = await res.json();
    renderAll(data);
  } catch(e) {
    alert('Filter error: ' + e.message);
  } finally {
    setLoading(false);
  }
}

/* ─── CSV Upload ─── */
document.getElementById('csvFile').addEventListener('change', async function() {
  const file = this.files[0];
  if (!file) return;
  document.getElementById('fileName').textContent = file.name;
  setLoading(true);
  const formData = new FormData();
  formData.append('file', file);
  formData.append('region',   getFilters().region);
  formData.append('category', getFilters().category);
  formData.append('year',     getFilters().year);
  try {
    const res  = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.error) { alert('Error: ' + data.error); return; }
    currentSource = 'upload';
    document.getElementById('dataSourceLabel').textContent = file.name;
    populateFilters(data.filters);
    renderAll(data);
  } catch(e) {
    alert('Upload error: ' + e.message);
  } finally {
    setLoading(false);
  }
});

/* ─── Export CSV ─── */
function exportCSV() {
  if (!lastPayload) return;
  const rows  = [['Product','Revenue','Orders','AOV']];
  lastPayload.products.forEach(p => {
    rows.push([p.product, Math.round(p.revenue), Math.round(p.orders), Math.round(p.aov)]);
  });
  const csv  = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a    = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob), download: 'top_products.csv'
  });
  a.click();
}

/* ─── Init ─── */
fetchData();
