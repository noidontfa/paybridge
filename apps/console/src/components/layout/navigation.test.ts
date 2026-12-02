import { describe, expect, it } from 'vitest';
import { breadcrumbFor, isActivePath } from './navigation';

describe('isActivePath', () => {
  it('marks only the most specific item: API Keys, not Settings', () => {
    expect(isActivePath('/settings/api-keys', '/settings/api-keys')).toBe(true);
    expect(isActivePath('/settings/api-keys', '/settings')).toBe(false);
  });

  it('still marks Settings on its own page', () => {
    expect(isActivePath('/settings', '/settings')).toBe(true);
  });

  it('marks a parent for a detail page with no more specific item', () => {
    expect(isActivePath('/pricing-plans/abc', '/pricing-plans')).toBe(true);
  });
});

describe('breadcrumbFor', () => {
  it('names API Keys on the API Keys page', () => {
    expect(breadcrumbFor('/settings/api-keys').at(-1)).toEqual({ title: 'API Keys' });
  });
});
