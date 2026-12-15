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

test('Design Home routes learners to My learning and trainers to scenarios without changing Reference sessions', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })

  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.goto(`${baseUrl}/training-launchpad#design`)
    await page.getByRole('tabpanel', { name: 'Design' }).getByRole('button', { name: 'Start training launchpad' }).click()
    await page.getByRole('heading', { name: 'Training environment', level: 1, exact: true }).waitFor()
    await page.getByText('ARNS Assess and plan', { exact: true }).waitFor()
    const learner = page.getByRole('link', { name: 'Learner', exact: true })
    const trainer = page.getByRole('link', { name: 'Trainer', exact: true })
    await page.getByText('Start or continue training sessions', { exact: true }).waitFor()
    await page.getByText('Create and manage scenarios for learners', { exact: true }).waitFor()

    await learner.press('Enter')
    const myLearning = page.getByRole('heading', { name: 'My learning', level: 1 })
    await myLearning.waitFor()
    const titles = page.locator('#launchpad-sessions [data-session-title]')
    await titles.first().waitFor()
    const examples = await titles.allTextContents()
    await page.getByRole('button', { name: 'Reset all sessions', exact: true }).click()
    await page.getByRole('button', { name: 'Yes, reset all sessions' }).click()
    await myLearning.waitFor()
    await page.getByText('You have not started any sessions yet.').waitFor()
    await page.getByRole('button', { name: 'Start a new session' }).click()
    await page.getByRole('button', { name: 'Start session', exact: true }).click()
    await myLearning.waitFor()
    await page.getByRole('heading', { name: 'Session created' }).waitFor()
    const createdTitle = await titles.innerText()

    const nav = page.getByRole('navigation', { name: 'Training' })
    await nav.getByRole('link', { name: 'Home' }).click()
    await trainer.click()
    await page.getByRole('heading', { name: 'Select a scenario', level: 1 }).waitFor()
    await nav.getByRole('link', { name: 'Your sessions' }).click()
    await page.getByRole('heading', { name: 'Your sessions', level: 1 }).waitFor()
    await titles.first().waitFor()
    assert.deepEqual(await titles.allTextContents(), [createdTitle])

    await page.goto(`${baseUrl}/training-launchpad/your-sessions`)
    await titles.first().waitFor()
    assert.deepEqual(await titles.allTextContents(), examples)
    assert.equal(await nav.getByRole('link', { name: 'Home' }).count(), 0)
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
