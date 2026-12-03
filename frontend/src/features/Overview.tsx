import { Activity, AlarmClock, CircleCheck, CircleDot, Layers3, Radio, Siren } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { IncidentList } from '../components/IncidentList'
import { Select, ServiceIcon } from '../components/Primitives'
import {
  dailyVolume,
  duration,
  filterIncidents,
  metrics,
  serviceHealth,
  shortDate,
} from '../lib/analytics'
import type { Incident, Workspace } from '../lib/types'

function MetricStrip({ items, now }: { items: Incident[]; now: Date }) {
  const stats = metrics(items, now)
  const cards = [
    {
      title: 'Open incidents',
      value: stats.open,
      note: 'Across all services',
      Icon: Layers3,
      tone: 'violet',
    },
    {
      title: 'Critical incidents',
      value: stats.critical,
      note: 'Open at P1 priority',
      Icon: Siren,
      tone: 'coral',
    },
    {
      title: 'Resolutions',
      value: stats.resolved,
      note: 'In the last 7 days',
      Icon: CircleCheck,
      tone: 'green',
    },
    {
      title: 'Median resolution',
      value: duration(stats.median),
      note: 'Closed in the last 7 days',
      Icon: AlarmClock,
      tone: 'gold',
    },
  ]
  return (
    <section className="metrics" aria-label="Incident metrics">
      {cards.map(({ title, value, note, Icon, tone }) => (
        <article className="metric panel" key={title}>
          <div className="metric-label">
            <span className={'metric-icon ' + tone}>
              <Icon size={16} />
            </span>
            {title}
          </div>
          <div className="metric-body">
            <strong>{value}</strong>
            <span>{note}</span>
          </div>
        </article>
      ))}
    </section>
  )
}

function VolumeChart({ items, now }: { items: Incident[]; now: Date }) {
  const [range, setRange] = useState(7)
  const [selected, setSelected] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const data = useMemo(() => dailyVolume(items, range, now), [items, range, now])
  const peak = Math.max(2, ...data.flatMap((point) => [point.opened, point.resolved]))
  const max = Math.ceil(peak / 2) * 2
  const total = data.reduce((sum, point) => sum + point.opened, 0)
  const active = hover ?? selected
  const point = active === null ? null : data[active]
  return (
    <section className="volume-card" aria-labelledby="volume-title">
      <div className="panel-title">
        <div className="chart-title">
          <Activity size={18} />
          <h2 id="volume-title">Incident volume</h2>
        </div>
        <Select
          aria-label="Chart time range"
          value={range}
          onChange={(event) => {
            setRange(Number(event.target.value))
            setSelected(null)
            setHover(null)
          }}
        >
          <option value={7}>7 days</option>
          <option value={14}>14 days</option>
        </Select>
      </div>
      <div className="chart-summary">
        <strong>{total}</strong>
        <span>incidents opened</span>
      </div>
      <div className="plot">
        <div className="y-axis" aria-hidden="true">
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <div className="plot-surface">
          <div className="plot-grid" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div
            className="chart-bars"
            role="group"
            aria-label="Daily volumes. Use the left and right arrow keys to explore."
          >
            {data.map((bucket, i) => (
              <button
                type="button"
                key={bucket.day}
                className={'bar-group' + (active === i ? ' chart-active' : '')}
                aria-label={
                  shortDate(bucket.day) +
                  ', ' +
                  bucket.opened +
                  ' opened, ' +
                  bucket.resolved +
                  ' resolved'
                }
                aria-pressed={selected === i}
                tabIndex={i === (selected ?? data.length - 1) ? 0 : -1}
                ref={(el) => {
                  refs.current[i] = el
                }}
                onClick={() => setSelected(i)}
                onFocus={() => setSelected(i)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onKeyDown={(event) => {
                  const keys: Record<string, number> = {
                    ArrowLeft: Math.max(0, i - 1),
                    ArrowRight: Math.min(data.length - 1, i + 1),
                    Home: 0,
                    End: data.length - 1,
                  }
                  if (event.key in keys) {
                    event.preventDefault()
                    setSelected(keys[event.key])
                    refs.current[keys[event.key]]?.focus()
                  }
                }}
              >
                <i className="bar opened" style={{ height: (bucket.opened / max) * 100 + '%' }} />
                <i
                  className="bar resolved"
                  style={{ height: (bucket.resolved / max) * 100 + '%' }}
                />
              </button>
            ))}
          </div>
          <div className={'x-axis days-' + range} aria-hidden="true">
            {data.map((b, i) => (
              <span key={b.day}>
                {range === 7 || i === 0 || i === data.length - 1 || i % 3 === 0
                  ? shortDate(b.day)
                  : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="chart-foot">
        <div className="legend">
          <span>
            <i className="opened" />
            Opened
          </span>
          <span>
            <i className="resolved" />
            Resolved
          </span>
        </div>
        <span className="chart-readout" aria-live="polite">
          {point
            ? shortDate(point.day) +
              ' · ' +
              point.opened +
              ' opened / ' +
              point.resolved +
              ' resolved'
            : shortDate(data[0].day) + ' – ' + shortDate(data[data.length - 1].day) + ' UTC'}
        </span>
      </div>
    </section>
  )
}

function HealthPanel({ workspace, now }: { workspace: Workspace; now: Date }) {
  return (
    <section className="panel health-panel" aria-labelledby="health-title">
      <div className="panel-title">
        <h2 id="health-title">Service health</h2>
        <Radio className="title-icon" size={19} />
      </div>
      <p className="panel-sub">Peak incident severity by day</p>
      <div className="health-rows">
        {workspace.services.map((name) => {
          const state = serviceHealth(workspace.incidents, name, now)
          return (
            <Link
              key={name}
              to={'/incidents?' + new URLSearchParams({ service: name })}
              className="health-row"
              aria-label={name + ', ' + state.current + '. View incidents'}
            >
              <span className="service-name">
                <ServiceIcon name={name} />
                {name}
              </span>
              <span className="history-strip" aria-hidden="true">
                {state.days.map((day) => (
                  <i
                    key={day.day}
                    className={'health-' + day.state.toLowerCase()}
                    title={shortDate(day.day) + ' · ' + day.state}
                  />
                ))}
              </span>
              <span className={'health-badge health-' + state.current.toLowerCase()}>
                {state.current}
              </span>
            </Link>
          )
        })}
      </div>
      <div className="health-foot">
        <span>14-day history</span>
        <span>
          <i />
          Current state
        </span>
      </div>
    </section>
  )
}

export function Overview({ workspace, now }: { workspace: Workspace; now: Date }) {
  const open = workspace.incidents.filter((item) => item.status !== 'Resolved')
  const queue = filterIncidents(open, {
    q: '',
    priority: '',
    service: '',
    status: '',
    sort: 'priority',
  }).slice(0, 5)
  return (
    <>
      <MetricStrip items={workspace.incidents} now={now} />
      <div className="overview-panels">
        <VolumeChart items={workspace.incidents} now={now} />
        <HealthPanel workspace={workspace} now={now} />
      </div>
      <section className="panel queue-panel">
        <div className="queue-head">
          <div>
            <h2>Priority queue</h2>
            <p className="panel-sub">Open incidents ordered by severity</p>
          </div>
          <Link className="button secondary compact" to="/incidents?sort=priority">
            View all incidents
          </Link>
        </div>
        {queue.length ? (
          <IncidentList items={queue} />
        ) : (
          <div className="empty">
            <CircleDot size={24} />
            <h3>All caught up</h3>
            <p>Every incident in this workspace is resolved.</p>
          </div>
        )}
      </section>
    </>
  )
}
