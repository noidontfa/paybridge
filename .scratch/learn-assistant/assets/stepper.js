// Step-through walkthrough of a sequence (a turn, a request, an algorithm). Usage:
//   <div class="stepper" id="s1"></div>
//   <script src="../assets/stepper.js"></script>
//   <script>stepper('s1', [{ who: 'Model', title: 'Calls list_payments', body: '<p>HTML</p>' }]);</script>
// Left/right arrow keys also move when the stepper has focus.
function stepper(id, steps) {
  const root = document.getElementById(id);
  root.tabIndex = 0;
  root.innerHTML = `
    <div class="bar">
      <button type="button" data-d="-1">← Trước</button>
      <button type="button" data-d="1">Tiếp →</button>
      <span class="pos"></span>
    </div>
    <div class="frame"></div>`;
  const frame = root.querySelector('.frame');
  const pos = root.querySelector('.pos');
  const [prev, next] = root.querySelectorAll('button');
  let i = 0;

  function show() {
    const s = steps[i];
    frame.innerHTML = `<div class="who">${s.who}</div><h4>${s.title}</h4>${s.body}`;
    pos.textContent = `${i + 1} / ${steps.length}`;
    prev.disabled = i === 0;
    next.disabled = i === steps.length - 1;
  }
  function move(d) {
    i = Math.max(0, Math.min(steps.length - 1, i + d));
    show();
  }
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') move(1);
    if (e.key === 'ArrowLeft') move(-1);
  });
  show();
}
