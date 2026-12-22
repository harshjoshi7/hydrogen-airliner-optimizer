"""Missions of the Lockheed aircraft in the form model.size() takes."""
from .lockheed import AIRCRAFT

PRINTED_RESERVE = {"7": (115, 400, 60), "8": (140, 400, 60)}   # CR-144935 mission pages


def reserve_rule(range_nmi, legs=1):
    """Airline reserve rules as flown in the printouts: extra cruise minutes, diversion nmi, hold minutes."""
    if legs > 1:
        return 0.1 * legs * range_nmi / 480 * 60, 400, 60
    if range_nmi <= 3500:
        return 60, 200, 6
    return 0.1 * range_nmi / 480 * 60, 200, 30


def mission(k):
    a = AIRCRAFT[k]
    return {"fuel": a["fuel"], "pax": a["pax"], "payload": a["payload"], "range": a["range"], "legs": a["legs"], "M": 0.85,
            "engines": a["engines"], "width": (a["width"] + a["depth"]) / 2, "abreast": a["abreast"], "decks": 2 if a["abreast"] > 10 else 1,
            "field": 12000 if a["legs"] > 1 else 8000, "reserve": PRINTED_RESERVE.get(k) or reserve_rule(a["range"], a["legs"])}


def new_mission(fuel, pax, range_nmi, M=0.85, field=8000, tank_factor=1.0, foam_factor=1.0):
    """Mission for any airliner between 100 and 450 seats, with the Lockheed fuselage cross-section nearest in size."""
    if pax <= 160:
        body = {"width": 13.33, "abreast": 6, "decks": 1, "engines": 2}
    elif pax <= 260:
        body = {"width": 20.08, "abreast": 8, "decks": 1, "engines": 4}
    elif fuel == "LH2":
        body = {"width": 23.63, "abreast": 16, "decks": 2, "engines": 4}
    else:
        body = {"width": 21.46, "abreast": 12, "decks": 2, "engines": 4}
    return dict(body, fuel=fuel, pax=pax, payload=220 * pax, range=range_nmi, legs=1, M=M, field=field,
                reserve=reserve_rule(range_nmi), tank_factor=tank_factor, foam_factor=foam_factor)
