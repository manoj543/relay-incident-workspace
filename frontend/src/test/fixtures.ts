import type { Incident, Workspace } from '../lib/types'
export function incident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 1048,
    title: 'Checkout authorization timeouts',
    service: 'Payments API',
    priority: 'P1',
    status: 'Investigating',
    owner: 'Maya Chen',
    description: 'Timeouts at checkout.',
    opened_at: '2026-04-06T20:30:00Z',
    resolved_at: null,
    version: 1,
    history: [{ at: '2026-04-06T20:30:00Z', status: null, summary: 'Incident opened', note: '' }],
    ...overrides,
  }
}
export function demo(): Workspace {
  return {
    services: ['Payments API', 'Search index'],
    priorities: ['P1', 'P2', 'P3', 'P4'],
    owners: ['Unassigned', 'Maya Chen'],
    statuses: ['Triage', 'Investigating', 'Monitoring', 'Resolved'],
    incidents: [
      incident(),
      incident({
        id: 1047,
        title: 'Search queue delay',
        priority: 'P3',
        service: 'Search index',
        owner: 'Unassigned',
        status: 'Triage',
      }),
    ],
  }
}
