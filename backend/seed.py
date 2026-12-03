"""Fictional incidents dated relative to the first visit to a workspace."""

from datetime import datetime, timedelta

from .models import Event, Incident, Owner, Priority, Service, Status


def stamp(value: datetime) -> str:
    return value.isoformat(timespec="seconds").replace("+00:00", "Z")


# Most recent first. Minutes since detection keep the scenario useful on any day.
ACTIVE = [
    (
        "Checkout authorization timeouts",
        "Payment authorization is timing out for a subset of checkout requests. Compare gateway latency across regions.",
        Service.payments,
        Priority.critical,
        Status.investigating,
        Owner.maya,
        48,
    ),
    (
        "Consumer lag on order events",
        "The order enrichment consumer is behind its usual processing window. Inspect partition offsets and downstream write latency.",
        Service.events,
        Priority.high,
        Status.investigating,
        Owner.arun,
        135,
    ),
    (
        "New products missing from search",
        "Items published this morning have not appeared in search. Check the catalog indexing backlog.",
        Service.search,
        Priority.high,
        Status.triage,
        Owner.unassigned,
        255,
    ),
    (
        "Delayed receipt delivery",
        "Email receipts are arriving late. The delivery provider recovered and the backlog is draining.",
        Service.notifications,
        Priority.medium,
        Status.monitoring,
        Owner.isha,
        490,
    ),
    (
        "Duplicate payment callbacks",
        "Some completed payments generated a second callback. A deduplication change is under observation.",
        Service.payments,
        Priority.high,
        Status.monitoring,
        Owner.sam,
        1560,
    ),
    (
        "Index refresh exceeds time budget",
        "The incremental refresh takes longer than its five-minute budget during catalog imports.",
        Service.search,
        Priority.medium,
        Status.investigating,
        Owner.maya,
        2970,
    ),
    (
        "Dispatch queue growing",
        "The outbound notification queue is accumulating work during the evening batch.",
        Service.notifications,
        Priority.medium,
        Status.triage,
        Owner.unassigned,
        4480,
    ),
    (
        "Slow event replay",
        "Replaying archived order events is taking longer than the recovery target.",
        Service.events,
        Priority.low,
        Status.monitoring,
        Owner.arun,
        5810,
    ),
]

ARCHIVE = [
    ("Webhook acknowledgement delay", Service.payments),
    ("Catalog alias out of sync", Service.search),
    ("Login callback retries", Service.identity),
    ("Shipping update backlog", Service.notifications),
    ("Order projection lag", Service.events),
    ("Payment settlement delay", Service.payments),
    ("Search suggestion latency", Service.search),
    ("Token refresh slowdown", Service.identity),
    ("Receipt template fallback", Service.notifications),
    ("Partition reassignment delay", Service.events),
    ("Refund status mismatch", Service.payments),
    ("Catalog ranking drift", Service.search),
    ("Sign-in session expiry", Service.identity),
    ("Email delivery retries", Service.notifications),
    ("Order event replay delay", Service.events),
    ("Checkout provider retries", Service.payments),
    ("Search cache eviction spike", Service.search),
    ("Identity lookup latency", Service.identity),
    ("Push delivery backlog", Service.notifications),
    ("Consumer checkpoint delay", Service.events),
    ("Reconciliation job timeout", Service.payments),
    ("Search shard imbalance", Service.search),
    ("Session renewal errors", Service.identity),
    ("Delivery confirmation lag", Service.notifications),
    ("Event batch duplicates", Service.events),
    ("Billing export delay", Service.payments),
    ("Index rollover timeout", Service.search),
    ("Identity sync backlog", Service.identity),
]
ARCHIVE_AGES_HOURS = [
    2,
    6,
    19,
    21,
    24,
    29,
    30,
    49,
    57,
    74,
    78,
    81,
    89,
    93,
    116,
    122,
    126,
    130,
    151,
    153,
    169,
    188,
    192,
    212,
    241,
    255,
    282,
    308,
]


def seed(now: datetime) -> list[Incident]:
    records = []
    for index, (title, detail, service, priority, status, owner, minutes) in enumerate(ACTIVE):
        opened = now - timedelta(minutes=minutes)
        events = [Event(at=stamp(opened), summary="Incident opened")]
        if status != Status.triage:
            events.append(
                Event(
                    at=stamp(opened + timedelta(minutes=18)),
                    summary=f"Status changed to {status}",
                    status=status,
                )
            )
        records.append(
            Incident(
                id=1048 - index,
                title=title,
                description=detail,
                priority=priority,
                service=service,
                status=status,
                owner=owner,
                opened_at=stamp(opened),
                history=events,
            )
        )
    owners = [Owner.maya, Owner.arun, Owner.isha, Owner.sam]
    for index, ((title, service), age) in enumerate(zip(ARCHIVE, ARCHIVE_AGES_HOURS, strict=True)):
        opened = now - timedelta(hours=age)
        duration = timedelta(minutes=[46, 94, 70, 180, 215, 45, 132][index % 7])
        closed = min(now, opened + duration)
        records.append(
            Incident(
                id=1040 - index,
                title=title,
                description=f"The on-call team investigated {title.lower()} and verified recovery.",
                priority=[Priority.medium, Priority.high, Priority.low][index % 3],
                service=service,
                status=Status.resolved,
                owner=owners[index % 4],
                opened_at=stamp(opened),
                resolved_at=stamp(closed),
                history=[
                    Event(at=stamp(opened), summary="Incident opened"),
                    Event(
                        at=stamp(closed),
                        summary="Status changed to Resolved",
                        status=Status.resolved,
                        note="Service behaviour returned to its usual range.",
                    ),
                ],
            )
        )
    return records
