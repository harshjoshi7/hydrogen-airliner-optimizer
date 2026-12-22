"""Independent cross-check of single formulas against AeroSandbox (development only: pip install aerosandbox).

Run from the repository root:  python tools/compare_aerosandbox.py
"""
import sys
from math import log10, radians, sqrt
from pathlib import Path

import aerosandbox as asb
import numpy as np
from aerosandbox.library.aerodynamics import Cf_flat_plate, mach_crit_Korn, oswalds_efficiency
from aerosandbox.library.weights import torenbeek_weights as torenbeek
from scipy.optimize import brentq

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from h2air import model as m                                                  # noqa: E402
from h2air.lockheed import AIRCRAFT                                           # noqa: E402

LB, FT = 0.45359237, 0.3048
out = ["# Cross-check against AeroSandbox " + asb.__version__, "",
       "Written by `python tools/compare_aerosandbox.py`. AeroSandbox is not used by the project itself.", ""]
rows = []
for h in (0, 20000, 35000, 42000):
    a = asb.Atmosphere(altitude=h * FT, method="isa")
    T, p, rho, c = m.atmosphere(h)
    rows.append((f"Air density at {h:,} ft, kg/m³", rho, float(a.density())))
rows.append(("Speed of sound at 35,000 ft, m/s", m.atmosphere(35000)[3], float(asb.Atmosphere(altitude=35000 * FT, method="isa").speed_of_sound())))
for Re in (1e7, 1e8, 4e8):
    # friction(L, rho, V, mu, M) at Mach 0 with rho V L / mu = Re
    rows.append((f"Turbulent skin friction × 1000 at Reynolds number {Re:.0e}", 1000 * m.friction(1 / FT, 1, Re, 1, 0), 1000 * float(Cf_flat_plate(Re, "turbulent"))))
k = np.cos(m.SWEEP)
CL = 0.5
rows.append(("Drag-divergence onset Mach number, lift coefficient 0.5", 0.95 / k - m.TC / k ** 2 - CL / (10 * k ** 3) - 0.1077,
             float(mach_crit_Korn(CL=CL, t_over_c=m.TC, sweep=30, kappa_A=0.95))))
rows.append(("Span efficiency, aspect ratio 10 (tuned value against estimate)", m.OSWALD, float(oswalds_efficiency(0.3, 10, 30, 0.13))))
for key in "368":
    a = AIRCRAFT[key]
    b = sqrt(a["AR"] * a["S"]) * FT
    root = 2 * a["S"] * FT ** 2 / (b * 1.3)
    shift = 0.25 * root + b / 2 * np.tan(radians(30)) - 0.25 * 0.3 * root
    foil = asb.Airfoil("naca0010")
    wing = asb.Wing(symmetric=True, xsecs=[asb.WingXSec([0, 0, 0], root, airfoil=foil), asb.WingXSec([shift, b / 2, 0], 0.3 * root, airfoil=foil)])
    W = a["gross"] * LB
    mine = m.wing_weight(a["gross"], a["S"], a["AR"], a["engines"], m.WING_FUEL_RELIEF * a["mission_fuel"] / a["gross"])
    w = float(torenbeek.mass_wing_simple(wing, W, m.ULTIMATE, W * 0.8)) / LB
    rows.append((f"Wing weight of aircraft {key}, lb (Torenbeek formula; printed {a['wing']:,})", mine, w))
out += ["| Quantity | This project | AeroSandbox | Difference |", "|---|---|---|---|"]
for n, x, y in rows:
    f = (lambda v: f"{v:,.0f}") if y > 1000 else (lambda v: f"{v:.4g}")
    out.append(f"| {n} | {f(x)} | {f(y)} | {100 * (x / y - 1):+.1f}% |")
schoenherr = []
for Re in (1e7, 1e8, 4e8):
    schoenherr.append(1000 * brentq(lambda c: 0.242 / sqrt(c) - log10(Re * c), 1e-4, 1e-2))
out += ["", "Skin friction: at large Reynolds numbers the two formulas part. Schoenherr's equation, a third reference, gives "
        + ", ".join(f"{c:.3g}" for c in schoenherr) + " at", "the three Reynolds numbers, close to this project's values.",
        "", "The wing-weight formula in AeroSandbox is for aluminium wings. The Lockheed designs assume 1990s composite structure, so",
        "lower weights are expected here."]
Path("results/aerosandbox.md").write_text("\n".join(out) + "\n", encoding="utf8", newline="\n")
print("\n".join(out))
