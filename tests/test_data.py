"""The hand-copied printouts must add up to their printed totals."""
import pytest

from h2air.lockheed import AIRCRAFT, PARTS


@pytest.mark.parametrize("k", AIRCRAFT)
def test_printed_weights_add_up(k):
    a = AIRCRAFT[k]
    assert sum(a[p] for p in PARTS) == pytest.approx(a["empty"], rel=5e-4)
    assert a["empty"] + a["operational"] + a["standard"] == pytest.approx(a["owe"], abs=2)
    assert a["owe"] + a["payload"] + a["mission_fuel"] == pytest.approx(a["gross"], abs=2)
