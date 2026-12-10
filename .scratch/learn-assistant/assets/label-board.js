// Error-analysis practice: label failing cases with a failure mode, get
// feedback at once, then see the modes ranked by lost runs. Usage:
//   <div class="lboard" id="board"></div>
//   <script src="../assets/label-board.js"></script>
//   <script>labelBoard('board', {
//     modes: { key: 'Label shown', ... },
//     items: [{ id, lost?, tag?, question, check?, answer?, mode: 'key', why: 'HTML' }],
//     // without `lost` on every item, the table counts items instead of lost runs
//     total: 123, passed: 86,   // optional: shows the "ceiling" per mode
//   });</script>
function labelBoard(id, { modes, items, total, passed }) {
  const root = document.getElementById(id);
  const keys = Object.keys(modes);
  const chosen = new Map();
  const pct = (x) => `${(x * 100).toFixed(1)}%`;

  items.forEach((it) => {
    const card = document.createElement('div');
    card.className = 'lb-card';
    const side = it.lost != null ? `mất ${it.lost} lượt` : (it.tag ?? '');
    card.innerHTML = `<div class="lb-head"><code>${it.id}</code> <span class="lb-lost">${side}</span></div>
      <p class="lb-q">“${it.question}”</p>
      ${it.check ? `<p class="lb-check"><b>Check trượt:</b> ${it.check}</p>` : ''}
      ${it.answer ? `<p class="lb-ans"><b>Model trả lời:</b> ${it.answer}</p>` : ''}`;
    const row = document.createElement('div');
    row.className = 'lb-opts';
    const why = document.createElement('div');
    why.className = 'lb-why';
    keys.forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = modes[k];
      b.addEventListener('click', () => {
        if (chosen.has(it.id)) return;
        chosen.set(it.id, k);
        row.querySelectorAll('button').forEach((x) => (x.disabled = true));
        b.classList.add(k === it.mode ? 'right' : 'wrong');
        if (k !== it.mode) row.querySelectorAll('button')[keys.indexOf(it.mode)].classList.add('right');
        why.innerHTML = it.why;
        why.classList.add('shown');
        render();
      });
      row.appendChild(b);
    });
    card.append(row, why);
    root.appendChild(card);
  });

  const out = document.createElement('div');
  out.className = 'lb-out';
  root.appendChild(out);

  function render() {
    if (chosen.size < items.length) {
      out.innerHTML = `<p class="progress">Đã gán ${chosen.size}/${items.length} case. Bảng xếp hạng hiện ra khi gán xong.</p>`;
      return;
    }
    const right = items.filter((it) => chosen.get(it.id) === it.mode).length;
    const lost = new Map(keys.map((k) => [k, 0]));
    const weighted = items.every((it) => it.lost != null);
    items.forEach((it) => lost.set(it.mode, lost.get(it.mode) + (weighted ? it.lost : 1)));
    const rows = [...lost.entries()].filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    const all = [...lost.values()].reduce((a, b) => a + b, 0);
    out.innerHTML = `<p class="score">Gán đúng ${right}/${items.length}.</p>
      <table><tr><th>${weighted ? 'Failure mode (theo đáp án)' : 'Nhóm (theo đáp án)'}</th><th>${weighted ? 'Lượt mất' : 'Số case'}</th><th>Tỉ lệ</th>${total ? '<th>Trần</th>' : ''}</tr>
      ${rows.map(([k, n]) => `<tr><td>${modes[k]}</td><td>${n}</td><td>${pct(n / all)}</td>${total ? `<td>${pct((passed + n) / total)}</td>` : ''}</tr>`).join('')}</table>`;
  }
  render();
}
