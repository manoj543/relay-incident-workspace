import type { Incident, Priority, Status } from './types'

const DAY = 86_400_000
export function startOfDay(now: Date) {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}
export function shortDate(time: number | string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(time))
}
export function fullTime(time: string) {
  return (
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    }).format(new Date(time)) + ' UTC'
  )
}
export function age(time: string, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(time)) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return Math.floor(minutes / 1440) + 'd ago'
}
export function duration(minutes: number | null) {
  if (minutes === null) return '—'
  const rounded = Math.round(minutes)
  if (rounded < 60) return rounded + 'm'
  return Math.floor(rounded / 60) + 'h' + (rounded % 60 ? ' ' + (rounded % 60) + 'm' : '')
}
export function dailyVolume(items: Incident[], days: number, now: Date) {
  const start = startOfDay(now) - (days - 1) * DAY
  const buckets = Array.from({ length: days }, (_, index) => ({
    day: start + index * DAY,
    opened: 0,
    resolved: 0,
  }))
  function count(time: string, field: 'opened' | 'resolved') {
    const bucket = buckets[Math.floor((Date.parse(time) - start) / DAY)]
    if (bucket) bucket[field] += 1
  }
  for (const item of items) {
    count(item.opened_at, 'opened')
    for (const event of item.history) if (event.status === 'Resolved') count(event.at, 'resolved')
  }
  return buckets
}
export function metrics(items: Incident[], now: Date) {
  const active = items.filter((item) => item.status !== 'Resolved')
  const weekStart = startOfDay(now) - 6 * DAY
  const durations = items
    .filter((item) => item.resolved_at && Date.parse(item.resolved_at) >= weekStart)
    .map((item) => (Date.parse(item.resolved_at!) - Date.parse(item.opened_at)) / 60_000)
    .sort((a, b) => a - b)
  const mid = Math.floor(durations.length / 2)
  const median = durations.length
    ? (durations[Math.floor((durations.length - 1) / 2)] + durations[mid]) / 2
    : null
  return {
    open: active.length,
    critical: active.filter((item) => item.priority === 'P1').length,
    resolved: dailyVolume(items, 7, now).reduce((sum, bucket) => sum + bucket.resolved, 0),
    median,
  }
}

export type Health = 'Disrupted' | 'Degraded' | 'Watching' | 'Operational'
function health(priorities: Priority[]): Health {
  if (priorities.includes('P1')) return 'Disrupted'
  if (priorities.includes('P2')) return 'Degraded'
  return priorities.length ? 'Watching' : 'Operational'
}
// A reopened incident contributes to each active interval; resolved gaps stay healthy.
function activeIntervals(item: Incident) {
  const intervals: [number, number][] = []
  let start: number | null = Date.parse(item.opened_at)
  for (const event of item.history) {
    if (!event.status) continue
    const time = Date.parse(event.at)
    if (event.status === 'Resolved' && start !== null) {
      intervals.push([start, time])
      start = null
    } else if (event.status !== 'Resolved' && start === null) {
      start = time
    }
  }
  if (start !== null) intervals.push([start, Infinity])
  return intervals
}
export function serviceHealth(items: Incident[], name: string, now: Date) {
  const own = items.filter((item) => item.service === name)
  const periods = own.flatMap((item) =>
    activeIntervals(item).map(([start, end]) => ({ start, end, priority: item.priority })),
  )
  const today = startOfDay(now)
  return {
    current: health(own.filter((item) => item.status !== 'Resolved').map((item) => item.priority)),
    days: Array.from({ length: 14 }, (_, index) => {
      const day = today - (13 - index) * DAY
      return {
        day,
        state: health(
          periods.filter((p) => p.start < day + DAY && p.end > day).map((p) => p.priority),
        ),
      }
    }),
  }
}

export interface Filters {
  q: string
  status: string
  priority: string
  service: string
  sort: string
}
export function filterIncidents(items: Incident[], filters: Filters) {
  const q = filters.q.trim().toLowerCase()
  const matches = items.filter((item) => {
    const haystack = [item.title, 'INC-' + item.id, item.owner, item.service]
      .join(' ')
      .toLowerCase()
    return (
      (!q || haystack.includes(q)) &&
      (!filters.status || item.status === filters.status) &&
      (!filters.priority || item.priority === filters.priority) &&
      (!filters.service || item.service === filters.service)
    )
  })
  return matches.sort((a, b) => {
    if (filters.sort === 'priority') {
      const diff = a.priority.localeCompare(b.priority)
      if (diff) return diff
    }
    const time = Date.parse(b.opened_at) - Date.parse(a.opened_at) || b.id - a.id
    return filters.sort === 'oldest' ? -time : time
  })
}
export function lane(items: Incident[], status: Status) {
  return items.filter((item) => item.status === status)
}
