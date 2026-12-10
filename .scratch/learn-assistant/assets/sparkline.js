// Small multiples: one row per metric, a sparkline over days, the last value,
// and an optional highlighted day. For reading production-style signals.
// Usage:
//   <div class="spark" id="week"></div>
//   <script src="../assets/sparkline.js"></script>
//   <script>sparklines('week', {
//     days: ['T2', 'T3', …],
//     rows: [{ label: 'p95 latency', unit: ' s', values: [33, 34, …] }],
//     mark: [3, 5],            // indexes of days to highlight (optional)
//   });</script>
function sparklines(id, { days, rows, mark = [] }) {
  const root = document.getElementById(id);
  const W = 220;
  const H = 34;
  const pad = 4;
  const fmt = (v, r) => `${r.prefix ?? ''}${Number.isInteger(v) ? v : v.toFixed(r.decimals ?? 1)}${r.unit ?? ''}`;
  const head = `<tr><th>Tín hiệu</th><th class="days">${days.map((d, i) => `<span class="${mark.includes(i) ? 'm' : ''}">${d}</span>`).join('')}</th><th>Hôm nay</th></tr>`;
  const body = rows
    .map((r) => {
      const min = Math.min(...r.values);
      const max = Math.max(...r.values);
      const span = max - min || 1;
      const x = (i) => pad + (i * (W - 2 * pad)) / (r.values.length - 1);
      const y = (v) => H - pad - ((v - min) * (H - 2 * pad)) / span;
      const pts = r.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const marks = mark
        .map((i) => `<rect x="${(x(i) - 6).toFixed(1)}" y="0" width="12" height="${H}" fill="#f8e9e7"/>`)
        .join('');
      const dots = r.values
        .map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.2" fill="#1d1d1b"><title>${days[i]}: ${fmt(v, r)}</title></circle>`)
        .join('');
      return `<tr><td>${r.label}</td><td><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${marks}<polyline points="${pts}" fill="none" stroke="#6b6b66" stroke-width="1.3"/>${dots}</svg></td><td class="last">${fmt(r.values.at(-1), r)}<br><span>min ${fmt(min, r)} · max ${fmt(max, r)}</span></td></tr>`;
    })
    .join('');
  root.innerHTML = `<table>${head}${body}</table>`;
}
