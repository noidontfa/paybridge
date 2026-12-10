// Put-in-order exercise with instant feedback. Usage:
//   <div class="seq" id="s1"></div>
//   <script src="../assets/sequence.js"></script>
//   <script>sequence('s1', { title: 'Scenario (HTML)', steps: [{ text: 'Step 1', why: 'Why it sits here' }, ...] });</script>
// Steps are given in the right order; they are shown shuffled (fixed seed).
// Click the step that comes next. A wrong click says where that step belongs.
function sequence(id, { title, steps }) {
  const root = document.getElementById(id);
  let seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const order = steps.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

  root.innerHTML = `<p class="seq-title">${title}</p>`;
  const done = document.createElement('ol');
  done.className = 'seq-done';
  const pool = document.createElement('div');
  pool.className = 'seq-pool';
  const msg = document.createElement('p');
  msg.className = 'seq-msg';
  root.append(done, pool, msg);

  let next = 0;
  let mistakes = 0;
  order.forEach((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = steps[i].text;
    b.addEventListener('click', () => {
      if (i === next) {
        b.remove();
        const li = document.createElement('li');
        li.innerHTML = `${steps[i].text}<span class="seq-why">${steps[i].why}</span>`;
        done.appendChild(li);
        next++;
        msg.className = 'seq-msg';
        msg.textContent = next === steps.length ? `Xong, ${mistakes} lần chọn sai.` : '';
      } else {
        mistakes++;
        b.classList.add('seq-bad');
        setTimeout(() => b.classList.remove('seq-bad'), 600);
        msg.className = 'seq-msg bad';
        msg.innerHTML = `Chưa phải bước tiếp theo. Bước này là bước số ${i + 1}: ${steps[i].why}`;
      }
    });
    pool.appendChild(b);
  });
}
