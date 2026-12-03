import { useEffect, useState } from 'react'
import {
  Activity,
  BookOpen,
  CalendarDays,
  Columns3,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  Plus,
  RadioTower,
  X,
} from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Dialog } from './components/Primitives'
import { useIncidentLink } from './components/IncidentList'
import { useWorkspace } from './lib/api'
import { Incidents } from './features/Incidents'
import { Overview } from './features/Overview'
import { IncidentDrawer, NewIncidentDialog } from './features/IncidentDialogs'

export default function App() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const toIncident = useIncidentLink()
  const query = useWorkspace()
  const [now, setNow] = useState(() => new Date())
  const [guide, setGuide] = useState(false)
  const [message, setMessage] = useState('')
  const explorer = pathname.replace(/\/$/, '') === '/incidents'
  const knownPage = pathname === '/' || explorer
  const title = !knownPage ? 'Page not found' : explorer ? 'Incidents' : 'Operations overview'
  const id = params.get('incident')
  const item = query.data?.incidents.find((candidate) => String(candidate.id) === id)
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(clock)
  }, [])
  useEffect(() => {
    document.title = 'Relay | ' + title
  }, [title])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 6500)
    return () => window.clearTimeout(timer)
  }, [message])
  function close() {
    if (state?.relayOverlay) navigate(-1)
    else
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.delete('incident')
          return next
        },
        { replace: true },
      )
  }
  const date = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to workspace
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" to="/" aria-label="Relay home">
            <img src="/favicon.svg" alt="" width={33} height={33} />
            Relay
          </Link>
          <nav aria-label="Main navigation">
            <NavLink end to="/">
              <LayoutDashboard size={16} />
              Overview
            </NavLink>
            <NavLink to="/incidents">
              <ListChecks size={17} />
              Incidents
            </NavLink>
          </nav>
          <button className="sandbox-button" onClick={() => setGuide(true)}>
            <FlaskConical size={15} />
            <span>Demo workspace</span>
          </button>
        </div>
      </header>
      <main id="main" className="main-shell">
        <div className="page-heading">
          <div>
            <h1 id="main-heading" tabIndex={-1}>
              {title}
            </h1>
            {knownPage && (
              <p>
                {explorer ? (
                  'Search, assign and track response work across services.'
                ) : (
                  <>
                    <CalendarDays size={15} />
                    {date}
                    <span className="date-dot">·</span>UTC
                  </>
                )}
              </p>
            )}
          </div>
          {query.data && knownPage && (
            <Link to={toIncident('new')} state={{ relayOverlay: true }} className="button primary">
              <Plus size={17} />
              New incident
            </Link>
          )}
        </div>
        {!knownPage ? (
          <div className="panel empty">
            <h2>This page could not be found.</h2>
            <Link className="button secondary" to="/">
              Return to overview
            </Link>
          </div>
        ) : query.data ? (
          explorer ? (
            <Incidents workspace={query.data} now={now} announce={setMessage} />
          ) : (
            <Overview workspace={query.data} now={now} />
          )
        ) : query.isPending ? (
          <div className="loading" role="status">
            <Activity size={23} />
            <span>Loading your workspace…</span>
          </div>
        ) : (
          <div className="panel empty" role="alert">
            <RadioTower size={28} />
            <h2>Workspace unavailable</h2>
            <p>{query.error?.message}</p>
            <button className="button primary" onClick={() => void query.refetch()}>
              Try again
            </button>
          </div>
        )}
      </main>
      {guide && (
        <Dialog title="Explore Relay" label="Demo workspace" onClose={() => setGuide(false)}>
          <div className="modal-body guide">
            <p>
              This browser has its own workspace with fictional incidents. You can try the full
              response workflow here.
            </p>
            <div>
              <Activity />
              <section>
                <h3>Read the signals</h3>
                <p>Inspect a day in the volume chart or select a service to see its incidents.</p>
              </section>
            </div>
            <div>
              <Columns3 />
              <section>
                <h3>Triage an incident</h3>
                <p>
                  Switch to Board and drag a card to a new status, or open it and use the Status
                  field.
                </p>
              </section>
            </div>
            <div>
              <BookOpen />
              <section>
                <h3>Leave a handoff</h3>
                <p>Assign an owner, add a response note and check the incident timeline.</p>
              </section>
            </div>
            <button className="button primary" onClick={() => setGuide(false)}>
              Explore workspace
            </button>
          </div>
        </Dialog>
      )}
      {query.data && id === 'new' && (
        <NewIncidentDialog
          workspace={query.data}
          close={close}
          created={(created) => {
            navigate(toIncident(created.id), { replace: true, state })
            setMessage('Created INC-' + created.id + '.')
          }}
        />
      )}
      {query.data && item && (
        <IncidentDrawer
          key={item.id}
          workspace={query.data}
          item={item}
          close={close}
          announce={setMessage}
        />
      )}
      {query.data && id && id !== 'new' && !item && (
        <Dialog title="Incident unavailable" onClose={close}>
          <div className="modal-body">
            <p>This incident ID does not exist in this workspace.</p>
            <button className="button secondary" onClick={close}>
              Close
            </button>
          </div>
        </Dialog>
      )}
      <div className="toast-region" role="status" aria-live="polite">
        {message && (
          <div className="toast">
            {message}
            <button aria-label="Dismiss message" onClick={() => setMessage('')}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
