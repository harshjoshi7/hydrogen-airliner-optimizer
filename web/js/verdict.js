// The sentence at the top of the page: which fuel needs less energy, and how far to trust it.
const FT = 0.3048;

// How far the model leans toward hydrogen, compared with Lockheed's designs: up to 6% in energy to 5,500 nmi and
// 9% at 10,000 nmi (results/validation.md), with a straight line between them.
export const lean = range => 0.06 + 0.03 * Math.max(0, range - 5500) / 4500;

export function verdict(h, k, range) {
  const names = [!h && 'hydrogen', !k && 'kerosene'].filter(Boolean);
  if (names.length) return [`No ${names.join(' or ')} aircraft can fly this mission.`, 'Its weight keeps growing faster than the fuel it can carry. Try a shorter range, lighter tanks or a lower Mach number.'];
  const gap = h.energy / k.energy - 1, pc = Math.round(Math.abs(gap) * 100), error = lean(range);
  const w = Math.round(100 * (h.gross / k.gross - 1));
  const weight = `The hydrogen aircraft is ${Math.abs(w)}% ${w < 0 ? 'lighter' : 'heavier'} at take-off and ${Math.round((h.length - k.length) * FT)} m longer.`;
  if (Math.abs(gap) < error) return ['Too close to call on energy.', `The model gives hydrogen ${pc}% ${gap < 0 ? 'less' : 'more'}, which is within its error. ${weight}`];
  const least = Math.round(100 * (1 - (1 + gap) / (1 - error)));
  const caution = `The model leans up to ${Math.round(error * 100)}% toward hydrogen, so the real gap could be ${gap < 0 ? `as small as ${least}%` : 'larger'}.`;
  return [`Hydrogen uses ${pc}% ${gap < 0 ? 'less' : 'more'} energy per seat.`, `${caution} ${weight}`];
}
