import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const variants = [
  { name: 'community', key: 'sanTrainingCommunityAssessment' },
  { name: 'prison', key: 'sanTrainingPrisonAssessment' }
]
let browser
before(async () => { browser = await chromium.launch({ headless: true }) })
after(async () => { await browser?.close() })

const withPage = async (run) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(`${baseUrl}/san`)
    await run(page)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}
const seed = (page, key, data) => page.evaluate(({ key, data }) => {
  sessionStorage.setItem(key, JSON.stringify(data))
}, { key, data })
const saved = (page, key) => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key)
const focusedId = page => page.evaluate(() => document.activeElement.id)

for (const variant of variants) {
  const prefix = `${baseUrl}/san-training/${variant.name}`
  const prison = variant.name === 'prison'
  const childrenDetailsLabel = prison ? 'Details of children Alex lived with or plans to live with' : 'Details of children living with Alex'
  const childrenDetailsLimit = 2000

  test(`${variant.name}: qualifications details accept up to 2,000 characters`, async () => withPage(async page => {
    const question = prison
      ? 'Does Alex have any professional or vocational qualifications?'
      : 'Does Alex have any completed academic, professional or vocational qualifications?'
    await seed(page, variant.key, {
      employmentStatus: 'retired', employmentHistory: 'continuous', commitments: ['none'],
      qualifications: 'yes', difficulties: ['none']
    })
    await page.goto(`${prefix}/employment-details`)
    const group = page.getByRole('group', { name: question, exact: true })
    await group.waitFor()
    if (prison) {
      assert.equal(await group.getAttribute('aria-describedby'), 'qualifications-examples-hint qualifications-hint')
      assert.deepEqual(await group.locator(':scope > .govuk-hint').allTextContents(), [
        'For example, GCSEs, A levels, degrees, apprenticeships, trade qualifications, driving qualifications or professional certifications.',
        'Include any qualifications completed in custody.'
      ])
    }
    const status = group.locator('.govuk-character-count__status')
    await status.waitFor()
    assert.equal(await status.innerText(), 'You have 2,000 characters remaining')

    const field = group.locator('#qualifications-yes-details')
    const save = page.getByRole('button', { name: 'Save and continue', exact: true })
    const details = 'x'.repeat(2000)
    await field.fill(`${details}x`)
    await save.click()
    const error = page.locator('.govuk-error-summary a[href="#qualifications-yes-details"]')
    assert.match(await error.innerText(), /2,000 characters or fewer/)
    await field.fill(details)
    await save.click()
    await page.waitForURL(/employment-changes(?:\.html)?$/)
    assert.equal((await saved(page, variant.key)).qualificationsDetails, details)

    await page.goto(`${prefix}/employment-summary`)
    await page.getByRole('link', { name: `Change ${question}`, exact: true }).waitFor()
  }))

  test(`${variant.name}: employment support heading follows the number of selected areas`, async () => withPage(async page => {
    const caption = page.locator('main p.govuk-caption-l')
    const headings = page.getByRole('heading', { level: 1 })
    const readingQuestion = 'How much support does Alex need with reading?'

    await seed(page, variant.key, { employmentStatus: 'employed', difficulties: ['reading'] })
    await page.goto(`${prefix}/employment-difficulty`)
    await page.getByRole('heading', { level: 1, name: readingQuestion, exact: true }).waitFor()
    assert.equal(await headings.count(), 1)
    assert.match(await caption.innerText(), /^Employment and education/)

    await seed(page, variant.key, { employmentStatus: 'employed', difficulties: ['reading', 'writing'] })
    await page.reload()
    await page.getByRole('heading', { level: 1, name: /^Employment and education/ }).waitFor()
    assert.equal(await headings.count(), 1)
    assert.equal(await caption.count(), 0)
    const questions = page.locator('[data-ee-difficulty]:not([hidden]) h2')
    assert.deepEqual(await questions.allTextContents(), [readingQuestion, 'How much support does Alex need with writing?'])
    const sizes = await questions.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontSize))
    assert.equal(new Set(sizes).size, 1)
  }))

  test(`${variant.name}: labelled children fields, hints and conditional keyboard access`, async () => withPage(async page => {
    await page.goto(`${prefix}/personal-relationships-children`)
    await page.locator('#relationships-children [data-govuk-checkboxes-init]').waitFor()
    await page.locator('[data-san-error-group="character-count-relationships-children-details"][data-govuk-character-count-init]').waitFor({ state: 'attached' })
    const checkbox = page.getByRole('checkbox', { name: prison ? 'Yes, children they lived with or plan to live with' : 'Yes, children that live with them', exact: true })
    const field = page.getByRole('textbox', { name: childrenDetailsLabel, exact: true })
    assert.equal(await field.count(), 0)
    await checkbox.focus()
    await page.keyboard.press('Space')
    await field.waitFor()
    assert.equal(await checkbox.getAttribute('aria-expanded'), 'true')
    assert.equal(await field.getAttribute('aria-describedby'), 'relationships-children-details-hint relationships-children-details-info')
    await page.keyboard.press('Tab')
    assert.equal(await focusedId(page), 'relationships-children-details')
    await checkbox.press('Space')
    assert.equal(await field.count(), 0)
    assert.equal(await page.locator('#children-no').getAttribute('aria-describedby'), 'children-no-hint')
    if (variant.name === 'prison') {
      await seed(page, variant.key, { relationshipsChildren: ['lived-with'] })
      await page.goto(`${prefix}/personal-relationships-child-details`)
      await page.getByRole('textbox', { name: "How are the children identified affected by Alex's sentence? (optional)", exact: true }).waitFor()
    }
  }))

  test(`${variant.name}: native GOV.UK counts announce limits and block overlong answers without truncation`, async () => withPage(async page => {
    await seed(page, variant.key, { relationshipsChildren: ['lived-with'] })
    await page.goto(`${prefix}/personal-relationships-children`)
    const field = page.locator('#relationships-children-details')
    const root = page.locator('[data-san-error-group="character-count-relationships-children-details"][data-govuk-character-count-init]')
    await root.waitFor()
    const status = root.locator('.govuk-character-count__status')
    const live = root.locator('.govuk-character-count__sr-status')
    assert.equal(await field.getAttribute('maxlength'), null)
    assert.equal(await root.getAttribute('data-govuk-character-count-init'), '')
    assert.equal(await live.getAttribute('aria-live'), 'polite')
    assert.equal(await status.getAttribute('aria-hidden'), 'true')
    assert.equal(await page.locator('#relationships-children-details-info').textContent(), `You can enter up to ${childrenDetailsLimit.toLocaleString('en-GB')} characters`)
    assert.equal(await status.textContent(), `You have ${childrenDetailsLimit.toLocaleString('en-GB')} characters remaining`)

    for (const [length, message] of [
      [childrenDetailsLimit - 1, 'You have 1 character remaining'],
      [childrenDetailsLimit, 'You have 0 characters remaining'],
      [childrenDetailsLimit + 1, 'You have 1 character too many']
    ]) {
      await field.fill('x'.repeat(length))
      assert.equal((await field.inputValue()).length, length)
      assert.equal(await status.textContent(), message)
      await page.waitForFunction(({ id, message }) => document.getElementById(id).parentElement.querySelector('[aria-live]').textContent === message, { id: 'relationships-children-details', message })
    }
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    assert.ok(page.url().endsWith('/personal-relationships-children'))
    assert.equal(await page.locator('.govuk-error-summary:focus').count(), 1)
    assert.equal((await saved(page, variant.key)).relationshipsChildrenDetails, undefined)
    const errorLink = page.locator('.govuk-error-summary a')
    assert.equal(await errorLink.textContent(), `${childrenDetailsLabel} must be ${childrenDetailsLimit.toLocaleString('en-GB')} characters or fewer`)
    await errorLink.click()
    assert.equal(await focusedId(page), 'relationships-children-details')
    assert.match(await field.getAttribute('aria-describedby'), /san-error-character-count-relationships-children-details-0/)
    assert.equal(await status.textContent(), 'You have 1 character too many')
    assert.equal(await live.count(), 1)

    await field.fill('x'.repeat(childrenDetailsLimit))
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    await page.waitForURL(/personal-relationships-child-details(?:\.html)?$/)
    assert.equal((await saved(page, variant.key)).relationshipsChildrenDetails.length, childrenDetailsLimit)
    await page.goto(`${prefix}/personal-relationships-children`)
    await field.waitFor()
    assert.equal(await field.inputValue(), 'x'.repeat(childrenDetailsLimit))
    assert.equal(await status.textContent(), 'You have 0 characters remaining')
    assert.equal(await live.count(), 1)

    await field.fill('x'.repeat(childrenDetailsLimit + 1))
    await page.locator('#children-no').focus()
    await page.keyboard.press('Space')
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    await page.waitForURL(/personal-relationships-questions(?:\.html)?$/)
    assert.deepEqual((await saved(page, variant.key)).relationshipsChildren, ['no'])
  }))

  test(`${variant.name}: regular contact details have their own hint, limit and saved answer`, async () => withPage(async page => {
    await seed(page, variant.key, {
      relationshipsChildren: ['lived-with'],
      relationshipsChildrenDetails: 'Contact in person'
    })
    await page.goto(`${prefix}/personal-relationships-children`)
    await page.getByText(prison ? 'Contact in custody can be in person, by phone or by video call.' : 'Contact can be in person, by phone or by video call.', { exact: true }).waitFor()
    const otherChildren = page.getByRole('checkbox', { name: prison ? 'Yes, other children they had or have regular contact with' : 'Yes, children they have regular contact with, but do not live with', exact: true })
    const field = page.getByRole('textbox', { name: prison ? 'Details of other children Alex had or has regular contact with' : 'Details of children Alex has regular contact with but does not live with', exact: true })
    assert.equal(await field.count(), 0)
    await page.locator('#children-lived-with:checked').waitFor()
    await otherChildren.focus()
    await page.keyboard.press('Space')
    if (prison) assert.equal(await otherChildren.getAttribute('aria-describedby'), 'children-not-lived-with-hint')
    await page.locator('[data-san-error-group="character-count-relationships-children-not-lived-with-details"][data-govuk-character-count-init]').waitFor()
    await field.fill('x'.repeat(2001))
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    await page.locator('.govuk-error-summary a[href="#relationships-children-not-lived-with-details"]').waitFor()
    const details = 'Contact by video call. '.padEnd(2000, 'x')
    await field.fill(details)
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    await page.waitForURL(/personal-relationships-child-details(?:\.html)?$/)
    const session = await saved(page, variant.key)
    assert.deepEqual(session.relationshipsChildren, ['lived-with', 'not-lived-with'])
    assert.equal(session.relationshipsChildrenDetails, 'Contact in person')
    assert.equal(session.relationshipsChildrenNotLivedWithDetails, details)
    await page.goto(`${prefix}/personal-relationships-children`)
    await field.waitFor()
    assert.equal(await field.inputValue(), details)
  }))

  if (prison) test('prison: child details complete without a custody visits answer', async () => withPage(async page => {
    const parentingQuestion = 'Did Alex have any day-to-day parenting responsibilities before custody?'
    const visitsQuestion = 'Are there any children visiting Alex in custody?'
    await seed(page, variant.key, { relationshipsChildren: ['lived-with'] })
    await page.goto(`${prefix}/personal-relationships-child-details`)
    const parenting = page.getByRole('group', { name: parentingQuestion, exact: true })
    await parenting.locator('[data-govuk-radios-init]').waitFor()
    await page.locator('[data-san-error-group="character-count-relationships-children-impact"][data-govuk-character-count-init]').waitFor()
    assert.equal(await page.getByRole('group', { name: visitsQuestion, exact: true }).count(), 0)
    const save = page.getByRole('button', { name: 'Save and continue', exact: true })
    await save.press('Enter')
    await page.locator('.govuk-error-summary').getByText('Select if Alex had any day-to-day parenting responsibilities before custody').waitFor()
    await parenting.getByRole('radio', { name: 'Yes', exact: true }).press('Space')
    await save.press('Enter')
    await page.waitForURL(/personal-relationships-questions(?:\.html)?$/)
    const session = await saved(page, variant.key)
    assert.equal(session.relationshipsParenting, 'yes')
    await seed(page, variant.key, { ...session, relationshipsChildrenVisiting: 'yes' })
    await page.goto(`${prefix}/personal-relationships-summary`)
    await page.getByRole('term').filter({ hasText: parentingQuestion }).waitFor()
    assert.equal(await page.getByText(visitsQuestion, { exact: true }).count(), 0)
  }))

  test(`${variant.name}: offence analysis accepts up to 4,000 characters in each main text field`, async () => withPage(async page => {
    await page.goto(`${prefix}/offence-analysis`)
    const ids = ['offence-description', 'offence-why']
    const counter = (id) => page.locator(`[data-san-error-group="character-count-${id}"]`)
    const status = (id) => counter(id).locator('.govuk-character-count__status')
    const save = page.getByRole('button', { name: 'Save and continue', exact: true })
    const errors = page.locator('.govuk-error-summary')
    for (const id of ids) {
      assert.equal(await status(id).textContent(), 'You have 4,000 characters remaining')
      await page.locator(`#${id}`).fill('x'.repeat(4001))
    }
    await save.click()
    for (const id of ids) {
      const field = page.locator(`#${id}`)
      assert.match(await errors.locator(`a[href="#${id}"]`).innerText(), /4,000 characters or fewer/)
      assert.equal((await field.inputValue()).length, 4001)
      await field.fill('x'.repeat(4000))
    }
    await save.click()
    assert.doesNotMatch(await errors.innerText(), /characters or fewer/)
    for (const id of ids) {
      assert.equal(await status(id).textContent(), 'You have 0 characters remaining')
      assert.equal(await counter(id).locator('[aria-live="polite"]').count(), 1)
      assert.doesNotMatch(await page.locator(`#${id}`).getAttribute('aria-describedby'), /san-error-character-count/)
    }
  }))

  test(`${variant.name}: short conditional limits are retained`, async () => withPage(async page => {
    await seed(page, variant.key, { offenceMotivations: ['other'] })
    await page.goto(`${prefix}/offence-analysis`)
    const field = page.locator('#motivation-other-details')
    const status = field.locator('..').locator('.govuk-character-count__status')
    await status.waitFor()
    await field.fill('x'.repeat(128))
    assert.equal(await status.textContent(), 'You have 0 characters remaining')
    await field.press('End')
    await page.keyboard.type('x')
    assert.equal((await field.inputValue()).length, 129)
    assert.equal(await status.textContent(), 'You have 1 character too many')
    await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
    assert.match(await page.locator('.govuk-error-summary').innerText(), /128 characters or fewer/)
  }))

  test(`${variant.name}: conditional radios keep GOV.UK ARIA and keyboard behaviour`, async () => withPage(async page => {
    await page.goto(`${prefix}/health`)
    const yes = page.locator('#physical-yes')
    const details = page.locator('#physical-yes-details')
    assert.equal(await yes.getAttribute('aria-controls'), 'conditional-physical-yes')
    assert.equal(await yes.getAttribute('aria-expanded'), 'false')
    await yes.focus()
    await page.keyboard.press('Space')
    assert.equal(await yes.getAttribute('aria-expanded'), 'true')
    await page.keyboard.press('Tab')
    assert.equal(await focusedId(page), 'physical-yes-details')
    assert.equal(await details.isVisible(), true)
    assert.match(await page.locator('#conditional-physical-yes').ariaSnapshot(), /textbox "Give details \(optional\)"/)
    await yes.focus()
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.locator('#physical-no').isChecked(), true)
    assert.equal(await yes.getAttribute('aria-expanded'), 'false')
    assert.equal(await details.isVisible(), false)
  }))

  test(`${variant.name}: labels, counters and errors reflow at 320px`, async () => withPage(async page => {
    await page.setViewportSize({ width: 320, height: 900 })
    await page.goto(`${prefix}/personal-relationships-children`)
    await page.locator('#children-lived-with').check()
    await page.locator('#relationships-children-details').fill('x'.repeat(401))
    await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
    assert.equal(await page.locator('.govuk-error-summary:focus').count(), 1)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }))

  test(`${variant.name}: dynamically generated drug details use the same count component`, async () => withPage(async page => {
    await seed(page, variant.key, {
      drugUse: 'yes', drugTypes: ['other'], drugsInCustody: 'yes',
      extraDrugs: [{ id: 'extra-1', name: 'Example substance', lastUsed: 'last-six' }],
      drugLastUsed: {}, drugFrequency: { 'extra-1': 'daily' }
    })
    await page.goto(`${prefix}/drugs-before`)
    const field = page.locator('#frequency-extra-1-details')
    await field.waitFor()
    await field.fill('x'.repeat(2001))
    const count = field.locator('..').locator('.govuk-character-count__status')
    assert.equal(await count.textContent(), 'You have 1 character too many')
    assert.match(await field.getAttribute('aria-describedby'), /frequency-extra-1-details-hint/)
    await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
    assert.equal(await page.locator('.govuk-error-summary:focus').count(), 1)
    assert.ok(page.url().endsWith('/drugs-before'))
  }))

  test(`${variant.name}: one banner, main and footer; drug summary heading hierarchy`, async () => withPage(async page => {
    await seed(page, variant.key, {
      drugUse: 'yes', drugTypes: ['heroin'], drugLastUsed: { heroin: 'last-six' },
      drugFrequency: { heroin: 'daily' }, injectedDrugs: ['none'], drugsInCustody: 'yes'
    })
    await page.goto(`${prefix}/drugs-summary`)
    for (const role of ['banner', 'main', 'contentinfo']) assert.equal(await page.getByRole(role).count(), 1)
    assert.equal(await page.getByRole('contentinfo').getByRole('link', { name: 'Accessibility statement' }).count(), 1)
    assert.equal(await page.locator('main h1:visible').count(), 1)
    const headings = await page.locator('#summary h2, #summary h3').evaluateAll(elements => elements.map(element => ({ tag: element.tagName, text: element.textContent.trim() })))
    assert.match(headings[0].text, /Used in/)
    assert.equal(headings[0].tag, 'H2')
    assert.deepEqual(headings[1], { tag: 'H3', text: 'Heroin' })
    const tab = page.getByRole('tab', { name: 'Summary', exact: true })
    await tab.focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.getByRole('tab', { name: 'Practitioner analysis', exact: true }).getAttribute('aria-selected'), 'true')
  }))

  for (const file of ['accommodation', 'employment', 'health', 'personal-relationships', 'thinking-behaviours']) {
    test(`${variant.name}/${file}: completion focuses the updated heading, not the hidden form`, async () => withPage(async page => {
      await page.goto(`${prefix}/${file}-summary.html#practitioner-analysis`)
      for (const question of ['strengths', 'harm', 'reoffending']) await page.locator(`#analysis-${question}-no`).check()
      const complete = page.getByRole('button', { name: 'Mark as complete', exact: true })
      await complete.focus()
      await page.keyboard.press('Enter')
      await page.locator('.san-content-header h1:focus').waitFor()
      assert.match(await page.locator('h1:focus').textContent(), /, Complete/)
      await page.keyboard.press('Tab')
      assert.equal(await page.locator('[role="tab"]:focus').count(), 1)
      await page.reload()
      assert.equal(await page.locator('[data-san-status]').textContent(), 'Complete')
    }))
  }

  test(`${variant.name}: offence saves to Summary and completes from Practitioner analysis`, async () => withPage(async page => {
    await seed(page, variant.key, {
      offenceDescription: 'Synthetic example offence.', offenceElements: ['none'],
      offenceWhy: 'Example circumstances.', offenceMotivations: ['financial'],
      offenceCommittedAgainst: ['other'], offenceCommittedOtherDetails: 'Property.',
      offenceInvolved: '1', offenceLeader: 'no', offenceRecognise: 'yes',
      offenceResponsibility: 'yes', offenceEscalation: 'no',
      offencePatterns: 'No previous pattern.', offenceLinked: 'no'
    })
    await page.goto(`${prefix}/offence-analysis-impact`)
    const complete = page.getByRole('button', { name: 'Mark as complete', exact: true })
    assert.equal(await complete.count(), 0)
    await page.locator('#linked-no:checked').waitFor()
    await page.getByRole('button', { name: 'Save and continue', exact: true }).press('Enter')
    await page.waitForURL(/offence-analysis-summary\.html$/)
    const summary = page.getByRole('tab', { name: 'Summary', exact: true })
    await page.getByRole('tab', { name: 'Summary', exact: true, selected: true }).waitFor()
    assert.equal(await complete.count(), 0)
    assert.equal((await saved(page, variant.key)).offenceComplete, false)
    await page.getByRole('button', { name: 'Go to practitioner analysis', exact: true }).press('Enter')
    assert.equal(await summary.getAttribute('aria-selected'), 'false')
    await page.getByRole('tabpanel', { name: 'Practitioner analysis', exact: true }).getByRole('button', { name: 'Mark as complete', exact: true }).press('Enter')
    await page.locator('.san-content-header h1:focus').waitFor()
    assert.match(await page.locator('h1:focus').textContent(), /, Complete/)
    await page.reload()
    await page.locator('[data-san-status]').filter({ hasText: /^Complete$/ }).waitFor()
    assert.equal(await complete.count(), 0)
  }))
}

test('character counts and landmarks outside training are not changed', async () => withPage(async page => {
  for (const path of ['/san-research/offence-analysis', '/san-prison/offence-analysis']) {
    await page.goto(`${baseUrl}${path}`)
    assert.equal(await page.locator('#offence-description').getAttribute('maxlength'), '2000')
    assert.equal(await page.locator('[data-module="govuk-character-count"]').count(), 0)
    assert.equal(await page.getByRole('banner').count(), 2)
  }
}))
