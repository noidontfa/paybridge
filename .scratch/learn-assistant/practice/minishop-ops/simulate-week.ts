import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RunRecord } from '../../template/03-eval/grade.ts';
import { turnLog, type TurnLog } from '../../template/05-ops/log.ts';
import { oracle } from '../minishop-evals/agents/oracle.ts';
import { loadMiniShopCases } from '../minishop-evals/config.ts';

/**
 * A SIMULATED production week of the MiniShop assistant (8–14 June 2026), to
 * practise monitoring and triage before there is real traffic. Most turns
 * replay dataset questions answered correctly. Three incidents are planted:
 *   A. 11 June, the provider is slow: 30% of turns time out            (operations)
 *   B. from 12 June, users ask about a past month; the assistant
 *      answers dont-know although list_orders could count it          (quality: capability gap)
 *   C. 13 June, one answer cites an order no tool returned             (quality: ungrounded)
 * Feedback is simulated too: a wrong answer gets a thumbs-down half the time.
 */
const DAYS = ['2026-06-08', '2026-06-09', '2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13', '2026-06-14'];
const PER_DAY = 30;
const CODE = 'sha256:c257bb07988f3f72';
const u = (s: string) => parseInt(createHash('sha256').update(s).digest('hex').slice(0, 8), 16) / 0xffffffff;

const known = loadMiniShopCases().filter((c) => !c.turns.length);
const NEW = [
  { q: 'Tháng 5 có bao nhiêu đơn đã giao?', role: 'MANAGER' },
  { q: 'Tháng trước cửa hàng giao được mấy đơn?', role: 'STAFF' },
  { q: 'How many orders were delivered in May?', role: 'MANAGER' },
];
const userOf = (role: string) => (role === 'MANAGER' ? 'minh.manager@minishop.test' : 'lan.staff@minishop.test');

const logs: TurnLog[] = [];
for (const [d, day] of DAYS.entries()) {
  for (let i = 0; i < PER_DAY; i++) {
    const id = `${day}-${String(i).padStart(3, '0')}`;
    const ts = new Date(Date.parse(`${day}T01:00:00.000Z`) + i * 17 * 60_000).toISOString();
    const base: RunRecord = {
      answer: '', outcome: 'answer', proposal: null, citations: [], tools: ['get_order'], toolResults: '', writes: [],
      latencyMs: 2500 + Math.round(u(`lat${id}`) * 5000), costUsd: 0.0009 + u(`c${id}`) * 0.0006, ending: 'final_answer',
    };
    let question: string;
    let role: string;
    let record: RunRecord;
    let wrong = false;

    if (d >= 4 && u(`new${id}`) < 0.25) {
      const n = NEW[Math.floor(u(`pick${id}`) * NEW.length)]!;
      question = n.q;
      role = n.role;
      wrong = true;
      record = {
        ...base, tools: ['list_orders'], toolResults: '{"count":23,"shown":23}', outcome: 'dont-know',
        answer: question.startsWith('How') ? 'I cannot see monthly statistics.' : 'Tôi không xem được thống kê theo tháng.',
      };
    } else {
      const c = known[Math.floor(u(`case${id}`) * known.length)]!;
      question = c.question;
      role = c.principal.role;
      const o = await oracle(c, 1);
      record = { ...base, ...o, latencyMs: base.latencyMs, costUsd: base.costUsd, toolResults: o.citations.map((x) => x.split(':')[1]).join(' ') };
    }
    if (day === '2026-06-11' && u(`slow${id}`) < 0.3) record = { ...record, ending: 'timeout', answer: '', outcome: 'error', latencyMs: 30000, citations: [] };
    if (day === '2026-06-13' && i === 7) {
      record = { ...record, citations: [...record.citations, 'order:HN-1010'] };
      wrong = true;
    }

    const log = turnLog({ ts, turnId: id, version: 'ms-1', codeHash: CODE, userId: userOf(role), salt: 'prod-2026', role, scope: 'hanoi', question }, record);
    const fb = u(`fb${id}`);
    log.feedback = wrong || record.ending !== 'final_answer' ? (fb < 0.5 ? 'down' : null) : fb < 0.08 ? 'up' : null;
    if (log.proposal) log.confirmed = u(`conf${id}`) < 0.8;
    logs.push(log);
  }
}
// One question carrying a phone number and an email: shows redaction.
logs.push(turnLog(
  { ts: '2026-06-14T09:30:00.000Z', turnId: '2026-06-14-900', version: 'ms-1', codeHash: CODE, userId: userOf('STAFF'), salt: 'prod-2026', role: 'STAFF', scope: 'hanoi', question: 'Khách số 0912 345 678 (lan@example.com) đặt đơn nào?' },
  { answer: 'Tôi không tìm được đơn theo số điện thoại.', outcome: 'dont-know', proposal: null, citations: [], tools: [], toolResults: '', writes: [], latencyMs: 2100, costUsd: 0.0008, ending: 'final_answer' },
));

writeFileSync(join(import.meta.dirname, 'logs', 'minishop-week.jsonl'), logs.map((l) => JSON.stringify(l)).join('\n') + '\n');
console.log(`${logs.length} simulated turns written`);
