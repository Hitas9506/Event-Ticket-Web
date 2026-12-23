from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db, transaction_lock, with_row_lock
from app.core.security import require_admin
from app.modules.bookings.models import Booking
from app.modules.bookings.service import expire_stale_bookings
from app.modules.events.models import Event, TicketHold
from app.modules.events.schemas import EventIn, EventOut
from app.modules.venues.models import Venue

router = APIRouter(prefix="/events", tags=["events"])


def _validate_venue_and_capacity(db: Session, venue_id: int | None, total_tickets: int) -> None:
    if venue_id is None:
        return
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy địa điểm")
    if venue.capacity is not None and total_tickets > venue.capacity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tổng số vé ({total_tickets}) vượt quá sức chứa của địa điểm ({venue.capacity})",
        )


@router.get("", response_model=list[EventOut])
def list_events(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    expire_stale_bookings(db)
    rows = db.scalars(select(Event).order_by(Event.id).offset(offset).limit(limit)).all()
    return [EventOut.model_validate(r) for r in rows]


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, db: Annotated[Session, Depends(get_db)]):
    expire_stale_bookings(db, event_id=event_id)
    ev = db.get(Event, event_id)
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")
    return EventOut.model_validate(ev)


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin)])
def create_event(payload: EventIn, db: Annotated[Session, Depends(get_db)]):
    _validate_venue_and_capacity(db, payload.venueId, payload.totalTickets)
    ev = Event(
        title=payload.title.strip(),
        location=payload.location.strip(),
        ticket_price=Decimal(str(payload.ticketPrice)),
        description=payload.description.strip(),
        venue_id=payload.venueId,
        start_at=payload.startAt,
        end_at=payload.endAt,
        total_tickets=payload.totalTickets,
        available_tickets=payload.totalTickets,
        status=payload.status,
        image_url=payload.imageUrl,
        category=payload.category,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return EventOut.model_validate(ev)


@router.put("/{event_id}", response_model=EventOut, dependencies=[Depends(require_admin)])
def update_event(event_id: int, payload: EventIn, db: Annotated[Session, Depends(get_db)]):
    _validate_venue_and_capacity(db, payload.venueId, payload.totalTickets)
    expire_stale_bookings(db, event_id=event_id)

    with transaction_lock(db):
        ev = db.scalar(with_row_lock(select(Event).where(Event.id == event_id), db))
        if not ev:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

        used_tickets = ev.total_tickets - ev.available_tickets
        if payload.totalTickets < used_tickets:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Không thể giảm tổng số vé xuống dưới số vé đã bán/đang giữ ({used_tickets})",
            )

        ev.title = payload.title.strip()
        ev.location = payload.location.strip()
        ev.ticket_price = Decimal(str(payload.ticketPrice))
        ev.description = payload.description.strip()
        ev.venue_id = payload.venueId
        ev.start_at = payload.startAt
        ev.end_at = payload.endAt
        ev.total_tickets = payload.totalTickets
        ev.available_tickets = payload.totalTickets - used_tickets
        ev.status = payload.status
        if payload.imageUrl is not None:
            ev.image_url = payload.imageUrl
        if payload.category is not None:
            ev.category = payload.category

        db.commit()
        db.refresh(ev)
        return EventOut.model_validate(ev)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_event(event_id: int, db: Annotated[Session, Depends(get_db)]):
    ev = db.get(Event, event_id)
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    booking_count = db.scalar(select(func.count(Booking.id)).where(Booking.event_id == event_id)) or 0
    if booking_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa sự kiện đã có đơn đặt vé",
        )

    db.execute(delete(TicketHold).where(TicketHold.event_id == event_id))
    db.delete(ev)
    db.commit()
