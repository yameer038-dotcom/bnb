// Bad input in the address and in the browser's saved data: an old link, a typo or a hand-edited address must give a readable page,
// never a crash, "NaN", "Invalid Date" or a blank page; the fixture also fails the test on any JavaScript error or error 500.
import { expect, test } from './fixtures.js'
import { GUEST, english, signIn } from './helpers.js'

test.beforeEach(async ({ page }) => english(page))

const ADDRESSES = [
  '/#/book/stone-house?check_in=garbage&check_out=zzz&guests=abc',
  '/#/book/stone-house?check_in=2027-02-30&check_out=2027-03-01&guests=2',
  '/#/book/stone-house?check_in=2027-03-05&check_out=2027-03-01&guests=2',
  '/#/book/stone-house?check_in=&check_out=&guests=-3',
  '/#/book/stone-house?kind=day&check_in=',
  '/#/book/stone-house?kind=day&check_in=2027-01-10&guests=0',
  '/#/car/car-ex-001/book?start=garbage&end=',
  '/#/car/car-ex-001?start=2027-13-45&end=2027-14-01',
  '/#/car/car-ex-001/book?start=2027-05-10&end=2027-05-01',
  '/#/event/event-ex-001?date=garbage&standard=-5&vip=abc&child=999',
  '/#/event/event-ex-001?standard=0&vip=0',
  '/#/ride/ride-ex-001?from=nowhere&to=x&date=garbage',
  '/#/guide/guide-ex-001?date=garbage&length=weird&people=-1',
  '/#/cars?city=nowhere&start=zzz&end=yyy',
  '/#/events?start=garbage&city=nowhere',
  '/#/guides?city=nowhere&date=garbage',
  '/#/transport?from=x&to=y&date=zzz',
  '/#/plan?city=nowhere&start=garbage&end=2020-01-01',
  '/#/journey?start=garbage',
  '/#/browse?city=nowhere&min=abc&max=-1&guests=99',
  '/#/signin?next=',
  '/#/signup?as=host&next=%23%2Fadmin',
  '/#/family?x=1',
  '/#/place/stone-house?check_in=garbage',
]

test('addresses with bad dates, numbers and places give a readable page', async ({ page }) => {
  test.setTimeout(150_000)
  await signIn(page, GUEST)
  const bad = []
  for (const path of ADDRESSES) {
    await page.goto(path)
    await page.reload()
    const main = page.locator('main')
    await expect(main).toBeAttached()
    const stuck = await main.getByText(/^Loading…$/).first().waitFor({ state: 'detached', timeout: 6_000 }).then(() => false).catch(() => true)
    const text = (await main.innerText()).trim()
    if (stuck) bad.push(`${path}: "Loading…" after 6 s`)
    else if (!text) bad.push(`${path}: blank`)
    if (/\b(undefined|NaN|Invalid Date|\[object Object\])\b/.test(text)) bad.push(`${path}: ${text.match(/.{0,30}(undefined|NaN|Invalid Date|\[object Object\]).{0,30}/)?.[0]}`)
  }
  expect(bad, 'addresses that give a broken page').toEqual([])
})

test('hand-damaged saved data in the browser (trip plan, relatives, language, currency) does not break the pages', async ({ page }) => {
  test.setTimeout(75_000)
  await signIn(page, GUEST)
  await page.addInitScript(() => {
    localStorage.setItem('journey', '{bad json')
    localStorage.setItem('family-people', '[1,2,')
    localStorage.setItem('currency', 'martian')
    sessionStorage.setItem('draft:booking:stone-house:other', '"not an object"')
    sessionStorage.setItem('draft:booking:stone-house:tx', '{"x":1}')
    sessionStorage.setItem('draft:host-new', '[[[')
  })
  const bad = []
  for (const path of ['/#/journey', '/#/family', '/#/plan', '/#/book/stone-house?check_in=2027-04-01&check_out=2027-04-03&guests=2', '/#/saved', '/#/browse', '/#/host/new']) {
    await page.goto(path)
    await page.reload()
    const main = page.locator('main')
    await expect(main).toBeAttached()
    const stuck = await main.getByText(/^Loading…$/).first().waitFor({ state: 'detached', timeout: 6_000 }).then(() => false).catch(() => true)
    const text = (await main.innerText()).trim()
    if (stuck) bad.push(`${path}: "Loading…" after 6 s`)
    else if (!text) bad.push(`${path}: blank`)
    if (/\b(undefined|NaN|Invalid Date|\[object Object\]|Something went wrong)\b/.test(text)) bad.push(`${path}: ${text.slice(0, 80)}`)
  }
  expect(bad, 'pages that break on damaged saved data').toEqual([])
})
