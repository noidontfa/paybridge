// Retrieval-practice quiz. Usage:
//   <div class="quiz" id="q1"></div>
//   <script src="../assets/quiz.js"></script>
//   <script>quiz('q1', [{ q: 'Question (HTML ok)', options: ['a', 'b', 'c', 'd'], answer: 2, why: 'Explanation' }]);</script>
// One try per question: the first click is the answer, then the explanation shows.
function quiz(id, questions) {
  const root = document.getElementById(id);
  let answered = 0;
  let right = 0;
  const score = document.createElement('div');
  score.className = 'score';

  questions.forEach((item, qi) => {
    const box = document.createElement('div');
    box.className = 'q';
    const prompt = document.createElement('p');
    prompt.innerHTML = `<strong>${qi + 1}.</strong> ${item.q}`;
    box.appendChild(prompt);

    const why = document.createElement('div');
    why.className = 'why';
    why.innerHTML = item.why;

    const buttons = item.options.map((text, oi) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.type = 'button';
      b.innerHTML = `${String.fromCharCode(65 + oi)}. ${text}`;
      b.addEventListener('click', () => {
        buttons.forEach((x) => (x.disabled = true));
        buttons[item.answer].classList.add('right');
        if (oi === item.answer) right++;
        else b.classList.add('wrong');
        why.classList.add('shown');
        answered++;
        if (answered === questions.length) {
          score.textContent = `Kết quả: ${right}/${questions.length}. ${
            right === questions.length ? 'Tốt lắm.' : 'Đọc lại phần giải thích của câu sai, rồi làm lại vào ngày mai.'
          }`;
        }
      });
      box.appendChild(b);
      return b;
    });
    box.appendChild(why);
    root.appendChild(box);
  });
  root.appendChild(score);
}
