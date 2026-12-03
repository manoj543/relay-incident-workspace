export type Status = 'Triage' | 'Investigating' | 'Monitoring' | 'Resolved'
export type Priority = 'P1' | 'P2' | 'P3' | 'P4'
export interface IncidentEvent {
  at: string
  status: Status | null
  summary: string
  note: string
}
export interface Incident {
  id: number
  title: string
  description: string
  service: string
  priority: Priority
  status: Status
  owner: string
  opened_at: string
  resolved_at: string | null
  version: number
  history: IncidentEvent[]
}
export interface Workspace {
  incidents: Incident[]
  services: string[]
  statuses: Status[]
  owners: string[]
  priorities: Priority[]
}
export interface NewIncident {
  request_id: string
  title: string
  description: string
  service: string
  priority: Priority
  owner: string
}
export interface IncidentUpdate {
  version: number
  status: Status
  owner: string
  note: string
}
export const priorityLabel: Record<Priority, string> = {
  P1: 'Critical',
  P2: 'High',
  P3: 'Medium',
  P4: 'Low',
}
