"""Size an airliner for a mission: drag, weights, hydrogen tanks, engines and fuel, until the weight closes.

Units inside this file are those of the sources: pound, foot, nautical mile, knot, hour.

Sources
  [F]  Wells, Horvath, McCullers, The Flight Optimization System Weights Estimation Method,
       NASA/TM-2017-219627 Vol. I. Equation numbers are given as F-10 and so on.
  [L5] Brewer et al., NASA CR-132559 (1975).   [L6] Brewer et al., NASA CR-144935 (1976).
"""
from math import cos, exp, log10, pi, radians, sqrt, tan

# ---- constants set by hand -------------------------------------------------------------------------------
SWEEP, TAPER, TC = radians(30), 0.30, 0.10   # all Lockheed designs [L5, L6]
ULTIMATE = 3.75                               # ultimate load factor, 1.5 x 2.5
SFC = {"JetA": 0.582, "LH2": 0.199}           # cruise, lb/h per lb, large engine [L5]
SMALL_ENGINE_SEATS, SMALL_ENGINE_SFC = 200, 1.06   # aircraft up to this size use the small engine [L6, 3.1]
LHV = {"JetA": 42.76, "LH2": 119.9}           # MJ/kg
WING_FUEL_DENSITY = 50.1                      # lb/ft3, kerosene as sized in [L6]
LH2_DENSITY = 4.18                            # lb per ft3 of tank, including empty space [L6 printouts]
FOAM_DENSITY = 2.2                            # lb/ft3, Rohacell-type closed-cell foam
FOAM_CONDUCTIVITY = 0.020                     # W/(m K), mean value between 20 K and ambient (assumed)
LATENT_HEAT = 446e3                           # J/kg, hydrogen at about 1 atm
UNUSABLE = 0.01                               # part of the hydrogen that cannot be used (assumed)
FAIRING = 1.0                                 # lb/ft2, skin and bumper around the fuselage tanks (assumed)
OSWALD = 0.75                                 # span efficiency; the data cannot separate it from friction
LANDING_WS = 102.0                            # lb/ft2 at landing for a 135 kt approach (kerosene aircraft 3, 6, 8)

# ---- factors tuned on kerosene aircraft 3, 6 and 8 only (tools/tune.py) ------------------------------------
K_DRAG = 1.117
K_WING, K_TAIL, K_BODY = 0.760, 0.995, 0.735
K_GEAR, GEAR_POWER = 0.001846, 1.273          # landing gear from the weight at the first landing
WING_FUEL_RELIEF = 0.5                        # share of the wing fuel weight that offloads the wing root
K_PROPULSION, K_PLUMBING, K_CONTROLS = 0.304, 3.32, 2.76
K_FUEL_TANKS = 0.0061                         # sealing of kerosene tanks, part of fuel weight
SYSTEMS_FIXED, SYSTEMS_SEAT = 855.0, 157.4    # lb, lb per seat: equipment, furnishings, crew and service items
TAIL_H, TAIL_V = 1.352, 0.125                 # tail areas x fuselage length / (wing area x chord or span)
CRUISE_THRUST = 0.697                         # available thrust / (sea-level thrust x density ratio)
FIELD = {2: 23.7, 4: 17.2}                    # take-off field length, ft per lb/ft2
FUEL_VOLUME = 0.505
# ---- factors set from hydrogen aircraft B of the 1975 study (tools/tune.py) ---------------------------------
TANK_SHELL = 0.875                            # lb per ft3 of tank
TANK_COVER = 0.55                             # lb/ft2, vapour shield, adhesive and cover over the foam


def atmosphere(h_ft):
    """1976 standard atmosphere to 20 km: temperature K, pressure Pa, density kg/m3, speed of sound m/s."""
    h = h_ft * 0.3048
    if h < 11000:
        T = 288.15 - 0.0065 * h
        p = 101325 * (T / 288.15) ** 5.25588
    else:
        T = 216.65
        p = 22632.06 * exp(-(h - 11000) / 6341.62)
    return T, p, p / (287.053 * T), sqrt(1.4 * 287.053 * T)


# ---- shape -------------------------------------------------------------------------------------------------
def cabin_length(pax, width, abreast, decks):
    """Fuselage length without hydrogen tanks, ft: 3 ft per seat row plus nose, tail, galleys and stairs.

    One deck: fits kerosene aircraft 3, 6 and 8 within 3%. Two decks: from the drawings of aircraft A and C.
    """
    return (3.7 * width if decks == 1 else 2.5 * width + 40) + 3.0 * pax / abreast


def tank(fuel_lb, diameter, foam_ft):
    """Two fuselage tanks with 2:1 elliptical ends. Returns volume, length used and outside area."""
    inside = diameter - 2 * (foam_ft + 0.25)
    volume = fuel_lb / LH2_DENSITY
    length = volume / (pi / 4 * inside ** 2) + 2 * (inside / 6 + 2.0)
    area = 4 * volume / inside + 2 * 2 * 0.36 * inside ** 2
    return volume, length, area


# ---- drag --------------------------------------------------------------------------------------------------
def friction(L, rho, V, mu, M):
    """Turbulent flat-plate skin friction with compressibility (Prandtl-Schlichting)."""
    return 0.455 / (log10(rho * V * L * 0.3048 / mu) ** 2.58 * (1 + 0.144 * M * M) ** 0.65)


def drag(a, W, h, M):
    """Lift-to-drag ratio in level flight. a holds the shape; W lb, h ft."""
    T, p, rho, c = atmosphere(h)
    V, mu, S = M * c, 1.458e-6 * T ** 1.5 / (T + 110.4), a["S"]
    q = 0.7 * p * M * M / 47.880
    fine = a["length"] / a["D"]
    wing_form = (1 + 1.5 * TC + 100 * TC ** 4) * 1.34 * M ** 0.18 * cos(SWEEP) ** 0.28
    body_form = 1 + 60 / fine ** 3 + fine / 400
    cd0 = (friction(a["mac"], rho, V, mu, M) * wing_form * a["wet_wing"]
           + friction(a["length"], rho, V, mu, M) * body_form * a["wet_body"]
           + friction(0.6 * a["mac"], rho, V, mu, M) * wing_form * a["wet_tail"]
           + friction(a["pod_length"], rho, V, mu, M) * 1.25 * a["wet_pods"]) / S
    CL = W / (q * S)
    k = cos(SWEEP)
    crit = 0.95 / k - TC / k ** 2 - CL / (10 * k ** 3) - 0.1077      # Korn equation, supercritical wing
    wave = 20 * (M - crit) ** 4 if M > crit else 0.0
    return CL / (K_DRAG * cd0 + CL * CL / (pi * a["AR"] * OSWALD) + wave)


# ---- weights -----------------------------------------------------------------------------------------------
def wing_weight(W, S, AR, engines, relief):
    """FLOPS simplified wing (F-10 to F-17, F-33 to F-38). relief: loss of bending load from fuel in the wing."""
    b = sqrt(AR * S)
    t = tan(SWEEP) - 2 * (1 - TAPER) / (AR * (1 + TAPER))
    s = t / sqrt(1 + t * t)
    sweep = (1 - s * s) * (1 + 0.03 * max(AR - 5, 0) * s)
    bend = 0.215 * (0.37 + 0.7 * TAPER) * (b * b / S) / (sweep * TC)
    w1 = 8.80 * bend * (1 + sqrt(6.25 / b)) * ULTIMATE * b * 1e-6
    w2 = 0.68 * (0.333 * S) ** 0.34 * W ** 0.60
    w3 = 0.035 * S ** 1.5
    return K_WING * ((W * (1 - relief) * (1 - 0.03 * engines) * w1 + w2 + w3) / (1 + w1))


def boil_off(area, foam_ft, hours, conductivity=FOAM_CONDUCTIVITY):
    """Hydrogen boiled off in flight, lb: heat through the foam from still air at 250 K. The foam sets the rate."""
    watts = conductivity * area * 0.092903 * (250 - 20.3) / (foam_ft * 0.3048)
    return watts * hours * 3600 / LATENT_HEAT * 2.20462


# ---- mission -----------------------------------------------------------------------------------------------
def climb(a, W, h, M, sfc, thrust):
    """Climb from 1500 ft to h in eight energy steps. Returns fuel lb, distance nmi, time h."""
    fuel = dist = time = 0.0
    n = 8
    def speed(z):
        T, p, rho, c = atmosphere(z)
        eas = 270 if z <= 10000 else 330                            # kt equivalent
        return min(eas * 0.514444 * sqrt(1.225 / rho), M * c)
    for i in range(n):
        z0, z1 = 1500 + (h - 1500) * i / n, 1500 + (h - 1500) * (i + 1) / n
        z = 0.5 * (z0 + z1)
        rho, c = atmosphere(z)[2:]
        V = speed(z)
        de = (z1 - z0) + (speed(z1) ** 2 - speed(z0) ** 2) / (2 * 9.80665) / 0.3048
        F = CRUISE_THRUST * rho / 1.225 * thrust
        excess = max(F / W - 1 / drag(a, W, z, V / c), 0.004)
        dt = de * 0.3048 / (excess * V) / 3600
        burn = sfc * sfc_factor(V / c) * F * dt
        fuel += burn; dist += V * dt * 3600 / 1852; time += dt; W -= burn
    return fuel, dist, time


def sfc_factor(M):
    """Fuel consumption relative to cruise at Mach 0.85; it falls at low speed [L6 printouts]."""
    return 0.6 + 0.47 * M


def leg(a, W, m, h, sfc, thrust, taxi):
    """One flight of the design range. Returns fuel, time and a dictionary of segments."""
    c = atmosphere(h)[3] * 3600 / 1852
    f0 = sfc * thrust * taxi * (0.75 * 0.05 * 14 / 60 + 0.48 / 60)   # 14 min idle and 1 min full power
    fc, dc, tc = climb(a, W - f0, h, m["M"], sfc, thrust)
    W1 = W - f0 - fc
    ld = drag(a, 0.97 * W1, h, m["M"])
    V = m["M"] * c
    sfc *= sfc_factor(m["M"])
    down = 100.0                                                      # nmi of descent at half the cruise burn
    d = max(m["range"] - dc - down, 0.0)
    f2 = W1 * (1 - exp(-d * sfc / (V * ld)))
    W2 = W1 - f2
    f3 = 0.5 * down * sfc / (V * ld) * W2
    f4 = 0.1 * hold(a, W2 - f3, sfc)                                  # 6 minutes
    return f0 + fc + f2 + f3 + f4, tc + d / V + 0.55, {"taxi": f0, "climb": fc, "cruise": f2, "descent": f3 + f4,
                                                       "climb_distance": dc, "cruise_distance": d, "LD": ld}


def hold(a, W, sfc):
    """Fuel per hour circling at 1500 ft and Mach 0.25 to 0.28, lb/h."""
    return 0.74 * sfc * W / (1.14 * drag(a, W, 30000, 0.65))         # printed ratio of the two L/D values [L6]


def reserves(a, W, m, h, sfc, thrust):
    """Extra cruise time, flight to another airport and a hold, lb. m['reserve'] = minutes, nmi, minutes."""
    minutes, divert, circle = m["reserve"]
    f1 = W * (1 - exp(-sfc * sfc_factor(m["M"]) * minutes / 60 / drag(a, W, h, m["M"])))
    W -= f1
    fc, dc, _ = climb(a, W, 30000, 0.65, sfc, thrust)
    ld, V = drag(a, W, 30000, 0.65), 0.65 * atmosphere(30000)[3] * 3600 / 1852
    f2 = fc + W * 0.92 * sfc / (V * ld) * (max(divert - dc - 90, 0) + 45)
    return f1 + f2 + hold(a, W - f2, sfc) * circle / 60


# ---- sizing ------------------------------------------------------------------------------------------------
def size(m, AR, h, margin=1.0, foam_ft=0.5):
    """Size one aircraft for mission m.

    m: fuel, pax, payload, range (nmi), legs, M, engines, width, abreast, decks, field (ft), reserve;
       optional tank_factor and foam_factor multiply the tank weight and foam conductivity.
    AR aspect ratio, h initial cruise altitude (ft), margin wing area over the smallest allowed, foam_ft.
    Returns a dictionary, or None if the weight does not close.
    """
    lh2, n = m["fuel"] == "LH2", m["engines"]
    D = m["width"]
    M, sig = m["M"], atmosphere(h)[2] / 1.225
    W = m["payload"] * 4.5
    sfc = SFC[m["fuel"]] * (SMALL_ENGINE_SFC if m["pax"] <= SMALL_ENGINE_SEATS else 1.0)
    fuel, thrust, S, boil = 0.2 * W, 0.28 * W, W / 115, 0.0
    ldw, hours = 0.8 * W, m["range"] / 480
    for it in range(200):
        a = {"AR": AR, "D": D}
        L = cabin_length(m["pax"], D, m["abreast"], m["decks"])
        Lt = area = vol = 0.0
        if lh2:
            vol, Lt, area = tank(fuel, D, foam_ft)
        a["length"] = L + Lt
        # smallest wing for landing speed and, with kerosene, for fuel volume
        need = ldw / LANDING_WS
        if not lh2:
            need = max(need, (fuel / WING_FUEL_DENSITY * sqrt(AR) / (FUEL_VOLUME * TC)) ** (2 / 3))
        a["S"] = S = margin * need
        b = sqrt(AR * S)
        root = 2 * S / (b * (1 + TAPER))
        a["mac"] = 2 / 3 * root * (1 + TAPER + TAPER ** 2) / (1 + TAPER)
        a["wet_wing"] = 2.04 * (S - D * root * (1 - 0.35 * D / b))
        a["wet_body"] = pi * D * (a["length"] - 1.3 * D)
        sh, sv = TAIL_H * S * a["mac"] / a["length"], TAIL_V * S * b / a["length"]
        a["wet_tail"] = 2.04 * (0.77 * sh + sv)
        a["wet_pods"], a["pod_length"] = 0.0165 * thrust, 0.213 * (thrust / n) ** 0.45
        # engine thrust: cruise, take-off field, climb with one engine out
        ld0 = drag(a, 0.975 * W, h, M)
        t_cruise = 0.975 * W / ld0 / (CRUISE_THRUST * sig)
        t_field = W * (W / S) * FIELD[n] / m["field"]
        t_out = W * (0.05 + (0.024 if n == 2 else 0.030)) / (0.52 * (n - 1) / n)
        t_new = max(t_cruise, t_field, t_out)
        # fuel
        burn, w, hours, seg = 0.0, W, 0.0, []
        for k in range(m["legs"]):
            f, t, s = leg(a, w, m, h, sfc, t_new, m["legs"] if k == 0 else 0)
            if k == 0:
                first = w - f
            burn += f; w -= f; hours += t; seg.append(s)
        total = burn + reserves(a, w, m, h, sfc, t_new)
        # weights
        relief = 0.0 if lh2 else WING_FUEL_RELIEF * fuel / W
        g = {"wing": wing_weight(W, S, AR, n, relief),
             "tail": K_TAIL * (0.53 * sh * W ** 0.2 * 0.8 + 0.32 * W ** 0.3 * 0.8 * sv ** 0.85),   # F-46, F-50
             "body": K_BODY * 1.35 * (L * D) ** 1.28 * (1.06 if m["decks"] == 2 else 1.0) + FAIRING * pi * D * Lt,                       # F-56
             "gear": K_GEAR * ldw ** GEAR_POWER,
             "propulsion": K_PROPULSION * t_new,
             "controls": K_CONTROLS * S,
             "systems": SYSTEMS_FIXED + SYSTEMS_SEAT * m["pax"]}
        if lh2:
            boil = boil_off(area, foam_ft, hours, FOAM_CONDUCTIVITY * m.get("foam_factor", 1.0))
            g["tanks"] = TANK_SHELL * m.get("tank_factor", 1.0) * vol
            g["insulation"] = area * (FOAM_DENSITY * foam_ft + TANK_COVER)
            g["plumbing"] = 1.8 * K_PLUMBING * (LHV["LH2"] / LHV["JetA"] * fuel) ** 0.48             # 80% more [L5]
            g["unusable"] = boil + UNUSABLE * fuel
        else:
            g["tanks"], g["insulation"] = K_FUEL_TANKS * fuel, 0.0
            g["plumbing"] = K_PLUMBING * fuel ** 0.48
            g["unusable"] = 0.025 * fuel
        owe = sum(g.values())
        W_new = owe + m["payload"] + total
        if not W_new < 5e6:
            return None
        done = abs(W_new - W) < 1e-9 * W and abs(t_new - thrust) < 1e-9 * thrust and abs(total - fuel) < 1e-9 * total
        W, fuel, thrust = W_new, total, t_new
        ldw = first if m["legs"] > 1 else W - burn
        if done:
            break
    else:
        return None
    return {"gross": W, "owe": owe, "mission_fuel": fuel, "block_fuel": burn, "payload": m["payload"], "S": S, "AR": AR,
            "span": b, "length": a["length"], "cabin_length": L, "tank_length": Lt, "tank_volume": vol, "tank_area": area,
            "D": D, "thrust": thrust / n, "engines": n, "LD": ld0, "sfc": sfc, "h": h, "foam_ft": foam_ft, "boil_off": boil,
            "hours": hours, "field": W / S * W / thrust * FIELD[n], "groups": g, "segments": seg, "fuel": m["fuel"],
            "sh": sh, "sv": sv, "limits": {"thrust": ("cruise", "field", "engine out")[[t_cruise, t_field, t_out].index(t_new)]},
            "energy": (burn + boil) * 0.45359237 * LHV[m["fuel"]] * 1000 / (m["pax"] * m["range"] * m["legs"] * 1.852)}  # kJ/seat-km
