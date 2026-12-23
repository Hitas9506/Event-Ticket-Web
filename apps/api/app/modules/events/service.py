from sqlalchemy import case, update
from sqlalchemy.orm import Session

from app.modules.events.models import Event, TicketHold


def hold_tickets(db: Session, event_id: int, quantity: int, booking_ref: str) -> Event | None:
    """Atomically decrement available_tickets with idempotency via TicketHold."""
    existing = db.get(TicketHold, booking_ref)
    if existing and existing.state == "held":
        return db.get(Event, event_id)

    stmt = (
        update(Event)
        .where(
            Event.id == event_id,
            Event.status == "OPEN",
            Event.available_tickets >= quantity,
        )
        .values(available_tickets=Event.available_tickets - quantity)
    )
    res = db.execute(stmt)
    if res.rowcount == 0:
        return None

    if existing:
        existing.state = "held"
        existing.quantity = quantity
    else:
        db.add(TicketHold(booking_ref=booking_ref, event_id=event_id, quantity=quantity, state="held"))
    db.flush()
    return db.get(Event, event_id)


def release_tickets(db: Session, event_id: int, booking_ref: str) -> None:
    """Idempotently and atomically release previously held tickets back to available_tickets."""
    hold = db.get(TicketHold, booking_ref)
    if not hold or hold.state != "held":
        return

    res = db.execute(
        update(TicketHold)
        .where(TicketHold.booking_ref == booking_ref, TicketHold.state == "held")
        .values(state="released")
    )
    if res.rowcount == 0:
        return

    db.execute(
        update(Event)
        .where(Event.id == event_id)
        .values(
            available_tickets=case(
                (Event.available_tickets + hold.quantity > Event.total_tickets, Event.total_tickets),
                else_=Event.available_tickets + hold.quantity,
            )
        )
    )
    db.flush()
