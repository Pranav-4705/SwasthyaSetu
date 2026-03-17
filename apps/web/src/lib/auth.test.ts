import { describe, expect, it } from 'vitest';
import { defaultRouteForRole } from './auth';

describe('defaultRouteForRole', () => {
  it('routes ASHA workers to /worker', () => {
    expect(defaultRouteForRole('ASHA_WORKER')).toBe('/worker');
  });

  it('routes hospital staff to /infrastructure', () => {
    expect(defaultRouteForRole('HOSPITAL_STAFF')).toBe('/infrastructure');
  });

  it('routes admins to /admin', () => {
    expect(defaultRouteForRole('ADMIN')).toBe('/admin');
  });
});

