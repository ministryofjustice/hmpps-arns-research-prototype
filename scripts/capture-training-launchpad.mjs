import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = new URL('../storyboards/san-training/', import.meta.url)
const output = new URL('training-environment/', root)
const images = new URL('images/', output)
const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const launchpad = `${baseUrl}/training-launchpad`
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]))
const style = (await readFile(new URL('index.html', root), 'utf8')).match(/<style>([\s\S]+?)<\/style>/)?.[1]
assert.ok(style, 'The SAN training storyboard styles could not be found.')
await mkdir(images, { recursive: true })

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const journeys = []
  const button = name => page.getByRole('button', { name, exact: true })
  const heading = name => page.getByRole('heading', { name, exact: true })
  const card = name => page.locator('#launchpad-sessions > details').filter({
    has: page.locator('[data-session-title]').getByText(name, { exact: true })
  }).first()
  const journey = (id, title, note = '') => {
    const flow = { id, title, note, steps: [] }
    journeys.push(flow)
    return flow
  }
  const capture = async (flow, id, title, { target, note = '' } = {}) => {
    const url = page.url()
    assert.ok(url === launchpad || url.startsWith(`${launchpad}/`) || url === `${launchpad}#reference`, `Unexpected capture URL: ${url}`)
    await page.evaluate(() => document.fonts.ready)
    const file = `${id}.png`
    const options = { path: new URL(file, images), animations: 'disabled' }
    const image = target
      ? await target.screenshot({ ...options, path: options.path.pathname })
      : await page.screenshot({ ...options, path: options.path.pathname, fullPage: true })
    const step = { file, title, note, url, sha256: createHash('sha256').update(image).digest('hex') }
    flow.steps.push(step)
    return step
  }
  const selectScenario = async name => {
    await page.locator('#launchpad-scenarios button').filter({ has: page.getByText(name, { exact: true }) }).click()
    await heading(name).waitFor()
  }
  const startSession = async () => {
    await button('Start session').click()
    await heading('Session created').waitFor()
  }
  const chooseService = async (session, value) => {
    const group = card(session)
    if (await group.getAttribute('open') === null) await group.locator('summary').first().click()
    await group.getByLabel('Service to open').selectOption(value)
  }

  const start = journey('start-session', 'Start a session')
  await page.goto(`${launchpad}#reference`)
  const reference = page.getByRole('tabpanel', { name: 'Reference', exact: true })
  await reference.getByText('Reference prototype', { exact: true }).waitFor()
  const entry = await capture(start, '00-reference-prototype', 'Open the Reference prototype', {
    target: reference.locator('.assessment-research-prototypes__start-card')
  })
  await reference.getByRole('button', { name: 'Start training launchpad' }).click()
  await heading('Default').waitFor()
  await capture(start, 'start-session__01-select-scenario', 'Select a scenario')
  await startSession()
  await capture(start, 'start-session__02-session-created', 'Your sessions: session created')

  const customise = journey('customise-scenario', 'Customise scenario')
  await page.getByRole('link', { name: 'Scenarios', exact: true }).click()
  await selectScenario('SAN v2 Community')
  await capture(customise, 'customise-scenario__01-select-scenario', 'Select a scenario to customise')
  await button('Customise scenario').click()
  await page.getByLabel('Scenario name').fill('Community training example')
  await page.getByRole('checkbox', { name: 'Random given name', exact: true }).uncheck()
  await page.getByLabel('Given name', { exact: true }).fill('Alex')
  for (const [index, key, title] of [
    [2, 'subject', 'Enter subject details'],
    [3, 'needs', 'Set criminogenic needs'],
    [4, 'flags', 'Set scenario flags'],
    [5, 'practitioner', 'Set practitioner details']
  ]) {
    await page.locator(`[data-launchpad-settings="${key}"]`).click()
    await capture(customise, `customise-scenario__0${index}-${key}`, title)
  }
  const create = journey('create-scenario', 'Create a scenario')
  create.steps.push(entry, ...customise.steps.slice(0, 2))
  await button('Save as a new scenario').click()
  await heading('Community training example').waitFor()
  await capture(create, 'create-scenario__04-saved', 'Saved scenario selected')

  const restart = journey('restart-session', 'Restart an existing session',
    'The Reference prototype lets you reopen an existing session card and choose a service. There is no restart action, and Generate link does not navigate.')
  await page.getByRole('link', { name: 'Your sessions', exact: true }).click()
  await card('SP Private Beta').waitFor()
  await capture(restart, 'restart-session__01-your-sessions', 'Find an existing session in Your sessions')
  await chooseService('SP Private Beta', 'strengths-and-needs')
  await capture(restart, 'restart-session__02-existing-session', 'Expand the existing session and choose a service')

  const remove = journey('delete-session', 'Delete session')
  await card('SP Private Beta').getByRole('button', { name: 'Delete session' }).click()
  await heading('Are you sure you want to remove SP Private Beta?').waitFor()
  remove.steps.push(restart.steps[1])
  await capture(remove, 'delete-session__02-confirmation', 'Confirm removal or cancel')
  await button('Yes, remove').click()
  await heading('Session removed').waitFor()
  await capture(remove, 'delete-session__03-session-removed', 'Your sessions: session removed')

  for (const [id, title, preset, options] of [
    ['launch-sp-san-v1', 'Launch Sentence Plan (SP) and Strengths and Needs (SAN) V1', 'SP Private Beta', [
      ['sentence-plan', 'Choose Sentence Plan'],
      ['strengths-and-needs', 'Choose Strengths and Needs (SAN)']
    ]],
    ['launch-san-v2', 'Launch Strengths and Needs (SAN) V2', 'SAN v2 Community', [
      ['strengths-and-needs', 'Choose Strengths and Needs (SAN)']
    ]]
  ]) {
    const flow = journey(id, title, 'Generate link is a placeholder. The Reference prototype stops at service selection and does not open an assessment.')
    await page.getByRole('link', { name: 'Scenarios', exact: true }).click()
    await selectScenario(preset)
    await capture(flow, `${id}__01-scenario`, `Select ${preset}`)
    await startSession()
    for (const [index, [value, label]] of options.entries()) {
      await chooseService(preset, value)
      await capture(flow, `${id}__0${index + 2}-${value}`, label, {
        note: options.length > 1 ? 'These are alternative service choices for the same session.' : ''
      })
    }
  }

  const links = flows => flows.map(flow => `<li><a href="#${flow.id}">${escapeHtml(flow.title)}</a></li>`).join('')
  const render = flow => `<section class="journey" id="${flow.id}">
<header class="journey__header"><h3>${escapeHtml(flow.title)}</h3>${flow.note ? `<p>${escapeHtml(flow.note)}</p>` : ''}</header>
<ol class="journey__steps">${flow.steps.map((step, index) => `<li class="card">
<p class="card__step">Step ${index + 1}</p><h4 class="card__title">${escapeHtml(step.title)}</h4>
${step.note ? `<p class="card__note">${escapeHtml(step.note)}</p>` : ''}
<p><a href="images/${step.file}" download>Download PNG</a></p>
<a href="images/${step.file}"><img src="images/${step.file}" alt="${escapeHtml(step.title)}" loading="lazy"></a>
</li>`).join('\n')}</ol></section>`
  const general = ['create-scenario', 'start-session', 'restart-session', 'customise-scenario', 'delete-session'].map(id => journeys.find(flow => flow.id === id))
  const specific = journeys.filter(flow => flow.id.startsWith('launch-'))
  await writeFile(new URL('index.html', output), `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Training environment storyboards</title><style>${style}
.card__title { margin: 0 0 8px; }
</style></head><body>
<nav class="links" aria-label="Storyboard navigation"><a href="../index.html">Training storyboards</a><a href="${escapeHtml(launchpad)}#reference">Open the Reference prototype</a></nav>
<h1>Training environment (TA)</h1>
<p class="lede">Screen-by-screen snapshots of the Training launchpad Reference prototype, using fictional training data.</p>
<p class="howto">For Miro, right-click a screen to copy the image, or download its full-size PNG.</p>
<nav aria-label="Storyboard contents"><h2>General flows</h2><ul>${links(general)}</ul>
<h2>Specific scenarios</h2><ul>${links(specific)}</ul></nav>
<h2>General flows</h2>${general.map(render).join('\n')}
<h2>Specific scenarios</h2>${specific.map(render).join('\n')}
</body></html>
`)
  await writeFile(new URL('captures.json', output), `${JSON.stringify([...general, ...specific], null, 2)}\n`)
} finally {
  await browser.close()
}
