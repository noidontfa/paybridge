// Real-world step list with progress kept in localStorage. Usage:
//   <ol class="checklist" id="steps" data-key="lesson-0002">
//     <li><strong>Step title</strong> <p>Body (HTML)</p></li>
//   </ol>
//   <script src="../assets/checklist.js"></script>
//   <script>checklist('steps');</script>
// Each <li> gets a checkbox; a progress line is added after the list.
function checklist(id) {
  const list = document.getElementById(id);
  const key = `checklist:${list.dataset.key || id}`;
  const saved = JSON.parse(localStorage.getItem(key) || '[]');
  const items = [...list.querySelectorAll(':scope > li')];
  const progress = document.createElement('p');
  progress.className = 'progress';
  list.after(progress);

  function update() {
    const done = items.filter((li) => li.classList.contains('done')).length;
    progress.textContent = done === items.length
      ? `Xong cả ${items.length} bước.`
      : `Đã xong ${done}/${items.length} bước.`;
    localStorage.setItem(key, JSON.stringify(items.map((li) => li.classList.contains('done'))));
  }

  items.forEach((li, i) => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('aria-label', `Bước ${i + 1} đã xong`);
    box.checked = Boolean(saved[i]);
    li.classList.toggle('done', box.checked);
    box.addEventListener('change', () => {
      li.classList.toggle('done', box.checked);
      update();
    });
    li.prepend(box);
  });
  update();
}
