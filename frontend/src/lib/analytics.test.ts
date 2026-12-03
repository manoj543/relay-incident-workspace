import { describe, expect, it } from 'vitest'
import { dailyVolume, duration, filterIncidents, metrics, serviceHealth } from './analytics'
import { demo, incident } from '../test/fixtures'

const now = new Date('2026-04-07T00:45:00Z')
describe('UTC incident analytics', () => {
  it('places midnight events into the new day and retains a resolution after reopening', () => {
    const item = incident({
      history: [
        { at: '2026-04-07T00:00:00Z', status: 'Resolved', note: '', summary: 'Closed' },
        { at: '2026-04-07T00:30:00Z', status: 'Monitoring', note: '', summary: 'Reopened' },
      ],
    })
    expect(dailyVolume([item], 2, now).map((b) => [b.opened, b.resolved])).toEqual([
      [1, 0],
      [0, 1],
    ])
    expect(metrics([item], now)).toEqual({ open: 1, critical: 1, resolved: 1, median: null })
  })
  it('computes an even-sample median in minutes and handles an empty sample', () => {
    const first = incident({ status: 'Resolved', resolved_at: '2026-04-06T21:30:00Z' })
    const second = incident({ status: 'Resolved', resolved_at: '2026-04-06T22:30:00Z' })
    expect(duration(metrics([first, second], now).median)).toBe('1h 30m')
    expect(duration(metrics([], now).median)).toBe('—')
  })
  it('shows the peak priority for each day and keeps a fully resolved day healthy', () => {
    const item = incident({
      opened_at: '2026-04-04T11:00:00Z',
      history: [
        { at: '2026-04-04T12:00:00Z', status: 'Resolved', note: '', summary: 'Closed' },
        { at: '2026-04-06T12:00:00Z', status: 'Monitoring', note: '', summary: 'Reopened' },
      ],
    })
    expect(
      serviceHealth([item], item.service, now)
        .days.slice(-4)
        .map((d) => d.state),
    ).toEqual(['Disrupted', 'Operational', 'Disrupted', 'Disrupted'])
    expect(serviceHealth([item], 'Identity', now).current).toBe('Operational')
  })
  it('combines text, service, status and priority filters without mutating source order', () => {
    const [high, low] = demo().incidents
    const items = [low, high]
    const base = { q: '', status: '', service: '', priority: '', sort: 'priority' }
    expect(filterIncidents(items, base)[0]).toBe(high)
    expect(items[0]).toBe(low)
    expect(
      filterIncidents(items, {
        ...base,
        q: ' inc-1047 ',
        service: low.service,
        priority: 'P3',
        status: 'Triage',
      }),
    ).toEqual([low])
    expect(filterIncidents(items, { ...base, q: 'maya', service: low.service })).toEqual([])
  })
})
