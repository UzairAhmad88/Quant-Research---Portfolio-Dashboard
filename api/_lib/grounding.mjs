/**
 * Number check: every figure the model writes must exist in the data it was given.
 * Catches the most damaging kind of hallucination in a finance tool, an invented statistic.
 */
const COMMON = new Set([14, 20, 50, 95, 100, 200, 252, 500]);

function collectNumbers(value, out = []) {
  if (typeof value === 'number') out.push(Math.abs(value));
  else if (typeof value === 'string') for (const m of value.matchAll(/\d+(?:\.\d+)?/g)) out.push(Number(m[0]));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectNumbers(v, out));
  return out;
}

const collectText = (value) =>
  typeof value === 'string' ? value
    : value && typeof value === 'object' ? Object.values(value).map(collectText).join(' \n ') : '';

export function checkNumbers(answer, source) {
  const allowed = collectNumbers(source);
  const text = collectText(answer).replace(/\d{4}-\d{2}-\d{2}/g, ' ');
  const unmatched = [];
  let checked = 0;
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0].replace(/,+$/, '');
    const n = Number(raw.replace(/,/g, ''));
    const decimals = raw.split('.')[1]?.length ?? 0;
    const isYear = decimals === 0 && n >= 1990 && n <= 2100;
    if (decimals === 0 && (n <= 12 || COMMON.has(n) || isYear)) continue;
    checked++;
    const tolerance = 0.5 * 10 ** -decimals + 1e-9;
    if (!allowed.some((a) => Math.abs(a - n) <= tolerance)) unmatched.push(raw);
  }
  return { checked, matched: checked - unmatched.length, unmatched: [...new Set(unmatched)] };
}
