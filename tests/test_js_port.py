"""The browser model must give the same numbers as the Python model."""
import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from h2air.cases import mission, new_mission
from h2air.lockheed import AIRCRAFT
from h2air.model import size
from h2air.optimise import optimise

HERE = Path(__file__).parent


def flat(x, name=""):
    if isinstance(x, dict):
        for k, v in x.items():
            yield from flat(v, f"{name}.{k}")
    elif isinstance(x, (list, tuple)):
        for i, v in enumerate(x):
            yield from flat(v, f"{name}[{i}]")
    else:
        yield name, x


def same(py, js, tol):
    a, b = dict(flat(py)), dict(flat(js))
    assert a.keys() == b.keys()
    for k, v in a.items():
        if isinstance(v, (int, float)):
            assert b[k] == pytest.approx(v, rel=tol, abs=1e-12), k
        else:
            assert b[k] == v, k


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_browser_model_matches_python():
    rnd = random.Random(4)
    picks = [(rnd.choice(["LH2", "JetA"]), rnd.randrange(100, 451, 10), rnd.randrange(500, 7001, 250), rnd.uniform(0.7, 0.88),
              rnd.randrange(5000, 12001, 500), rnd.uniform(0.6, 1.6), rnd.uniform(0.5, 2.0)) for _ in range(40)]
    cases = {"size": [[mission(k), a["AR"], a["altitude"], 1.0, 0.5] for k, a in AIRCRAFT.items()]
             + [[new_mission(*p), rnd.uniform(7, 11), rnd.uniform(28000, 42000), rnd.uniform(1, 1.6), rnd.uniform(0.15, 1)] for p in picks],
             "optimise": [[new_mission(*p), g] for p, g in zip(picks[:4], ("energy", "gross") * 2)], "mission": picks}
    out = subprocess.run(["node", str(HERE / "js/check_port.mjs")], input=json.dumps(cases), capture_output=True, text=True, check=True)
    js = json.loads(out.stdout)
    for c, r in zip(cases["size"], js["size"]):
        same(size(*c), r, 1e-9)
    for p, r in zip(picks, js["mission"]):
        same(new_mission(*p), r, 1e-12)
    for c, r in zip(cases["optimise"], js["optimise"]):
        assert r[c[1]] == pytest.approx(optimise(*c)[c[1]], rel=1e-7)      # flat optimum: compare the value reached


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_headline_states_the_lean():
    out = subprocess.run(["node", str(HERE / "js/check_verdict.mjs")], capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
