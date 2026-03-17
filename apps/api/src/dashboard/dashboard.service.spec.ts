import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  it('returns overview shape', async () => {
    const prisma: any = {
      $transaction: async (ops: any[]) => Promise.all(ops),
      household: { count: async () => 10 },
      citizen: { count: async () => 40 },
      pregnancy: { count: async () => 3 },
      childRecord: { count: async () => 5 },
      elderlyRecord: { count: async () => 2 },
      alert: { findMany: async () => [{ id: 'a1', severity: 'HIGH', status: 'OPEN' }] },
      beneficiary: { findMany: async () => [{ schemeId: 's1' }, { schemeId: 's1' }, { schemeId: 's2' }] },
      diseaseCase: {
        findMany: async () => [{ category: 'COMMUNICABLE' }, { category: 'NCD' }, { category: 'NCD' }],
        count: async () => 1,
      },
      immunization: { count: async () => 2 },
      nutritionRecord: { count: async () => 4 },
      governmentScheme: { findMany: async () => [{ id: 's1', code: 'JSY', name: 'Janani' }, { id: 's2', code: 'PMJAY', name: 'Ayushman' }] },
    };

    const svc = new DashboardService(prisma);
    const out = await svc.overview({});

    expect(out.cards.households).toBe(10);
    expect(out.cards.citizens).toBe(40);
    expect(out.schemes).toEqual([
      { schemeId: 's1', code: 'JSY', name: 'Janani', enrolled: 2 },
      { schemeId: 's2', code: 'PMJAY', name: 'Ayushman', enrolled: 1 },
    ]);
    expect(Array.isArray(out.trend)).toBe(true);
  });
});

