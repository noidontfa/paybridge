import {
  actorColumns,
  actorFromColumns,
  writerFromColumns,
} from './actor-columns.js';

const user = {
  userId: 'u-1',
  role: 'ORGANIZATION_ADMIN',
  name: 'Jane',
} as const;
const agent = { agentKey: { id: 'k-1', label: 'Cursor' }, createdBy: user };

describe('the audit columns of a row', () => {
  it('hold a User under their prefix, with no Agent key', () => {
    expect(actorColumns('updatedBy', user)).toEqual({
      updatedByUserId: 'u-1',
      updatedByRole: 'ORGANIZATION_ADMIN',
      updatedByName: 'Jane',
      updatedByApiKeyId: null,
      updatedByApiKeyLabel: null,
    });
  });

  it('hold an Agent key beside its creator', () => {
    expect(actorColumns('createdBy', agent)).toEqual({
      createdByUserId: 'u-1',
      createdByRole: 'ORGANIZATION_ADMIN',
      createdByName: 'Jane',
      createdByApiKeyId: 'k-1',
      createdByApiKeyLabel: 'Cursor',
    });
  });

  it('are all empty where no writer is recorded', () => {
    expect(actorColumns('createdBy', null)).toEqual({
      createdByUserId: null,
      createdByRole: null,
      createdByName: null,
      createdByApiKeyId: null,
      createdByApiKeyLabel: null,
    });
  });

  it.each([user, agent])('read back as they were written', (actor) => {
    expect(
      actorFromColumns('updatedBy', actorColumns('updatedBy', actor)),
    ).toEqual(actor);
    expect(
      writerFromColumns('createdBy', actorColumns('createdBy', actor)),
    ).toEqual(actor);
  });

  it('read back as no writer where none is recorded', () => {
    expect(
      writerFromColumns('createdBy', actorColumns('createdBy', null)),
    ).toBeNull();
  });
});
