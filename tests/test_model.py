"""Physics checks that do not depend on the Lockheed data."""
from math import pi

import pytest

from h2air.cases import mission, new_mission
from h2air.model import atmosphere, boil_off, size, tank
from h2air.optimise import optimise, simplex

M_LH2, M_JET = new_mission("LH2", 200, 3000), new_mission("JetA", 200, 3000)


def test_atmosphere_table_values():
    # US Standard Atmosphere 1976 at 0, 10 and 15 km (geopotential)
    for h, T, p in ((0, 288.15, 101325), (10000, 223.15, 26436), (15000, 216.65, 12045)):
        t = atmosphere(h / 0.3048)
        assert t[0] == pytest.approx(T, abs=0.01) and t[1] == pytest.approx(p, rel=1e-3)


@pytest.mark.parametrize("m", [M_LH2, M_JET, mission("7")])
def test_weight_closes(m):
    r = size(m, 9, 35000, 1.1)
    assert sum(r["groups"].values()) == pytest.approx(r["owe"], rel=1e-12)
    assert r["owe"] + r["payload"] + r["mission_fuel"] == pytest.approx(r["gross"], rel=1e-8)
    assert len(r["segments"]) == m["legs"]
    assert sum(s[k] for s in r["segments"] for k in ("taxi", "climb", "cruise", "descent")) == pytest.approx(r["block_fuel"], rel=1e-9)


def test_limits_are_respected():
    for m in (M_LH2, M_JET):
        r = size(m, 9, 35000)
        assert r["field"] <= m["field"] * (1 + 1e-6)
        assert (r["gross"] - r["block_fuel"]) / r["S"] <= 102 * (1 + 1e-6)


def test_tank_of_long_cylinder():
    vol, length, area = tank(1e6, 20, 0.5)
    assert vol == pytest.approx(1e6 / 4.18)
    assert area == pytest.approx(4 * vol / 18.5, rel=0.01)               # ends hardly matter in a long tank
    assert length > vol / (pi / 4 * 18.5 ** 2)


def test_boil_off_by_hand():
    # 100 ft2, 1 ft foam, 1 h: 0.02 * 9.2903 * 229.7 / 0.3048 = 140.0 W -> 1.130 kg
    assert boil_off(100, 1, 1) == pytest.approx(140.03 * 3600 / 446e3 * 2.20462, rel=1e-3)
    assert boil_off(100, 0.5, 1) == pytest.approx(2 * boil_off(100, 1, 1))


def test_right_directions():
    base = size(M_LH2, 9, 35000)
    assert size(dict(M_LH2, tank_factor=1.5), 9, 35000)["gross"] > base["gross"]
    assert size(dict(M_LH2, foam_factor=2.0), 9, 35000)["energy"] > base["energy"]
    assert size(dict(M_LH2, range=4000), 9, 35000)["gross"] > base["gross"]
    assert size(M_LH2, 9, 35000, 1.0, 0.8)["boil_off"] < base["boil_off"]
    assert size(M_JET, 9, 35000)["length"] < base["length"]


def test_impossible_mission_is_refused():
    m = new_mission("JetA", 130, 14000)
    assert size(m, 7, 28000) is None
    assert optimise(m) is None


def test_simplex_on_known_function():
    x, v = simplex(lambda p: (1 - p[0]) ** 2 + 100 * (p[1] - p[0] ** 2) ** 2, [-1.2, 1.0], [0.5, 0.5], tol=0)
    assert x == pytest.approx([1, 1], abs=1e-5)


@pytest.mark.parametrize("m,goal", [(M_LH2, "energy"), (M_LH2, "gross"), (M_JET, "energy"), (M_JET, "gross")])
def test_optimiser_against_scipy(m, goal):
    de = pytest.importorskip("scipy.optimize").differential_evolution
    from h2air.optimise import HIGH, LOW
    n = 4 if m["fuel"] == "LH2" else 3
    f = lambda x: (size(m, x[0], 1000 * x[1], x[2], x[3] if n == 4 else 0.5) or {goal: 1e9})[goal]
    ref = de(f, list(zip(LOW, HIGH))[:n], seed=1, popsize=8, maxiter=40, tol=1e-9)
    assert optimise(m, goal)[goal] == pytest.approx(ref.fun, rel=1e-4)
