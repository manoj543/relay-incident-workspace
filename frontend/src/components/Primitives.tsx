import {
  Activity,
  Bell,
  ChevronDown,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CreditCard,
  Fingerprint,
  Layers3,
  Search,
  Waves,
  X,
} from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode, type SelectHTMLAttributes } from 'react'
import type { Priority, Status } from '../lib/types'
import { priorityLabel } from '../lib/types'

const statusIcons = {
  Triage: CircleDashed,
  Investigating: CircleDot,
  Monitoring: Activity,
  Resolved: CircleCheck,
}
export const serviceIcons = {
  'Payments API': CreditCard,
  'Event stream': Waves,
  'Search index': Search,
  Identity: Fingerprint,
  Notifications: Bell,
}
export function ServiceIcon({ name, size = 17 }: { name: string; size?: number }) {
  const Icon = serviceIcons[name as keyof typeof serviceIcons] || Layers3
  return <Icon size={size} aria-hidden="true" />
}
export function StatusIcon({ value }: { value: Status }) {
  const Icon = statusIcons[value] || Circle
  return <Icon size={14} aria-hidden="true" />
}
export function StatusBadge({ value }: { value: Status }) {
  return (
    <span className={'status status-' + value.toLowerCase()}>
      <StatusIcon value={value} />
      {value}
    </span>
  )
}
export function PriorityBadge({ value }: { value: Priority }) {
  return (
    <span className={'priority priority-' + value.toLowerCase()}>
      <span>{value}</span> {priorityLabel[value]}
    </span>
  )
}
export function Owner({ name }: { name: string }) {
  const initials =
    name === 'Unassigned'
      ? '–'
      : name
          .split(' ')
          .map((word) => word[0])
          .join('')
  return (
    <span className="owner">
      <span aria-hidden="true" className={'avatar avatar-' + name.split(' ')[0].toLowerCase()}>
        {initials}
      </span>
      {name}
    </span>
  )
}
export function Select({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select-wrap">
      <select {...props}>{children}</select>
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  )
}
export function Dialog({
  title,
  label,
  drawer,
  onClose,
  children,
}: {
  title: string
  label?: string
  drawer?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const el = ref.current!
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    el.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = before
      if (previous?.isConnected) previous.focus()
      else document.getElementById('main-heading')?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={drawer ? 'dialog drawer' : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect()
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose()
        }
      }}
    >
      <div className="dialog-head">
        <div>
          {label && <div className="dialog-label">{label}</div>}
          <h2 id={titleId}>{title}</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
