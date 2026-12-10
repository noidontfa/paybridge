import { stringify } from 'yaml';
import type { Pick } from './triage.ts';
import { questionKey } from './triage.ts';

/**
 * A DRAFT eval case from a production trace. It is deliberately invalid
 * (expect is TODO), so it cannot enter the dataset until a person writes the
 * expected answer from the data and the requirements, not from what the
 * assistant said. Then: move it into cases/, add `covers`, one CHANGELOG line.
 */
export function draftCase(p: Pick, family: string, n: number) {
  const l = p.log;
  return {
    id: `${family}-${String(n).padStart(2, '0')}`,
    family,
    language: /[ăâđêôơưạảãáàặẳẵắằậẩẫấầẹẻẽéèệểễếềịỉĩíìọỏõóòộổỗốồợởỡớờụủũúùựửữứừỵỷỹýỳ]/i.test(l.question) ? 'vi' : 'en',
    question: l.question,
    principal: { role: l.role, scope: l.scope },
    covers: ['TODO'],
    tags: [],
    root: `prod:${questionKey(l.question)}`,
    source: 'production',
    expect: { outcome: 'TODO', citations: [], mustInclude: [], mustNotInclude: [] },
    notes: `From turn ${l.turnId} (${l.ts}, ${l.version}). Picked for: ${p.reasons.join(', ')}. Assistant said: "${l.answer.slice(0, 160)}". Write expect from the data, not from this answer.`,
  };
}

export const draftsYaml = (drafts: object[]) => `# DRAFTS from production. Not loaded by the dataset. Review each, then move it to cases/.\n${stringify(drafts)}`;
