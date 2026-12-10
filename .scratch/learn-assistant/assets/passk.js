// pass@k / pass^k calculator for one Eval Case with per-trial pass rate p,
// assuming independent trials. Usage:
//   <div class="passk" id="calc" data-p="0.75" data-k="3"></div>
//   <script src="../assets/passk.js"></script>
//   <script>passk('calc');</script>
function passk(id) {
  const root = document.getElementById(id);
  const p0 = Number(root.dataset.p || 0.75);
  const k0 = Number(root.dataset.k || 3);
  root.innerHTML = `
    <label>Tỉ lệ đạt mỗi lần chạy p = <output class="pv"></output>
      <input type="range" min="0" max="1" step="0.01" value="${p0}" class="p"></label>
    <label>Số lần chạy k = <output class="kv"></output>
      <input type="range" min="1" max="20" step="1" value="${k0}" class="k"></label>
    <table>
      <tr><th>Chỉ số</th><th>Công thức</th><th>Giá trị</th><th>Trả lời câu hỏi</th></tr>
      <tr><td>pass@k</td><td>1 − (1 − p)<sup>k</sup></td><td class="at"></td><td>Có <em>ít nhất một</em> lần đúng không?</td></tr>
      <tr><td>pass^k</td><td>p<sup>k</sup></td><td class="all"></td><td><em>Mọi</em> lần đều đúng không?</td></tr>
    </table>
    <div class="bars"><div class="bar at-bar"></div><div class="bar all-bar"></div></div>`;
  const p = root.querySelector('.p');
  const k = root.querySelector('.k');
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  function update() {
    const pv = Number(p.value);
    const kv = Number(k.value);
    const at = 1 - (1 - pv) ** kv;
    const all = pv ** kv;
    root.querySelector('.pv').textContent = pct(pv);
    root.querySelector('.kv').textContent = kv;
    root.querySelector('.at').textContent = pct(at);
    root.querySelector('.all').textContent = pct(all);
    root.querySelector('.at-bar').style.width = pct(at);
    root.querySelector('.all-bar').style.width = pct(all);
  }
  p.addEventListener('input', update);
  k.addEventListener('input', update);
  update();
}
