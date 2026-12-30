"""The services offered besides stays, in one list.

Each service has a key, a name in the four languages, an icon key for the frontend,
a status ("live" or "soon") and a booking pattern:
- "days": a listing is booked from one date to another (car rental)
- "ride": one trip from A to B at a time (transport)
- "slot": half or a whole day on one date (tourist guides)
- "ticket": seats on one date (events)
- "table": seats at one time on a date (restaurants)
- "trip": a plan made of other bookings (trip planner)

A live service registers a pydantic model that checks the `attributes` of its
listings (see cars.py), so the generic tables in models.py work for every service.
"""

from dataclasses import dataclass, field

from pydantic import BaseModel, ValidationError


def _t(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


# These take many requests on one day (seats and times are counted when asking), so one "yes" never closes the date.
SHARED_DAY = ("ride", "ticket", "table")


@dataclass
class Service:
    key: str
    name: dict
    icon: str
    status: str  # live or soon
    pattern: str  # days, ride, slot or trip
    about: dict = field(default_factory=dict)
    attributes: type[BaseModel] | None = None  # set by the service's module when it is built

    def public(self) -> dict:
        return {"key": self.key, "name": self.name, "about": self.about, "icon": self.icon,
                "status": self.status, "pattern": self.pattern}


SERVICES: dict[str, Service] = {
    s.key: s
    for s in [
        Service("car_rental", _t("Car rental", "تأجير سيارات", "Location de voitures", "Autovermietung"), "car", "live", "days",
                _t("With or without a driver, delivered to the airport or your stay.",
                   "مع سائق أو بدونه، توصيل إلى المطار أو إلى مكان إقامتك.",
                   "Avec ou sans chauffeur, livrée à l'aéroport ou à votre logement.",
                   "Mit oder ohne Fahrer, geliefert zum Flughafen oder zu Ihrer Unterkunft.")),
        Service("transport", _t("Transport", "نقل وتوصيل", "Transport", "Transfer"), "transport", "live", "ride",
                _t("Airport pick-ups and rides anywhere in Syria.", "استقبال من المطار وتوصيل إلى أي مكان في سوريا.",
                   "Accueil à l'aéroport et trajets partout en Syrie.", "Flughafenabholung und Fahrten überall in Syrien.")),
        Service("guides", _t("Tourist guides", "مرشدون سياحيون", "Guides touristiques", "Reiseführer"), "guide", "live", "slot",
                _t("Local guides for old cities, castles and ruins.", "مرشدون محليون للمدن القديمة والقلاع والآثار.",
                   "Des guides locaux pour les vieilles villes, châteaux et ruines.", "Örtliche Guides für Altstädte, Burgen und Ruinen.")),
        Service("events", _t("Events", "فعاليات", "Événements", "Veranstaltungen"), "ticket", "live", "ticket",
                _t("Concerts, heritage nights, food fairs and festivals, with tickets.",
                   "حفلات وسهرات تراثية ومعارض أكل ومهرجانات، مع التذاكر.",
                   "Concerts, soirées patrimoine, foires gourmandes et festivals, avec billets.",
                   "Konzerte, Kulturabende, Essensmärkte und Festivals, mit Tickets.")),
        Service("restaurants", _t("Restaurants", "مطاعم", "Restaurants", "Restaurants"), "table", "live", "table",
                _t("Reserve a table. Nothing to pay until you eat.", "احجز طاولة. ما بتدفع شي قبل ما تاكل.",
                   "Réservez une table. Rien à payer avant le repas.", "Reservieren Sie einen Tisch. Bezahlt wird erst beim Essen.")),
        Service("trip_planner", _t("Book a trip", "خطّط رحلتك", "Réserver un voyage", "Reise buchen"), "trip", "live", "trip",
                _t("A stay, a car or driver and a guide, planned together.", "إقامة وسيارة أو سائق ومرشد، في خطة واحدة.",
                   "Un logement, une voiture ou un chauffeur et un guide, organisés ensemble.",
                   "Unterkunft, Auto oder Fahrer und Guide, zusammen geplant.")),
        Service("medical", _t("Medical trips", "رحلات علاجية", "Voyages médicaux", "Medizinreisen"), "medical", "live", "trip",
                _t("Treatment, a stay near the clinic and the rides, with one total.", "العلاج وإقامة قرب العيادة والمواصلات، بمبلغ إجمالي واحد.",
                   "Le soin, un logement près de la clinique et les trajets, avec un seul total.",
                   "Behandlung, Unterkunft nahe der Klinik und die Fahrten, mit einer Gesamtsumme.")),
    ]
}


def register_attributes(key: str, model: type[BaseModel]) -> None:
    SERVICES[key].attributes = model


def validate_attributes(key: str, data: dict) -> dict:
    """The attributes as stored, or ValueError when they don't fit the service."""
    service = SERVICES.get(key)
    if service is None or service.status != "live" or service.attributes is None:
        raise ValueError("service_not_live")
    try:
        return service.attributes.model_validate(data).model_dump(mode="json")  # dates as text, for the JSON column
    except ValidationError as error:
        raise ValueError("bad_attributes") from error
