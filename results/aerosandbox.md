# Cross-check against AeroSandbox 4.2.10

Written by `python tools/compare_aerosandbox.py`. AeroSandbox is not used by the project itself.

| Quantity | This project | AeroSandbox | Difference |
|---|---|---|---|
| Air density at 0 ft, kg/m³ | 1.225 | 1.225 | +0.0% |
| Air density at 20,000 ft, kg/m³ | 0.6527 | 0.6527 | -0.0% |
| Air density at 35,000 ft, kg/m³ | 0.3796 | 0.3796 | -0.0% |
| Air density at 42,000 ft, kg/m³ | 0.2739 | 0.2739 | +0.0% |
| Speed of sound at 35,000 ft, m/s | 296.5 | 296.5 | -0.0% |
| Turbulent skin friction × 1000 at Reynolds number 1e+07 | 3.004 | 2.946 | +2.0% |
| Turbulent skin friction × 1000 at Reynolds number 1e+08 | 2.128 | 1.859 | +14.5% |
| Turbulent skin friction × 1000 at Reynolds number 4e+08 | 1.765 | 1.409 | +25.3% |
| Drag-divergence onset Mach number, lift coefficient 0.5 | 0.779 | 0.7789 | +0.0% |
| Span efficiency, aspect ratio 10 (tuned value against estimate) | 0.75 | 0.7867 | -4.7% |
| Wing weight of aircraft 3, lb (Torenbeek formula; printed 8,455) | 8,610 | 12,623 | -31.8% |
| Wing weight of aircraft 6, lb (Torenbeek formula; printed 17,162) | 16,596 | 27,333 | -39.3% |
| Wing weight of aircraft 8, lb (Torenbeek formula; printed 106,437) | 108,019 | 217,166 | -50.3% |

Skin friction: at large Reynolds numbers the two formulas part. Schoenherr's equation, a third reference, gives 2.93, 2.07, 1.72 at
the three Reynolds numbers, close to this project's values.

The wing-weight formula in AeroSandbox is for aluminium wings. The Lockheed designs assume 1990s composite structure, so
lower weights are expected here.
