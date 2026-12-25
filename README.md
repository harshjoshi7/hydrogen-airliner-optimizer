# Hydrogen Airliner Optimizer

Designs the same airliner twice, once for liquid hydrogen and once for kerosene, and compares them: energy, weight, size and
where the fuel goes. It runs in the browser: you scroll through the hydrogen aircraft in 3D, then set your own mission and compare it with a kerosene aircraft at the same scale. The method is tested on aircraft it was not tuned on.

**Live page: https://harshjoshi7.github.io/hydrogen-airliner-optimizer/**

![The mission written as a sentence, and below it the hydrogen airliner on blue and the kerosene one on amber, seen from above with their fuel tanks visible and the main results between them](docs/explorer.jpg)

Liquid hydrogen holds 2.8 times the energy of kerosene per kilogram but needs about four times the volume, in insulated tanks that
do not fit in a wing. NASA and Lockheed studied this in 1974 to 1976 and printed full weight statements for matching hydrogen and
kerosene designs. This project tunes its method mainly on the kerosene designs, then checks whether it predicts the hydrogen ones.

On the page you can also try to win three airline orders. Each one lists what the airline wants, such as seats, range, runway
length or energy use, and ticks it off as your aircraft meets it.

## What it finds

- At 400 seats and 5,500 nmi, the hydrogen aircraft uses 8% less energy per seat and is 24% lighter at take-off, but 9 m longer.
  The model leans up to 6% toward hydrogen at this range, so the real energy gap could be as small as 3%.
- At 130 seats and 1,500 nmi the two are too close to call.
- **It cannot say at what range hydrogen starts to win.** That was the original question. The energy gap changes so slowly with range
  that a few percent of model error moves the answer by thousands of miles. The page says "too close to call" when the gap is under 6%,
  rising to 7% at 7,000 nmi.

Energy means the energy in the fuel tank, including hydrogen that boils off. Making, liquefying and transporting hydrogen takes a lot
more energy and is not included.

## Quick start

The page needs a local web server, because browsers block JavaScript modules opened straight from a file:

```
python -m http.server 8000 --directory web
```

Then open http://localhost:8000. To use the Python version (no packages needed for the model itself):

```python
from h2air.cases import new_mission
from h2air.optimise import optimise

a = optimise(new_mission("LH2", pax=400, range_nmi=5500))
print(a["gross"], a["block_fuel"], a["energy"])      # lb, lb, kJ per seat-km
```

To run the checks: `pip install -r requirements.txt`, then `python -m pytest`, `node tests/js/check_extremes.mjs` and `python validate.py`.

## Validation

Full tables: [results/validation.md](results/validation.md). 35 of 37 targets, set before the code was written, are met.

| Check | Result |
|---|---|
| Take-off weight of the four hydrogen aircraft held back from tuning | within 5.5% (target 10%) |
| Their trip fuel | 2 to 8% low (target 10%) |
| Their cruise lift-to-drag ratio | 3 to 6.5% high (target 7%) |
| Two held-back kerosene aircraft | weight within 2.2%, trip fuel within 4.7% |
| Cruise fuel formula, five printed cruise segments | within 0.8% |
| Range where hydrogen starts to win | **missed**, for both 130 and 400 seats |
| Own optimiser against SciPy differential evolution | within 0.01% in the test suite |
| Browser version against Python | within 1e-9 for given designs |

Read these with care:

- The reference values are Lockheed's computer results for paper aircraft, not flight data. No aircraft of this kind has flown.
- The model's errors lean toward hydrogen: compared with Lockheed it gives hydrogen up to 6% too much advantage at 5,500 nmi and 9% at
  10,000 nmi.
- After the first comparison with the hydrogen aircraft, two things were corrected: fuselage sizes that had been guessed were read from
  the report drawings, and landing-gear weight was tied to landing weight instead of take-off weight. The gear rule was refitted on
  kerosene aircraft only.
- The hydrogen tank weight factors come from one hydrogen aircraft (400 seats, 5,500 nmi), which is therefore not counted as a test.

Single formulas were also compared with AeroSandbox: [results/aerosandbox.md](results/aerosandbox.md).

## Method

1. **Drag:** skin friction on every surface, lift-dependent drag, and a Korn-type rise near the speed of sound.
2. **Weight:** wing and tail from NASA's FLOPS equations, body from its fuselage equation, gear, engines and systems from simple rules,
   each with one or two factors tuned on three kerosene aircraft.
3. **Hydrogen tanks:** two tanks that form part of the fuselage, one ahead of the cabin and one behind. Foam sets the heat leak, the
   heat leak sets the boil-off, and both cost weight.
4. **Mission:** taxi, climb in eight steps, cruise, descent, hold, then airline reserves. Repeated until the weight stops changing.
5. **Limits:** landing speed, runway length, climb with one engine out, cruise thrust, and room for kerosene in the wing.
6. **Optimiser:** Nelder-Mead search over aspect ratio, cruise altitude, wing area and foam thickness.

## Assumptions and limits

- Technology of the 1975 study: supercritical wing, composite structure, high-bypass turbofans planned for the 1990s.
- Wing sweep 30°, thickness 10%, taper 0.3. Aspect ratio stops at 11, the highest among the Lockheed aircraft; the energy
  optimum usually sits on that stop, so it is a limit of the study and not a natural best value.
- Cruise fuel consumption is a fixed value for each fuel, 6% worse for aircraft of up to 200 seats.
- Assumed, without a source for this use: foam conductivity 0.020 W/(m·K), unusable hydrogen 1%, tank fairing 1 lb/ft².
- The reserve rule changes above 3,500 nmi, so the curves have a small step there.
- Stability, noise, cost, crash safety, ground handling and climate effects are not modelled.
- The 3D shapes are sketches built from the calculated dimensions.
- A concept-level study tool, not for design approval.

Units: the Python and JavaScript models use pounds, feet and nautical miles, like the sources. The page shows metric values.

## Sources

- G. D. Brewer, R. E. Morris, R. H. Lange, J. W. Moore, *Study of the application of hydrogen fuel to long-range subsonic transport
  aircraft*, NASA CR-132558 (summary) and CR-132559 (technical), 1975.
- G. D. Brewer, R. E. Morris, *Study of LH2 fueled subsonic passenger transport aircraft*, NASA CR-144935, 1976.
- D. P. Wells, B. L. Horvath, L. A. McCullers, *The Flight Optimization System Weights Estimation Method*, NASA/TM-2017-219627, 2017.
- *U.S. Standard Atmosphere*, 1976.

The numbers in `h2air/lockheed.py` were copied by hand from the scanned reports. A test checks that the parts add up to the printed totals.

## Third-party software

- [three.js](https://threejs.org/) r187 (MIT), unmodified in `web/vendor/three/`, draws the 3D view.
- NumPy, SciPy and pytest are used for tuning and tests only.
- [AeroSandbox](https://github.com/peterdsharpe/AeroSandbox) (MIT) covers the same area. It is used only as an independent check
  (`tools/compare_aerosandbox.py`, `requirements-dev.txt`). None of its code is included here.

## Layout

| Path | Content |
|---|---|
| `h2air/model.py` | Drag, weights, tanks, mission and sizing |
| `h2air/optimise.py`, `cases.py` | Optimiser; mission definitions |
| `h2air/lockheed.py` | Printed data for ten aircraft |
| `web/` | The page; `web/js/model.js` mirrors the Python files |
| `tests/`, `validate.py`, `tools/` | Tests, validation report, tuning, cross-check |
| `docs/design.md` | Design decisions and targets, written before the code |

## Licence

MIT, see [LICENSE](LICENSE). three.js keeps its own MIT licence in `web/vendor/three/LICENSE`. The typeface in `web/fonts/` is under the SIL Open Font License.
