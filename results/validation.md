# Validation

**35 of 37 targets met. Missed: Crossover range, 130 seats; Crossover range, 400 seats.**

Written by `python validate.py`. Every aircraft is sized by the model from its mission only: seats, range, Mach number,
fuselage cross-section, aspect ratio, cruise altitude and reserve rule. The printed values are Lockheed's own computer
results for paper designs (NASA CR-144935 and CR-132559). They are not flight-test data; no aircraft of this kind has flown.

## 1. Aircraft held back from tuning

Aircraft 1, 4, 7 and D set no factor, except that tank volume per pound of hydrogen is the value printed for 1, 4 and 7.
Aircraft A and C gave cabin dimensions only.
The landing-gear rule was corrected after the first comparison with these aircraft: gear weight had been tied to take-off
weight and is now tied to landing weight, as in FLOPS. The new rule was fitted to kerosene aircraft only.

| Quantity | Model | Printed | Difference | Target | Result |
|---|---|---|---|---|---|
| 1 (hydrogen, 130 seats, 1,500 nmi): take-off weight, lb | 97,626 | 98,257 | -0.6% | ±10% | pass |
| 1 (hydrogen, 130 seats, 1,500 nmi): block fuel, lb | 4,745 | 5,061 | -6.2% | ±10% | pass |
| 1 (hydrogen, 130 seats, 1,500 nmi): cruise lift-to-drag | 14.42 | 13.87 | +4.0% | ±7% | pass |
| 4 (hydrogen, 200 seats, 3,000 nmi): take-off weight, lb | 182,349 | 179,460 | +1.6% | ±10% | pass |
| 4 (hydrogen, 200 seats, 3,000 nmi): block fuel, lb | 16,616 | 17,028 | -2.4% | ±10% | pass |
| 4 (hydrogen, 200 seats, 3,000 nmi): cruise lift-to-drag | 14.20 | 13.79 | +2.9% | ±7% | pass |
| 7 (hydrogen, 400 seats, 10,000 nmi): take-off weight, lb | 554,940 | 587,366 | -5.5% | ±10% | pass |
| 7 (hydrogen, 400 seats, 10,000 nmi): block fuel, lb | 120,637 | 131,418 | -8.2% | ±10% | pass |
| 7 (hydrogen, 400 seats, 10,000 nmi): cruise lift-to-drag | 17.43 | 16.85 | +3.5% | ±7% | pass |
| A (hydrogen, 400 seats, 3,000 nmi): take-off weight, lb | 333,901 | 335,191 | -0.4% | ±10% | pass |
| A (hydrogen, 400 seats, 3,000 nmi): block fuel, lb | 26,006 | 28,000 | -7.1% | ±10% | pass |
| A (hydrogen, 400 seats, 3,000 nmi): cruise lift-to-drag | 15.82 | 14.86 | +6.5% | ±7% | pass |
| C (kerosene, 400 seats, 3,000 nmi): take-off weight, lb | 395,394 | 404,370 | -2.2% | ±10% | pass |
| C (kerosene, 400 seats, 3,000 nmi): block fuel, lb | 78,568 | 82,400 | -4.7% | ±10% | pass |
| C (kerosene, 400 seats, 3,000 nmi): cruise lift-to-drag | 16.94 | 16.66 | +1.7% | ±7% | pass |
| D (kerosene, 400 seats, 5,500 nmi): take-off weight, lb | 528,296 | 523,193 | +1.0% | ±10% | pass |
| D (kerosene, 400 seats, 5,500 nmi): block fuel, lb | 168,083 | 165,591 | +1.5% | ±10% | pass |
| D (kerosene, 400 seats, 5,500 nmi): cruise lift-to-drag | 17.56 | 17.91 | -2.0% | ±7% | pass |

## 2. Aircraft used for tuning

Aircraft 3, 6 and 8 set the drag and weight factors. Aircraft B set the hydrogen tank factors. A good match here is
expected and proves little.

| Quantity | Model | Printed | Difference | Target | Result |
|---|---|---|---|---|---|
| 3 (kerosene, 130 seats, 1,500 nmi): take-off weight, lb | 109,685 | 108,658 | +0.9% | ±10% | pass |
| 3 (kerosene, 130 seats, 1,500 nmi): block fuel, lb | 13,340 | 13,645 | -2.2% | ±10% | pass |
| 3 (kerosene, 130 seats, 1,500 nmi): cruise lift-to-drag | 16.50 | 16.30 | +1.2% | ±7% | pass |
| 6 (kerosene, 200 seats, 3,000 nmi): take-off weight, lb | 217,435 | 216,924 | +0.2% | ±10% | pass |
| 6 (kerosene, 200 seats, 3,000 nmi): block fuel, lb | 48,837 | 50,076 | -2.5% | ±10% | pass |
| 6 (kerosene, 200 seats, 3,000 nmi): cruise lift-to-drag | 15.53 | 15.28 | +1.7% | ±7% | pass |
| 8 (kerosene, 400 seats, 10,000 nmi): take-off weight, lb | 1,027,234 | 992,517 | +3.5% | ±10% | pass |
| 8 (kerosene, 400 seats, 10,000 nmi): block fuel, lb | 463,476 | 460,147 | +0.7% | ±10% | pass |
| 8 (kerosene, 400 seats, 10,000 nmi): cruise lift-to-drag | 21.34 | 20.26 | +5.3% | ±7% | pass |
| B (hydrogen, 400 seats, 5,500 nmi): take-off weight, lb | 382,133 | 391,740 | -2.5% | ±10% | pass |
| B (hydrogen, 400 seats, 5,500 nmi): block fuel, lb | 50,640 | 52,851 | -4.2% | ±10% | pass |
| B (hydrogen, 400 seats, 5,500 nmi): cruise lift-to-drag | 16.16 | 16.07 | +0.6% | ±7% | pass |

## 3. Cruise fuel formula

Fuel from the range equation, using the printed weight, distance, lift-to-drag ratio and fuel consumption.

| Quantity | Model | Printed | Difference | Target | Result |
|---|---|---|---|---|---|
| Aircraft 3: cruise fuel, lb | 7,649 | 7,646 | +0.0% | ±5% | pass |
| Aircraft 7, first leg: cruise fuel, lb | 57,433 | 57,887 | -0.8% | ±5% | pass |
| Aircraft 7, second leg: cruise fuel, lb | 53,251 | 53,276 | -0.0% | ±5% | pass |
| Aircraft 8, first leg: cruise fuel, lb | 215,690 | 217,250 | -0.7% | ±5% | pass |
| Aircraft 8, second leg: cruise fuel, lb | 166,309 | 166,276 | +0.0% | ±5% | pass |

## 4. Range where hydrogen starts to use less energy

Lockheed read these ranges from a plotted curve of block-fuel energy. The model repeats that with Lockheed's aspect ratios
and altitudes, from 500 to 5,500 nmi.

| Quantity | Model | Printed | Difference | Target | Result |
|---|---|---|---|---|---|
| Crossover range, 130 seats | 3,679 nmi | 1,500 nmi | +2,179 nmi | ±500 nmi | **missed** |
| Crossover range, 400 seats | none found | 1,950 nmi | – | ±500 nmi | **missed** |

The model does not reproduce the crossover, and should not be used to predict one. The reason is visible in the energy ratio
(hydrogen block-fuel energy divided by kerosene). It changes so slowly with range that an error of a few percent moves the
crossover by thousands of miles, or removes it:

| Pair | Printed ratio | Model ratio | Difference |
|---|---|---|---|
| 1 and 3: 130 seats, 1,500 nmi | 1.040 | 0.997 | -4.1% |
| 4 and 6: 200 seats, 3,000 nmi | 0.953 | 0.954 | +0.1% |
| A and C: 400 seats, 3,000 nmi | 0.953 | 0.928 | -2.6% |
| B and D: 400 seats, 5,500 nmi | 0.895 | 0.845 | -5.6% |
| 7 and 8: 400 seats, 10,000 nmi | 0.801 | 0.730 | -8.9% |

For 130 seats the model's ratio is 0.971 at 500 nmi, 0.997 at 1,500 nmi and 1.006 at 3,000 nmi. The trend that hydrogen gains with
range is reproduced for 400 seats. On four of the five pairs the model favours hydrogen more than Lockheed did.

## 5. Drag of the kerosene aircraft (used for tuning)

| Aircraft | Altitude, ft | Mach | Model L/D | Printed L/D |
|---|---|---|---|---|
| 3 | 40,500 | 0.85 | 16.07 | 16.30 |
| 3 | 41,000 | 0.85 | 15.95 | 16.13 |
| 3 | 41,000 | 0.85 | 15.84 | 16.19 |
| 3 | 30,000 | 0.65 | 16.27 | 16.59 |
| 6 | 36,000 | 0.85 | 15.14 | 15.28 |
| 6 | 38,000 | 0.85 | 14.90 | 15.08 |
| 6 | 38,000 | 0.85 | 14.75 | 15.07 |
| 6 | 30,000 | 0.67 | 15.30 | 15.79 |
| 8 | 34,000 | 0.85 | 20.98 | 20.26 |
| 8 | 38,000 | 0.85 | 20.86 | 20.09 |
| 8 | 44,000 | 0.85 | 20.24 | 19.54 |
| 8 | 44,000 | 0.85 | 20.04 | 19.39 |
| 8 | 30,000 | 0.59 | 20.91 | 20.87 |

## 6. Foam thickness (compared, not scored)

For 400 seats and 5,500 nmi the model chooses 238 mm for lowest energy and 102 mm for lowest take-off weight.
Lockheed chose about 140 mm for lowest operating cost, which this model does not calculate.

