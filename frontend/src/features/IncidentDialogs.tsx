import { useState, type FormEvent } from 'react'
import { History, PencilLine } from 'lucide-react'
import { Dialog, PriorityBadge, Select, ServiceIcon, StatusBadge } from '../components/Primitives'
import { useCreateIncident, useUpdateIncident } from '../lib/api'
import { fullTime } from '../lib/analytics'
import {
  priorityLabel,
  type Incident,
  type Priority,
  type Status,
  type Workspace,
} from '../lib/types'

interface Props {
  workspace: Workspace
  close: () => void
}

export function NewIncidentDialog({
  workspace,
  close,
  created,
}: Props & { created: (incident: Incident) => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [service, setService] = useState(workspace.services[0])
  const [priority, setPriority] = useState<Priority>('P3')
  const [owner, setOwner] = useState('Unassigned')
  const [requestId] = useState(() => crypto.randomUUID())
  const [validation, setValidation] = useState('')
  const mutation = useCreateIncident()
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (mutation.isPending) return
    if (title.trim().length < 4) {
      setValidation('Use at least four characters for the incident title.')
      return
    }
    setValidation('')
    try {
      const item = await mutation.mutateAsync({
        request_id: requestId,
        title: title.trim(),
        description: description.trim(),
        service,
        priority,
        owner,
      })
      created(item)
    } catch {
      /* The mutation error is displayed alongside the form. */
    }
  }
  return (
    <Dialog title="New incident" label="Incident intake" onClose={close}>
      <form className="form modal-body" onSubmit={submit}>
        <label>
          Incident title
          <input
            autoFocus
            required
            minLength={4}
            maxLength={110}
            placeholder="e.g. Elevated checkout latency"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setValidation('')
            }}
          />
        </label>
        <div className="field-pair">
          <label>
            Service
            <Select value={service} onChange={(e) => setService(e.target.value)}>
              {workspace.services.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </label>
          <label>
            Priority
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {workspace.priorities.map((p) => (
                <option key={p} value={p}>
                  {p} · {priorityLabel[p]}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label>
          Owner
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            {workspace.owners.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </label>
        <label>
          <span>
            Description <span className="optional">(optional)</span>
          </span>
          <textarea
            maxLength={1200}
            rows={4}
            placeholder="What is affected? What have you observed?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {(validation || mutation.error) && (
          <p role="alert" className="form-error">
            {validation || mutation.error?.message}
          </p>
        )}
        <div className="form-actions">
          <button type="button" onClick={close} className="button secondary">
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating…' : 'Create incident'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function IncidentDrawer({
  workspace,
  item,
  close,
  announce,
}: Props & { item: Incident; announce: (text: string) => void }) {
  const [base, setBase] = useState(item)
  const [status, setStatus] = useState<Status>(item.status)
  const [owner, setOwner] = useState(item.owner)
  const [note, setNote] = useState('')
  const mutation = useUpdateIncident()
  const hasChange = status !== base.status || owner !== base.owner || Boolean(note.trim())
  const stale = item.version !== base.version && !mutation.isPending
  function adopt(fresh: Incident) {
    setBase(fresh)
    setStatus(fresh.status)
    setOwner(fresh.owner)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!hasChange || stale || mutation.isPending) return
    try {
      const updated = await mutation.mutateAsync({
        id: item.id,
        values: { version: base.version, status, owner, note: note.trim() },
      })
      adopt(updated)
      setNote('')
      announce('Update saved for INC-' + item.id + '.')
    } catch {
      /* Preserve the draft for a retry or conflict review. */
    }
  }
  return (
    <Dialog title={item.title} label={'INC-' + item.id} drawer onClose={close}>
      <div className="modal-body drawer-body">
        <div className="detail-badges">
          <PriorityBadge value={item.priority} />
          <StatusBadge value={item.status} />
        </div>
        <div className="detail-metadata">
          <span>
            <ServiceIcon name={item.service} />
            {item.service}
          </span>
          <span>Opened {fullTime(item.opened_at)}</span>
        </div>
        {item.description && <p className="detail-description">{item.description}</p>}
        <form onSubmit={submit} className="form response-form">
          <h3>
            <PencilLine size={17} />
            Response update
          </h3>
          <div className="field-pair">
            <label>
              Status
              <Select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {workspace.statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
            <label>
              Owner
              <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
                {workspace.owners.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
          </div>
          <label>
            <span>
              Response note <span className="optional">(optional)</span>
            </span>
            <textarea
              rows={3}
              maxLength={600}
              placeholder="Record a finding or handoff…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {mutation.error && (
            <p role="alert" className="form-error">
              {mutation.error.message}
            </p>
          )}
          {stale && (
            <div className="notice">
              A newer version is available. Your note will be kept.
              <button
                className="text-btn"
                type="button"
                onClick={() => {
                  adopt(item)
                  mutation.reset()
                }}
              >
                Load latest values
              </button>
            </div>
          )}
          <div className="form-actions">
            <button className="button primary" disabled={!hasChange || mutation.isPending || stale}>
              {mutation.isPending ? 'Saving…' : 'Save update'}
            </button>
          </div>
        </form>
        <section className="timeline">
          <h3>
            <History size={17} />
            Incident timeline
          </h3>
          <ol>
            {[...item.history].reverse().map((event, index) => (
              <li key={item.history.length - index}>
                <strong>{event.summary}</strong>
                <time dateTime={event.at}>{fullTime(event.at)}</time>
                {event.note && <p>{event.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Dialog>
  )
}
