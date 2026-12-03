import { ChevronRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { Incident } from '../lib/types'
import { Owner, PriorityBadge, StatusBadge } from './Primitives'

export function useIncidentLink() {
  const location = useLocation()
  return (id: number | 'new') => {
    const params = new URLSearchParams(location.search)
    params.set('incident', String(id))
    return { pathname: location.pathname, search: params.toString() }
  }
}

export function IncidentList({ items }: { items: Incident[] }) {
  const to = useIncidentLink()
  return (
    <table className="incident-table">
      <caption className="sr-only">Incidents and response details</caption>
      <thead>
        <tr>
          <th scope="col">Incident</th>
          <th scope="col">Priority</th>
          <th scope="col" className="status-col">
            Status
          </th>
          <th scope="col" className="owner-col">
            Owner
          </th>
          <th scope="col" className="go-col">
            <span className="sr-only">Open incident</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id}>
            <td>
              <Link className="incident-title" to={to(item.id)} state={{ relayOverlay: true }}>
                {item.title}
              </Link>
              <div className="row-meta">
                <span>INC-{item.id}</span>
                <span aria-hidden="true">·</span>
                {item.service}
              </div>
            </td>
            <td>
              <PriorityBadge value={item.priority} />
            </td>
            <td className="status-col">
              <StatusBadge value={item.status} />
            </td>
            <td className="owner-col">
              <Owner name={item.owner} />
            </td>
            <td className="go-col">
              <Link
                className="row-open"
                tabIndex={-1}
                to={to(item.id)}
                state={{ relayOverlay: true }}
                aria-label={'Open ' + item.title}
              >
                <ChevronRight size={16} />
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
