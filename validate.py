"""Compare the model with the Lockheed/NASA hydrogen aircraft studies and write results/validation.md.

Exit code 0 means every target has the result recorded in the report, including the ones known to be missed.
"""
import sys
from math import exp
from pathlib import Path

from h2air.cases import mission, new_mission, reserve_rule
from h2air.lockheed import AIRCRAFT, DRAG_POINTS
from h2air.model import LHV, atmosphere, drag, size
from h2air.optimise import crossover, optimise
from tools.tune import shape

KNOWN_MISSES = {"Crossover range, 130 seats", "Crossover range, 400 seats"}
# aircraft, altitude ft, start weight lb, distance nmi, L/D, SFC, printed cruise fuel lb
CRUISES = [("3", 40500, 104446, 978, 16.30, 0.618, 7646), ("7, first leg", 34000, 578427, 4358, 16.85, 0.199, 57887),
           ("7, second leg", 37000, 511898, 4478, 16.64, 0.199, 53276), ("8, first leg", 33000, 957290, 4386, 20.26, 0.583, 217250),
           ("8, second leg", 39000, 706971, 4425, 19.73, 0.583, 166276)]

lines, misses, count = [], set(), 0


def say(*text):
    lines.extend(text or ("",))


def check(name, value, target, limit, unit="", relative=True):
    """One scored line. limit is a fraction when relative, otherwise in the units of the value."""
    global count
    count += 1
    if value is None:
        ok, shown, err = False, "none found", "–"
    else:
        e = value / target - 1 if relative else value - target
        ok = abs(e) <= limit
        shown = f"{value:,.0f}" if abs(value) > 100 else f"{value:.2f}"
        err = f"{100 * e:+.1f}%" if relative else f"{e:+,.0f}{unit}"
    if not ok:
        misses.add(name)
    aim = f"{target:,.0f}" if target > 100 else f"{target:.2f}"
    lim = f"±{100 * limit:.0f}%" if relative else f"±{limit:,.0f}{unit}"
    say(f"| {name} | {shown}{unit if value is not None else ''} | {aim}{unit} | {err} | {lim} | {'pass' if ok else '**missed**'} |")


HEAD = ("| Quantity | Model | Printed | Difference | Target | Result |", "|---|---|---|---|---|---|")
res = {k: size(mission(k), a["AR"], a["altitude"], 1.0, 0.5) for k, a in AIRCRAFT.items()}


def name(k):
    a = AIRCRAFT[k]
    return f"{k} ({'hydrogen' if a['fuel'] == 'LH2' else 'kerosene'}, {a['pax']} seats, {a['range'] * a['legs']:,} nmi)"


def aircraft(keys):
    say(*HEAD)
    for k in keys:
        for label, key, lim in (("take-off weight, lb", "gross", .10), ("block fuel, lb", "block_fuel", .10)):
            check(f"{name(k)}: {label}", res[k][key], AIRCRAFT[k][key], lim)
        check(f"{name(k)}: cruise lift-to-drag", res[k]["segments"][0]["LD"], AIRCRAFT[k]["LD"], .07)
    say()


say("# Validation", "", "Written by `python validate.py`. Every aircraft is sized by the model from its mission only: seats, range, Mach number,",
    "fuselage cross-section, aspect ratio, cruise altitude and reserve rule. The printed values are Lockheed's own computer",
    "results for paper designs (NASA CR-144935 and CR-132559). They are not flight-test data; no aircraft of this kind has flown.", "")
say("## 1. Aircraft held back from tuning", "",
    "Aircraft 1, 4, 7 and D set no factor, except that tank volume per pound of hydrogen is the value printed for 1, 4 and 7.",
    "Aircraft A and C gave cabin dimensions only.",
    "The landing-gear rule was corrected after the first comparison with these aircraft: gear weight had been tied to take-off",
    "weight and is now tied to landing weight, as in FLOPS. The new rule was fitted to kerosene aircraft only.", "")
aircraft("147ACD")
say("## 2. Aircraft used for tuning", "", "Aircraft 3, 6 and 8 set the drag and weight factors. Aircraft B set the hydrogen tank factors. A good match here is",
    "expected and proves little.", "")
aircraft("368B")

say("## 3. Cruise fuel formula", "", "Fuel from the range equation, using the printed weight, distance, lift-to-drag ratio and fuel consumption.", "", *HEAD)
for k, h, W, d, ld, sfc, fuel in CRUISES:
    V = 0.85 * atmosphere(h)[3] * 3600 / 1852
    check(f"Aircraft {k}: cruise fuel, lb", W * (1 - exp(-d * sfc / (V * ld))), fuel, .05)
say()

say("## 4. Range where hydrogen starts to use less energy", "",
    "Lockheed read these ranges from a plotted curve of block-fuel energy. The model repeats that with Lockheed's aspect ratios",
    "and altitudes, from 500 to 5,500 nmi.", "", *HEAD)
RATIO = LHV["LH2"] / LHV["JetA"]


def pair(h, k):
    def f(R):
        out = []
        for x in (h, k):
            r = size(dict(mission(x), range=R, reserve=reserve_rule(R)), AIRCRAFT[x]["AR"], AIRCRAFT[x]["altitude"], 1.0, 0.5)
            out.append({"energy": r["block_fuel"] * LHV[r["fuel"]]})
        return out
    return f


for seats, h, k, target in ((130, "1", "3", 1500), (400, "A", "C", 1950)):
    check(f"Crossover range, {seats} seats", crossover(pair(h, k), range(500, 5501, 250)), target, 500, " nmi", relative=False)
say("", "The model does not reproduce the crossover, and should not be used to predict one. The reason is visible in the energy ratio",
    "(hydrogen block-fuel energy divided by kerosene). It changes so slowly with range that an error of a few percent moves the",
    "crossover by thousands of miles, or removes it:", "", "| Pair | Printed ratio | Model ratio | Difference |", "|---|---|---|---|")
for h, k in (("1", "3"), ("4", "6"), ("A", "C"), ("B", "D"), ("7", "8")):
    p = RATIO * AIRCRAFT[h]["block_fuel"] / AIRCRAFT[k]["block_fuel"]
    q = RATIO * res[h]["block_fuel"] / res[k]["block_fuel"]
    say(f"| {h} and {k}: {AIRCRAFT[h]['pax']} seats, {AIRCRAFT[h]['range'] * AIRCRAFT[h]['legs']:,} nmi | {p:.3f} | {q:.3f} | {100 * (q / p - 1):+.1f}% |")
f = pair("1", "3")
r = [a["energy"] / b["energy"] for a, b in map(f, (500, 1500, 3000))]
say("", f"For 130 seats the model's ratio is {r[0]:.3f} at 500 nmi, {r[1]:.3f} at 1,500 nmi and {r[2]:.3f} at 3,000 nmi. The trend that hydrogen gains with",
    "range is reproduced for 400 seats. On four of the five pairs the model favours hydrogen more than Lockheed did.", "")

say("## 5. Drag of the kerosene aircraft (used for tuning)", "", "| Aircraft | Altitude, ft | Mach | Model L/D | Printed L/D |", "|---|---|---|---|---|")
for k, h, M, W, ld in DRAG_POINTS:
    say(f"| {k} | {h:,} | {M:.2f} | {drag(shape(k), W, h, M):.2f} | {ld:.2f} |")
say()

say("## 6. Foam thickness (compared, not scored)", "")
m = new_mission("LH2", 400, 5500)
e, g = optimise(m), optimise(m, "gross")
say(f"For 400 seats and 5,500 nmi the model chooses {e['foam_ft'] * 304.8:.0f} mm for lowest energy and {g['foam_ft'] * 304.8:.0f} mm for lowest take-off weight.",
    "Lockheed chose about 140 mm for lowest operating cost, which this model does not calculate.", "")

done = misses == KNOWN_MISSES
summary = f"**{count - len(misses)} of {count} targets met. Missed: {'; '.join(sorted(misses)) or 'none'}.**"
lines[2:2] = [summary, ""]
Path("results").mkdir(exist_ok=True)
Path("results/validation.md").write_text("\n".join(lines) + "\n", encoding="utf8", newline="\n")
print(summary.strip("*"))
sys.exit(0 if done else 1)
