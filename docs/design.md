# Hydrogen Airliner Optimizer: design

Status: approved and built, 22 December 2026. The targets below were set before any code was written; the outcome is in
[results/validation.md](../results/validation.md). All were met except the crossover range, which the model cannot predict.

## Purpose

Liquid hydrogen holds 2.8 times the energy of kerosene per kilogram but needs about 4 times the volume,
in insulated tanks that do not fit in the wing. **At what range does hydrogen start to win?** This project
sizes both aircraft for the same mission, finds the best version of each, and answers that question.

NASA and Lockheed studied exactly this in 1974 to 1976 and published full weight statements for matched
pairs of aircraft. That allows a fair test: **tune the method on the kerosene aircraft only, then see whether
it predicts the hydrogen ones.**

## What the user sees

A browser page with the two aircraft in 3D, side by side at the same scale, tanks visible through the skin.

- **Mission:** passengers, range, cruise Mach number, runway length.
- **Optimise:** finds wing area, aspect ratio, cruise altitude, engine thrust and insulation thickness for
  the lowest energy use or the lowest take-off weight.
- **Hydrogen technology:** sliders for tank weight and foam conductivity, to see what matters most.
- **Results:** weights, lift-to-drag ratio, fuel, energy per seat-kilometre and boil-off, side by side.
- **Crossover chart:** energy use against range for both fuels, with the 1976 aircraft marked.

## Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Component method: drag, weight, tank and mission worked out part by part (chosen)** | Every number can be checked against the printed weight statements; fast enough for a browser | Needs weight formulas, which are fits to past aircraft |
| B. Statistical sizing from take-off weight alone | Very short | No hydrogen aircraft to take statistics from, so it cannot answer the question |
| C. Wing structure and airflow solved in detail | More physics | Repeats Wingwright and the wing trade study; the tank matters more here |

## Method

- **Drag:** skin friction on each component plus lift-induced drag. A longer hydrogen fuselage pays for
  itself here.
- **Weights:** published NASA equations (FLOPS, NASA/TM-2017-219627), with one technology factor per component
  tuned on the kerosene aircraft. FLOPS leaves out fuel in the wing, which relieves the bending load and which
  only the kerosene aircraft has, so that is added from beam theory.
- **Tanks:** pressure shell and foam insulation in the fuselage. Heat leaking in gives the boil-off; thicker
  foam weighs more but loses less, so there is a best thickness.
- **Engines:** fuel consumption from the reports. The hydrogen value follows from the energy ratio and is
  checked against the printed one.
- **Mission:** climb, cruise, descent and reserves, repeated until the weight closes.
- **Limits applied:** take-off distance, approach speed, engine-out climb, start of cruise, fuel volume.
- **Optimiser:** written for this project, checked against SciPy.
- **Code:** Python reference, JavaScript port checked against it, three.js for the 3D view. SI units.

## Validation cases and targets

These are targets, not results.

| Case | Compared with | Target |
|---|---|---|
| Hydrogen aircraft at 1,500, 3,000 and 10,000 nmi, predicted from kerosene tuning | NASA CR-144935 printouts | Take-off weight and block fuel within 10%; lift-to-drag ratio within 7% |
| Four 400-passenger aircraft, 3,000 and 5,500 nmi, not used for tuning | NASA CR-132558, Tables 6 and 7 | Same |
| Crossover range | CR-144935: about 1,500 nmi (130 seats), just under 2,000 nmi (400 seats) | Within 500 nmi |
| Fuel burnt in each flight segment | CR-144935 mission printouts | Cruise fuel within 5% |
| Best insulation thickness | CR-132558: about 140 mm for lowest cost, counting in-flight boil-off only | Compared, not scored: this project minimises energy or weight, not cost |
| Drag and optimum design | AeroSandbox (MIT), run as an outside check | Differences listed and explained |
| Browser against Python | Same inputs | 1e-9 relative |

**Early check (scratch calculation, 22 December 2026):** with drag tuned on the kerosene aircraft only, the
predicted hydrogen lift-to-drag ratios were 16.6 against 16.85 printed (long range) and 13.1 against 13.9
(short range). A textbook wing-weight formula was less even: one factor fits five of the six aircraft within
about 7%, but overestimates the largest kerosene wing by about 20%. A likely reason, not yet confirmed, is the
relief from fuel in the wing. If the misfit remains, it will be reported and not tuned away.

## Limits

- Technology is what Lockheed expected for 1985, not today's. The answer is for that technology level.
- The comparison data are paper designs from one company. No hydrogen airliner of this size has flown.
- Energy on board only: making and liquefying hydrogen takes much more energy and is not counted.
- No cost, airport, safety, certification or climate (contrail) analysis. No stability or trim beyond tail size.
- A study tool, not a design-approval tool.

## Delivery

Same pattern as the inlet lab: Python package, tests, `validate.py`, web page, README, GitHub tests. Public
repository `harshjoshi7/hydrogen-airliner-optimizer`, pushed once all checks pass. AeroSandbox is a
development-only check, named in the README, with none of its code used. Licence and GitHub Pages: asked at the end.

**Main risk:** weight formulas may not carry over from kerosene to hydrogen aircraft within 10%. If so, the
README says by how much, and why.
