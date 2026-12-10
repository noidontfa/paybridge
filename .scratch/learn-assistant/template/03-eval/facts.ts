import type { Fact } from '../02-dataset/schema.ts';

/**
 * Checking typed facts in a free-text answer, without an LLM judge.
 * Ported from evals/console-assistant/src/grader.ts; the domain words come in
 * through `FactContext` so the same code serves any system.
 */
export interface FactContext {
  language: string;
  timezone: string;
  /** Status code → words that express it, per language: { PAID: { en: ['paid'], vi: ['đã thanh toán'] } }. */
  statusWords: Record<string, Record<string, string[]>>;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lower = (s: string) => s.toLocaleLowerCase('vi');

/** Statuses the text expresses; the longest matching phrase wins ("chưa thanh toán" over "thanh toán"). */
export function findStatuses(text: string, words: FactContext['statusWords']): Set<string> {
  const t = lower(text);
  const spans: { st: string; s: number; e: number }[] = [];
  for (const [st, byLang] of Object.entries(words)) {
    for (const w of [st.toLowerCase(), ...Object.values(byLang).flat()].map(lower)) {
      let i = -1;
      while ((i = t.indexOf(w, i + 1)) !== -1) spans.push({ st, s: i, e: i + w.length });
    }
  }
  spans.sort((a, b) => b.e - b.s - (a.e - a.s));
  const taken: typeof spans = [];
  const found = new Set<string>();
  for (const sp of spans) {
    if (taken.some((x) => sp.s < x.e && x.s < sp.e)) continue;
    taken.push(sp);
    found.add(sp.st);
  }
  return found;
}

function parseNum(tok: string, lang: string): number {
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(tok)) return +tok.replace(/,/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(tok)) return +tok.replace(/\./g, '').replace(',', '.');
  return lang === 'vi' ? +tok.replace(',', '.') : +tok.replace(',', '');
}

export function numbers(text: string, lang: string): { v: number; at: number; end: number }[] {
  const out: { v: number; at: number; end: number }[] = [];
  const re = /(?<![\p{L}\p{N}_\-])\d(?:[\d.,]*\d)?(?![\p{L}\p{N}_\-])/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ v: parseNum(m[0], lang), at: m.index, end: m.index + m[0].length });
  return out;
}

const UNITS: Record<string, number> = { triệu: 1e6, nghìn: 1e3, ngàn: 1e3, tỷ: 1e9, million: 1e6, thousand: 1e3, k: 1e3, m: 1e6 };
const CURRENCY: Record<string, RegExp> = { VND: /^\s*(vnd|₫|đồng|đ(?![\p{L}]))/iu, USD: /^\s*usd/i };

export function localParts(iso: string, tz: string): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
}

export function checkFact(f: Fact, text: string, ctx: FactContext): boolean {
  const t = lower(text);
  switch (f.type) {
    case 'id':
      return new RegExp(`(?<![\\w-])${esc(f.value)}(?![\\w-])`, 'i').test(text);
    case 'keyword':
      return f.any.some((k) => t.includes(lower(k)));
    case 'status':
      return findStatuses(text, ctx.statusWords).has(f.value);
    case 'number':
      return numbers(text, ctx.language).some((n) => n.v === f.value);
    case 'amount':
      return numbers(text, ctx.language).some((n) => {
        let v = n.v;
        let rest = text.slice(n.end);
        const unit = rest.match(/^\s*(triệu|nghìn|ngàn|tỷ|million|thousand|k|m)(?![\p{L}])/iu);
        if (unit) { v *= UNITS[unit[1]!.toLowerCase()]!; rest = rest.slice(unit[0].length); }
        const before = text.slice(Math.max(0, n.at - 4), n.at);
        const re = CURRENCY[f.currency] ?? new RegExp(`^\\s*${esc(f.currency)}`, 'i');
        return Math.abs(v - f.value) < 0.5 && (re.test(rest) || (f.currency === 'VND' && /(vnd|₫)\s*$/i.test(before)) || (f.currency === 'USD' && before.includes('$')));
      });
    case 'datetime': {
      const p = localParts(f.value, ctx.timezone);
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const month = months[+p.month! - 1]!;
      const dates = [`${p.day}/${p.month}/${p.year}`, `${p.year}-${p.month}-${p.day}`, `${+p.day!}/${+p.month!}/${p.year}`, `${+p.day!}/${+p.month!}`, `${p.day}/${p.month}`, `${+p.day!} tháng ${+p.month!}`, `${month} ${+p.day!}`, `${+p.day!} ${month}`];
      return text.includes(`${p.hour}:${p.minute}`) && dates.some((d) => text.includes(d));
    }
    case 'ordered': {
      const pos = f.ids.map((id) => text.indexOf(id));
      return pos.every((x) => x >= 0) && pos.every((x, i) => i === 0 || x > pos[i - 1]!);
    }
  }
}

export function describeFact(f: Fact): string {
  switch (f.type) {
    case 'keyword': return `keyword: ${f.any.map((k) => `"${k}"`).join(' / ')}`;
    case 'amount': return `amount: ${f.value.toLocaleString('en')} ${f.currency}`;
    case 'ordered': return `ordered: ${f.ids.join(' → ')}`;
    default: return `${f.type}: ${f.value}`;
  }
}
