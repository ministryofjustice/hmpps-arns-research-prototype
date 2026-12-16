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
    await page.getByRole('heading', { name: 'Start or continue a scenario', level: 1, exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Your sessions' }).count(), 0)
    await page.goto(`${learnerBase}/your-sessions`)
    await page.waitForURL(`${learnerBase}/select-a-scenario`)
    const table = page.getByRole('table', { name: 'Scenarios', exact: true })
    await table.getByRole('heading', { name: 'PQiP/PSO Entrant Training', exact: true }).waitFor()
    await table.getByRole('heading', { name: 'POM Module 8', exact: true }).waitFor()
    await table.getByText('Strengths and Needs and Sentence Plan · Community · Set case details', { exact: true }).waitFor()
    const prison = table.getByRole('rowgroup').filter({ has: page.getByRole('heading', { level: 2, name: 'Strengths and Needs v2 · Prison', exact: true }) })
    await prison.getByText('Strengths and Needs (v2) · Prison · Set case details', { exact: true }).waitFor()
    await prison.locator('summary').filter({ hasText: 'View scenario details' }).press('Enter')
    const detailNav = prison.getByRole('navigation', { name: 'Strengths and Needs v2 · Prison scenario details' })
    const person = prison.getByRole('table', { name: 'Person', exact: true })
    await person.waitFor()
    await detailNav.getByRole('link', { name: 'Criminogenic needs' }).press('Enter')
    await prison.getByRole('table', { name: 'Criminogenic needs', exact: true }).waitFor()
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
    const starts = prison.getByRole('button', { name: /^Start / })
    assert.deepEqual((await starts.allTextContents()).map(text => text.trim()), ['Start Strengths and Needs'])
    const single = table.getByRole('row').filter({ has: page.getByRole('heading', { name: 'Sentence Plan · Random practice case', exact: true }) })
    await single.getByText('Sentence Plan · Community or prison · Randomised case details', { exact: true }).waitFor()
    assert.deepEqual((await single.getByRole('button', { name: /^Start / }).allTextContents()).map(text => text.trim()), ['Start Sentence Plan'])
    const launch = async (label, heading) => {
      const [tab] = await Promise.all([
        page.context().waitForEvent('page'),
        prison.getByRole('button', { name: label, exact: true }).click()
      ])
      await tab.getByRole('heading', { name: heading, level: 1 }).waitFor()
      await tab.close()
      assert.equal(page.url(), `${learnerBase}/select-a-scenario`)
    }
    await launch('Start Strengths and Needs', 'Strengths and Needs (SAN)')
    await page.reload()
    await prison.getByText('In progress').waitFor()
    await prison.locator('summary').filter({ hasText: 'View scenario details' }).press('Enter')
    await detailNav.getByRole('link', { name: 'Criminogenic needs' }).click()
    await prison.getByRole('table', { name: 'Criminogenic needs', exact: true }).waitFor()
    assert.equal(await editActions.count(), 0)
    assert.equal(await table.getByRole('button', { name: /^Continue / }).count(), 1)
    await launch('Continue Strengths and Needs', 'Strengths and Needs (SAN)')
    const design = await page.evaluate(() => JSON.parse(localStorage.getItem('arnsTrainingLaunchpadDesign')))
    assert.deepEqual(Object.keys(design.learnerProgress), ['san-prison'])
    assert.ok(design.sessions.every(s => s.id.startsWith('example-')))

    await nav.getByRole('link', { name: 'Home' }).click()
    await trainer.click()
    await page.waitForURL(`${baseUrl}/training-launchpad/design/trainer/select-a-scenario`)
    await page.getByRole('heading', { name: 'Select or customise a scenario', level: 1, exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: /^Randomise/ }).count(), 0)
    await page.getByRole('button', { name: 'Customise scenario', exact: true }).click()
    const trainerCrn = page.getByLabel('CRN', { exact: true })
    assert.equal(await page.locator('label.launchpad-random').count(), 0)
    await trainerCrn.fill('Before randomising')
    await page.getByRole('button', { name: 'Randomise all settings', exact: true }).click()
    await page.getByRole('status').filter({ hasText: 'Scenario details have been randomised.' }).waitFor()
    assert.match(await trainerCrn.inputValue(), /^DEMO-\d{6}$/)
    await trainerCrn.fill('Edited after randomising')
    assert.equal(await nav.count(), 0)
    await page.getByRole('link', { name: 'Cancel', exact: true }).first().click()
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

test('Trainer can customise the tile description without changing the source scenario', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    await page.goto(`${baseUrl}/training-launchpad/design/trainer/select-a-scenario`)
    const source = page.locator('#scenario-description-default')
    const original = await source.innerText()
    await page.getByRole('button', { name: 'Customise scenario', exact: true }).click()
    const field = page.getByLabel('Scenario description', { exact: true })
    await field.waitFor()
    assert.equal(await field.inputValue(), original)
    await field.fill('Practise the first assessment.')
    await page.getByRole('button', { name: 'Save as a new scenario' }).first().click()
    await page.getByRole('heading', { name: 'New scenario added', level: 2, exact: true }).waitFor()
    await page.reload()
    assert.equal(await page.locator('#launchpad-scenarios [aria-pressed="true"] span').innerText(), 'Practise the first assessment.')
    assert.equal(await source.innerText(), original)
  } finally {
    await browser.close()
  }
})

test('Learner reset clears only the selected scenario after confirmation', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  try {
    const page = await browser.newPage()
    await page.goto(`${baseUrl}/training-launchpad/design/learner/select-a-scenario?scenario=san-prison`)
    const row = page.getByRole('rowgroup').filter({ has: page.getByRole('heading', { name: 'Strengths and Needs v2 · Prison', exact: true }) })
    const reset = row.locator('td[colspan]').getByRole('link', { name: 'Reset scenario' })
    await row.getByRole('button', { name: 'Start Strengths and Needs' }).waitFor()
    assert.equal(await reset.count(), 0)
    await page.evaluate(async () => {
      const { exampleSessions } = await import('/public/javascripts/training-launchpad/scenarios.js')
      const sessions = ['san-prison', 'san-prison', 'san-community'].map((scenarioId, i) =>
        ({ ...exampleSessions[0], scenarioId, id: `saved-${i}` }))
      localStorage.setItem('arnsTrainingLaunchpadDesign', JSON.stringify({ scenarios: [], sessions: [...sessions, ...exampleSessions] }))
    })
    await page.reload()
    await reset.click()
    await page.getByRole('heading', { level: 1, name: "Are you sure you want to reset the 'Strengths and Needs v2 · Prison' scenario?", exact: true }).waitFor()
    await page.getByText('This will remove all saved progress and reset the scenario to the beginning.', { exact: true }).waitFor()
    await page.getByText('Other scenarios will not change.', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await row.getByRole('button', { name: 'Continue Strengths and Needs' }).waitFor()
    const confirmation = page.getByRole('region', { name: 'Scenario reset', exact: true })
    assert.equal(await confirmation.count(), 0)
    await reset.click()
    await page.getByRole('button', { name: 'Yes, reset this scenario', exact: true }).click()
    await row.getByRole('button', { name: 'Start Strengths and Needs' }).waitFor()
    await confirmation.getByText('Strengths and Needs v2 · Prison has been reset.', { exact: true }).waitFor()
    assert.equal(await page.locator('details[data-preview][open]').count(), 0)
    await confirmation.getByRole('link', { name: 'Dismiss' }).click()
    assert.equal(await confirmation.count(), 0)
    assert.equal(await page.locator('h1').evaluate(heading => heading === document.activeElement), true)
    await page.reload()
    await row.getByRole('button', { name: 'Start Strengths and Needs' }).waitFor()
    assert.equal(await page.locator('details[data-preview][open]').count(), 0)
    assert.equal(await confirmation.count(), 0)
    assert.equal(await reset.count(), 0)
    const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('arnsTrainingLaunchpadDesign')).sessions.map(s => s.id))
    assert.deepEqual(ids.filter(id => id.startsWith('saved-')), ['saved-0', 'saved-1', 'saved-2'])
    await page.getByRole('row').filter({ has: page.getByRole('heading', { level: 2, name: 'Strengths and Needs v2 · Community', exact: true }) }).getByRole('button', { name: 'Continue Strengths and Needs' }).waitFor()
    assert.ok(ids.includes('example-1'))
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
    assert.deepEqual((await landingTabs.getByRole('tab').allTextContents()).map((text) => text.trim()), ['Reference', 'Research', 'Design'])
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
