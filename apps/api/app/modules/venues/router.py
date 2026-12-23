from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.modules.events.models import Event
from app.modules.venues.models import Venue
from app.modules.venues.schemas import VenueIn, VenueOut

router = APIRouter(prefix="/venues", tags=["venues"])


@router.get("", response_model=list[VenueOut])
def list_venues(
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    rows = db.scalars(select(Venue).order_by(Venue.id).offset(offset).limit(limit)).all()
    return [VenueOut.model_validate(r) for r in rows]


@router.get("/{venue_id}", response_model=VenueOut)
def get_venue(venue_id: int, db: Annotated[Session, Depends(get_db)]):
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy địa điểm")
    return VenueOut.model_validate(venue)


@router.post("", response_model=VenueOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin)])
def create_venue(payload: VenueIn, db: Annotated[Session, Depends(get_db)]):
    venue = Venue(
        name=payload.name.strip(),
        city=payload.city,
        address=payload.address,
        capacity=payload.capacity,
        image_url=payload.imageUrl,
    )
    db.add(venue)
    db.commit()
    db.refresh(venue)
    return VenueOut.model_validate(venue)


@router.put("/{venue_id}", response_model=VenueOut, dependencies=[Depends(require_admin)])
def update_venue(venue_id: int, payload: VenueIn, db: Annotated[Session, Depends(get_db)]):
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy địa điểm")

    if payload.capacity is not None:
        max_tickets = db.scalar(select(func.max(Event.total_tickets)).where(Event.venue_id == venue_id))
        if max_tickets is not None and payload.capacity < max_tickets:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Sức chứa ({payload.capacity}) không thể nhỏ hơn tổng số vé của sự kiện đang dùng địa điểm ({max_tickets})",
            )

    venue.name = payload.name.strip()
    venue.city = payload.city
    venue.address = payload.address
    venue.capacity = payload.capacity
    venue.image_url = payload.imageUrl
    db.commit()
    db.refresh(venue)
    return VenueOut.model_validate(venue)


@router.delete("/{venue_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_venue(venue_id: int, db: Annotated[Session, Depends(get_db)]):
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy địa điểm")

    event_count = db.scalar(select(func.count(Event.id)).where(Event.venue_id == venue_id)) or 0
    if event_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa địa điểm đang có sự kiện sử dụng",
        )

    db.delete(venue)
    db.commit()
