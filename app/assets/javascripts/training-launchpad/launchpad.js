import { additionalTrainerSessions, exampleSessions, needs, presets, randomiseFields, samplePersonFields, services, versionKeys } from './scenarios.js'

const { launchpadPage: page, launchpadBase: path, storageKey } = document.querySelector('[data-launchpad-page]').dataset
const designTrainer = path === '/training-launchpad/design/trainer'
const designLearner = path === '/training-launchpad/design/learner'
const draftKey = `${storageKey}Draft`
const removedSessionKey = `${storageKey}RemovedSession`
const scoredNeedKeys = ['acc', 'ete', 'drug', 'alcohol', 'relationships', 'thinking', 'lifestyle']
const byId = (id) => document.getElementById(id)
const params = new URLSearchParams(window.location.search)
const form = byId('launchpad-customise')
const detailNavigation = byId('trainer-detail-navigation')
const scaleData = document.querySelector('[data-score-scales]')?.dataset.scoreScales
const scoreScales = scaleData ? JSON.parse(scaleData) : null
const scenarioList = byId('launchpad-scenarios')
const sessionList = byId('launchpad-sessions')
const message = byId('training-launchpad-message')
const errorBox = byId('training-launchpad-error')
const deleteScenario = byId('launchpad-delete-scenario')
const resetSessions = byId('launchpad-reset-sessions')
const settings = [...document.querySelectorAll('[data-launchpad-settings]')]

function element (tag, className, text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function showError (text, error) {
  if (error) console.error('Training launchpad:', error)
  errorBox.textContent = text
  errorBox.hidden = false
  errorBox.focus()
}

function loadState () {
  try {
    const stored = localStorage.getItem(storageKey)
    const state = stored === null ? { scenarios: [], sessions: exampleSessions } : JSON.parse(stored)
    if (!Array.isArray(state?.scenarios) || !Array.isArray(state?.sessions)) {
      throw new Error('Invalid launchpad storage')
    }
    if ((designTrainer || designLearner) && !state.trainerExamplesExpanded) {
      if (state.sessions.some(session => exampleSessions.some(example => example.id === session.id))) {
        state.sessions = [...state.sessions, ...additionalTrainerSessions].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      }
      state.trainerExamplesExpanded = true
    }
    return state
  } catch (error) {
    showError('The launchpad could not read its browser storage. Check your browser settings before trying again.', error)
  }
}

let state = loadState()
let activeScenario

function saveState (nextState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextState))
  } catch (error) {
    showError('The launchpad could not save your change. Check that browser storage is available and has space, then try again.', error)
    return false
  }
  state = nextState
  errorBox.hidden = true
  return true
}

function personName (fields) {
  return [fields.givenName, fields.familyName].filter(Boolean).join(' ') || 'Unnamed person'
}

function personCrn ({ stubbedCrn, crn }) {
  return stubbedCrn && stubbedCrn !== 'None' ? stubbedCrn : crn
}

function summaryList (rows, compact = false) {
  const list = element('dl', compact ? 'launchpad-facts launchpad-facts--inline' : 'launchpad-facts')
  for (const [label, value] of rows) {
    const row = element('div', 'launchpad-facts__row')
    row.append(element('dt', '', compact ? `${label}:` : label), element('dd', '', value || 'Not set'))
    list.append(row)
  }
  return list
}

function factsTable (rows, caption) {
  const table = element('table', 'govuk-table')
  table.append(element('caption', 'govuk-visually-hidden', caption))
  const body = table.createTBody()
  for (const [label, value] of rows) {
    const row = body.insertRow()
    const header = element('th', 'govuk-table__header', label)
    header.scope = 'row'
    const cell = element('td', 'govuk-table__cell')
    cell.append(value == null || value === '' ? 'Not set' : value)
    row.append(header, cell)
  }
  return table
}

function needsTable () {
  const table = element('table', 'govuk-table')
  table.setAttribute('aria-label', 'Criminogenic needs')
  const row = table.createTHead().insertRow()
  for (const [label, classes] of [['Criminogenic need', 'govuk-table__header'], ['Score', 'govuk-table__header govuk-table__header--numeric']]) {
    const header = element('th', classes, label)
    header.scope = 'col'
    row.append(header)
  }
  return table
}

function scenarioDetails ({ id, fields, flags }, { expandNeeds = false, tabularFacts = false, scales } = {}) {
  const details = element('div', 'launchpad-scenario-details')
  const person = element('div', 'launchpad-person')
  const needList = element('div', 'launchpad-needs')
  const dob = new Date(`${fields.dateOfBirth}T00:00:00`)
  const personalDetails = [
    ['Name', personName(fields)],
    ['Date of birth', Number.isNaN(dob.getTime()) ? fields.dateOfBirth : dob.toLocaleDateString('en-GB', { dateStyle: 'long' })],
    ['Location', fields.location]
  ]
  const identifiers = [
    ['CRN', personCrn(fields)],
    ['PNC', fields.pnc],
    ['OASys', fields.oasysAssessmentPk],
    ['Sentence plan version', fields.sentencePlanVersion],
    ['SAN assessment version', fields.sanAssessmentVersion]
  ]
  let flagContent
  if (flags.length) {
    const tags = element('ul', 'govuk-list launchpad-flags')
    for (const flag of flags) {
      const label = flag === 'SAN Private Beta' ? 'SAN_BETA' : flag
      tags.append(element('li', 'govuk-tag govuk-tag--teal', label))
    }
    flagContent = tags
  } else {
    flagContent = element('p', tabularFacts ? 'govuk-body' : 'govuk-body-s', 'No flags set')
  }
  const previousAssessment = flags.includes('Merged') ? [['Previous OASys assessment PK', fields.mergeOldPk]] : []
  if (tabularFacts) {
    person.append(factsTable([...personalDetails, ...identifiers, ['Flags', flagContent], ...previousAssessment], 'Person'))
  } else {
    person.append(element('h4', 'govuk-heading-s', 'Person'), summaryList(personalDetails, true),
      summaryList(identifiers, true), element('h4', 'govuk-heading-s', 'Flags'), flagContent)
    if (previousAssessment.length) person.append(summaryList(previousAssessment, true))
  }
  const table = tabularFacts ? needsTable() : null
  const rows = table?.createTBody()
  needList.append(table ?? element('h4', 'govuk-heading-s', 'Criminogenic needs'))
  for (const [key, label] of needs) {
    const score = fields[`${key}Score`]
    const threshold = fields[`${key}Threshold`]
    const hasScore = score != null && score !== '' && score !== '?'
    const scoreClass = hasScore ? (threshold === 'Yes' ? 'high' : 'low') : 'unknown'
    const scoreText = hasScore && scales?.[key] ? `${score} out of ${scales[key]}` : score
    const badge = element('span', `launchpad-score launchpad-score--${scoreClass}`, hasScore ? scoreText : '?')
    badge.setAttribute('aria-label', hasScore ? `Score ${scoreText}` : 'Score not set')
    const content = element('div', 'govuk-details__text')
    const facts = [
      ['Score', tabularFacts && !hasScore ? 'Not provided' : scoreText],
      ['Above threshold', threshold || 'Unknown'],
      ['Linked to harm', fields[`${key}Harm`]],
      ['Linked to reoffending', fields[`${key}Reoffending`]],
      ['Strengths identified', fields[`${key}Strengths`]]
    ]
    content.append(tabularFacts ? factsTable(facts, label) : summaryList(facts))
    if (rows) {
      const row = rows.insertRow()
      const item = element('td', 'govuk-table__cell')
      const result = element('td', 'govuk-table__cell govuk-table__cell--numeric')
      const toggle = element('button', 'govuk-details__summary launchpad-need-toggle')
      toggle.type = 'button'
      toggle.append(element('span', 'govuk-details__summary-text', label))
      item.append(toggle)
      result.append(hasScore ? badge : 'Not provided')
      row.append(item, result)
      const detailRow = rows.insertRow()
      detailRow.id = `need-details-${id}-${key}`
      detailRow.hidden = true
      const cell = detailRow.insertCell()
      cell.colSpan = 2
      cell.className = 'launchpad-need-panel'
      cell.append(content)
      toggle.setAttribute('aria-controls', detailRow.id)
      toggle.setAttribute('aria-expanded', 'false')
      toggle.addEventListener('click', () => {
        detailRow.hidden = !detailRow.hidden
        toggle.setAttribute('aria-expanded', String(!detailRow.hidden))
      })
    } else {
      const need = element('details', 'govuk-details launchpad-need')
      need.open = expandNeeds && ['ete', 'health', 'thinking'].includes(key)
      const summary = element('summary', 'govuk-details__summary')
      summary.append(badge, element('span', 'govuk-details__summary-text', label))
      need.append(summary, content)
      needList.append(need)
    }
  }
  details.append(person, needList)
  return details
}

function showOption (button, selected) {
  button.setAttribute('aria-pressed', String(selected))
}

function showSettings (key) {
  const nav = form.querySelector('.launchpad-settings-nav')
  if (nav && !nav.hidden) {
    for (const link of nav.querySelectorAll('a')) {
      const selected = link.hash === `#launchpad-settings-${key}`
      byId(link.hash.slice(1)).hidden = !selected
      if (selected) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
  }
  for (const button of settings) {
    const selected = button.dataset.launchpadSettings === key
    showOption(button, selected)
    byId(button.getAttribute('aria-controls')).hidden = !selected
  }
}

const birthDateParts = ['dateOfBirth-year', 'dateOfBirth-month', 'dateOfBirth-day']

function fillBirthDate (value) {
  const parts = (value || '').split('-')
  birthDateParts.forEach((name, index) => {
    const field = form.elements.namedItem(name)
    field.value = parts[index] ?? ''
    field.setCustomValidity('')
  })
}

function fillForm () {
  form.reset()
  for (const field of form.elements) {
    if (field.name === 'flags') field.checked = activeScenario.flags.includes(field.value)
    else if (field.name === 'random') field.checked = activeScenario.random.includes(field.value)
    else if (field.type === 'radio') {
      if (versionKeys.includes(field.name) && !Array.from(form.elements.namedItem(field.name)).some(option => option.value === activeScenario.fields[field.name])) {
        field.checked = activeScenario.fields[field.name] === null ? field.value === 'Do not include' : field.defaultChecked
        continue
      }
      const value = activeScenario.random.includes(field.name) ? 'Random' : activeScenario.fields[field.name]
      field.checked = value === field.value || (!value && field.name === 'stubbedCrn' && field.value === 'None')
    } else if (Object.hasOwn(activeScenario.fields, field.name)) field.value = activeScenario.fields[field.name] ?? ''
  }
  if (byId('dateOfBirth-day')) fillBirthDate(activeScenario.fields.dateOfBirth)
  for (const toggle of form.querySelectorAll('[name="random"]')) {
    form.elements.namedItem(toggle.value).disabled = toggle.checked
  }
  form.elements.name.value = `${activeScenario.fields.name} (Customised)`.slice(0, 80)
  form.elements.name.setCustomValidity('')
  const description = form.elements.namedItem('description')
  if (description) description.value = scenarioTileDescription(activeScenario)
  byId('launchpad-customise-base').textContent = activeScenario.fields.name
  showSettings('subject')
}

function selectScenario (scenario) {
  activeScenario = scenario
  for (const button of scenarioList.querySelectorAll('button')) {
    showOption(button, button.value === scenario.id)
  }
  byId('launchpad-scenario-name').textContent = scenario.fields.name
  byId('launchpad-scenario-description').textContent = scenario.id === 'default'
    ? 'Scenario with fully randomised subject and practitioner details.'
    : scenario.description
  renderDetailPreview(byId('launchpad-scenario-details'), scenario)
  byId('launchpad-customise-link').href = `${path}/customise-scenario?${new URLSearchParams({ scenario: scenario.id })}`
  deleteScenario.hidden = !state.scenarios.some(({ id }) => id === scenario.id)
  const deleteLink = deleteScenario.querySelector('a')
  if (deleteLink) deleteLink.href = `${path}/delete-scenario?${new URLSearchParams({ scenario: scenario.id })}`
}

function renderDetailPreview (preview, scenario) {
  if (detailNavigation) {
    preview.replaceChildren(detailNavigation.content.cloneNode(true), scenarioDetails(scenario, { tabularFacts: true, scales: scoreScales }))
    const selected = params.get(page === 'sessions' ? 'session' : 'scenario') === scenario.id && params.get('section')
    initialiseDetailNavigation(preview, scenario, selected, scenario.fields.name)
    if (page === 'sessions' && selected) preview.closest('details').open = true
  } else {
    preview.replaceChildren(scenarioDetails(scenario))
  }
}

function withRandomFields (scenario) {
  return { ...scenario, fields: randomiseFields(scenario.fields, scenario.random, scoreScales) }
}

function scenarioTileDescription (scenario) {
  return scenario.hint || scenario.description
}

function renderScenarios () {
  scenarioList.replaceChildren()
  for (const scenario of [...presets, ...state.scenarios]) {
    const item = document.createElement('li')
    const button = element('button', 'launchpad-option')
    button.type = 'button'
    button.value = scenario.id
    const label = element('strong', '', scenario.fields.name)
    label.id = `scenario-label-${scenario.id}`
    button.setAttribute('aria-labelledby', label.id)
    button.append(label)
    if (!path.endsWith('/trainer')) {
      const description = element('span', '', scenarioTileDescription(scenario))
      description.id = `scenario-description-${scenario.id}`
      button.setAttribute('aria-describedby', description.id)
      button.append(description)
    }
    showOption(button, scenario.id === activeScenario?.id)
    button.addEventListener('click', () => {
      selectScenario(withRandomFields(scenario))
      const query = new URLSearchParams({ scenario: scenario.id })
      window.history.replaceState(null, '', `${path}/select-a-scenario?${query}`)
    })
    item.append(button)
    scenarioList.append(item)
  }
}

function findScenario () {
  const id = params.get('scenario') || 'default'
  const scenario = [...presets, ...state.scenarios].find((item) => item.id === id)
  if (scenario) return scenario
  showError('That scenario is not available in this browser. The Default scenario is shown instead.')
  return presets[0]
}

function formatSessionCreatedAt (created, now) {
  const minutes = Math.floor((now - created) / 60000)
  if (minutes < 1) return 'Created just now'
  if (minutes < 60) return `Created ${minutes} ${minutes === 1 ? 'min' : 'mins'} ago`

  if (created.toDateString() === now.toDateString()) {
    const hours = Math.floor(minutes / 60)
    return `Created ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const time = created.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (created.toDateString() === yesterday.toDateString()) return `Created yesterday at ${time}`

  const date = created.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `Created on ${date} at ${time}`
}

function updateSessionTimestamps () {
  const now = new Date()
  for (const node of sessionList.querySelectorAll('[data-session-date][datetime]')) {
    const label = formatSessionCreatedAt(new Date(node.dateTime), now)
    if (node.textContent !== label) node.textContent = label
  }
}

function fillSessionMetadata (card, session) {
  const crn = personCrn(session.fields)
  card.querySelector('[data-session-person]').textContent = [personName(session.fields), crn, session.fields.location].filter(Boolean).join(' • ')
  const created = new Date(session.createdAt)
  const timeNode = card.querySelector('[data-session-date]')
  if (Number.isFinite(created.getTime())) {
    timeNode.dateTime = created.toISOString()
  } else {
    if (session.createdAt) console.error('Training launchpad: invalid session creation timestamp.')
    timeNode.textContent = 'Creation time unavailable'
  }
}

function renderSessions (openId) {
  sessionList.replaceChildren()
  byId('launchpad-empty-sessions').hidden = state.sessions.length > 0
  resetSessions.hidden = state.sessions.length === 0
  const openSession = state.sessions.find(({ id }) => id === openId) ?? state.sessions[0]
  for (const session of state.sessions) {
    const card = byId('launchpad-session-template').content.firstElementChild.cloneNode(true)
    card.open = session === openSession
    card.querySelector('[data-session-title]').textContent = session.fields.name
    const status = card.querySelector('[data-session-status]')
    if (status) {
      const completed = session.completed ?? exampleSessions.find(example => example.id === session.id)?.completed
      const omitProgressTag = ['example-2', 'example-3'].includes(session.id) ||
        (session.fields.name === 'SAN v2 Community' && session.createdAt === '2026-12-15T12:02:20.159Z')
      if (session.status) {
        status.textContent = session.status
        status.classList.add(`govuk-tag--${session.status === 'Not started' ? 'grey' : session.status === 'Completed' ? 'green' : 'light-blue'}`)
        if (session.status !== 'Not started') card.querySelector('[data-session-action]').textContent = 'Continue session'
      } else if (!completed && omitProgressTag) {
        status.remove()
      } else {
        status.textContent = completed ? 'Completed' : 'In progress'
        status.classList.add(completed ? 'govuk-tag--green' : 'govuk-tag--light-blue')
        card.querySelector('[data-session-action]').textContent = 'Continue session'
      }
    }
    fillSessionMetadata(card, session)
    renderDetailPreview(card.querySelector('[data-session-details]'), session)
    const select = card.querySelector('[data-session-service]')
    select.id = `service-${session.id}`
    card.querySelector('[data-session-service-label]').htmlFor = select.id
    for (const service of session.services) select.add(new Option(services[service], service))
    const deleteAction = card.querySelector('[data-session-delete]')
    const deleteUrl = `${path}/delete-session?${new URLSearchParams({ session: session.id })}`
    if (deleteAction instanceof HTMLAnchorElement) deleteAction.href = deleteUrl
    else deleteAction.addEventListener('click', () => window.location.assign(deleteUrl))
    sessionList.append(card)
  }
  updateSessionTimestamps()
}

function startSession (scenario, scenarioId = scenario.id) {
  const session = {
    id: crypto.randomUUID(),
    scenarioId,
    services: scenario.services,
    flags: scenario.flags,
    fields: scenario.fields,
    createdAt: new Date().toISOString()
  }
  if (saveState({ ...state, sessions: [session, ...state.sessions] })) {
    window.location.assign(`${path}/your-sessions?created=${session.id}`)
  }
}

function initialiseScenarios () {
  const rows = byId('learner-scenarios')
  if (rows) {
    initialiseScenarioTable(rows)
  } else {
    initialiseScenarioWorkspace()
  }
  if (designTrainer && params.has('created')) {
    const url = new URL(window.location.href)
    url.searchParams.delete('created')
    window.history.replaceState(null, '', url)
    const saved = state.scenarios.find(scenario => scenario.id === params.get('scenario'))
    if (saved) showConfirmation('New scenario added', `${saved.fields.name} has been added to your scenarios list.`)
  }
  if (params.has('deleted')) {
    const url = new URL(window.location.href)
    url.searchParams.delete('deleted')
    window.history.replaceState(null, '', url)
    const firstOption = rows ? rows.querySelector('summary') : scenarioList.querySelector('button')
    firstOption.focus()
    message.textContent = 'Custom scenario deleted.'
  }
}

function initialiseScenarioWorkspace () {
  renderScenarios()
  selectScenario(withRandomFields(findScenario()))
  byId('launchpad-start').addEventListener('click', () => startSession(activeScenario))
  byId('launchpad-randomise')?.addEventListener('click', randomiseWorkspace)
  bindScenarioActions(byId('launchpad-customise-link'), deleteScenario.querySelector('button'), () => activeScenario)
}

function sessionMatchesScenario (session, source, scenarios) {
  if (session.scenarioId) return session.scenarioId === source.id
  return !exampleSessions.some(example => example.id === session.id) && session.fields.name === source.fields.name &&
    scenarios.filter(item => item.fields.name === source.fields.name).length === 1
}

function initialiseDetailNavigation (section, scenario, selected, name = learnerScenarioName(scenario)) {
  const nav = section.querySelector('.moj-sub-navigation')
  nav.setAttribute('aria-label', `${name} scenario details`)
  const links = nav.querySelectorAll('[data-section]')
  function show (key) {
    for (const link of links) {
      const current = link.dataset.section === key
      section.querySelector(`.launchpad-${link.dataset.section}`).hidden = !current
      if (current) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
  }
  for (const link of links) {
    const key = link.dataset.section
    const query = new URLSearchParams({ [page === 'sessions' ? 'session' : 'scenario']: scenario.id, section: key })
    const target = page === 'sessions' ? 'your-sessions' : page === 'scenario' ? 'scenario' : 'select-a-scenario'
    link.href = `${path}/${target}?${query}`
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      show(key)
    })
  }
  show(selected === 'needs' ? 'needs' : 'person')
}

function learnerScenarioName (scenario) {
  if (scenario.id === 'san-community') return 'Strengths and Needs v2 · Community'
  if (scenario.id === 'san-prison') return 'Strengths and Needs v2 · Prison'
  if (scenario.id === 'national-rollout') return 'Sentence Plan · National Rollout'
  if (scenario.id === 'private-beta') return 'Strengths and Needs & Sentence Plan · Private Beta'
  return scenario.id === 'default' ? 'Sentence Plan · Random practice case' : scenario.fields.name
}

function learnerScenarioDescription (scenario, availableServices, sanV2) {
  const serviceNames = []
  if (availableServices.includes('strengths-and-needs')) {
    serviceNames.push(sanV2 ? 'Strengths and Needs (v2)' : 'Strengths and Needs')
  }
  if (availableServices.includes('sentence-plan')) serviceNames.push('Sentence Plan')
  const setting = scenario.random.includes('location') ? 'Community or prison' : scenario.fields.location
  const details = scenario.random.length ? 'Randomised case details' : 'Set case details'
  return [serviceNames.join(' and '), setting, details].filter(Boolean).join(' · ')
}

function initialiseScenarioTable (rows) {
  const scenarios = [...presets, ...state.scenarios]
  const single = page === 'scenario'
  const requestedId = single ? params.get('scenario') : params.has('scenario') ? findScenario().id : null
  if (single && !scenarios.some(s => s.id === requestedId)) {
    showError('This scenario is not available in this browser.')
    return
  }
  if (!designTrainer && !initialiseLearnerSessions(scenarios)) return
  const previewKey = `${storageKey}${designTrainer ? 'Trainer' : 'Learner'}Previews`
  let previews = {}
  if (single) {
    try {
      previews = JSON.parse(sessionStorage.getItem(previewKey)) ?? {}
    } catch (error) {
      showError('The scenario preview could not be restored. New example details are shown instead.', error)
    }
  }
  for (const source of scenarios) {
    if (single && source.id !== requestedId) continue
    const scenario = previews[source.id] ? { ...source, fields: previews[source.id] } : withRandomFields(source)
    if (!single && source.random.length) previews[source.id] = scenario.fields
    const section = byId('learner-scenario-row').content.firstElementChild.cloneNode(true)
    const name = learnerScenarioName(source)
    const sanV2 = ['san-community', 'san-prison'].includes(source.id)
    const availableServices = source.services
    if (single) {
      document.querySelector('h1').textContent = name
      document.title = `${name} - Training - Assess and plan`
      if (designTrainer) {
        const customise = byId('launchpad-customise-link')
        customise.href = `${path}/customise-scenario?${new URLSearchParams({ scenario: source.id })}`
        bindScenarioActions(customise, null, () => scenario)
      }
      renderLearnerHistory(source, availableServices)
      const create = byId('learner-create-session')
      const latestContainer = byId('learner-latest-session')
      byId('scenario-heading-actions').hidden = false
      create.addEventListener('click', () => {
        const latest = loadState()
        if (!latest) return
        const existing = scenarioSessions(latest, source.id)
        if (!Array.isArray(existing)) {
          showError('The session history is no longer available. Reload the page before creating a session.')
          return
        }
        const previewAlreadyUsed = existing.some(({ fields }) =>
          personName(fields) === personName(scenario.fields) && personCrn(fields) === personCrn(scenario.fields))
        const fields = previewAlreadyUsed ? withRandomFields(source).fields : scenario.fields
        const session = { id: crypto.randomUUID(), scenarioId: source.id, services: availableServices, createdAt: new Date().toISOString(), fields, flags: scenario.flags, status: 'Not started' }
        if (!saveScenarioSessions(latest, source.id, [session, ...existing])) return
        renderLearnerHistory(source, availableServices)
        latestContainer.classList.add('learner-history__just-created')
        message.textContent = 'New session created. It is now the latest session.'
      })
      window.addEventListener('pagehide', () => latestContainer.classList.remove('learner-history__just-created'))
    } else {
      const link = section.querySelector('[data-name]')
      link.textContent = name
      link.href = `${path}/scenario?${new URLSearchParams({ scenario: source.id })}`
      section.querySelector('[data-session-count]').dataset.sessionCount = source.id
    }
    section.querySelector('[data-preview]').open = !single && requestedId === source.id && !params.has('history') && !params.has('created')
    section.querySelector('[data-description]').textContent = designTrainer && state.scenarios.includes(source) ? source.description : learnerScenarioDescription(source, availableServices, sanV2)
    if (designTrainer && state.scenarios.includes(source)) {
      section.querySelector('[data-delete]').hidden = false
      section.querySelector('[data-delete-link]').href = `${path}/delete-scenario?${new URLSearchParams({ scenario: source.id })}`
    }
    section.querySelector('[data-details]').replaceChildren(scenarioDetails(scenario, { tabularFacts: true, scales: scoreScales }))
    initialiseDetailNavigation(section, source, requestedId === source.id ? params.get('section') : null)
    rows.append(section)
  }
  if (!single) {
    const updateCounts = data => {
      for (const label of rows.querySelectorAll('[data-session-count]')) {
        const count = scenarioSessions(data, label.dataset.sessionCount).length
        label.textContent = `${count} ${count === 1 ? 'session' : 'sessions'}`
      }
    }
    updateCounts(state)
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return
      const latest = loadState()
      if (latest) updateCounts(latest)
    })
    try {
      sessionStorage.setItem(previewKey, JSON.stringify(previews))
    } catch (error) {
      showError('The preview details could not be saved for the individual scenario page.', error)
    }
  }
}

function initialiseLearnerSessions (scenarios) {
  const missing = scenarios.filter(source => !state.learnerSessions?.[source.id])
  const learnerSessions = { ...state.learnerSessions }
  let removedCustomExamples = false
  for (const { id } of state.scenarios) {
    const history = learnerSessions[id]
    if (!history) continue
    const realSessions = history.filter(session => ![1, 2, 3].some(n => session.id === `${id}-sample-${n}`))
    if (realSessions.length !== history.length) {
      learnerSessions[id] = realSessions
      removedCustomExamples = true
    }
  }
  const privateBeta = scenarios.find(source => source.id === 'private-beta')
  const seedPrivateBeta = privateBeta && !state.privateBetaExampleSeeded
  let samplePersonSequence = state.samplePersonSequence ?? 0
  if (state.samplePersonSequence === undefined) {
    for (const [scenarioId, history] of Object.entries(learnerSessions)) {
      learnerSessions[scenarioId] = history.map(session =>
        [1, 2, 3, 4].some(n => session.id === `${scenarioId}-sample-${n}`)
          ? { ...session, fields: samplePersonFields(session.fields, ++samplePersonSequence) }
          : session
      )
    }
  } else if (!missing.length && !seedPrivateBeta && !removedCustomExamples) return true
  const newestFirst = (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
  for (const source of missing) {
    const [active, ...archived] = state.learnerProgress
      ? [state.learnerProgress[source.id], ...(state.learnerHistory?.[source.id] ?? [])]
      : state.sessions.filter(session => !session.status && sessionMatchesScenario(session, source, scenarios))
    const exampleDates = state.scenarios.includes(source) ? [] : ['2026-12-03T14:29:00Z', '2026-12-01T15:12:00Z', '2026-11-30T09:06:00Z']
    const examples = exampleDates.map((createdAt, i) => ({
      id: `${source.id}-sample-${i + 1}`,
      fields: samplePersonFields(source.fields, ++samplePersonSequence),
      flags: source.flags,
      createdAt,
      status: i ? 'Completed' : 'In progress'
    }))
    learnerSessions[source.id] = [
      ...(active ? [{ ...active, id: active.id || crypto.randomUUID(), status: active.completed ? 'Completed' : 'In progress' }] : []),
      ...archived.map(s => ({ ...s, id: s.id || crypto.randomUUID(), status: s.completed ? 'Completed' : 'Previous session' })),
      ...(active || archived.length ? examples.slice(1) : examples)
    ].sort(newestFirst)
  }
  if (seedPrivateBeta && !learnerSessions['private-beta'].some(session => session.id === 'private-beta-sample-4')) {
    learnerSessions['private-beta'] = [...learnerSessions['private-beta'], {
      id: 'private-beta-sample-4',
      fields: samplePersonFields(privateBeta.fields, ++samplePersonSequence),
      flags: privateBeta.flags,
      createdAt: '2026-12-02T10:00:00Z',
      status: 'In progress'
    }].sort(newestFirst)
  }
  return saveState({ ...state, privateBetaExampleSeeded: Boolean(privateBeta), learnerSessions, samplePersonSequence })
}

function allSessions (data) {
  if (!designLearner) return data.sessions
  return Object.entries(data.learnerSessions).flatMap(([scenarioId, history]) =>
    history.map(session => ({ ...session, scenarioId }))
  ).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

function scenarioSessions (data, scenarioId) {
  if (!designTrainer) return data.learnerSessions?.[scenarioId]
  if (scenarioId === undefined) return data.sessions
  const scenarios = [...presets, ...data.scenarios]
  const source = scenarios.find(item => item.id === scenarioId)
  if (!source) return []
  return data.sessions.filter(session => {
    if (session.scenarioId) return session.scenarioId === scenarioId
    const example = exampleSessions.find(item => item.id === session.id)
    return example ? presets.includes(source) && example.fields.name === source.fields.name : sessionMatchesScenario(session, source, scenarios)
  })
}

function saveScenarioSessions (data, scenarioId, sessions) {
  if (!designTrainer) return saveState({ ...data, learnerSessions: { ...data.learnerSessions, [scenarioId]: sessions } })
  if (scenarioId === undefined) return saveState({ ...data, sessions })
  const previous = new Set(scenarioSessions(data, scenarioId).map(session => session.id))
  const replacements = new Map(sessions.map(session => [session.id, session]))
  const all = data.sessions.filter(session => !previous.has(session.id) || replacements.has(session.id))
  return saveState({ ...data, sessions: [...sessions.filter(session => !previous.has(session.id)), ...all.map(session => replacements.get(session.id) ?? session)] })
}

function sessionStatus (session) {
  return session.status ?? (session.completed ? 'Completed' : 'In progress')
}

function updateLearnerSessionStatus (scenarioId, id, status, service) {
  const latest = loadState()
  if (!latest) return
  const sessions = scenarioSessions(latest, scenarioId)
  const current = sessions?.find(item => item.id === id)
  if (!current) {
    showError('This session is no longer available. Return to All scenarios to see your sessions.')
    return
  }
  if (status === 'In progress' && ['In progress', 'Completed'].includes(sessionStatus(current))) return current
  const updated = service ? { ...current, status, service } : { ...current, status }
  const next = sessions.map(item => item.id === id ? updated : item)
  if (saveScenarioSessions(latest, scenarioId, next)) return updated
}

function initialiseLearnerSessionConfirmation () {
  const overview = params.get('from') === 'sessions' && page !== 'delete-all-sessions'
  const scenarioId = overview && designTrainer ? undefined : params.get('scenario')
  const id = params.get('history')
  const deleteAll = page === 'delete-all-sessions'
  const source = [...presets, ...state.scenarios].find(item => item.id === scenarioId)
  const history = scenarioSessions(state, scenarioId)
  const session = Array.isArray(history) && history.find(item => item.id === id)
  if ((!overview && !source) || (deleteAll ? !history?.length : !session)) {
    showError(deleteAll ? 'No sessions were found for this scenario.' : 'This training session could not be found.')
    return
  }
  const scenarioUrl = overview ? `${path}/your-sessions` : `${path}/scenario?${new URLSearchParams({ scenario: scenarioId })}`
  const returnUrl = overview ? `${scenarioUrl}?${new URLSearchParams({ session: id })}` : deleteAll ? scenarioUrl : `${scenarioUrl}&${new URLSearchParams({ history: id })}`
  byId('learner-session-person').textContent = deleteAll ? learnerScenarioName(source) : [session.fields.name, personName(session.fields), personCrn(session.fields)].filter(Boolean).join(', ')
  byId('learner-cancel-action').href = returnUrl
  byId('learner-confirm-action').addEventListener('click', () => {
    if (page === 'reset-session') {
      if (updateLearnerSessionStatus(scenarioId, id, 'Not started')) window.location.replace(returnUrl)
      return
    }
    const latest = loadState()
    if (!latest) return
    const sessions = scenarioSessions(latest, scenarioId)
    if (deleteAll ? !sessions?.length : !sessions?.some(item => item.id === id)) {
      showError(deleteAll ? 'No sessions were found for this scenario.' : 'This training session could not be found.')
      return
    }
    const remaining = deleteAll ? [] : sessions.filter(item => item.id !== id)
    if (saveScenarioSessions(latest, scenarioId, remaining)) {
      window.location.replace(scenarioUrl)
    }
  })
  byId('learner-session-confirmation').hidden = false
}

function renderLearnerHistory (source, availableServices) {
  const filterId = byId('sessions-scenario-filter')?.value
  const statusFilter = filterId?.startsWith('status:') ? filterId.slice(7) : null
  const scenarioId = source?.id || (statusFilter ? undefined : filterId)
  const history = scenarioId ? scenarioSessions(state, scenarioId)
    : statusFilter ? allSessions(state).filter(session => sessionStatus(session) === statusFilter) : allSessions(state)
  const scenarios = [...presets, ...state.scenarios]
  const latestSession = byId('learner-latest-session')
  const previousSessions = byId('learner-previous-sessions')
  if (source) byId('previous-sessions-section').hidden = history.length < 2
  latestSession.replaceChildren()
  previousSessions.replaceChildren()
  byId('learner-history').hidden = false
  const deleteAll = byId('learner-delete-all')
  if (source) deleteAll.querySelector('a').href = `${path}/delete-all-sessions?${new URLSearchParams({ scenario: source.id })}`
  deleteAll.hidden = !history.length || Boolean(filterId)
  sessionList.hidden = history.length === 0
  byId('learner-history-empty').hidden = history.length > 0
  if (!source) byId('learner-history-empty').textContent = statusFilter ? 'There are no sessions with this status.' : filterId ? 'There are no sessions for this scenario.' : 'No sessions yet.'
  const personLabels = new Map()
  for (const [index, session] of history.entries()) {
    const id = session.id
    const card = byId('learner-history-card').content.firstElementChild.cloneNode(true)
    const ownerId = scenarioId || session.scenarioId
    const scenario = source ?? (ownerId
      ? scenarios.find(item => item.id === ownerId)
      : scenarios.find(item => item.fields.name === session.fields.name))
    const sessionServices = availableServices ?? session.services ?? scenario?.services
    const historyScenarioId = source?.id ?? (designLearner ? ownerId : undefined)
    card.querySelector('[data-session-title]').textContent = scenario ? learnerScenarioName(scenario) : session.fields.name
    const tag = card.querySelector('[data-session-status]')
    const resume = card.querySelector('[data-continue-session]')
    resume.id = `continue-session-${id}`
    const starts = card.querySelector('.learner-scenario-table__buttons')
    const displayStatus = status => {
      resume.hidden = status === 'Not started'
      card.querySelector('[data-reset-session]').hidden = status === 'Not started'
      starts.hidden = !resume.hidden
      tag.textContent = status
      tag.className = `govuk-tag govuk-tag--${status === 'In progress' ? 'light-blue' : status === 'Completed' ? 'green' : 'grey'}`
    }
    displayStatus(sessionStatus(session))
    fillSessionMetadata(card, session)
    const person = card.querySelector('[data-session-person]')
    const label = person.textContent
    const first = personLabels.get(label)
    if (first) {
      first.person.textContent = `${label} • Session ${first.id.slice(0, 8)}`
      person.textContent = `${label} • Session ${id.slice(0, 8)}`
    } else {
      personLabels.set(label, { person, id })
    }
    const selected = (source ? params.get('history') : params.get('created') || params.get('session')) === id
    const toggle = card.querySelector('[aria-expanded]')
    const body = card.querySelector('.launchpad-session__body')
    body.id = `learner-session-details-${id}`
    toggle.setAttribute('aria-controls', body.id)
    const expand = open => {
      toggle.setAttribute('aria-expanded', String(open))
      body.hidden = !open
    }
    expand(selected)
    toggle.addEventListener('click', () => expand(body.hidden))
    const actionQuery = new URLSearchParams(source ? { scenario: source.id, history: id } : { from: 'sessions', history: id })
    if (!source && designLearner) actionQuery.set('scenario', historyScenarioId)
    for (const action of ['reset-session', 'delete-session']) {
      card.querySelector(`[data-${action}]`).addEventListener('click', () => window.location.assign(`${path}/${action}?${actionQuery}`))
    }
    const launch = service => {
      if (!sessionServices?.length && !session.service) {
        showError('The service for this session is no longer available.')
        return
      }
      const current = updateLearnerSessionStatus(historyScenarioId, id, 'In progress', service)
      if (!current) return
      displayStatus(sessionStatus(current))
      const query = new URLSearchParams({ history: id })
      if (scenario) query.set('scenario', scenario.id)
      if (statusFilter && sessionStatus(current) !== statusFilter) {
        byId('sessions-scenario-filter').value = `status:${sessionStatus(current)}`
        renderLearnerHistory()
      }
      byId(resume.id).focus()
      window.open(`${path}/${current.service ?? sessionServices[0]}?${query}`, '_blank', 'noopener')
    }
    resume.addEventListener('click', () => launch())
    for (const button of starts.querySelectorAll('[data-service]')) {
      const service = button.dataset.service
      if (sessionServices?.includes(service)) button.addEventListener('click', () => launch(service))
      else button.remove()
    }
    const container = index === 0 ? latestSession : previousSessions
    container.append(card)
  }
  updateSessionTimestamps()
}

function randomiseWorkspace () {
  const scenario = activeScenario
  const scoreKeys = scoredNeedKeys.map((key) => `${key}Score`)
  const unknownScoreKeys = new Set()
  while (unknownScoreKeys.size < 1 + Math.floor(Math.random() * 2)) {
    unknownScoreKeys.add(scoreKeys[Math.floor(Math.random() * scoreKeys.length)])
  }
  const keys = scenario.random.length
    ? [...scenario.random, ...scoreKeys]
    : ['givenName', 'familyName', 'dateOfBirth', 'crn', 'pnc', 'oasysAssessmentPk', 'practitionerIdentifier', 'practitionerDisplayName', ...scoreKeys]
  const fields = randomiseFields(scenario.fields, keys)
  for (const key of scoredNeedKeys) {
    const score = fields[`${key}Score`]
    const scoreKey = `${key}Score`
    if (unknownScoreKeys.has(scoreKey)) {
      delete fields[scoreKey]
      delete fields[`${key}Threshold`]
    } else {
      fields[`${key}Threshold`] = Number(score) >= 6 ? 'Yes' : 'No'
    }
  }
  selectScenario({ ...scenario, fields })
  message.textContent = 'Mock person and practitioner details updated.'
}

function bindScenarioActions (customise, remove, getScenario) {
  customise?.addEventListener('click', (event) => {
    const scenario = getScenario()
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ id: scenario.id, fields: scenario.fields }))
    } catch (error) {
      event.preventDefault()
      showError('The launchpad could not open this scenario for editing because browser storage is unavailable.', error)
    }
  })
  remove?.addEventListener('click', () => {
    window.location.assign(`${path}/delete-scenario?${new URLSearchParams({ scenario: getScenario().id })}`)
  })
}

function initialiseDeleteScenario () {
  const scenarioId = params.get('scenario')
  const scenario = state.scenarios.find(({ id }) => id === scenarioId)
  if (!scenario) {
    showError('This saved scenario could not be found.')
    return
  }

  const scenariosUrl = `${path}/select-a-scenario`
  const name = path.endsWith('/trainer') ? `'${scenario.fields.name}'` : scenario.fields.name
  document.querySelector('h1').textContent = `Are you sure you want to delete ${name}?`
  byId('launchpad-cancel-delete-scenario').href = `${designTrainer ? `${path}/scenario` : scenariosUrl}?${new URLSearchParams({ scenario: scenarioId })}`
  byId('launchpad-delete-scenario-warning').hidden = false
  const confirmButton = byId('launchpad-confirm-delete-scenario')
  confirmButton.hidden = false
  confirmButton.addEventListener('click', () => {
    const latestState = loadState()
    if (!latestState) return
    if (!latestState.scenarios.some(({ id }) => id === scenarioId)) {
      showError('This saved scenario could not be found.')
      return
    }
    if (saveState({ ...latestState, scenarios: latestState.scenarios.filter(({ id }) => id !== scenarioId) })) {
      confirmButton.disabled = true
      window.location.replace(`${scenariosUrl}?deleted=1`)
    }
  })
}

function showConfirmation (title, text) {
  byId('launchpad-session-confirmation-title').textContent = title
  byId('launchpad-session-confirmation-message').textContent = text
  const banner = byId('launchpad-session-confirmation')
  banner.hidden = false
  const dismiss = banner.querySelector('[data-dismiss-confirmation]')
  if (dismiss) {
    dismiss.href = window.location.href
    dismiss.addEventListener('click', event => {
      event.preventDefault()
      banner.hidden = true
      message.textContent = ''
      document.querySelector('h1').focus()
    })
  }
  message.textContent = `${title}.`
}

function initialiseSessions () {
  const createdId = params.get('created')
  if (designLearner && !initialiseLearnerSessions([...presets, ...state.scenarios])) return
  const sessions = allSessions(state)
  if (designTrainer || designLearner) {
    const filter = byId('sessions-scenario-filter')
    for (const scenario of [...presets, ...state.scenarios]) {
      const label = learnerScenarioName(scenario).replace(/\bStrengths and Needs\b/gi, 'SAN').replace(/\bSentence Plan\b/gi, 'SP')
      filter.add(new Option(label, scenario.id))
    }
    filter.append(document.createElement('hr'))
    for (const status of ['Not started', 'In progress', 'Completed']) {
      filter.add(new Option(status, `status:${status}`))
    }
    filter.addEventListener('change', () => {
      renderLearnerHistory()
      const count = sessionList.querySelectorAll('.launchpad-session').length
      message.textContent = `${count} ${count === 1 ? 'session' : 'sessions'} shown.`
    })
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return
      filter.value = ''
      renderLearnerHistory()
      message.textContent = ''
    })
    filter.value = ''
    renderLearnerHistory()
  } else renderSessions(createdId || params.get('session'))
  if (sessions.length > 0) window.setInterval(updateSessionTimestamps, 1000)
  const createdSession = createdId && sessions.find(({ id }) => id === createdId)
  if (createdSession) {
    showConfirmation('Session created', `${createdSession.fields.name} session started.`)
  } else if (params.has('removed')) {
    try {
      const removedName = sessionStorage.getItem(removedSessionKey)
      if (removedName !== null) {
        sessionStorage.removeItem(removedSessionKey)
        showConfirmation('Session removed', `${removedName} has been removed.`)
      }
    } catch (error) {
      showError('The launchpad could not show the session removal confirmation.', error)
    }
  } else if (params.has('reset') && sessions.length === 0) {
    message.textContent = 'All mock sessions were deleted.'
  }
}

function initialiseResetSessions () {
  if (designLearner && !initialiseLearnerSessions([...presets, ...state.scenarios])) return
  if (allSessions(state).length === 0) {
    showError('There are no training sessions to reset.')
    return
  }

  const confirmButton = byId('launchpad-confirm-reset-sessions')
  confirmButton.hidden = false
  confirmButton.addEventListener('click', () => {
    const latestState = loadState()
    if (!latestState) return
    const cleared = designLearner
      ? { learnerSessions: Object.fromEntries(Object.keys(latestState.learnerSessions).map(id => [id, []])) }
      : { sessions: [] }
    if (saveState({ ...latestState, ...cleared })) {
      confirmButton.disabled = true
      window.location.replace(`${path}/your-sessions?reset=1`)
    }
  })
}

function initialiseDeleteSession () {
  const sessionId = params.get('session')
  const session = state.sessions.find(({ id }) => id === sessionId)
  if (!session) {
    showError('This training session could not be found.')
    return
  }

  const sessionsUrl = `${path}/your-sessions`
  document.querySelector('h1').textContent = `Are you sure you want to remove ${session.fields.name}?`
  byId('launchpad-delete-session-person').textContent = [personName(session.fields), personCrn(session.fields)].filter(Boolean).join(', ')
  byId('launchpad-cancel-delete-session').href = `${sessionsUrl}?${new URLSearchParams({ session: sessionId })}`
  byId('launchpad-delete-session').hidden = false
  const confirmButton = byId('launchpad-confirm-delete-session')
  confirmButton.addEventListener('click', () => {
    const latestState = loadState()
    if (!latestState) return
    const sessionToRemove = latestState.sessions.find(({ id }) => id === sessionId)
    if (!sessionToRemove) {
      showError('This training session could not be found.')
      return
    }
    if (saveState({ ...latestState, sessions: latestState.sessions.filter(({ id }) => id !== sessionId) })) {
      confirmButton.disabled = true
      try {
        sessionStorage.setItem(removedSessionKey, sessionToRemove.fields.name)
      } catch (error) {
        showError('The session was removed, but the confirmation could not be saved. Return to Your sessions to continue.', error)
        return
      }
      window.location.replace(`${sessionsUrl}?removed=1`)
    }
  })
}

function initialiseLayoutToggle () {
  const toggle = document.querySelector('.launchpad-layout-toggle')
  const header = form.querySelector('.launchpad-customise-header')
  const fields = header.querySelector('.launchpad-scenario-fields')
  const nav = form.querySelector('.launchpad-settings-nav')
  const scenario = byId('launchpad-settings-scenario')
  const identifiers = byId('launchpad-settings-identifiers')
  const identifierFields = form.querySelector('[data-identifier-fields]')
  const identifierHeading = identifierFields.previousElementSibling
  const randomise = byId('launchpad-randomise-draft')
  const sidebar = form.querySelector('.launchpad-workspace__sidebar')
  function setLayout (alternative) {
    nav.hidden = !alternative
    sidebar.hidden = alternative
    randomise.classList.toggle('govuk-!-width-full', !alternative)
    randomise.classList.toggle('govuk-!-margin-bottom-3', !alternative)
    randomise.classList.toggle('govuk-!-margin-bottom-0', alternative)
    form.classList.toggle('launchpad-customise--alternative', alternative)
    toggle.setAttribute('aria-pressed', String(alternative))
    identifierHeading.hidden = alternative
    if (alternative) {
      identifiers.append(identifierFields)
      scenario.append(fields)
      nav.append(randomise)
    } else {
      identifierHeading.after(identifierFields)
      identifiers.hidden = true
      header.prepend(fields)
      byId('launchpad-settings-title').after(randomise)
      scenario.hidden = true
    }
    showSettings(alternative ? 'scenario' : 'subject')
  }
  setLayout(true)
  toggle.addEventListener('click', () => setLayout(nav.hidden))
  for (const link of nav.querySelectorAll('a')) {
    link.addEventListener('click', event => {
      event.preventDefault()
      showSettings(link.hash.slice('#launchpad-settings-'.length))
    })
  }
}

function initialiseCustomise () {
  activeScenario = withRandomFields(findScenario())
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey))
    if (draft?.id === activeScenario.id) activeScenario.fields = draft.fields
    if (draft) sessionStorage.removeItem(draftKey)
  } catch (error) {
    showError('The launchpad could not load the preview details. New example details are shown instead.', error)
  }
  const randomFields = [...form.querySelectorAll('[name="random"]')].map((toggle) => toggle.value)
  const randomNeedFields = needs.flatMap(([key]) => ['Threshold', 'Harm', 'Reoffending', 'Strengths'].map((suffix) => `${key}${suffix}`))
  activeScenario.random = [...new Set([
    ...activeScenario.random,
    ...randomFields,
    ...randomNeedFields,
    'location',
    'sexuallyMotivatedOffenceHistory'
  ])]
  for (const link of form.querySelectorAll('[data-cancel-edit]')) {
    link.href = `${path}/${designTrainer ? 'scenario' : 'select-a-scenario'}?${new URLSearchParams({ scenario: activeScenario.id })}`
  }
  fillForm()
  if (designTrainer) initialiseLayoutToggle()
  const randomiseDraft = byId('launchpad-randomise-draft')
  if (randomiseDraft) {
    randomiseDraft.hidden = designLearner && Boolean(state.learnerSessions?.[activeScenario.id]?.some(s => s.service && s.status === 'In progress'))
    randomiseDraft.addEventListener('click', () => {
      const keys = [...form.querySelectorAll('[name="random"]:checked')].map(toggle => toggle.value)
      const editableKeys = [...form.querySelectorAll('[data-randomise-field]')].map(group => group.dataset.randomiseField)
      keys.push(...editableKeys)
      const radioKeys = [...form.querySelectorAll('input[type="radio"][value="Random"]:checked')].map(input => input.name)
      const fields = randomiseFields(activeScenario.fields, [...keys, ...radioKeys], scoreScales)
      for (const key of keys) {
        if (key === 'dateOfBirth' && byId('dateOfBirth-day')) fillBirthDate(fields[key])
        else form.elements.namedItem(key).value = fields[key] ?? ''
      }
      activeScenario.fields = fields
      message.textContent = editableKeys.length ? 'Scenario details have been randomised.' : 'Scenario details marked Random have been updated.'
    })
  }
  for (const button of settings) {
    button.addEventListener('click', () => showSettings(button.dataset.launchpadSettings))
  }
  for (const toggle of form.querySelectorAll('[name="random"]')) {
    toggle.addEventListener('change', () => { form.elements.namedItem(toggle.value).disabled = toggle.checked })
  }
  form.elements.name.addEventListener('input', () => form.elements.name.setCustomValidity(''))
  byId('dateOfBirth-day')?.closest('fieldset').addEventListener('input', () => {
    for (const name of birthDateParts) form.elements.namedItem(name).setCustomValidity('')
  })
  form.addEventListener('invalid', (event) => {
    const section = event.target.closest('section[id^="launchpad-settings-"]')
    if (section) showSettings(section.id.replace('launchpad-settings-', ''))
    const details = event.target.closest('details')
    if (details) details.open = true
  }, true)
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    event.stopPropagation()
    const data = new FormData(form)
    if (data.has('dateOfBirth-day')) {
      const parts = birthDateParts.map(name => data.get(name))
      const [year, month, day] = parts
      let date = ''
      if (parts.some(Boolean)) {
        date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        const parsed = new Date(`${date}T00:00:00Z`)
        if (parts.includes('') || Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(`${date}T`)) {
          const field = form.elements.namedItem(birthDateParts[parts.indexOf('')] ?? 'dateOfBirth-day')
          field.setCustomValidity('Enter a complete, real date of birth.')
          form.reportValidity()
          return
        }
      }
      for (const name of birthDateParts) data.delete(name)
      data.set('dateOfBirth', date)
    }
    const { flags, random, mockedNeeds, description, ...fields } = Object.fromEntries(data)
    const randomKeys = data.getAll('random')
    const randomRadioKeys = ['location', 'sexuallyMotivatedOffenceHistory']
    if (path.endsWith('/trainer')) {
      randomRadioKeys.push(...versionKeys)
      for (const key of versionKeys) {
        if (fields[key] === 'Do not include') fields[key] = null
      }
    }
    for (const key of randomRadioKeys) {
      if (fields[key] === 'Random') randomKeys.push(key)
    }
    for (const [key] of needs) {
      for (const suffix of ['Threshold', 'Harm', 'Reoffending', 'Strengths']) {
        const field = `${key}${suffix}`
        if (fields[field] === 'Random') {
          randomKeys.push(field)
          delete fields[field]
        }
      }
    }
    fields.name = fields.name.trim()
    if (!fields.name) {
      form.elements.name.setCustomValidity('Enter a scenario name.')
      form.reportValidity()
      return
    }
    const scenario = {
      id: crypto.randomUUID(),
      description: description?.trim() ?? `Custom scenario based on ${activeScenario.fields.name}.`,
      services: activeScenario.services,
      flags: data.getAll('flags'),
      random: randomKeys,
      fields: { ...activeScenario.fields, ...fields }
    }
    if (designLearner || event.submitter?.value === 'save') {
      if (!saveState({ ...state, scenarios: [...state.scenarios, scenario] })) return
      const query = new URLSearchParams({ scenario: scenario.id })
      if (path.endsWith('/trainer')) query.set('created', '1')
      window.location.assign(`${path}/select-a-scenario?${query}`)
    } else {
      startSession(withRandomFields(scenario), activeScenario.id)
    }
  })
}

if (state) {
  const initialise = { scenarios: initialiseScenarios, scenario: () => initialiseScenarioTable(byId('learner-scenarios')), sessions: initialiseSessions, customise: initialiseCustomise, 'delete-scenario': initialiseDeleteScenario, 'delete-session': byId('learner-session-confirmation') ? initialiseLearnerSessionConfirmation : initialiseDeleteSession, 'delete-all-sessions': initialiseLearnerSessionConfirmation, 'reset-sessions': initialiseResetSessions, 'reset-session': initialiseLearnerSessionConfirmation }
  initialise[page]()
  document.querySelectorAll('[data-launchpad-interactive]').forEach((item) => { item.hidden = false })
}
