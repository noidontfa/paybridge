/**
 * Remove personal data from text before it is stored. Patterns only: names in
 * free text still get through, so stored traces need a short retention and a
 * human review before they become eval cases (06-feedback).
 */
const RULES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>'],
  [/(?<![\w])(\+84|0)(?:[\s.-]?\d){9,10}(?![\w])/g, '<phone>'],
  [/(?<![\w])\d{12,19}(?![\w])/g, '<number>'],
];

export function redact(text: string): string {
  return RULES.reduce((t, [re, to]) => t.replace(re, to), text);
}
