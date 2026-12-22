"""Find the best aircraft for a mission, and the range where hydrogen starts to use less energy."""
from .model import size

#          aspect ratio, cruise altitude (1000 ft), wing area margin, foam thickness (ft)
# aspect ratio stops at 11, the highest of the Lockheed designs the model was checked against
LOW, HIGH = [7.0, 28.0, 1.0, 0.15], [11.0, 42.0, 1.6, 1.0]
START = [[10.0, 35.0, 1.05, 0.5], [8.0, 38.0, 1.3, 0.35]]
FAIL = 1e9


def simplex(f, x0, step, tol=1e-10, max_iter=400):
    """Nelder-Mead search for the minimum of f, starting at x0."""
    n = len(x0)
    pts = [list(x0)] + [[x0[j] + (step[j] if j == i else 0.0) for j in range(n)] for i in range(n)]
    pts = [[f(p), p] for p in pts]
    for _ in range(max_iter):
        pts.sort(key=lambda t: t[0])
        if pts[n][0] - pts[0][0] <= tol * abs(pts[0][0]):
            break
        mid = [sum(p[1][j] for p in pts[:n]) / n for j in range(n)]
        def at(c):
            x = [mid[j] + c * (pts[n][1][j] - mid[j]) for j in range(n)]
            return [f(x), x]
        r = at(-1.0)
        if r[0] < pts[0][0]:
            e = at(-2.0)
            pts[n] = e if e[0] < r[0] else r
        elif r[0] < pts[n - 1][0]:
            pts[n] = r
        else:
            c = at(-0.5) if r[0] < pts[n][0] else at(0.5)
            if c[0] < min(r[0], pts[n][0]):
                pts[n] = c
            else:
                pts = [pts[0]] + [[0.0, [0.5 * (p[1][j] + pts[0][1][j]) for j in range(n)]] for p in pts[1:]]
                for p in pts[1:]:
                    p[0] = f(p[1])
    pts.sort(key=lambda t: t[0])
    return pts[0][1], pts[0][0]


def optimise(m, goal="energy"):
    """Best aircraft for mission m. goal is 'energy' (per seat-km) or 'gross' (take-off weight)."""
    n = 4 if m["fuel"] == "LH2" else 3                       # kerosene has no foam

    def clamp(x):
        return [min(max(v, lo), hi) for v, lo, hi in zip(x, LOW, HIGH)]

    def build(x):
        x = clamp(x) + [0.5] * (4 - n)
        return size(m, x[0], 1000 * x[1], x[2], x[3])

    def score(x):
        r = build(x)
        outside = sum(abs(v - c) for v, c in zip(x, clamp(x)))
        return (r[goal] if r else FAIL) * (1 + outside)

    best = None
    for start in START:
        x, v = simplex(score, clamp(start[:n]), [1.0, 2.0, 0.1, 0.1][:n])
        x, v = simplex(score, clamp(x), [-0.5, -1.0, 0.05, 0.05][:n])
        if best is None or v < best[1]:
            best = (x, v)
    return build(best[0]) if best[1] < FAIL else None


def crossover(pair, ranges):
    """Range (nmi) where the hydrogen aircraft starts to use less energy. pair(range) gives the two results."""
    last = None
    for x in ranges:
        h, k = pair(x)
        if not h or not k:
            continue
        gap = h["energy"] / k["energy"] - 1
        if last and last[1] > 0 >= gap:
            return last[0] + (x - last[0]) * last[1] / (last[1] - gap)
        last = (x, gap)
    return None
