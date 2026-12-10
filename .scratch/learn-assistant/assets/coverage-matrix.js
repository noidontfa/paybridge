// Coverage matrix over a list of records: pick a dimension for rows and one for
// columns; each cell counts the records in that combination. Empty cells are
// the gaps. Values listed in `dims[k].values` appear even when no record has
// them, which is the point: a requirement nobody wrote a case for still shows.
// Usage:
//   <div class="cov" id="m"></div>
//   <script src="../assets/coverage-matrix.js"></script>
//   <script>coverageMatrix('m', records, {
//     family: { label: 'Family', of: (r) => r.family, values: ['lookup', 'list'] },
//     role:   { label: 'Role',   of: (r) => r.role,   values: ['OPERATOR', 'ORGANIZATION_ADMIN'] },
//   }, { rows: 'family', cols: 'role', target: 2 });</script>
function coverageMatrix(id, records, dims, { rows, cols, target = 1 } = {}) {
  const root = document.getElementById(id);
  const keys = Object.keys(dims);
  const options = (sel) => keys.map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${dims[k].label}</option>`).join('');
  root.innerHTML = `
    <div class="cov-bar">
      <label>Hàng <select data-a="rows">${options(rows ?? keys[0])}</select></label>
      <label>Cột <select data-a="cols">${options(cols ?? keys[1])}</select></label>
      <label>Mục tiêu mỗi ô ≥ <input type="number" min="1" max="20" value="${target}" data-a="target"></label>
      <span class="cov-sum"></span>
    </div>
    <div class="cov-grid"></div>
    <div class="cov-list"></div>`;
  const [rowSel, colSel] = root.querySelectorAll('select');
  const targetIn = root.querySelector('input');
  const grid = root.querySelector('.cov-grid');
  const list = root.querySelector('.cov-list');
  const sum = root.querySelector('.cov-sum');

  const valuesOf = (k) => {
    const seen = new Set(dims[k].values ?? []);
    for (const r of records) seen.add(String(dims[k].of(r)));
    return [...seen];
  };

  function render() {
    const rk = rowSel.value;
    const ck = colSel.value;
    const t = Number(targetIn.value) || 1;
    const rv = valuesOf(rk);
    const cv = rk === ck ? ['(tất cả)'] : valuesOf(ck);
    const inCell = (a, b) => records.filter((r) => String(dims[rk].of(r)) === a && (rk === ck || String(dims[ck].of(r)) === b));
    let gaps = 0;
    const head = `<tr><th>${dims[rk].label} \\ ${rk === ck ? '' : dims[ck].label}</th>${cv.map((c) => `<th>${c}</th>`).join('')}</tr>`;
    const body = rv
      .map((a) => `<tr><th>${a}</th>${cv
        .map((b) => {
          const n = inCell(a, b).length;
          if (n < t) gaps++;
          const cls = n === 0 ? 'zero' : n < t ? 'low' : 'ok';
          return `<td class="${cls}" data-r="${a}" data-c="${b}" tabindex="0">${n}</td>`;
        })
        .join('')}</tr>`)
      .join('');
    grid.innerHTML = `<table>${head}${body}</table>`;
    sum.textContent = `${gaps} / ${rv.length * cv.length} ô dưới mục tiêu`;
    list.innerHTML = '<p class="cov-hint">Bấm vào một ô để xem các case trong đó.</p>';
    grid.querySelectorAll('td').forEach((td) => {
      const show = () => {
        const rs = inCell(td.dataset.r, td.dataset.c);
        list.innerHTML = rs.length
          ? `<ul>${rs.map((r) => `<li><code>${r.id}</code> ${r.question ?? ''}</li>`).join('')}</ul>`
          : '<p class="cov-hint">Không có case nào. Nếu đây là một yêu cầu thật, đó là một lỗ hổng.</p>';
      };
      td.addEventListener('click', show);
      td.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(); });
    });
  }
  root.querySelectorAll('select, input').forEach((el) => el.addEventListener('input', render));
  render();
}
