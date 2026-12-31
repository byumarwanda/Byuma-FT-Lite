/**
 * Recording on another day, and amounts with decimals. Runs on the sample
 * data (?sample), so it needs no emulator and saves nothing.
 *
 *   npx vite preview --port 4173 &
 *   node scripts/check-recording.mjs
 */
import { chromium } from 'playwright'

const BASE = process.env.APP_URL || 'http://localhost:4173/Byuma-FT-Lite/'

let failures = 0
const check = (name, ok, extra = '') => {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`)
  if (!ok) failures++
}

const ymd = (daysAgo) => {
  const d = new Date(Date.now() - daysAgo * 864e5)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const label = (daysAgo) => {
  const d = new Date(Date.now() - daysAgo * 864e5)
  return d.getDate() + ' ' + MON[d.getMonth()]
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const ctx = await browser.newContext({
  viewport: { width: 360, height: 800 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const page = await ctx.newPage()
page.on('pageerror', (e) => {
  console.log('  ! page error:', e.message)
  failures++
})

const toast = async () => {
  await page.waitForSelector('.toast-text', { timeout: 5000 })
  const t = (await page.textContent('.toast-text')).trim()
  await page.waitForSelector('.toast-text', { state: 'detached', timeout: 8000 }).catch(() => {})
  return t
}
const pill = (aria) => page.locator(`.day-pick:has(input[aria-label="${aria}"])`)
const home = async () => {
  await page.click('.tab >> text="Home"')
  await page.waitForSelector('.amount-display')
}

await page.goto(BASE + '?sample', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.amount-display', { timeout: 15000 })

console.log('\n1. An expense on another day')
check('the day starts on Today', (await pill('Day of the expense').innerText()).trim() === 'Today')
await page.click('.amount-display')
await page.fill('input[aria-label="Amount"]', '2400')
await page.click('.method-btn >> text=Cash')
await page.fill('input[aria-label="Day of the expense"]', ymd(1))
check('picking yesterday shows it, marked', (await pill('Day of the expense').innerText()).trim() === 'Yesterday' && (await pill('Day of the expense').getAttribute('class')).includes('is-set'))
await page.click('.cta')
check('the toast says which day', /Recorded RWF 2,400, yesterday\./.test(await toast()))
check('the next one starts on Today again', (await pill('Day of the expense').innerText()).trim() === 'Today')
await page.click('.tab >> text="History"')
await page.waitForSelector('.tl-group')
const yesterday = page.locator('.tl-group', { has: page.locator('.tl-day', { hasText: 'Yesterday' }) })
check('History has it under Yesterday', (await yesterday.locator('.tl-sum').innerText()).includes('19,200'), await yesterday.locator('.tl-sum').innerText())
await home()

console.log('\n2. A day in the future is not taken')
await page.fill('input[aria-label="Day of the expense"]', ymd(-1))
check('tomorrow falls back to Today', (await pill('Day of the expense').innerText()).trim() === 'Today')

console.log('\n3. Decimals, typed with a comma')
await page.click('button[aria-label="Profile"]')
await page.click('.main-cur-btn >> text=TL')
await page.click('button[aria-label="Back"]').catch(() => {})
await home()
await page.click('.amount-display')
await page.focus('input[aria-label="Amount"]')
await page.keyboard.type('12,5')
check('a comma keyboard gives a decimal point', (await page.textContent('.amount-figure')).trim() === '12.5', await page.textContent('.amount-figure'))
await page.click('.method-btn >> text=Cash')
check('the button shows the cents', (await page.textContent('.cta')).includes('TL 12.50'), await page.textContent('.cta'))
await page.click('.cta')
check('and the toast', /Recorded TL 12\.50\./.test(await toast()))
await page.click('.tab >> text="History"')
await page.waitForSelector('.tl-row')
check('History shows TL 12.50, not TL 13', (await page.locator('.tl-amount', { hasText: 'TL 12.50' }).count()) > 0)
await home()
await page.click('button[aria-label="Profile"]')
await page.click('.main-cur-btn >> text=RWF')
await page.click('button[aria-label="Back"]').catch(() => {})
await home()
await page.click('.amount-display')
await page.focus('input[aria-label="Amount"]')
await page.keyboard.type('1500,5')
await page.click('.method-btn >> text=Cash')
check('RWF, counted in whole francs, shows none', (await page.textContent('.cta')).includes('RWF 1,501'), await page.textContent('.cta'))
await page.fill('input[aria-label="Amount"]', '')

console.log('\n4. Income on another day')
await page.click('text=Record income')
await page.waitForSelector('input[aria-label="Income amount"]')
await page.waitForTimeout(600)
await page.fill('input[aria-label="Income amount"]', '30000')
await page.fill('input[aria-label="Where it came from"]', 'Gift from mum')
await page.fill('input[aria-label="Day it came in"]', ymd(3))
check('the income form has its own day', (await pill('Day it came in').innerText()).trim() === label(3))
await page.click('.recorder-income .editor-save')
check('the toast says which day', new RegExp(`from Gift from mum, on ${label(3)}\\.`).test(await toast()))
await page.click('.tab >> text="History"')
await page.waitForSelector('.tl-group')
const day3 = page.locator('.tl-group', { has: page.locator('.tl-day', { hasText: label(3) }) })
check('History has it on that day', (await day3.locator('text=Gift from mum').count()) === 1)

await browser.close()
console.log(failures ? `\n${failures} problem(s).` : '\nEverything checked out.')
process.exit(failures ? 1 : 0)
