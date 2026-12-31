/**
 * One money formatter for the whole product.
 *
 *   CODE + space + grouped integer      RWF 840,000
 *   the minus goes before the code      −RWF 26,500
 *
 * Amounts are rounded to whole units for display unless cents are asked
 * for; decimals are accepted on input. The minus is U+2212, not a hyphen.
 */

export const MINUS = '−'

/**
 * Whether a currency has a smaller coin worth showing. Most do (USD 12.50,
 * TL 3.75); some are counted in whole units only (RWF, UGX, JPY), and
 * those are never shown with decimals. TL is the app's name for TRY.
 */
const minor = new Map<string, boolean>()
export function hasCents(code: string): boolean {
  let v = minor.get(code)
  if (v === undefined) {
    try {
      const iso = code === 'TL' ? 'TRY' : code
      const digits = new Intl.NumberFormat('en', { style: 'currency', currency: iso })
        .resolvedOptions().maximumFractionDigits
      v = (digits ?? 2) > 0
    } catch {
      v = true
    }
    minor.set(code, v)
  }
  return v
}

export function group(n: number, cents = false): string {
  const a = Math.abs(n)
  // With cents on, an amount that has them shows both places: USD 12.50.
  if (cents && Math.round(a * 100) % 100 !== 0) {
    return a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  return Math.round(a).toLocaleString('en-US')
}

/**
 * With `cents` on (the default; Profile → Show cents), an amount shows its
 * decimals when it has them, in any currency that has a smaller coin.
 */
export function fmt(n: number, code: string, cents = false): string {
  cents = cents && hasCents(code)
  return (n < 0 && Math.abs(n) >= (cents ? 0.005 : 0.5) ? MINUS : '') + code + ' ' + group(n, cents)
}

/** Live comma grouping while a person types: 12 -> 123 -> 1,234 */
export function groupTyped(v: string): string {
  const parts = v.split('.')
  const whole = Number(parts[0] || 0).toLocaleString('en-US')
  return parts.length > 1 ? whole + '.' + parts[1] : whole
}

/**
 * A phone set to Turkish, French and many other languages shows a comma
 * on its number keyboard, not a point. A comma just typed at the end, with
 * no point yet, is that decimal mark. Every other comma is the grouping
 * the field itself shows (1,000) and is dropped.
 */
export function typedComma(raw: string): string {
  return raw.endsWith(',') && !raw.includes('.') ? raw.slice(0, -1) + '.' : raw
}

/** What a person typed into an amount field: digits and one point. */
export function typedAmount(raw: string): string {
  return clean(typedComma(raw))
}

/** Strip everything that is not a digit or a decimal point. */
export function clean(v: string): string {
  return v.replace(/[^0-9.]/g, '')
}

/**
 * The rules the numpad used to enforce, now applied to whatever the phone's
 * own keyboard sends: digits only plus one decimal point, at most two
 * decimals, at most nine characters.
 */
export function sanitizeAmount(raw: string): string {
  let v = typedComma(raw).replace(/[^0-9.]/g, '')
  const dot = v.indexOf('.')
  if (dot !== -1) {
    // Keep the first point, drop any others, then cap the decimals at two.
    const whole = v.slice(0, dot)
    const rest = v.slice(dot + 1).replace(/\./g, '')
    v = whole + '.' + rest.slice(0, 2)
  }
  return v.slice(0, 9)
}

export function toNumber(v: string): number {
  return Number(clean(v)) || 0
}
