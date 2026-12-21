"""Providers' own listings for a service: list, add, edit, publish, unpublish, delete.

Used by transport and guides (car rental has the same routes in cars.py). Any host can
offer services; a listing starts as a draft, and publishing needs a verified phone and
a complete listing, like places to stay.
"""

import secrets
from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import delete as sql_delete, func, select
from sqlalchemy.orm import Session

from ...auth import require_host
from ...db import get_db
from ...locations import approx_location
from ...models import User
from .models import ServiceBooking, ServiceListing
from .registry import validate_attributes

LANGS = ("en", "ar", "fr", "de")


def _bookable(service: str, listing: ServiceListing) -> bool:
    """Could a guest ever book this? A driver needs at least one price; an event needs a date that is still ahead (BE5-15)."""
    a = listing.attributes or {}
    if service == "transport":
        return bool(a.get("airport_prices") or a.get("city_prices") or a.get("in_city_price"))
    if service == "events":
        from datetime import timedelta

        from ...clock import syria_today
        from .events import AHEAD, occurrences

        return bool(occurrences(a, syria_today(), syria_today() + timedelta(days=AHEAD * 3)))
    return True


def add_provider_routes(router: APIRouter, *, service: str, path: str, id_prefix: str, body: type[BaseModel],
                        attributes: type[BaseModel], out: Callable, default_title: Callable[[dict, User], str],
                        price: Callable[[dict], int | None] = lambda data: None) -> None:
    """Add /api/provider/{path} routes for one service.

    body: what the provider sends (the attributes plus title, about, area, city);
    out(db, listing): what is sent back; default_title(data, host): the name when none is written.
    """
    not_found = f"{service}_not_found"

    def own(db: Session, listing_id: str, host: User) -> ServiceListing:
        listing = db.get(ServiceListing, listing_id)
        if listing is None or listing.service != service:
            raise HTTPException(404, not_found)
        if listing.owner_id != host.id:
            raise HTTPException(403, "not_yours")
        return listing

    def apply(listing: ServiceListing, data: BaseModel, host: User) -> None:
        values = data.model_dump()
        listing.attributes = validate_attributes(service, {key: values[key] for key in attributes.model_fields})
        title = values["title"] or {lang: default_title(values, host) for lang in LANGS}
        listing.title, listing.about, listing.area, listing.city = title, values["about"], values["area"], values["city"]
        listing.price = price(values)
        listing.lat, listing.lng = approx_location(listing.id, listing.city, listing.area)

    def respond(db: Session, listing: ServiceListing):
        return out(db, listing, draft=True)

    @router.get(f"/provider/{path}")
    def mine(db: Session = Depends(get_db), host: User = Depends(require_host)):
        query = select(ServiceListing).where(ServiceListing.service == service, ServiceListing.owner_id == host.id)
        return [respond(db, row) for row in db.scalars(query.order_by(ServiceListing.created_at))]

    @router.post(f"/provider/{path}", status_code=201)
    def add(data: body, db: Session = Depends(get_db), host: User = Depends(require_host)):
        position = (db.scalar(select(func.max(ServiceListing.position))) or 0) + 1
        listing = ServiceListing(id=f"{id_prefix}-{secrets.token_hex(6)}", service=service, owner_id=host.id,
                                 status="draft", position=position)
        apply(listing, data, host)
        db.add(listing)
        db.commit()
        return respond(db, listing)

    @router.get(f"/provider/{path}/{{listing_id}}")
    def get_one(listing_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
        return respond(db, own(db, listing_id, host))

    @router.patch(f"/provider/{path}/{{listing_id}}")
    def edit(listing_id: str, data: body, db: Session = Depends(get_db), host: User = Depends(require_host)):
        listing = own(db, listing_id, host)
        apply(listing, data, host)
        db.commit()
        return respond(db, listing)

    @router.post(f"/provider/{path}/{{listing_id}}/publish")
    def publish(listing_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
        listing = own(db, listing_id, host)
        if listing.status == "suspended":
            raise HTTPException(403, "suspended")
        if not listing.city or not _bookable(service, listing):
            raise HTTPException(400, "incomplete")
        if not host.phone_verified:
            raise HTTPException(400, "phone_not_verified")
        if service in ("transport", "guides"):  # drivers and guides need the verified tick; event organizers don't yet
            from ..verification import require_verified

            require_verified(db, host, "driver" if service == "transport" else "guide")
        listing.status = "live"
        db.commit()
        return respond(db, listing)

    @router.post(f"/provider/{path}/{{listing_id}}/unpublish")
    def unpublish(listing_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
        listing = own(db, listing_id, host)
        if listing.status == "live":
            listing.status = "draft"
            db.commit()
        return respond(db, listing)

    @router.delete(f"/provider/{path}/{{listing_id}}", status_code=204)
    def delete(listing_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
        listing = own(db, listing_id, host)
        if db.scalar(select(func.count()).where(ServiceBooking.listing_id == listing.id)):
            raise HTTPException(409, "has_bookings")
        from ..reports import Report

        db.execute(sql_delete(Report).where(Report.place_id == listing.id))  # else the dashboard counts reports nobody can open
        db.delete(listing)
        db.commit()
        return Response(status_code=204)
