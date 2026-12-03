from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class Status(StrEnum):
    triage = "Triage"
    investigating = "Investigating"
    monitoring = "Monitoring"
    resolved = "Resolved"


class Priority(StrEnum):
    critical = "P1"
    high = "P2"
    medium = "P3"
    low = "P4"


class Service(StrEnum):
    payments = "Payments API"
    events = "Event stream"
    search = "Search index"
    identity = "Identity"
    notifications = "Notifications"


class Owner(StrEnum):
    unassigned = "Unassigned"
    maya = "Maya Chen"
    arun = "Arun Rao"
    isha = "Isha Patel"
    sam = "Sam Rivera"


Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=4, max_length=110)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1200)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=600)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NewIncident(Input):
    request_id: UUID
    title: Title
    description: Description = ""
    priority: Priority
    service: Service
    owner: Owner = Owner.unassigned


class Update(Input):
    version: int = Field(ge=1)
    status: Status
    owner: Owner
    note: Note = ""


class Event(BaseModel):
    at: str
    status: Status | None = None
    summary: str
    note: str = ""


class Incident(BaseModel):
    id: int
    title: str
    description: str
    priority: Priority
    service: Service
    status: Status
    owner: Owner
    opened_at: str
    resolved_at: str | None = None
    version: int = 1
    history: list[Event]


class Workspace(BaseModel):
    incidents: list[Incident]
    services: list[Service]
    statuses: list[Status]
    owners: list[Owner]
    priorities: list[Priority]
