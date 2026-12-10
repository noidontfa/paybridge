// 2-D toy of embedding search: fixed document vectors, a query vector the
// learner sets by clicking, cosine similarity to each, top k highlighted.
// Real embeddings have hundreds or thousands of dimensions; the geometry of
// "same direction = similar meaning" is the same.
// Usage:
//   <div class="vtoy" id="toy"></div>
//   <script src="../assets/vector-toy.js"></script>
//   <script>vectorToy('toy', {
//     k: 2,
//     docs: [{ label: 'Verify a Webhook', x: 0.9, y: 0.3 }],
//     presets: [{ label: 'xác thực chữ ký', x: 0.8, y: 0.35 }],
//   });</script>
function vectorToy(id, { docs, presets = [], k = 2 }) {
  const root = document.getElementById(id);
  const W = 320;
  const C = W / 2;
  const R = W / 2 - 30;
  const NS = 'http://www.w3.org/2000/svg';
  root.innerHTML = `
    <div class="vtoy-row">
      <svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="Vector minh hoạ"></svg>
      <div class="vtoy-side">
        <div class="vtoy-presets"></div>
        <table class="vtoy-table"><thead><tr><th>Section</th><th>cosine</th></tr></thead><tbody></tbody></table>
        <p class="vtoy-note">Bấm vào hình để đặt hướng của query. Chỉ <em>hướng</em> quyết định cosine; độ dài thì không.</p>
      </div>
    </div>`;
  const svg = root.querySelector('svg');
  const tbody = root.querySelector('tbody');
  const el = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v);
    svg.appendChild(e);
    return e;
  };
  el('circle', { cx: C, cy: C, r: R, fill: 'none', stroke: '#e4e2d8' });
  el('line', { x1: C - R, y1: C, x2: C + R, y2: C, stroke: '#e4e2d8' });
  el('line', { x1: C, y1: C - R, x2: C, y2: C + R, stroke: '#e4e2d8' });
  const norm = (v) => Math.hypot(v.x, v.y) || 1;
  const cos = (a, b) => (a.x * b.x + a.y * b.y) / (norm(a) * norm(b));
  const px = (v) => ({ x: C + v.x * R, y: C - v.y * R });

  const docEls = docs.map((d) => {
    const p = px(d);
    const line = el('line', { x1: C, y1: C, x2: p.x, y2: p.y, stroke: '#9a9a92', 'stroke-width': 2 });
    const text = el('text', { x: p.x + (d.x >= 0 ? 4 : -4), y: p.y - 4, 'font-size': 10, fill: '#6b6b66', 'text-anchor': d.x >= 0 ? 'start' : 'end' });
    text.textContent = d.label;
    return { d, line, text };
  });
  const q = el('line', { x1: C, y1: C, x2: C, y2: C, stroke: '#a8322d', 'stroke-width': 3 });
  const qDot = el('circle', { cx: C, cy: C, r: 4, fill: '#a8322d' });

  function setQuery(v) {
    const p = px(v);
    q.setAttribute('x2', p.x);
    q.setAttribute('y2', p.y);
    qDot.setAttribute('cx', p.x);
    qDot.setAttribute('cy', p.y);
    const ranked = docEls.map((e) => ({ e, s: cos(v, e.d) })).sort((a, b) => b.s - a.s);
    ranked.forEach((r, i) => {
      const top = i < k;
      r.e.line.setAttribute('stroke', top ? '#2f6b3a' : '#c9c3ad');
      r.e.text.setAttribute('fill', top ? '#2f6b3a' : '#9a9a92');
    });
    tbody.innerHTML = ranked
      .map((r, i) => `<tr class="${i < k ? 'top' : ''}"><td>${r.e.d.label}</td><td>${r.s.toFixed(2)}</td></tr>`)
      .join('');
  }

  svg.addEventListener('click', (ev) => {
    const box = svg.getBoundingClientRect();
    const x = ((ev.clientX - box.left) * (W / box.width) - C) / R;
    const y = -((ev.clientY - box.top) * (W / box.height) - C) / R;
    setQuery({ x, y });
  });
  const bar = root.querySelector('.vtoy-presets');
  presets.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.label;
    b.addEventListener('click', () => setQuery(p));
    bar.appendChild(b);
  });
  setQuery(presets[0] ?? { x: 0.7, y: 0.7 });
}
