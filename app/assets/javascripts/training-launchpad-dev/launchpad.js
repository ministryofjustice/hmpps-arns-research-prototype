import { exampleSessions, needs, presets, randomiseFields, services } from './scenarios.js'

const { launchpadPage: page, launchpadBase: path, storageKey, referenceScenarios } = document.querySelector('[data-launchpad-page]').dataset
const referenceIds = new Set(referenceScenarios.split(' ').filter(Boolean))
const sessionsLink = document.querySelector('[data-launchpad-sessions-link]')
const draftKey = `${storageKey}Draft`
const removedSessionKey = `${storageKey}RemovedSession`
const scoredNeedKeys = ['acc', 'ete', 'drug', 'alcohol', 'relationships', 'thinking', 'lifestyle']
const byId = (id) => document.getElementById(id)
const params = new URLSearchParams(window.location.search)
const form = byId('launchpad-customise')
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
  for (const [label, value, emptyValue = 'Not set'] of rows) {
    const row = element('div', 'launchpad-facts__row')
    row.append(element('dt', '', compact ? `${label}:` : label), element('dd', '', value || emptyValue))
    list.append(row)
  }
  return list
}

function factsTable (rows, caption) {
  const table = element('table', 'govuk-table')
  table.append(element('caption', 'govuk-visually-hidden', caption))
  const body = table.createTBody()
  for (const [label, value, emptyValue = 'Not set'] of rows) {
    const row = body.insertRow()
    const header = element('th', 'govuk-table__header', label)
    header.scope = 'row'
    const cell = element('td', 'govuk-table__cell')
    cell.append(value == null || value === '' ? emptyValue : value)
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

function scenarioDetails ({ id, fields, flags }, { expandNeeds = false, tabularFacts = false } = {}) {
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
    ['Sentence plan version', String(fields.sentencePlanVersion ?? ''), ''],
    ['SAN assessment version', String(fields.sanAssessmentVersion ?? ''), '']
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
    const badge = element('span', `launchpad-score launchpad-score--${scoreClass}`, hasScore ? score : '?')
    badge.setAttribute('aria-label', hasScore ? `Score ${score}` : 'Score not set')
    const content = element('div', 'govuk-details__text')
    const facts = [
      ['Score', tabularFacts && !hasScore ? 'Not provided' : score],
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

function isSanV2 (id) {
  return id === 'san-community' || id === 'san-prison'
}

function selectScenario (scenario) {
  activeScenario = scenario
  const sanV2 = isSanV2(scenario.id)
  byId('launchpad-randomise').hidden = !referenceIds.has(scenario.id) && !sanV2
  const start = byId('launchpad-start')
  start.textContent = sanV2 ? 'Generate new session' : start.dataset.defaultLabel
  for (const button of scenarioList.querySelectorAll('button')) {
    showOption(button, button.value === scenario.id)
  }
  byId('launchpad-scenario-name').textContent = scenario.fields.name
  byId('launchpad-scenario-description').textContent = scenario.id === 'default'
    ? 'Scenario with fully randomised subject and practitioner details.'
    : scenario.description
  byId('launchpad-scenario-details').replaceChildren(scenarioDetails(scenario))
  byId('launchpad-customise-link').href = `${path}/customise-scenario?${new URLSearchParams({ scenario: scenario.id })}`
  deleteScenario.hidden = !state.scenarios.some(({ id }) => id === scenario.id)
}

function withRandomFields (scenario) {
  return { ...scenario, fields: randomiseFields(scenario.fields, scenario.random) }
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
    const description = element('span', '', scenarioTileDescription(scenario))
    description.id = `scenario-description-${scenario.id}`
    button.setAttribute('aria-labelledby', label.id)
    button.setAttribute('aria-describedby', description.id)
    button.append(label, description)
    showOption(button, scenario.id === activeScenario?.id)
    button.addEventListener('click', () => {
      const query = new URLSearchParams({ scenario: scenario.id })
      if (referenceIds.has(scenario.id) !== referenceIds.has(activeScenario.id)) {
        window.location.assign(`${path}/select-a-scenario?${query}`)
        return
      }
      selectScenario(withRandomFields(scenario))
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

function renderSessions (openId) {
  sessionList.replaceChildren()
  byId('launchpad-empty-sessions').hidden = state.sessions.length > 0
  resetSessions.hidden = state.sessions.length === 0
  const openSession = state.sessions.find(({ id }) => id === openId) ?? state.sessions[0]
  for (const session of state.sessions) {
    const card = byId('launchpad-session-template').content.firstElementChild.cloneNode(true)
    const scenarioId = session.scenarioId ?? exampleSessions.find(example => example.id === session.id)?.presetId
    if (isSanV2(scenarioId)) card.querySelector('[data-session-action]').textContent = 'Start session'
    card.open = session === openSession
    card.querySelector('[data-session-title]').textContent = session.fields.name
    const crn = personCrn(session.fields)
    card.querySelector('[data-session-person]').textContent = [personName(session.fields), crn, session.fields.location].filter(Boolean).join(' • ')
    const created = new Date(session.createdAt)
    const timeNode = card.querySelector('[data-session-date]')
    if (Number.isFinite(created.getTime())) {
      timeNode.dateTime = created.toISOString()
    } else {
      console.error('Training launchpad: invalid session creation timestamp.')
      timeNode.textContent = 'Creation time unavailable'
    }
    card.querySelector('[data-session-details]').append(scenarioDetails(session))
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
    window.location.assign(`${sessionsLink.href}?created=${session.id}`)
  }
}

function initialiseScenarios () {
  const rows = byId('learner-scenarios')
  if (rows) {
    initialiseScenarioTable(rows)
    if (params.has('reset')) {
      const url = new URL(window.location.href)
      url.searchParams.delete('reset')
      window.history.replaceState(null, '', url)
      const scenario = [...presets, ...state.scenarios].find(item => item.id === params.get('reset'))
      if (scenario && !state.learnerProgress?.[scenario.id]) {
        showConfirmation('Scenario reset', `${learnerScenarioName(scenario)} has been reset.`)
      }
    }
  } else {
    initialiseScenarioWorkspace()
    if (path.endsWith('/trainer') && params.has('created')) {
      const url = new URL(window.location.href)
      url.searchParams.delete('created')
      window.history.replaceState(null, '', url)
      const saved = state.scenarios.find(scenario => scenario.id === params.get('scenario'))
      if (saved) showConfirmation('New scenario added', `${saved.fields.name} has been added to your scenarios list.`)
    }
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

function initialiseResetScenario () {
  const id = params.get('scenario')
  const source = [...presets, ...state.scenarios].find(item => item.id === id)
  if (!source || !state.learnerProgress?.[id]) {
    showError('This scenario has no saved progress to reset.')
    return
  }
  const returnUrl = `${path}/select-a-scenario?${new URLSearchParams({ scenario: id })}`
  document.querySelector('h1').textContent = `Are you sure you want to reset the '${learnerScenarioName(source)}' scenario?`
  byId('launchpad-cancel-reset-scenario').href = returnUrl
  byId('launchpad-reset-scenario').hidden = false
  const confirm = byId('launchpad-confirm-reset-scenario')
  confirm.addEventListener('click', () => {
    const latest = loadState()
    if (!latest) return
    if (!latest.learnerProgress?.[id]) {
      confirm.disabled = true
      showError('This scenario has no saved progress to reset.')
      return
    }
    const learnerProgress = { ...latest.learnerProgress }
    delete learnerProgress[id]
    if (saveState({ ...latest, learnerProgress })) {
      confirm.disabled = true
      window.location.replace(`${path}/select-a-scenario?${new URLSearchParams({ reset: id })}`)
    }
  })
}

function initialiseDetailNavigation (section, scenario, selected) {
  const nav = section.querySelector('.moj-sub-navigation')
  nav.setAttribute('aria-label', `${learnerScenarioName(scenario)} scenario details`)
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
    link.href = `${path}/select-a-scenario?${new URLSearchParams({ scenario: scenario.id, section: key })}`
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
  const requestedId = params.has('scenario') ? findScenario().id : null
  const scenarios = [...presets, ...state.scenarios]
  if (!state.learnerProgress) {
    const learnerProgress = {}
    for (const source of scenarios) {
      const previous = state.sessions.find(session => sessionMatchesScenario(session, source, scenarios))
      if (previous) learnerProgress[source.id] = { fields: previous.fields, flags: previous.flags }
    }
    if (!saveState({ ...state, learnerProgress })) return
  }
  for (const source of scenarios) {
    const ongoing = state.learnerProgress[source.id]
    const scenario = ongoing ? { ...source, fields: ongoing.fields, flags: ongoing.flags } : withRandomFields(source)
    const section = byId('learner-scenario-row').content.firstElementChild.cloneNode(true)
    section.querySelector('[data-name]').textContent = learnerScenarioName(source)
    section.querySelector('[data-preview]').open = requestedId === source.id
    section.querySelector('[data-progress]').hidden = !ongoing
    const sanV2 = isSanV2(source.id)
    const availableServices = sanV2 ? ['strengths-and-needs'] : source.services
    section.querySelector('[data-description]').textContent = learnerScenarioDescription(source, availableServices, sanV2)
    section.querySelector('[data-delete]').hidden = !state.scenarios.includes(source)
    section.querySelector('[data-details]').replaceChildren(scenarioDetails(scenario, { tabularFacts: true }))
    initialiseDetailNavigation(section, source, requestedId === source.id ? params.get('section') : null)
    const reset = section.querySelector('[data-reset-scenario]')
    reset.hidden = !ongoing
    reset.href = `${path}/reset-scenario?${new URLSearchParams({ scenario: source.id })}`
    const buttons = [...section.querySelectorAll('button[data-service]')]
    const showContinue = () => {
      for (const button of buttons) button.textContent = `Continue ${button.dataset.label}`
    }
    if (ongoing) showContinue()
    const launch = service => {
      const latest = loadState()
      if (!latest) return
      const progress = { fields: scenario.fields, flags: scenario.flags, service }
      if (!saveState({ ...latest, learnerProgress: { ...latest.learnerProgress, [source.id]: progress } })) return
      window.open(`${path}/${service}`, '_blank', 'noopener')
      section.querySelector('[data-progress]').hidden = false
      reset.hidden = false
      showContinue()
    }
    for (const button of buttons) {
      const service = button.dataset.service
      if (availableServices.includes(service)) button.addEventListener('click', () => launch(service))
      else button.remove()
    }
    bindScenarioActions(null, section.querySelector('[data-delete] button'), () => scenario)
    rows.append(section)
  }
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
  remove.addEventListener('click', () => {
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
  document.querySelector('h1').textContent = `Are you sure you want to delete ${scenario.fields.name}?`
  byId('launchpad-cancel-delete-scenario').href = `${scenariosUrl}?${new URLSearchParams({ scenario: scenarioId })}`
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
  renderSessions(createdId || params.get('session'))
  if (state.sessions.length > 0) window.setInterval(updateSessionTimestamps, 1000)
  const createdSession = createdId && state.sessions.find(({ id }) => id === createdId)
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
  } else if (params.has('reset') && state.sessions.length === 0) {
    message.textContent = 'All mock sessions were deleted.'
  }
}

function initialiseResetSessions () {
  if (state.sessions.length === 0) {
    showError('There are no training sessions to reset.')
    return
  }

  const confirmButton = byId('launchpad-confirm-reset-sessions')
  confirmButton.hidden = false
  confirmButton.addEventListener('click', () => {
    const latestState = loadState()
    if (!latestState) return
    if (saveState({ ...latestState, sessions: [] })) {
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
    link.href = `${path}/select-a-scenario?${new URLSearchParams({ scenario: activeScenario.id })}`
  }
  fillForm()
  const randomiseDraft = byId('launchpad-randomise-draft')
  if (randomiseDraft) {
    randomiseDraft.hidden = !sessionsLink && Boolean(state.learnerProgress?.[activeScenario.id])
    randomiseDraft.addEventListener('click', () => {
      const keys = [...form.querySelectorAll('[name="random"]:checked')].map(toggle => toggle.value)
      const editableKeys = [...form.querySelectorAll('[data-randomise-field]')].map(group => group.dataset.randomiseField)
      keys.push(...editableKeys)
      const radioKeys = [...form.querySelectorAll('input[type="radio"][value="Random"]:checked')].map(input => input.name)
      const fields = randomiseFields(activeScenario.fields, [...keys, ...radioKeys])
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
    for (const key of ['location', 'sexuallyMotivatedOffenceHistory']) {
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
    if (!sessionsLink || event.submitter?.value === 'save') {
      if (!saveState({ ...state, scenarios: [...state.scenarios, scenario] })) return
      const query = new URLSearchParams({ scenario: scenario.id })
      if (path.endsWith('/trainer') && !referenceIds.has(activeScenario.id)) query.set('created', '1')
      window.location.assign(`${path}/select-a-scenario?${query}`)
    } else {
      startSession(withRandomFields(scenario), activeScenario.id)
    }
  })
}

if (state) {
  const initialise = { scenarios: initialiseScenarios, sessions: initialiseSessions, customise: initialiseCustomise, 'delete-scenario': initialiseDeleteScenario, 'delete-session': initialiseDeleteSession, 'reset-sessions': initialiseResetSessions, 'reset-scenario': initialiseResetScenario }
  initialise[page]()
  document.querySelectorAll('[data-launchpad-interactive]').forEach((item) => { item.hidden = false })
}
