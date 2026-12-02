import {
  actorFromRecord,
  actorLabel,
  isRole,
  recordActor,
  roleOf,
  type AgentActor,
} from './actor.js';

describe('the writer label', () => {
  it('shows a Super Admin as the platform', () => {
    expect(actorLabel({ role: 'SUPER_ADMIN' })).toBe('Super Admin (PayBridge)');
  });

  it.each(['ORGANIZATION_ADMIN', 'OPERATOR', null])(
    'shows nobody else as the platform (%s)',
    (role) => {
      expect(actorLabel({ role })).toBeNull();
    },
  );
});

const agentOf = (role: 'ORGANIZATION_ADMIN' | 'SUPER_ADMIN'): AgentActor => ({
  agentKey: { id: 'key-1', label: 'Cursor dev' },
  createdBy: { userId: 'user-1', role, name: 'Jane' },
});

describe('the label of a change made with an Agent key', () => {
  it('names the key and the User who created it', () => {
    expect(actorLabel(agentOf('ORGANIZATION_ADMIN'))).toBe(
      'Agent Cursor dev (created by Jane)',
    );
  });

  it('shows a creating Super Admin as the platform', () => {
    expect(actorLabel(agentOf('SUPER_ADMIN'))).toBe(
      'Agent Cursor dev (created by Super Admin (PayBridge))',
    );
  });
});

describe('an actor in audit columns', () => {
  const user = { userId: 'user-1', role: 'OPERATOR', name: 'Jane' } as const;

  it.each([user, agentOf('ORGANIZATION_ADMIN')])(
    'reads back as written',
    (a) => {
      expect(actorFromRecord(recordActor(a))).toEqual(a);
    },
  );

  it('fails on half an Agent key', () => {
    expect(() =>
      actorFromRecord({ ...user, apiKeyId: 'key-1', apiKeyLabel: null }),
    ).toThrow(/Half an Agent key/);
  });
});

describe('a Role read back from an audit record', () => {
  it('is one of the three Roles', () => {
    expect(roleOf('OPERATOR')).toBe('OPERATOR');
    expect(isRole('ORGANIZATION_ADMIN')).toBe(true);
  });

  it('fails on anything else', () => {
    expect(isRole('ADMIN')).toBe(false);
    expect(() => roleOf('ADMIN')).toThrow(/Unknown Role/);
  });
});
