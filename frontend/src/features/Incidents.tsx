import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { IncidentList, useIncidentLink } from '../components/IncidentList'
import { Owner, PriorityBadge, Select, StatusIcon } from '../components/Primitives'
import { age, filterIncidents, lane } from '../lib/analytics'
import { priorityLabel, type Incident, type Status, type Workspace } from '../lib/types'
import { useUpdateIncident } from '../lib/api'

function Board({
  items,
  workspace,
  now,
  announce,
}: {
  items: Incident[]
  workspace: Workspace
  now: Date
  announce: (message: string) => void
}) {
  const [dragging, setDragging] = useState<number | null>(null)
  const [target, setTarget] = useState<Status | null>(null)
  const [visible, setVisible] = useState<Partial<Record<Status, number>>>({})
  const to = useIncidentLink()
  const update = useUpdateIncident()
  async function move(id: number, status: Status) {
    setDragging(null)
    setTarget(null)
    const item = items.find((candidate) => candidate.id === id)
    if (!item || item.status === status || update.isPending) return
    try {
      await update.mutateAsync({
        id,
        values: { status, version: item.version, owner: item.owner, note: '' },
      })
      announce('INC-' + id + ' moved to ' + status + '.')
    } catch (error) {
      announce(error instanceof Error ? error.message : 'The move could not be saved.')
    }
  }
  return (
    <div className="board" aria-label="Incident board">
      {workspace.statuses.map((status) => {
        const cards = lane(items, status)
        const limit = visible[status] ?? 5
        return (
          <section
            key={status}
            className={'lane' + (target === status ? ' drop-target' : '')}
            onDragOver={(event) => {
              if (dragging !== null) {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setTarget(status)
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (dragging !== null) void move(dragging, status)
            }}
          >
            <h2>
              <span className={'lane-symbol status-' + status.toLowerCase()}>
                <StatusIcon value={status} />
              </span>
              {status}
              <span className="lane-count">{cards.length}</span>
            </h2>
            <div className="lane-cards">
              {cards.slice(0, limit).map((item) => (
                <article
                  key={item.id}
                  className={'board-card' + (dragging === item.id ? ' dragging' : '')}
                  draggable={!update.isPending}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', String(item.id))
                    event.dataTransfer.effectAllowed = 'move'
                    setDragging(item.id)
                  }}
                  onDragEnd={() => {
                    setDragging(null)
                    setTarget(null)
                  }}
                >
                  <div className="card-top">
                    <span className="mono">INC-{item.id}</span>
                    <PriorityBadge value={item.priority} />
                  </div>
                  <Link to={to(item.id)} state={{ relayOverlay: true }} className="incident-title">
                    {item.title}
                  </Link>
                  <p className="card-service">{item.service}</p>
                  <div className="card-bottom">
                    <Owner name={item.owner} />
                    <span>{age(item.opened_at, now)}</span>
                  </div>
                </article>
              ))}
              {cards.length > limit && (
                <button
                  className="lane-more"
                  onClick={() => setVisible((current) => ({ ...current, [status]: limit + 5 }))}
                >
                  Show {Math.min(5, cards.length - limit)} more
                  <span className="sr-only"> {status.toLowerCase()} incidents</span>
                </button>
              )}
              {!cards.length && <div className="lane-empty">No incidents</div>}
            </div>
          </section>
        )
      })}
    </div>
  )
}

const pageSize = 10
const filterKeys = ['q', 'status', 'priority', 'service', 'sort', 'page']
export function Incidents({
  workspace,
  now,
  announce,
}: {
  workspace: Workspace
  now: Date
  announce: (message: string) => void
}) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const status = params.get('status') || ''
  const priority = params.get('priority') || ''
  const service = params.get('service') || ''
  const sort = params.get('sort') || 'newest'
  const deferred = useDeferredValue(q)
  const board = params.get('view') === 'board'
  const items = useMemo(
    () => filterIncidents(workspace.incidents, { q: deferred, status, priority, service, sort }),
    [workspace.incidents, deferred, status, priority, service, sort],
  )
  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1
  const activeFilters = Boolean(q || status || priority || service || sort !== 'newest')
  function change(key: string, value: string, replace = false) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (key !== 'page') next.delete('page')
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace },
    )
  }
  function clear() {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      filterKeys.forEach((key) => next.delete(key))
      return next
    })
  }
  return (
    <section aria-label="Incident explorer">
      <div className="panel explorer-tools">
        <div className="explorer-top">
          <div className="search-input">
            <Search size={17} />
            <input
              type="search"
              value={q}
              onChange={(event) => change('q', event.target.value, true)}
              placeholder="Search by title, ID, service or owner"
              aria-label="Search incidents"
            />
          </div>
          <div className="view-switch" aria-label="Incident layout">
            <button type="button" aria-pressed={!board} onClick={() => change('view', '')}>
              <List size={16} />
              List
            </button>
            <button type="button" aria-pressed={board} onClick={() => change('view', 'board')}>
              <Columns3 size={15} />
              Board
            </button>
          </div>
        </div>
        <div className="filters">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => change('status', e.target.value)}
          >
            <option value="">All statuses</option>
            {workspace.statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          <Select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => change('priority', e.target.value)}
          >
            <option value="">All priorities</option>
            {workspace.priorities.map((p) => (
              <option key={p} value={p}>
                {p} · {priorityLabel[p]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by service"
            value={service}
            onChange={(e) => change('service', e.target.value)}
          >
            <option value="">All services</option>
            {workspace.services.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          <Select
            aria-label="Sort incidents"
            value={sort}
            onChange={(e) => change('sort', e.target.value === 'newest' ? '' : e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="priority">Highest priority</option>
          </Select>
          {activeFilters && (
            <button className="text-btn" onClick={clear}>
              <X size={14} />
              Clear filters
            </button>
          )}
        </div>
      </div>
      <div className="result-line" role="status">
        {items.length} {items.length === 1 ? 'incident' : 'incidents'}
        {activeFilters ? ' matching this view' : ' in this workspace'}
      </div>
      {!items.length ? (
        <div className="panel empty">
          <Search size={28} />
          <h2>No matching incidents</h2>
          <p>Try another search or clear the active filters.</p>
          {activeFilters && (
            <button className="button secondary" onClick={clear}>
              Clear all filters
            </button>
          )}
        </div>
      ) : board ? (
        <Board items={items} workspace={workspace} now={now} announce={announce} />
      ) : (
        <div className="panel queue-panel">
          <IncidentList items={items.slice((page - 1) * pageSize, page * pageSize)} />
          <div className="pagination">
            <span>
              Page {page} of {pages}
            </span>
            <div>
              <button
                aria-label="Previous page"
                className="icon-btn"
                disabled={page === 1}
                onClick={() => change('page', String(page - 1))}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                aria-label="Next page"
                className="icon-btn"
                disabled={page === pages}
                onClick={() => change('page', String(page + 1))}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
