import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { getCurrentOperator, DEFAULT_OPERATOR } = await import('./current-operator');

describe('asMockRole', () => {
  it('makes the mock identity an Operator, with only the Operator Permissions', async () => {
    const { asMockRole } = await import('./current-operator');
    const operator = asMockRole(DEFAULT_OPERATOR, 'OPERATOR');
    expect(operator.role).toBe('OPERATOR');
    expect(operator.permissions).toContain('payments:view');
    expect(operator.permissions).not.toContain('api-keys:manage');
  });

  it('leaves the mock identity allowed to do everything otherwise', async () => {
    const { asMockRole } = await import('./current-operator');
    expect(asMockRole(DEFAULT_OPERATOR, undefined)).toEqual(DEFAULT_OPERATOR);
    expect(asMockRole(DEFAULT_OPERATOR, 'SUPER_ADMIN')).toEqual(DEFAULT_OPERATOR);
  });

  it('makes the mock identity an Organization Admin: Operator Permissions plus management, but no Platform', async () => {
    const { asMockRole } = await import('./current-operator');
    const operator = asMockRole(DEFAULT_OPERATOR, 'ORGANIZATION_ADMIN');
    expect(operator.role).toBe('ORGANIZATION_ADMIN');
    expect(operator.permissions).toContain('api-keys:manage');
    expect(operator.permissions).toContain('payments:view');
    expect(operator.permissions).not.toContain('organizations:manage');
    expect(operator.permissions).not.toContain('super-admins:manage');
  });
});

describe('getCurrentOperator', () => {
  it('returns the configured identity', () => {
    expect(getCurrentOperator({ CONSOLE_OPERATOR_ID: 'op-9', CONSOLE_OPERATOR_NAME: 'Linh Tran' })).toEqual({ id: 'op-9', name: 'Linh Tran' });
  });

  it('falls back to the default Operator, and uses the id as the name when only an id is set', () => {
    expect(getCurrentOperator({})).toEqual(DEFAULT_OPERATOR);
    expect(getCurrentOperator({ CONSOLE_OPERATOR_ID: 'op-9' })).toEqual({ id: 'op-9', name: 'op-9' });
  });
});
