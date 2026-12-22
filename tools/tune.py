"""Work out the tuned constants in h2air/model.py from kerosene aircraft 3, 6 and 8 (and the tank from aircraft B).

Run from the repository root:  python tools/tune.py
It prints the constants and how well one value fits all three aircraft. Copy them into model.py by hand.
"""
import sys
from math import pi, sqrt
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from h2air import model as m
from h2air.lockheed import AIRCRAFT, DRAG_POINTS

KERO = [AIRCRAFT[k] for k in "368"]
# printed tail areas (whole, ft2) and wetted areas from the CR-144935 geometry pages
GEO = {"3": (132.66, 125.38, 1602.8, 4077.0, 2.04 * (94.25 + 125.38), 632.44),
       "6": (296.30, 221.56, 2782.1, 7580.0, 2.04 * (203.11 + 221.56), 1034.05),
       "8": (757.05, 762.62, 13482.9, 14435.0, 2.04 * (611.94 + 762.62), 3163.69)}


def shape(k):
    a, g = AIRCRAFT[k], GEO[k]
    b = sqrt(a["AR"] * a["S"])
    root = 2 * a["S"] / (b * 1.3)
    return {"S": a["S"], "AR": a["AR"], "D": (a["width"] + a["depth"]) / 2, "length": a["length"],
            "mac": 2 / 3 * root * 1.39 / 1.3, "wet_wing": g[2], "wet_body": g[3], "wet_tail": g[4], "wet_pods": g[5],
            "pod_length": 0.213 * a["thrust"] ** 0.45}


def fit(name, pairs):
    r = np.array([p / q for p, q in pairs])
    k = float(np.exp(np.log(r).mean()))
    print(f"{name:14s} {k:10.4g}   each aircraft / fit: " + "  ".join(f"{x / k:.3f}" for x in r))
    return k


def polar(x):
    m.K_DRAG = x[0]
    return [m.drag(shape(k), W, h, M) / ld - 1 for k, h, M, W, ld in DRAG_POINTS]


def main():
    s = least_squares(polar, [1.2])
    print("K_DRAG %.3f   largest error %.1f%%, rms %.1f%%" % (s.x[0], 100 * max(abs(s.fun)), 100 * np.sqrt(np.mean(s.fun ** 2))))
    m.K_WING = 1.0
    for part in (0.0, 0.25, 0.5, 0.75, 1.0):
        fit(f"wing, relief {part}", [(a["wing"], m.wing_weight(a["gross"], a["S"], a["AR"], a["engines"], min(part * a["mission_fuel"] / a["gross"], 1))) for a in KERO])
    fit("K_TAIL", [(AIRCRAFT[k]["tail"], 0.53 * GEO[k][0] * AIRCRAFT[k]["gross"] ** 0.2 * 0.8 + 0.32 * AIRCRAFT[k]["gross"] ** 0.3 * 0.8 * GEO[k][1] ** 0.85) for k in "368"])
    fit("K_BODY", [(a["body"], 1.35 * (a["length"] * (a["width"] + a["depth"]) / 2) ** 1.28) for a in KERO])
    # weight at the first landing; aircraft 8 lands after its first 5000 nmi leg, CR-144935 mission page
    landing = [KERO[0]["gross"] - KERO[0]["block_fuel"], KERO[1]["gross"] - KERO[1]["block_fuel"], 730429]
    p, c = np.polyfit(np.log(landing), np.log([a["gear"] for a in KERO]), 1)
    print(f"GEAR_POWER {p:.3f}")
    fit("K_GEAR", [(a["gear"], w ** round(p, 3)) for a, w in zip(KERO, landing)])
    fit("K_PROPULSION", [(sum(a[p] for p in "nacelles engine intake exhaust oil engine_controls starting".split()), a["thrust"] * a["engines"]) for a in KERO])
    fit("K_PLUMBING", [(a["plumbing"], a["mission_fuel"] ** 0.48) for a in KERO])
    fit("tanks/fuel", [(a["tanks"], a["mission_fuel"]) for a in KERO])
    fit("K_CONTROLS", [(a["controls"] + a["hydraulics"], a["S"]) for a in KERO])
    rest = [sum(a[p] for p in "instruments electrical electronics furnishings air_conditioning anti_ice apu operational".split()) + a["standard"] - 0.025 * a["mission_fuel"] for a in KERO]
    b, c = np.polyfit([a["pax"] for a in KERO], rest, 1)
    print(f"SYSTEMS_FIXED {c:.0f}  SYSTEMS_SEAT {b:.2f}  ", [round((c + b * a["pax"]) / r, 3) for a, r in zip(KERO, rest)])
    fit("TAIL_H", [(GEO[k][0] * shape(k)["length"], shape(k)["S"] * shape(k)["mac"]) for k in "368"])
    fit("TAIL_V", [(GEO[k][1] * shape(k)["length"], shape(k)["S"] * sqrt(shape(k)["S"] * shape(k)["AR"])) for k in "368"])
    fit("CRUISE_THRUST", [(g / a["LD"] / (a["thrust"] * a["engines"]), m.atmosphere(a["altitude"])[2] / 1.225)
                          for a, g in zip(KERO, (104446, 207765, 957290))])
    fit("FIELD, 4 eng.", [(a["field"], (a["gross"] / a["S"]) * a["gross"] / a["thrust"] / 4) for a in KERO[1:]])
    fit("FIELD, 2 eng.", [(a["field"], (a["gross"] / a["S"]) * a["gross"] / a["thrust"] / 2) for a in KERO[:1]])
    fit("FUEL_VOLUME", [(v, a["S"] ** 1.5 * m.TC / sqrt(a["AR"])) for a, v in zip(KERO, (428.4, 1074.9, 9372.8))])
    B = AIRCRAFT["B"]
    vol, _, area = m.tank(B["mission_fuel"], (B["width"] + B["depth"]) / 2, 0.5)
    print("From hydrogen aircraft B: TANK_SHELL %.3f  TANK_COVER %.2f  (tank area %.0f ft2)" % (B["tanks"] / vol, B["insulation"] / area - m.FOAM_DENSITY * 0.5, area))


if __name__ == "__main__":
    main()
