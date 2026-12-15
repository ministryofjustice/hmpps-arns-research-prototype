import { exampleSessions, needs, presets, randomiseFields, services } from './scenarios.js'

const { launchpadPage: page, launchpadBase: path, storageKey } = document.querySelector('[data-launchpad-page]').dataset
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
  for (const [label, value] of rows) {
    const row = element('div', 'launchpad-facts__row')
    row.append(element('dt', '', compact ? `${label}:` : label), element('dd', '', value || 'Not set'))
    list.append(row)
  }
  return list
}

function scenarioDetails ({ fields, flags }, expandNeeds = false) {
  const details = element('div', 'launchpad-scenario-details')
  const person = element('div', 'launchpad-person')
  const needList = element('div', 'launchpad-needs')
  const dob = new Date(`${fields.dateOfBirth}T00:00:00`)
  person.append(
    element('h4', 'govuk-heading-s', 'Person'),
    summaryList([
      ['Name', personName(fields)],
      ['Date of birth', Number.isNaN(dob.getTime()) ? fields.dateOfBirth : dob.toLocaleDateString('en-GB', { dateStyle: 'long' })],
      ['Location', fields.location]
    ], true),
    summaryList([
      ['CRN', personCrn(fields)],
      ['PNC', fields.pnc],
      ['OASys', fields.oasysAssessmentPk],
      ['Sentence plan version', fields.sentencePlanVersion],
      ['SAN assessment version', fields.sanAssessmentVersion]
    ], true),
    element('h4', 'govuk-heading-s', 'Flags')
  )
  if (flags.length) {
    const tags = element('ul', 'govuk-list launchpad-flags')
    for (const flag of flags) {
      const label = flag === 'SAN Private Beta' ? 'SAN_BETA' : flag
      tags.append(element('li', 'govuk-tag govuk-tag--teal', label))
    }
    person.append(tags)
  } else {
    person.append(element('p', 'govuk-body-s', 'No flags set'))
  }
  if (flags.includes('Merged')) person.append(summaryList([['Previous OASys assessment PK', fields.mergeOldPk]], true))
  needList.append(element('h4', 'govuk-heading-s', 'Criminogenic needs'))
  for (const [key, label] of needs) {
    const score = fields[`${key}Score`]
    const threshold = fields[`${key}Threshold`]
    const need = element('details', 'govuk-details launchpad-need')
    need.open = expandNeeds && ['ete', 'health', 'thinking'].includes(key)
    const summary = element('summary', 'govuk-details__summary')
    const hasScore = score !== undefined && score !== ''
    const scoreClass = hasScore ? (threshold === 'Yes' ? 'high' : 'low') : 'unknown'
    const badge = element('span', `launchpad-score launchpad-score--${scoreClass}`, hasScore ? score : '?')
    badge.setAttribute('aria-label', hasScore ? `Score ${score}` : 'Score not set')
    summary.append(badge, element('span', 'govuk-details__summary-text', label))
    const content = element('div', 'govuk-details__text')
    content.append(summaryList([
      ['Score', score],
      ['Above threshold', threshold || 'Unknown'],
      ['Linked to harm', fields[`${key}Harm`]],
      ['Linked to reoffending', fields[`${key}Reoffending`]],
      ['Strengths identified', fields[`${key}Strengths`]]
    ]))
    need.append(summary, content)
    needList.append(need)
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

function fillForm () {
  form.reset()
  for (const field of form.elements) {
    if (field.name === 'flags') field.checked = activeScenario.flags.includes(field.value)
    else if (field.name === 'random') field.checked = activeScenario.random.includes(field.value)
    else if (field.type === 'radio') {
      const value = activeScenario.random.includes(field.name) ? 'Random' : activeScenario.fields[field.name]
      field.checked = value === field.value || (!value && field.name === 'stubbedCrn' && field.value === 'None')
    } else if (Object.hasOwn(activeScenario.fields, field.name)) field.value = activeScenario.fields[field.name]
  }
  for (const toggle of form.querySelectorAll('[name="random"]')) {
    form.elements.namedItem(toggle.value).disabled = toggle.checked
  }
  form.elements.name.value = `${activeScenario.fields.name} (Customised)`.slice(0, 80)
  form.elements.name.setCustomValidity('')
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
  byId('launchpad-scenario-details').replaceChildren(scenarioDetails(scenario))
  byId('launchpad-customise-link').href = `${path}/customise-scenario?${new URLSearchParams({ scenario: scenario.id })}`
  deleteScenario.hidden = !state.scenarios.some(({ id }) => id === scenario.id)
}

function withRandomFields (scenario) {
  return { ...scenario, fields: randomiseFields(scenario.fields, scenario.random) }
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
    const description = element('span', '', scenario.hint || scenario.description)
    description.id = `scenario-description-${scenario.id}`
    button.setAttribute('aria-labelledby', label.id)
    button.setAttribute('aria-describedby', description.id)
    button.append(label, description)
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

function renderSessions (openId) {
  sessionList.replaceChildren()
  byId('launchpad-empty-sessions').hidden = state.sessions.length > 0
  resetSessions.hidden = state.sessions.length === 0
  const openSession = state.sessions.find(({ id }) => id === openId) ?? state.sessions[0]
  for (const session of state.sessions) {
    const card = byId('launchpad-session-template').content.firstElementChild.cloneNode(true)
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
    card.querySelector('[data-session-delete]').addEventListener('click', () => {
      window.location.assign(`${path}/delete-session?${new URLSearchParams({ session: session.id })}`)
    })
    sessionList.append(card)
  }
  updateSessionTimestamps()
}

function startSession (scenario) {
  const session = {
    id: crypto.randomUUID(),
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
  renderScenarios()
  selectScenario(withRandomFields(findScenario()))
  if (params.has('deleted')) {
    const url = new URL(window.location.href)
    url.searchParams.delete('deleted')
    window.history.replaceState(null, '', url)
    scenarioList.querySelector('button').focus()
    message.textContent = 'Custom scenario deleted.'
  }
  byId('launchpad-start').addEventListener('click', () => startSession(activeScenario))
  byId('launchpad-randomise').addEventListener('click', () => {
    const scoreKeys = scoredNeedKeys.map((key) => `${key}Score`)
    const unknownScoreKeys = new Set()
    while (unknownScoreKeys.size < 1 + Math.floor(Math.random() * 2)) {
      unknownScoreKeys.add(scoreKeys[Math.floor(Math.random() * scoreKeys.length)])
    }
    const keys = activeScenario.random.length
      ? [...activeScenario.random, ...scoreKeys]
      : ['givenName', 'familyName', 'dateOfBirth', 'crn', 'pnc', 'oasysAssessmentPk', 'practitionerIdentifier', 'practitionerDisplayName', ...scoreKeys]
    const fields = randomiseFields(activeScenario.fields, keys)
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
    selectScenario({ ...activeScenario, fields })
    message.textContent = 'Mock person and practitioner details updated.'
  })
  byId('launchpad-customise-link').addEventListener('click', (event) => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ id: activeScenario.id, fields: activeScenario.fields }))
    } catch (error) {
      event.preventDefault()
      showError('The launchpad could not open this scenario for editing because browser storage is unavailable.', error)
    }
  })
  deleteScenario.querySelector('button').addEventListener('click', () => {
    window.location.assign(`${path}/delete-scenario?${new URLSearchParams({ scenario: activeScenario.id })}`)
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

function showSessionConfirmation (title, text) {
  byId('launchpad-session-confirmation-title').textContent = title
  byId('launchpad-session-confirmation-message').textContent = text
  byId('launchpad-session-confirmation').hidden = false
  message.textContent = `${title}.`
}

function initialiseSessions () {
  const createdId = params.get('created')
  renderSessions(createdId || params.get('session'))
  if (state.sessions.length > 0) window.setInterval(updateSessionTimestamps, 1000)
  const createdSession = createdId && state.sessions.find(({ id }) => id === createdId)
  if (createdSession) {
    showSessionConfirmation('Session created', `${createdSession.fields.name} session started.`)
  } else if (params.has('removed')) {
    try {
      const removedName = sessionStorage.getItem(removedSessionKey)
      if (removedName !== null) {
        sessionStorage.removeItem(removedSessionKey)
        showSessionConfirmation('Session removed', `${removedName} has been removed.`)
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
      window.location.replace(`${sessionsLink.href}?reset=1`)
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

  const sessionsUrl = sessionsLink.href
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
        showError(`The session was removed, but the confirmation could not be saved. Return to ${sessionsLink.textContent} to continue.`, error)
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
  byId('launchpad-cancel').href = `${path}/select-a-scenario?${new URLSearchParams({ scenario: activeScenario.id })}`
  fillForm()
  for (const button of settings) {
    button.addEventListener('click', () => showSettings(button.dataset.launchpadSettings))
  }
  for (const toggle of form.querySelectorAll('[name="random"]')) {
    toggle.addEventListener('change', () => { form.elements.namedItem(toggle.value).disabled = toggle.checked })
  }
  form.elements.name.addEventListener('input', () => form.elements.name.setCustomValidity(''))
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
    const { flags, random, mockedNeeds, ...fields } = Object.fromEntries(data)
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
      description: `Custom scenario based on ${activeScenario.fields.name}.`,
      services: activeScenario.services,
      flags: data.getAll('flags'),
      random: randomKeys,
      fields: { ...activeScenario.fields, ...fields }
    }
    if (event.submitter?.value === 'save') {
      if (!saveState({ ...state, scenarios: [...state.scenarios, scenario] })) return
      window.location.assign(`${path}/select-a-scenario?${new URLSearchParams({ scenario: scenario.id })}`)
    } else {
      startSession(withRandomFields(scenario))
    }
  })
}

if (state) {
  const initialise = { scenarios: initialiseScenarios, sessions: initialiseSessions, customise: initialiseCustomise, 'delete-scenario': initialiseDeleteScenario, 'delete-session': initialiseDeleteSession, 'reset-sessions': initialiseResetSessions }
  initialise[page]()
  document.querySelectorAll('[data-launchpad-interactive]').forEach((item) => { item.hidden = false })
}
