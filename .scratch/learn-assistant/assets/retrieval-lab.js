// Retrieval playground: BM25 over a list of sections, with challenges that
// check whether an expected section lands in the top k (recall@k).
// Usage:
//   <div class="rlab" id="lab"></div>
//   <script src="../assets/data/paybridge-docs-sections.js"></script>
//   <script src="../assets/retrieval-lab.js"></script>
//   <script>retrievalLab('lab', window.PAYBRIDGE_DOCS, {
//     k: 3,
//     challenges: [{ label: 'docs-01', query: 'How do I…?', expect: 'api-integration#verify-a-webhook' }],
//   });</script>
// Same algorithm as the lesson's TypeScript: tokens are lower-case runs of
// a-z0-9 joined by - or _; the title counts twice; k1 = 1.2, b = 0.75.

const rlabTokens = (s) => s.toLowerCase().match(/[a-z0-9]+(?:[-_][a-z0-9]+)*/g) ?? [];

function rlabIndex(sections) {
  const docs = sections.map((s) => rlabTokens(`${s.title} ${s.title} ${s.text}`));
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const df = new Map();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  return { sections, docs, avg, df };
}

function rlabSearch(index, query, limit) {
  const { sections, docs, avg, df } = index;
  const q = [...new Set(rlabTokens(query))];
  return sections
    .map((s, i) => {
      const d = docs[i];
      let score = 0;
      const hits = [];
      for (const t of q) {
        const tf = d.filter((x) => x === t).length;
        if (!tf) continue;
        hits.push(t);
        const idf = Math.log(1 + (docs.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
        score += (idf * (tf * 2.2)) / (tf + 1.2 * (0.25 + (0.75 * d.length) / avg));
      }
      return { s, score, hits };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function retrievalLab(id, sections, { k = 3, challenges = [] } = {}) {
  const root = document.getElementById(id);
  const index = rlabIndex(sections);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  root.innerHTML = `
    <div class="rlab-ch"></div>
    <label class="rlab-q">Query gửi vào <code>search_docs</code>
      <input type="text" class="q" spellcheck="false"></label>
    <div class="rlab-status"></div>
    <ol class="rlab-res"></ol>
    <p class="rlab-meta">${sections.length} section · BM25 · top ${k}</p>`;
  const input = root.querySelector('.q');
  const res = root.querySelector('.rlab-res');
  const status = root.querySelector('.rlab-status');
  const bar = root.querySelector('.rlab-ch');
  let active = null;

  challenges.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.label;
    b.addEventListener('click', () => {
      active = c;
      bar.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      input.value = c.query;
      run();
      input.focus();
    });
    bar.appendChild(b);
    if (i === 0) active = c;
  });

  function run() {
    const out = rlabSearch(index, input.value, k);
    res.innerHTML = out.length
      ? out
          .map((r) => {
            const hit = active && r.s.id === active.expect;
            const snippet = esc(r.s.text.slice(0, 220)).replace(/\n+/g, ' ');
            return `<li class="${hit ? 'hit' : ''}"><strong>${esc(r.s.id)}</strong> <span class="sc">${r.score.toFixed(2)}</span>
              <div class="words">khớp: ${r.hits.map(esc).join(', ')}</div><div class="snip">${snippet}…</div></li>`;
          })
          .join('')
      : '<li class="none">Không section nào khớp từ nào của query.</li>';
    if (active) {
      const found = out.findIndex((r) => r.s.id === active.expect);
      status.className = `rlab-status ${found >= 0 ? 'ok' : 'miss'}`;
      status.innerHTML = found >= 0
        ? `✓ <code>${esc(active.expect)}</code> nằm ở vị trí ${found + 1} trong top ${k}.`
        : `✗ <code>${esc(active.expect)}</code> không có trong top ${k}. Model sẽ không thấy đoạn này.`;
    }
  }
  input.addEventListener('input', run);
  if (active) input.value = active.query;
  bar.querySelector('button')?.classList.add('on');
  run();
}
