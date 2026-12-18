import assert from 'node:assert/strict'
import { test } from 'node:test'

const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')

test('Research opens by keyboard and deep link, and prints the report without the prototype tabs', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const page = await browser.newPage()
    await page.goto(`${baseUrl}/training-launchpad`)
    await page.getByRole('tab', { name: 'Reference' }).press('ArrowRight')
    const researchUrl = `${baseUrl}/training-launchpad#research`
    await page.waitForURL(researchUrl)
    const panel = page.getByRole('tabpanel', { name: 'Research', exact: true })
    await page.getByRole('tab', { name: 'Research' }).press('Tab')
    assert.equal(await panel.evaluate(el => el === document.activeElement), true)
    await page.reload()
    const tabs = panel.getByRole('tablist', { name: 'Research report sections' })
    const results = panel.getByRole('tabpanel', { name: 'Results', exact: true })
    const breakdown = results.getByRole('heading', { name: 'Who raised each theme' })
    await results.waitFor()
    assert.equal(await breakdown.isVisible(), false)
    await results.locator('summary').press('Enter')
    await breakdown.waitFor()
    await results.locator('summary').press('Enter')
    await tabs.getByRole('tab', { name: 'Results' }).press('ArrowRight')
    await panel.getByRole('table', { name: 'Other changes, by estimated effort' }).waitFor()
    assert.equal(await results.isVisible(), false)
    await tabs.getByRole('tab', { name: 'Changes' }).press('ArrowRight')
    await panel.getByRole('heading', { name: 'About the research' }).waitFor()
    await tabs.getByRole('tab', { name: 'References' }).click()
    await panel.getByRole('link', { name: 'Miro board with all research results' }).waitFor()
    assert.equal(page.url(), researchUrl)

    await page.emulateMedia({ media: 'print' })
    await panel.getByRole('heading', { name: 'Who raised each theme' }).waitFor()
    await panel.getByRole('heading', { name: 'Biggest UX issue:' }).waitFor()
    const reportText = async (container) => (await container.getByRole('article').innerText()).replace(/\s+/g, ' ').trim()
    const tabText = await reportText(panel)
    await page.emulateMedia({ media: 'screen' })
    await page.addInitScript(() => { window.print = () => { document.body.dataset.printRequested = 'true' } })
    await panel.getByRole('link', { name: 'Print or save this report as a PDF' }).click()
    await page.locator('body[data-print-requested]').waitFor()
    await page.emulateMedia({ media: 'print' })
    assert.equal(await reportText(page), tabText)
    assert.equal(await page.getByRole('tablist').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Start training launchpad' }).count(), 0)
    assert.equal(await page.getByRole('link', { name: 'Back to the Research tab' }).isVisible(), false)

    const noJs = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
    await noJs.goto(researchUrl)
    assert.equal(await noJs.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await noJs.getByRole('heading', { name: 'About the research' }).waitFor()
    await noJs.getByRole('link', { name: 'Print or save this report as a PDF' }).click()
    assert.equal(await reportText(noJs), tabText)
    assert.equal(await noJs.getByRole('link', { name: 'Back to the Research tab' }).getAttribute('href'), '/training-launchpad#research')
  } finally {
    await browser.close()
  }
})

test('Only the linked Accessibility and Cookies policy pages show the Report a problem disclosure', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const report = page.locator('.policy-report-problem')
    const footer = page.getByRole('contentinfo')
    for (const policy of ['Accessibility', 'Cookies policy']) {
      await page.goto(`${baseUrl}/training-launchpad/your-sessions`)
      assert.equal(await report.count(), 0)
      const support = footer.locator('summary').filter({ hasText: 'Is this page not working correctly?' })
      await support.press('Enter')
      assert.equal(await footer.getByText('Preferences ID', { exact: true }).isVisible(), true)

      await footer.getByRole('link', { name: policy, exact: true }).click()
      assert.deepEqual(await footer.getByRole('link').allTextContents(), ['Accessibility', 'Cookies policy'])
      const details = report.locator('details')
      const copy = report.getByRole('button', { name: 'Copy', exact: true })
      assert.equal(await support.count(), 0)
      assert.equal(await report.locator('+ footer').count(), 1)
      assert.equal(await details.getAttribute('open'), null)
      await details.locator('summary').filter({ hasText: 'Report a problem' }).press('Enter')
      await copy.click()
      await report.getByRole('status').getByText('Request details copied.').waitFor()
      const displayedDetails = await report.locator('pre').textContent()
      assert.match(displayedDetails, /^Request ID: [a-f\d]{32}\nTrace ID: [a-f\d]{32}$/)
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), displayedDetails)
    }

    await page.goto(`${baseUrl}/dev/privacy-policy.html`)
    assert.equal(await report.count(), 0)
    assert.equal(await footer.getByRole('link', { name: 'Privacy policy', exact: true }).count(), 1)
  } finally {
    await browser.close()
  }
})

test('Session timestamps follow the reference rules and update without reloading', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const context = await browser.newContext({ timezoneId: 'Europe/London' })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const now = new Date('2026-12-09T23:59:30Z')
    await page.clock.install({ time: new Date('2026-12-09T23:58:00Z') })
    await page.clock.pauseAt(now)
    await page.goto(`${baseUrl}/training-launchpad/select-a-scenario`)
    await page.getByRole('button', { name: 'Start session', exact: true }).click()
    await page.waitForURL(`${baseUrl}/training-launchpad/your-sessions?created=*`)
    const timestamp = page.locator('#launchpad-sessions [data-session-date]').first()
    const expectLabel = async label => {
      await timestamp.getByText(label, { exact: true }).waitFor()
    }
    await expectLabel('Created just now')
    const createdAt = await timestamp.getAttribute('datetime')
    for (const [elapsed, label] of [
      [60_000, 'Created 1 min ago'],
      [60_000, 'Created 2 mins ago'],
      [57 * 60_000, 'Created 59 mins ago'],
      [60_000, 'Created yesterday at 23:59'],
      [24 * 60 * 60_000, 'Created on 9 Dec at 23:59']
    ]) {
      await page.clock.fastForward(elapsed)
      await expectLabel(label)
    }
    assert.equal(await timestamp.getAttribute('datetime'), createdAt)

    await page.clock.setSystemTime(new Date('2026-12-11T02:00:00Z'))
    await page.evaluate(() => {
      const key = 'arnsTrainingLaunchpad'
      const state = JSON.parse(localStorage.getItem(key))
      state.sessions[0].createdAt = '2026-12-11T00:40:00Z'
      localStorage.setItem(key, JSON.stringify(state))
    })
    await page.reload()
    await expectLabel('Created 1 hour ago')
    await page.clock.fastForward(60 * 60_000)
    await expectLabel('Created 2 hours ago')
  } finally {
    await browser.close()
  }
})

test('Reset all sessions requires confirmation and preserves saved scenarios', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    const sessionsUrl = `${baseUrl}/training-launchpad/your-sessions`
    await page.goto(sessionsUrl)
    const reset = page.getByRole('button', { name: 'Reset all sessions', exact: true })
    const confirm = page.getByRole('button', { name: 'Yes, reset all sessions', exact: true })
    const sessionTitles = page.locator('[data-session-title]')
    await reset.waitFor()
    const originalTitles = await sessionTitles.allTextContents()

    await reset.click()
    await page.getByRole('heading', { name: 'Are you sure you want to reset all sessions?' }).waitFor()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await reset.waitFor()
    assert.equal(page.url(), sessionsUrl)
    assert.deepEqual(await sessionTitles.allTextContents(), originalTitles)

    await reset.click()
    await confirm.waitFor()
    const savedScenario = await page.evaluate(async () => {
      const { exampleSessions, presets } = await import('/public/javascripts/training-launchpad/scenarios.js')
      const scenario = { ...presets[0], id: 'saved-scenario' }
      localStorage.setItem('arnsTrainingLaunchpad', JSON.stringify({ sessions: exampleSessions, scenarios: [scenario] }))
      return scenario
    })
    await confirm.click()
    const empty = page.getByText('You have not started any sessions yet.', { exact: true })
    await empty.waitFor()
    assert.equal(new URL(page.url()).pathname, '/training-launchpad/your-sessions')
    assert.equal(await reset.isVisible(), false)
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('arnsTrainingLaunchpad'))), {
      sessions: [],
      scenarios: [savedScenario]
    })
    await page.reload()
    await empty.waitFor()

    await page.goto(`${baseUrl}/training-launchpad/reset-sessions`)
    await page.getByRole('alert').getByText('There are no training sessions to reset.').waitFor()
    assert.equal(await confirm.isVisible(), false)
  } finally {
    await browser.close()
  }
})

test('Deleting a saved scenario requires confirmation and preserves other data', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    const scenariosUrl = `${baseUrl}/training-launchpad/select-a-scenario`
    const savedScenarioUrl = `${scenariosUrl}?scenario=target`
    await page.goto(scenariosUrl)
    const originalState = await page.evaluate(async () => {
      const { exampleSessions, presets } = await import('/public/javascripts/training-launchpad/scenarios.js')
      const scenarios = [
        { ...presets[0], id: 'target', fields: { ...presets[0].fields, name: 'Saved scenario to delete' } },
        { ...presets[0], id: 'keep', fields: { ...presets[0].fields, name: 'Other saved scenario' } }
      ]
      const state = { sessions: exampleSessions, scenarios }
      localStorage.setItem('arnsTrainingLaunchpad', JSON.stringify(state))
      return state
    })
    const readState = () => page.evaluate(() => JSON.parse(localStorage.getItem('arnsTrainingLaunchpad')))
    await page.goto(savedScenarioUrl)
    const remove = page.getByRole('button', { name: 'Delete scenario', exact: true })
    const confirm = page.getByRole('button', { name: 'Yes, delete', exact: true })
    await remove.click()
    await page.getByRole('heading', { name: 'Are you sure you want to delete Saved scenario to delete?' }).waitFor()
    assert.deepEqual(await readState(), originalState)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await remove.waitFor()
    assert.equal(page.url(), savedScenarioUrl)
    assert.deepEqual(await readState(), originalState)

    await remove.click()
    await confirm.click()
    await page.waitForURL(scenariosUrl)
    await page.getByRole('status').getByText('Custom scenario deleted.').waitFor()
    assert.deepEqual(await readState(), { ...originalState, scenarios: [originalState.scenarios[1]] })

    await page.goto(`${baseUrl}/training-launchpad/delete-scenario?scenario=default`)
    await page.getByRole('alert').getByText('This saved scenario could not be found.').waitFor()
    assert.equal(await confirm.isVisible(), false)
  } finally {
    await browser.close()
  }
})

test('Learner Sessions manages learner history across scenarios without changing trainer sessions', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const base = `${baseUrl}/training-launchpad/design/learner`
    await page.goto(`${base}/select-a-scenario`)
    await page.getByRole('link', { name: 'Sessions', exact: true }).click()
    await page.getByRole('heading', { name: 'All sessions' }).waitFor()
    const titles = page.locator('#launchpad-sessions [data-session-title]')
    await titles.first().waitFor()
    assert.ok(new Set(await titles.allTextContents()).size > 1)
    const people = await page.locator('#launchpad-sessions [data-session-person]').allTextContents()
    for (const index of [0, 1]) {
      assert.equal(new Set(people.map(person => person.split(' • ')[index])).size, people.length)
    }
    const before = await page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    assert.equal(await titles.count(), Object.values(before.learnerSessions).flat().length)
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await page.getByRole('link', { name: 'Strengths and Needs v2 · Prison', exact: true }).click()
    assert.equal(await page.getByRole('link', { name: 'Customise scenario' }).count(), 0)
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await page.getByRole('status').filter({ hasText: 'New session created' }).waitFor()
    await page.goto(`${base}/your-sessions`)
    const latest = page.locator('#learner-latest-session')
    await latest.getByRole('button', { name: 'Start Sentence Plan' }).waitFor()
    await latest.getByRole('button', { name: 'Start Strengths and Needs' }).waitFor()
    await page.getByRole('combobox', { name: 'View', exact: true }).selectOption('status:Not started')
    await latest.locator('[aria-expanded]').click()
    await latest.getByRole('button', { name: 'Delete session' }).waitFor()
    assert.equal(await latest.locator('[data-reset-session]').isVisible(), false)
    const sessionId = await latest.locator('[data-continue-session]').getAttribute('id')
    const [serviceTab] = await Promise.all([
      page.waitForEvent('popup'),
      latest.getByRole('button', { name: 'Start Sentence Plan' }).click()
    ])
    await serviceTab.close()
    await page.bringToFront()
    assert.equal(await page.locator(':focus').getAttribute('id'), sessionId)
    await page.getByRole('combobox', { name: 'View', exact: true }).selectOption('')
    await latest.locator('[aria-expanded]').click()
    await latest.getByRole('button', { name: 'Reset session' }).waitFor()
    await latest.getByRole('button', { name: 'Delete session' }).click()
    await page.getByRole('button', { name: 'Yes, delete session' }).click()
    await page.waitForURL(`${base}/your-sessions`)
    assert.equal(await titles.count(), Object.values(before.learnerSessions).flat().length)
    await page.getByRole('button', { name: 'Delete all sessions' }).click()
    await page.getByRole('button', { name: 'Yes, reset all sessions' }).click()
    await page.getByText('No sessions yet.', { exact: true }).waitFor()
    const after = await page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    assert.deepEqual(Object.values(after.learnerSessions).flat(), [])
    assert.deepEqual(after.sessions, before.sessions)
  } finally {
    await browser.close()
  }
})

test('Design Home keeps learners and trainers on their own scenario and session routes without changing Reference sessions', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.goto(`${baseUrl}/training-launchpad#design`)
    await page.getByRole('tabpanel', { name: 'Design' }).getByRole('button', { name: 'Start training launchpad' }).click()
    await page.getByRole('heading', { name: 'Training environment', level: 1, exact: true }).waitFor()
    await page.getByText('ARNS Assess and plan', { exact: true }).waitFor()
    const learner = page.getByRole('link', { name: 'Learners', exact: true })
    const trainer = page.getByRole('link', { name: 'Trainers', exact: true })
    await page.getByText('Quickly start or continue existing training scenarios', { exact: true }).waitFor()
    await page.getByText('Advanced controls to customise training scenarios', { exact: true }).waitFor()

    await learner.press('Enter')
    const nav = page.getByRole('navigation', { name: 'Training' })
    const learnerBase = `${baseUrl}/training-launchpad/design/learner`
    await page.waitForURL(`${learnerBase}/select-a-scenario`)
    await page.getByRole('heading', { name: 'All scenarios', level: 1, exact: true }).waitFor()
    await nav.getByRole('link', { name: 'Sessions', exact: true }).click()
    await page.waitForURL(`${learnerBase}/your-sessions`)
    await nav.getByRole('link', { name: 'Scenarios', exact: true }).click()
    const table = page.getByRole('table', { name: 'Scenarios', exact: true })
    await table.getByRole('heading', { name: 'PQiP/PSO Entrant Training', exact: true }).waitFor()
    await table.getByRole('heading', { name: 'POM Module 8', exact: true }).waitFor()
    await table.getByText('Strengths and Needs and Sentence Plan · Community · Set case details', { exact: true }).waitFor()
    const prison = table.getByRole('rowgroup').filter({ has: page.getByRole('heading', { level: 2, name: 'Strengths and Needs v2 · Prison', exact: true }) })
    await prison.getByText('Strengths and Needs (v2) and Sentence Plan · Prison · Set case details', { exact: true }).waitFor()
    await prison.locator('summary').filter({ hasText: 'View scenario details' }).press('Enter')
    const detailNav = prison.getByRole('navigation', { name: 'Strengths and Needs v2 · Prison scenario details' })
    const person = prison.getByRole('table', { name: 'Person', exact: true })
    await person.waitFor()
    await detailNav.getByRole('link', { name: 'Criminogenic needs' }).press('Enter')
    const prisonNeeds = prison.getByRole('table', { name: 'Criminogenic needs', exact: true })
    const accommodation = prisonNeeds.getByRole('row').filter({ has: page.getByRole('button', { name: 'Accommodation', exact: true }) })
    assert.equal(await accommodation.getByRole('cell').last().innerText(), '5 out of 6')
    assert.equal(await person.isVisible(), false)
    await detailNav.getByRole('link', { name: 'Person' }).click()
    await person.waitFor()
    const editActions = prison.getByRole('button', { name: 'Edit scenario' })
    assert.equal(await prison.getByRole('button', { name: /^Randomise/ }).count(), 0)
    assert.equal(await editActions.count(), 0)
    await page.goto(`${learnerBase}/customise-scenario?scenario=san-prison`)
    const form = page.locator('#launchpad-customise')
    await form.getByLabel('Scenario name').fill('Edited draft')
    await form.locator('[name="random"][value="givenName"]').uncheck()
    await form.getByLabel('Given name', { exact: true }).fill('Fixed')
    const randomCrn = form.locator('[name="random"][value="crn"]')
    await randomCrn.uncheck()
    await form.locator('[name="crn"]').fill('Before randomising')
    await randomCrn.check()
    await form.getByRole('button', { name: 'Randomise all details', exact: true }).click()
    assert.equal(await form.getByLabel('Given name', { exact: true }).inputValue(), 'Fixed')
    assert.equal(await form.getByLabel('Scenario name').inputValue(), 'Edited draft')
    assert.match(await form.locator('[name="crn"]').inputValue(), /^DEMO-\d{6}$/)
    const cancelLinks = form.getByRole('link', { name: 'Cancel' })
    assert.equal(await cancelLinks.count(), 2)
    await cancelLinks.last().click()
    await page.waitForURL(`${learnerBase}/select-a-scenario?scenario=san-prison`)
    await page.goto(`${learnerBase}/select-a-scenario`)
    assert.equal(await table.getByRole('button', { name: /^Start / }).count(), 0)
    const single = table.getByRole('row').filter({ has: page.getByRole('heading', { name: 'Sentence Plan · Random practice case', exact: true }) })
    await single.getByText('Sentence Plan · Community or prison · Randomised case details', { exact: true }).waitFor()
    assert.equal(await table.locator('[data-progress]').count(), 0)
    await prison.locator('summary').filter({ hasText: 'View scenario details' }).press('Enter')
    await detailNav.getByRole('link', { name: 'Criminogenic needs' }).click()
    await prison.getByRole('table', { name: 'Criminogenic needs', exact: true }).waitFor()
    assert.equal(await editActions.count(), 0)
    assert.equal(await table.getByRole('button', { name: /^Continue / }).count(), 0)
    const design = await page.evaluate(() => JSON.parse(localStorage.getItem('arnsTrainingLaunchpadDesign')))
    assert.ok(design.sessions.every(s => s.id.startsWith('example-')))

    await nav.getByRole('link', { name: 'Home' }).click()
    await trainer.click()
    await page.waitForURL(`${baseUrl}/training-launchpad/design/trainer/select-a-scenario`)
    await page.getByRole('heading', { name: 'All scenarios', level: 1, exact: true }).waitFor()
    await page.getByRole('link', { name: 'Sentence Plan · National Rollout', exact: true }).click()
    await page.locator('[data-preview] summary').click()
    const trainerDetails = page.getByRole('navigation', { name: 'Sentence Plan · National Rollout scenario details' })
    const personTable = page.getByRole('table', { name: 'Person', exact: true })
    await personTable.waitFor()
    await trainerDetails.getByRole('link', { name: 'Criminogenic needs' }).press('Enter')
    assert.equal(await personTable.isVisible(), false)
    const needsTable = page.getByRole('table', { name: 'Criminogenic needs', exact: true })
    assert.deepEqual(await needsTable.locator('td.govuk-table__cell--numeric').allTextContents(),
      ['3 out of 6', '0 out of 4', 'Not provided', '7 out of 8', '0 out of 4', 'Not provided', '0 out of 6', '2 out of 10', '3 out of 6'])
    await trainerDetails.getByRole('link', { name: 'Person', exact: true }).click()
    await personTable.waitFor()
    assert.equal(await page.getByRole('button', { name: /^Randomise/ }).count(), 0)
    await page.getByRole('link', { name: 'Customise scenario', exact: true }).click()
    const trainerCrn = page.getByLabel('Case reference number (CRN)', { exact: true })
    assert.equal(await page.locator('label.launchpad-random').count(), 0)
    await trainerCrn.fill('Before randomising')
    await page.getByRole('button', { name: 'Randomise all details', exact: true }).click()
    await page.getByRole('status').filter({ hasText: 'Scenario details have been randomised.' }).waitFor()
    assert.match(await trainerCrn.inputValue(), /^DEMO-\d{6}$/)
    await trainerCrn.fill('Edited after randomising')
    assert.equal(await nav.count(), 0)
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click()
    await page.waitForURL('**/trainer/scenario?scenario=national-rollout')
    await page.getByRole('link', { name: 'Back to all scenarios' }).click()
    await nav.getByRole('link', { name: 'Your sessions' }).click()
    await page.waitForURL(`${baseUrl}/training-launchpad/design/trainer/your-sessions`)
    await page.getByRole('heading', { name: 'Your sessions', level: 1 }).waitFor()
    const titles = page.locator('#launchpad-sessions [data-session-title]')
    await titles.first().waitFor()
    const examples = design.sessions.map(s => s.fields.name)
    assert.deepEqual(await titles.allTextContents(), examples)

    await page.goto(`${baseUrl}/training-launchpad/your-sessions`)
    await titles.first().waitFor()
    assert.deepEqual(await titles.allTextContents(), examples)
    assert.equal(await nav.getByRole('link', { name: 'Home' }).count(), 0)
  } finally {
    await browser.close()
  }
})

test('Dev stays accessible directly while its tab is hidden and keeps saved scenarios out of Design and Reference', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const dev = `${baseUrl}/training-launchpad/dev`
    const introduction = () => page.locator('main .govuk-caption-l, main h1, details.launchpad-help summary, details.launchpad-help p:not(:last-child)').allTextContents()
    await page.goto(`${baseUrl}/training-launchpad/select-a-scenario`)
    const referenceIntroduction = (await introduction()).map(text => text.replace(/\s+/g, ' ').trim())
    await page.goto(`${baseUrl}/training-launchpad#dev`)
    await page.getByRole('tab', { name: 'Design', exact: true }).waitFor()
    assert.equal(await page.locator('.launchpad-index-tabs a[href="#dev"], .launchpad-index-tabs #dev').count(), 0)
    await page.goto(`${dev}/trainer/select-a-scenario`)
    assert.equal(await page.getByRole('link', { name: /^(Back home|Home)$/i }).count(), 0)
    await page.goto(`${dev}/home`)
    assert.equal(page.url(), `${dev}/trainer/select-a-scenario`)
    for (const [name, reference] of [
      ['Default', true], ['SAN v2 Community', false], ['SP National Rollout', true],
      ['SP Private Beta', true], ['SAN v2 Prison', false], ['PQiP/PSO Entrant Training', true], ['POM Module 8', true]
    ]) {
      await page.getByRole('button', { name, exact: true }).click()
      await page.getByRole('heading', { name, exact: true }).waitFor()
      await page.getByRole('button', { name: 'Customise scenario', exact: true }).waitFor()
      assert.deepEqual((await introduction()).map(text => text.replace(/\s+/g, ' ').trim()), referenceIntroduction)
      const versions = page.locator('#launchpad-scenario-details .launchpad-facts__row')
        .filter({ has: page.locator('dt', { hasText: /^(Sentence plan version|SAN assessment version):$/ }) })
      assert.deepEqual(await versions.locator('dd').allTextContents(), ['', ''])
      await page.getByRole('button', { name: reference ? 'Start session' : 'Generate new session', exact: true }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Randomise scenario details' }).isVisible(), reference)
      const randomiseAll = page.getByRole('button', { name: 'Randomise all details', exact: true })
      assert.equal(await randomiseAll.isVisible(), !reference)
      if (!reference) {
        const details = page.locator('#launchpad-scenario-details')
        const before = await details.innerText()
        await randomiseAll.click()
        assert.notEqual(await details.innerText(), before)
      }
    }
    await page.getByRole('button', { name: 'Randomise scenario details' }).click()
    await page.getByRole('button', { name: 'Customise scenario', exact: true }).click()
    await page.waitForURL(`${dev}/trainer/customise-scenario?scenario=pom`)
    await page.getByRole('button', { name: 'Create session' }).first().click()
    const newSession = page.locator('#launchpad-sessions details.launchpad-session[open]')
    await newSession.getByRole('button', { name: 'Generate link' }).waitFor()
    await newSession.getByText('POM Module 8 (Customised)', { exact: true }).first().waitFor()
    assert.equal(await page.locator('main .govuk-caption-l').innerText(), 'Training')
    await page.getByText('What is this page for?', { exact: true }).waitFor()
    const sanSession = page.locator('.launchpad-session').filter({ has: page.locator('[data-session-title]', { hasText: 'SAN v2 Prison' }) })
    await sanSession.locator('.launchpad-session__header').click()
    await sanSession.getByRole('button', { name: 'Start session', exact: true }).waitFor()
    await sanSession.getByRole('button', { name: 'Delete session' }).click()
    await page.waitForURL(`${dev}/trainer/delete-session?session=example-1`)
    await page.goBack()
    await page.getByRole('link', { name: 'Scenarios', exact: true }).click()
    await page.getByRole('button', { name: 'SAN v2 Community', exact: true }).click()
    await page.getByRole('button', { name: 'Generate new session' }).click()
    await newSession.getByRole('button', { name: 'Start session', exact: true }).waitFor()
    await page.getByRole('link', { name: 'Scenarios', exact: true }).click()
    await page.getByRole('button', { name: 'SAN v2 Prison', exact: true }).click()
    await page.getByRole('button', { name: 'Customise scenario', exact: true }).click()
    await page.waitForURL(`${dev}/trainer/customise-scenario?scenario=san-prison`)
    await page.getByRole('navigation', { name: 'Training' }).waitFor()
    await page.getByRole('button', { name: 'Create session' }).first().waitFor()
    await page.locator('input#dateOfBirth').waitFor()
    assert.equal(await page.getByLabel('Scenario description').count(), 0)
    const name = 'Dev-only example'
    await page.getByLabel('Scenario name', { exact: true }).fill(name)
    await page.getByRole('button', { name: 'Save as a new scenario' }).first().click()
    await page.getByRole('heading', { name: 'New scenario added' }).waitFor()
    await page.reload()
    await page.getByRole('heading', { name, exact: true }).waitFor()
    await page.getByRole('button', { name: 'Customise scenario', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Randomise all details', exact: true }).isVisible(), false)
    await page.getByRole('button', { name: 'Generate session', exact: true }).waitFor()
    for (const prefix of ['/design/trainer', '']) {
      await page.goto(`${baseUrl}/training-launchpad${prefix}/select-a-scenario`)
      const role = prefix ? 'link' : 'button'
      const tiles = page.locator(prefix ? '#learner-scenarios' : '#launchpad-scenarios')
      await tiles.getByRole(role, { name: prefix ? 'Sentence Plan · Random practice case' : 'Default', exact: true }).waitFor()
      assert.equal(await tiles.getByRole(role, { name, exact: true }).count(), 0)
    }
  } finally {
    await browser.close()
  }
})

test('Design trainer version choices default to Version 1 and persist independently', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const base = `${baseUrl}/training-launchpad/design/trainer`
    await page.goto(`${base}/customise-scenario?scenario=default`)
    const flagsTab = page.getByRole('link', { name: 'Assessment', exact: true })
    await flagsTab.click()
    const sp = page.getByRole('group', { name: 'Sentence Plan (SP) version', exact: true })
    const san = page.getByRole('group', { name: 'Strengths and Needs (SAN) version', exact: true })
    for (const group of [sp, san]) {
      assert.equal(await group.getByRole('radio').count(), group === sp ? 3 : 4)
      const divider = group.locator('.govuk-radios__divider')
      assert.equal(await divider.innerText(), 'OR')
      assert.equal(await divider.evaluate(el => getComputedStyle(el).fontWeight), '700')
      assert.ok(await group.getByLabel('Version 1').isChecked())
    }
    assert.equal(await sp.getByLabel('Version 2').count(), 0)
    await sp.getByLabel('Random').check()
    await san.getByLabel('Random').check()
    await page.getByRole('button', { name: 'Save as a new scenario' }).first().click()
    await page.waitForURL(`${base}/select-a-scenario?**`)
    await page.getByRole('link', { name: 'Default (Customised)', exact: true }).click()
    await page.getByRole('button', { name: 'Start a new session' }).click()
    const fields = await page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign).sessions[0].fields)
    assert.equal(fields.sentencePlanVersion, 'Version 1')
    assert.ok(['Version 1', 'Version 2'].includes(fields.sanAssessmentVersion))
    await page.getByRole('link', { name: 'Customise scenario', exact: true }).click()
    await flagsTab.click()
    assert.ok(await sp.getByLabel('Random').isChecked())
    assert.ok(await san.getByLabel('Random').isChecked())
    await sp.getByLabel('Do not include').check()
    await page.getByRole('button', { name: 'Save as a new scenario' }).first().click()
    await page.waitForURL(`${base}/select-a-scenario?**`)
    await page.getByRole('link', { name: 'Default (Customised) (Customised)', exact: true }).click()
    await page.locator('#launchpad-customise-link').click()
    await flagsTab.click()
    assert.ok(await sp.getByLabel('Do not include').isChecked())
    assert.ok(await san.getByLabel('Random').isChecked())
  } finally {
    await browser.close()
  }
})

test('Design trainer session details match the scenario preview that generated the session', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const base = `${baseUrl}/training-launchpad/design/trainer`
    await page.goto(`${base}/scenario?scenario=default`)
    await page.locator('[data-preview] summary').click()
    const person = page.getByRole('table', { name: 'Person', exact: true })
    const needs = page.getByRole('table', { name: 'Criminogenic needs', exact: true })
    const expectedPerson = await person.innerText()
    await page.getByRole('link', { name: 'Criminogenic needs' }).click()
    const expectedNeeds = await needs.textContent()
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await page.getByRole('region', { name: 'Latest session' }).getByText('Not started').waitFor()
    await page.getByRole('region', { name: 'Session history' }).getByRole('button', { name: 'Continue session' }).first().waitFor()
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign).learnerSessions), undefined)
    await page.goto(`${base}/your-sessions`)
    await page.locator('#launchpad-sessions .launchpad-session__controls + .launchpad-session__details').first().waitFor()
    await page.getByText('View scenario details', { exact: true }).filter({ visible: true }).click()
    assert.equal(await person.innerText(), expectedPerson)
    await page.getByRole('link', { name: 'Criminogenic needs' }).press('Enter')
    assert.equal(await person.isVisible(), false)
    assert.equal(await needs.textContent(), expectedNeeds)
  } finally {
    await browser.close()
  }
})

test('Trainer scenario history uses Your sessions without changing learner history or other scenarios', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const design = `${baseUrl}/training-launchpad/design`
    await page.goto(`${design}/learner/scenario?scenario=private-beta`)
    await page.getByRole('region', { name: 'Latest session' }).waitFor()
    const read = () => page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    const before = await read()
    await page.goto(`${design}/trainer/scenario?scenario=private-beta`)
    const latest = page.getByRole('region', { name: 'Latest session' })
    await latest.locator('[aria-controls="learner-session-details-example-2"]').waitFor()
    const history = page.getByRole('region', { name: 'Session history' })
    assert.equal(await history.locator('.launchpad-session').count(), 2)
    await page.getByRole('button', { name: 'Start a new session' }).click()
    const [preview] = await Promise.all([page.waitForEvent('popup'), latest.getByRole('button', { name: 'Start Sentence Plan' }).click()])
    await preview.waitForURL('**/trainer/sentence-plan?scenario=private-beta&history=*')
    await preview.close()
    const created = (await read()).sessions[0]
    assert.equal(created.scenarioId, 'private-beta')
    assert.equal(created.status, 'In progress')
    await page.getByRole('button', { name: 'Delete all sessions', exact: true }).click()
    await page.getByRole('button', { name: 'Yes, delete all sessions' }).click()
    await latest.getByText('No sessions yet.').waitFor()
    const after = await read()
    assert.deepEqual(after.learnerSessions, before.learnerSessions)
    assert.deepEqual(after.sessions, before.sessions.filter(item => !['example-2', 'example-3', 'example-4'].includes(item.id)))
  } finally {
    await browser.close()
  }
})

test('Trainer scenario titles open their own detail page and saved descriptions appear in All scenarios', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    await page.goto(`${baseUrl}/training-launchpad/design/trainer/select-a-scenario`)
    const scenario = page.getByRole('link', { name: 'Sentence Plan · Random practice case', exact: true })
    await scenario.waitFor()
    assert.equal(await page.getByRole('link', { name: 'Customise scenario' }).count(), 0)
    await scenario.click()
    await page.getByRole('link', { name: 'Customise scenario', exact: true }).click()
    const field = page.getByLabel('Scenario description', { exact: true })
    await field.waitFor()
    assert.equal(await field.inputValue(), 'Random person, starts at Sentence Plan')
    await field.fill('Practise the first assessment.')
    await page.getByRole('button', { name: 'Save as a new scenario' }).first().click()
    await page.getByRole('heading', { name: 'New scenario added', level: 2, exact: true }).waitFor()
    await page.reload()
    await page.getByText('Practise the first assessment.', { exact: true }).waitFor()
    await page.getByRole('link', { name: 'Default (Customised)', exact: true }).click()
    await page.getByRole('heading', { level: 1, name: 'Default (Customised)', exact: true }).waitFor()
    await page.locator('details[data-preview] summary').click()
    await page.getByRole('button', { name: 'Delete scenario', exact: true }).waitFor()
    const learnerList = `${baseUrl}/training-launchpad/design/learner/select-a-scenario`
    await page.goto(learnerList)
    const customLink = page.getByRole('link', { name: 'Default (Customised)', exact: true })
    const count = page.locator('.learner-scenario-table__heading').filter({ has: customLink }).locator('[data-session-count]')
    assert.equal(await count.innerText(), '0 sessions')
    const id = await count.getAttribute('data-session-count')
    await customLink.click()
    await page.locator('details[data-preview] summary').click()
    assert.equal(await page.getByText('Delete scenario', { exact: true }).count(), 0)
    await page.goto(`${baseUrl}/training-launchpad/design/learner/delete-scenario?scenario=${id}`)
    await page.waitForURL(learnerList)
    await customLink.click()
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await page.getByRole('status').filter({ hasText: 'New session created' }).waitFor()
    await page.evaluate(id => {
      const state = JSON.parse(localStorage.arnsTrainingLaunchpadDesign)
      state.learnerSessions[id].push({ ...state.learnerSessions[id][0], id: `${id}-sample-1` })
      localStorage.arnsTrainingLaunchpadDesign = JSON.stringify(state)
    }, id)
    await page.goto(learnerList)
    assert.equal(await count.innerText(), '1 session')
    assert.deepEqual(await page.evaluate(id =>
      JSON.parse(localStorage.arnsTrainingLaunchpadDesign).learnerSessions[id].map(session => session.id === `${id}-sample-1`), id), [false])
  } finally {
    await browser.close()
  }
})

test('Learner scenario page preserves its preview and lists only its own session history', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const base = `${baseUrl}/training-launchpad/design/learner`
    await page.goto(`${base}/select-a-scenario?scenario=default`)
    const name = 'Sentence Plan · Random practice case'
    const row = page.locator('#learner-scenarios > tbody').filter({ has: page.getByRole('link', { name, exact: true }) })
    const preview = await row.getByRole('table', { name: 'Person', exact: true }).innerText()
    await row.getByRole('link', { name, exact: true }).click()
    await page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
    const trainingNav = page.getByRole('navigation', { name: 'Training', exact: true })
    assert.equal(await trainingNav.getByRole('link', { name: 'Scenarios' }).getAttribute('aria-current'), 'location')
    const disclosure = page.locator('#learner-scenarios details[data-preview]')
    assert.equal(await disclosure.evaluate(el => el.open), false)
    await disclosure.locator('summary').click()
    assert.equal(await page.getByRole('table', { name: 'Person', exact: true }).innerText(), preview)
    const history = page.getByRole('region', { name: 'Session history' })
    const latest = page.getByRole('region', { name: 'Latest session' })
    const cards = history.locator('.launchpad-session')
    assert.equal(await page.locator('.govuk-caption-l').innerText(), 'Scenario')
    const tags = history.locator('[data-session-status]')
    assert.equal(await latest.locator('[data-session-status]').innerText(), 'In progress')
    assert.equal(await page.locator('#learner-scenarios').getByText('In progress', { exact: true }).count(), 0)
    assert.equal(await cards.count(), 2)
    const latestCard = latest.locator('.launchpad-session')
    const borderWidth = card => card.evaluate(el => getComputedStyle(el).borderTopWidth)
    const normalBorder = await borderWidth(cards.first())
    assert.equal(await borderWidth(latestCard), normalBorder)
    const previousToggle = await latestCard.locator('[aria-controls]').getAttribute('aria-controls')
    await page.getByRole('button', { name: 'Start a new session', exact: true }).click()
    assert.equal(await latest.locator('[data-session-status]').innerText(), 'Not started')
    assert.equal(await cards.first().locator('[aria-controls]').getAttribute('aria-controls'), previousToggle)
    assert.equal(await borderWidth(latestCard), '5px')
    assert.equal(await borderWidth(cards.first()), normalBorder)
    await page.getByRole('link', { name: 'Back to all scenarios' }).click()
    await page.goBack()
    await history.waitFor()
    assert.equal(await cards.count(), 3)
    assert.equal(await latestCard.count(), 1)
    assert.equal(await borderWidth(latestCard), normalBorder)
    const previous = cards.first()
    assert.deepEqual(await page.locator('#learner-history [data-session-title]').allTextContents(), Array(4).fill(name))
    const titleSize = card => card.locator('[data-session-title]').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    assert.equal(await titleSize(latestCard), await titleSize(previous))
    assert.ok(await latestCard.locator('time').getAttribute('datetime') > await previous.locator('time').getAttribute('datetime'))
    assert.ok(await previous.getByRole('button', { name: 'Continue session', exact: true }).isVisible())
    await previous.locator('[aria-controls]').first().click()
    assert.equal(await page.locator('#learner-history nav, #learner-history table').count(), 0)
    const historyId = await page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign).learnerSessions.default[1].id)
    const [tab] = await Promise.all([
      page.waitForEvent('popup'),
      previous.getByRole('button', { name: 'Continue session', exact: true }).click()
    ])
    await tab.waitForURL(`${base}/sentence-plan?scenario=default&history=${historyId}`)
    await tab.close()
    await page.getByRole('link', { name: 'Back to all scenarios' }).click()
    await page.getByRole('link', { name: 'Strengths and Needs v2 · Prison', exact: true }).click()
    await history.waitFor()
    assert.deepEqual(await tags.allTextContents(), ['Completed', 'Completed'])
  } finally {
    await browser.close()
  }
})

test('Bulk learner deletion clears only the confirmed scenario and leaves it ready for a new session', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const scenario = `${baseUrl}/training-launchpad/design/learner/scenario?scenario=private-beta`
    await page.goto(scenario)
    const remove = page.getByRole('button', { name: 'Delete all sessions', exact: true })
    await remove.waitFor()
    const read = () => page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    const expected = await read()
    await remove.click()
    await page.getByRole('heading', { name: 'Are you sure you want to delete all sessions for this scenario?' }).waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await remove.waitFor()
    assert.deepEqual(await read(), expected)
    await remove.click()
    await page.getByRole('button', { name: 'Yes, delete all sessions' }).click()
    await page.waitForURL(scenario)
    await page.reload()
    await page.getByText('No sessions yet.', { exact: true }).waitFor()
    expected.learnerSessions['private-beta'] = []
    assert.deepEqual(await read(), expected)
    assert.equal(await remove.isVisible(), false)
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await remove.waitFor()
    assert.equal(await page.locator('#learner-history .launchpad-session').count(), 1)
  } finally {
    await browser.close()
  }
})

test('Learner deletion requires confirmation and does not restore a deleted example', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    const scenario = `${baseUrl}/training-launchpad/design/learner/scenario?scenario=private-beta`
    await page.goto(`${scenario}&history=private-beta-sample-4`)
    const remove = page.getByRole('button', { name: 'Delete session', exact: true })
    await remove.waitFor()
    const read = () => page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    const expected = await read()
    await remove.click()
    await page.getByRole('heading', { name: 'Are you sure you want to delete this session?' }).waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await remove.waitFor()
    assert.deepEqual(await read(), expected)
    await remove.click()
    await page.getByRole('button', { name: 'Yes, delete session' }).click()
    await page.waitForURL(scenario)
    await page.reload()
    await page.getByRole('region', { name: 'Latest session' }).waitFor()
    expected.learnerSessions['private-beta'] = expected.learnerSessions['private-beta'].filter(item => item.id !== 'private-beta-sample-4')
    assert.deepEqual(await read(), expected)
  } finally {
    await browser.close()
  }
})

test('Learner reset retains a session and changes only its progress after confirmation', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    await page.goto(`${baseUrl}/training-launchpad/design/learner/select-a-scenario?scenario=san-prison`)
    assert.equal(await page.getByRole('link', { name: 'Reset scenario' }).count(), 0)
    await page.evaluate(async () => {
      const { exampleSessions } = await import('/public/javascripts/training-launchpad/scenarios.js')
      const sessions = ['san-prison', 'private-beta', 'san-community'].map((scenarioId, i) =>
        ({ ...exampleSessions[0], scenarioId, id: `saved-${i}` }))
      localStorage.setItem('arnsTrainingLaunchpadDesign', JSON.stringify({ scenarios: [], sessions: [...sessions, ...exampleSessions] }))
    })
    await page.goto(`${baseUrl}/training-launchpad/design/learner/scenario?scenario=private-beta&history=saved-1`)
    const card = page.locator('#learner-history .launchpad-session').filter({ has: page.locator('[aria-controls="learner-session-details-saved-1"]') })
    const reset = card.getByRole('button', { name: 'Reset session', exact: true })
    await reset.waitFor()
    const read = () => page.evaluate(() => JSON.parse(localStorage.arnsTrainingLaunchpadDesign))
    const before = await read()
    await reset.click()
    await page.getByRole('heading', { name: 'Are you sure you want to reset this session?' }).waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await reset.waitFor()
    assert.deepEqual(await read(), before)
    await reset.click()
    await page.getByRole('button', { name: 'Yes, reset session' }).click()
    await card.getByText('Not started', { exact: true }).waitFor()
    const selected = before.learnerSessions['private-beta'].find(s => s.id === 'saved-1')
    selected.status = 'Not started'
    assert.deepEqual(await read(), before)
    await card.locator('[aria-expanded="true"]').first().click()
    assert.equal(await reset.isVisible(), false)
    const san = await card.getByRole('button', { name: 'Start Strengths and Needs' }).boundingBox()
    const plan = await card.getByRole('button', { name: 'Start Sentence Plan' }).boundingBox()
    assert.ok(san && plan && san.y === plan.y && san.x + san.width <= plan.x)
    const title = await card.locator('[data-session-title]').boundingBox()
    const created = await card.locator('time').boundingBox()
    const person = await card.locator('[data-session-person]').boundingBox()
    assert.ok(Math.abs(person.y - created.y) < 1)
    assert.ok(Math.abs((title.y + title.height / 2) - (san.y + san.height / 2)) < 1)
    assert.ok(created.y >= plan.y + plan.height + 10)
    assert.ok(Math.abs(created.x + created.width - plan.x - plan.width) < 1)
    assert.equal(await card.getByRole('button', { name: 'Continue session' }).count(), 0)
    const [service] = await Promise.all([page.waitForEvent('popup'), card.getByRole('button', { name: 'Start Sentence Plan' }).click()])
    await service.waitForURL('**/sentence-plan?scenario=private-beta&history=saved-1')
    await service.close()
    selected.status = 'In progress'
    selected.service = 'sentence-plan'
    assert.ok(await card.getByRole('button', { name: 'Continue session' }).isVisible())
    assert.deepEqual(await read(), before)
  } finally {
    await browser.close()
  }
})

test('Training launchpad is linked from Home and keeps mock sessions separate from training', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const posts = []
    const errors = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && !new URL(request.url()).pathname.startsWith('/browser-sync/')) {
        posts.push(request.url())
      }
    })
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(baseUrl)
    const tile = page.locator('ul.assessment-home-cards li').filter({ hasText: 'ARNS Training launchpad' })
    assert.match(await tile.innerText(), /Dec 2026\s+ARNS Training launchpad\s+Reference and prototype for research/)
    const navLinks = page.getByRole('navigation', { name: 'Services' })
    assert.equal(await navLinks.getByRole('link', { name: 'Training launchpad' }).getAttribute('href'), '/training-launchpad')
    await tile.getByRole('link').click()
    assert.equal(await navLinks.getByRole('link', { name: 'Training launchpad' }).getAttribute('aria-current'), 'page')
    const landingTabs = page.getByRole('tablist')
    await landingTabs.getByRole('tab', { name: 'Reference', exact: true }).waitFor()
    assert.deepEqual((await landingTabs.getByRole('tab').allTextContents()).map((text) => text.trim()), ['Reference', 'Research', 'Design', 'Dev'])
    assert.equal(await page.locator('#launchpad-customise').count(), 0)
    const reference = page.getByRole('tabpanel', { name: 'Reference', exact: true })
    await reference.getByRole('button', { name: 'Start training launchpad', exact: true }).click()
    await page.waitForURL(`${baseUrl}/training-launchpad/select-a-scenario`)
    await page.getByRole('heading', { name: 'Select a scenario', level: 1 }).waitFor()
    assert.equal(await page.getByRole('tablist').count(), 0)
    await page.evaluate(() => {
      sessionStorage.setItem('sanTrainingCommunityAssessment', 'community-training-test')
      sessionStorage.setItem('sanTrainingPrisonAssessment', 'prison-training-test')
    })

    const trainingNav = page.getByRole('navigation', { name: 'Training' })
    await trainingNav.getByRole('link', { name: 'Your sessions' }).click()
    const sessions = page.locator('[data-launchpad-page="sessions"]')
    await page.waitForURL(`${baseUrl}/training-launchpad/your-sessions`)
    await sessions.getByText('SAN v2 Prison', { exact: true }).waitFor()
    await sessions.getByRole('button', { name: 'Reset all sessions' }).click()
    await page.getByRole('button', { name: 'Yes, reset all sessions' }).click()
    await sessions.getByText('You have not started any sessions yet.').waitFor()
    await sessions.getByRole('button', { name: 'Start a new session' }).click()

    const scenarios = page.locator('[data-launchpad-page="scenarios"]')
    await scenarios.getByRole('button', { name: 'Default', exact: true }).waitFor()
    assert.equal(await scenarios.locator('#launchpad-scenarios button').count(), 7)
    await scenarios.getByRole('button', { name: 'SAN v2 Prison' }).click()
    await scenarios.getByRole('button', { name: 'Customise scenario' }).click()
    const customise = page.locator('[data-launchpad-page="customise"]')
    await page.waitForURL(`${baseUrl}/training-launchpad/customise-scenario?scenario=san-prison`)
    await customise.getByLabel('Scenario name').waitFor()
    assert.equal(await customise.getByRole('radio', { name: 'Prison' }).isChecked(), true)
    await customise.getByLabel('Scenario name').fill('Research case')
    await customise.getByLabel('Given name', { exact: true }).fill('Research')
    await customise.getByRole('button', { name: 'Scenario flags' }).click()
    await customise.getByRole('checkbox', { name: 'New period of supervision' }).check()
    await customise.getByRole('button', { name: 'Save as a new scenario' }).click()
    await scenarios.getByRole('heading', { name: 'Research case' }).waitFor()
    await scenarios.getByText('SAN_BETA', { exact: true }).waitFor()
    await scenarios.getByText('New period of supervision', { exact: true }).waitFor()

    await page.reload()
    await scenarios.getByRole('button', { name: 'Research case' }).click()
    await scenarios.getByRole('button', { name: 'Start session' }).click()
    await sessions.getByLabel('Service to open').selectOption('strengths-and-needs')
    const createdUrl = page.url()
    await sessions.getByRole('button', { name: 'Generate link' }).click()
    assert.equal(page.url(), createdUrl)
    await sessions.getByRole('button', { name: 'Delete session' }).click()
    await page.getByRole('button', { name: 'Yes, remove', exact: true }).click()
    await sessions.getByText('You have not started any sessions yet.').waitFor()

    await trainingNav.getByRole('link', { name: 'Scenarios' }).click()
    await scenarios.getByRole('button', { name: 'Research case' }).click()
    await scenarios.getByRole('button', { name: 'Delete scenario' }).click()
    await page.getByRole('button', { name: 'Yes, delete', exact: true }).click()
    await page.waitForURL(`${baseUrl}/training-launchpad/select-a-scenario`)
    await page.reload()
    await scenarios.getByRole('button', { name: 'Default', exact: true }).waitFor()
    assert.equal(await scenarios.getByRole('button', { name: 'Research case' }).count(), 0)

    await scenarios.getByRole('button', { name: 'Randomise scenario details' }).click()
    const person = scenarios.locator('.launchpad-facts__row').filter({
      has: page.getByRole('term').filter({ hasText: /^Name:?$/ })
    })
    const mockName = await person.getByRole('definition').innerText()
    await scenarios.getByRole('button', { name: 'Start session' }).click()
    await sessions.locator('[data-session-person]').filter({ hasText: mockName }).waitFor()
    await sessions.getByRole('button', { name: 'Reset all sessions' }).click()
    await page.getByRole('button', { name: 'Yes, reset all sessions' }).click()
    await sessions.getByText('You have not started any sessions yet.').waitFor()

    await trainingNav.getByRole('link', { name: 'Scenarios' }).click()
    await scenarios.getByRole('button', { name: 'Customise scenario' }).click()
    const givenName = customise.getByLabel('Given name', { exact: true })
    await givenName.waitFor()
    assert.equal(await givenName.isDisabled(), true)
    await customise.getByRole('checkbox', { name: 'Random given name', exact: true }).uncheck()
    await givenName.fill('Local example')
    await customise.getByRole('button', { name: 'Create session', exact: true }).last().click()
    await sessions.locator('[data-session-person]').filter({ hasText: 'Local example' }).waitFor()
    await page.getByRole('link', { name: 'HMPPS Assess and plan' }).click()
    await page.waitForURL(`${baseUrl}/training-launchpad`)

    assert.deepEqual(await page.evaluate(() => [
      sessionStorage.getItem('sanTrainingCommunityAssessment'),
      sessionStorage.getItem('sanTrainingPrisonAssessment')
    ]), ['community-training-test', 'prison-training-test'])
    assert.deepEqual(posts, [])
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
