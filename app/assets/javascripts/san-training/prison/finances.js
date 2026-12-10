//
// Finances — Prototype 1 (Community) Strengths and needs.
//
// Pages: finances.html → finances-overreliant.html if income includes family
// → finances-custody-income.html → finances-assessment.html. Further questions (money, debt, debt types, changes)
// only run when the practitioner says a further assessment is needed.
//

import { getSanSession, isSanPrisonJourney, replaceSanSession, setSanSession } from '../session.js'
import { setSectionHeadingLayout, setQuestionHeadingLayout } from '../question-layout.js'
import { escapeHtml, revealCheckedConditionals, updateCharacterCount, updateAllCharacterCounts, clearErrors, showErrors, focusTargetField, labelled, scrollToHash, setDocumentTitle, CHANGES_LABELS, YES_NO_UNKNOWN, revealSoon, checkedValue, checkedValues, fieldValue, selectRadio, selectChecks, setField, setHidden, fromSummary, summaryChangeHref } from './form.js'
import { applySanProgress } from './progress.js'

// Pre-filled session for ?example=complete.
export const EXAMPLE_COMPLETE = {
  financeIncome: ['employment', 'family'],
  financeIncomeOther: '',
  financeOverreliant: 'no',
  financeOverreliantDetails: '',
  financeCustodyIncome: ['pension', 'unemployment-pay'],
  financeCustodyIncomeOther: '',
  financeFurtherAssessment: 'yes',
  financeFurtherAssessmentDetails: '',
  financeMoneyManagement: 'necessities',
  financeMoneyManagementDetails: 'Pays rent and bills first.',
  financeDebt: ['own'],
  financeDebtTypes: { own: ['formal'] },
  financeDebtDetails: { own: { formal: 'Phone bill arrears.' } },
  financeChanges: 'need-help',
  financeChangesDetails: 'Wants help budgeting.',
  financeAnalysisStrengths: 'yes',
  financeAnalysisStrengthsDetails: 'Receives regular wages and family support.',
  financeAnalysisHarm: 'no',
  financeAnalysisHarmDetails: '',
  financeAnalysisReoffending: 'yes',
  financeAnalysisReoffendingDetails: 'Debt has previously coincided with offending.',
  financeComplete: true
}

// Display labels for saved answers.
const INCOME_LABELS = {
  carers: "Carer's Allowance",
  disability: 'Disability benefits',
  employment: 'Employment',
  family: 'Family or friends',
  offending: 'Offending',
  pension: 'Pension',
  'student-loan': 'Student loan',
  undeclared: 'Undeclared (includes cash in hand)',
  'work-benefits': 'Work related benefits',
  other: 'Other',
  none: 'No current source of money'
}

const CUSTODY_INCOME_LABELS = {
  employment: 'Employment',
  family: 'Family and friends',
  pension: 'Private pension',
  'unemployment-pay': 'Unemployment pay',
  other: 'Other',
  none: 'No money',
  unknown: 'Unknown'
}

const needsOverreliant = (session) => Array.isArray(session.financeIncome) && session.financeIncome.includes('family')

const overreliantTriggerChanged = (next, previous) => needsOverreliant(next) !== needsOverreliant(previous)

const keepOverreliantAnswers = (answers, previous) => {
  if (needsOverreliant(answers)) {
    answers.financeOverreliant = previous.financeOverreliant || ''
    answers.financeOverreliantDetails = previous.financeOverreliantDetails || ''
  } else {
    answers.financeOverreliant = ''
    answers.financeOverreliantDetails = ''
  }
  return answers
}

const MONEY_LABELS = {
  well: 'Able to manage their money well and is a strength',
  necessities: 'Able to manage their money for everyday necessities',
  unable: 'Unable to manage their money well',
  problems: 'Unable to manage their money which is creating other problems'
}

const DEBT_LABELS = {
  own: 'Yes, their own debt',
  someone: "Yes, someone else's debt",
  no: 'No, not affected by debt',
  unknown: 'Unknown'
}

const DEBT_TYPE_LABELS = {
  others: 'Debt to others',
  formal: 'Formal debt'
}

const DEBT_TYPE_QUESTIONS = {
  own: { id: 'debt-types', heading: 'What type of debt does Alex have?', error: 'Select the type of debt Alex has' },
  someone: { id: 'someone-debt-types', heading: 'What type of debt does the other person have?', error: 'Select the type of debt the other person has' }
}

// Side nav ticks and resume links for every SAN section.
const applyProgress = (session) => applySanProgress(session, { current: 'finances' })

// Further finance questions only run after the practitioner opts in.
const entersFollowOn = (session) => session.financeFurtherAssessment === 'yes'

const skipsFurtherFinance = (session) => session.financeFurtherAssessment === 'no'

const debtAnswered = (session) => Array.isArray(session.financeDebt) && session.financeDebt.length

const selectedDebtOwners = (session) => Object.keys(DEBT_TYPE_QUESTIONS)
  .filter(owner => debtAnswered(session) && session.financeDebt.includes(owner))

const debtTypesAnswered = (session, owner) => {
  const types = session.financeDebtTypes?.[owner]
  return Array.isArray(types) && types.length > 0
}

const missingDebtTypes = (session) => selectedDebtOwners(session).filter(owner => !debtTypesAnswered(session, owner))

const followOnAnswered = (session) => {
  if (!session.financeMoneyManagement) return false
  if (!debtAnswered(session)) return false
  if (missingDebtTypes(session).length) return false
  if (!session.financeChanges) return false
  return true
}

const questionsAnswered = (session) => {
  if (!(Array.isArray(session.financeIncome) && session.financeIncome.length)) return false
  if (needsOverreliant(session) && !session.financeOverreliant) return false
  if (!(Array.isArray(session.financeCustodyIncome) && session.financeCustodyIncome.length)) return false
  if (!session.financeFurtherAssessment) return false
  if (skipsFurtherFinance(session)) return true
  if (!followOnAnswered(session)) return false
  return true
}

const analysisNotRequired = (session) => skipsFurtherFinance(session)

const nextFollowOnPage = (session, fromSummaryFlow = false) => {
  const query = fromSummaryFlow ? '?from=summary' : ''
  if (!session.financeMoneyManagement || !debtAnswered(session)) return `finances-further${query}`
  if (missingDebtTypes(session).length) return `finances-debt-types${query}`
  if (!session.financeChanges) return `finances-changes${query}`
  return 'finances-summary.html'
}

const continueHref = (session) => {
  if (!(Array.isArray(session.financeIncome) && session.financeIncome.length)) return 'finances.html'
  if (needsOverreliant(session) && !session.financeOverreliant) return 'finances-overreliant.html'
  if (!(Array.isArray(session.financeCustodyIncome) && session.financeCustodyIncome.length)) return 'finances-custody-income.html'
  if (!session.financeFurtherAssessment) return 'finances-assessment.html'
  if (session.financeFurtherAssessment === 'yes' && !followOnAnswered(session)) return nextFollowOnPage(session)
  return 'finances.html'
}

// Extensionless paths keep ?from=summary. The kit redirects *.html and drops the query.

const summaryRow = (question, lines, href, options = {}) => {
  const value = lines.filter(Boolean).map((line, index) => {
    const text = escapeHtml(line)
    if (options.secondaryFrom != null && index >= options.secondaryFrom) {
      return `<span class="san-summary-list__secondary">${text}</span>`
    }
    return text
  }).join('<br>')
  const editTarget = href.startsWith('#analysis-') ? href.slice(1) : ''
  const linkHref = editTarget ? '#practitioner-analysis' : href
  const editAttribute = editTarget ? ` data-fi-edit-analysis="${escapeHtml(editTarget)}"` : ''
  return `<div class="govuk-summary-list__row">
    <dt class="govuk-summary-list__key">${escapeHtml(question)}</dt>
    <dd class="govuk-summary-list__value">${value}</dd>
    <dd class="govuk-summary-list__actions">
      <a class="govuk-link" href="${linkHref}"${editAttribute}>Change<span class="govuk-visually-hidden"> ${escapeHtml(question)}</span></a>
    </dd>
  </div>`
}

const financeRows = (session) => {
  const rows = []

  if (Array.isArray(session.financeIncome) && session.financeIncome.length) {
    const lines = []
    session.financeIncome.forEach((value) => {
      lines.push(labelled(INCOME_LABELS, value))
      if (value === 'other' && session.financeIncomeOther) lines.push(session.financeIncomeOther)
    })
    rows.push(summaryRow(
      'Where did Alex get their money from before custody?',
      lines,
      summaryChangeHref('finances', 'income')
    ))
  }

  if (needsOverreliant(session) && session.financeOverreliant) {
    const overreliantLines = [labelled(YES_NO_UNKNOWN, session.financeOverreliant)]
    if (session.financeOverreliant === 'yes' && session.financeOverreliantDetails) {
      overreliantLines.push(session.financeOverreliantDetails)
    }
    rows.push(summaryRow(
      'Was Alex over-reliant on family or friends for money before custody?',
      overreliantLines,
      summaryChangeHref('finances-overreliant', 'overreliant'),
      { secondaryFrom: 1 }
    ))
  }

  if (Array.isArray(session.financeCustodyIncome) && session.financeCustodyIncome.length) {
    const lines = []
    session.financeCustodyIncome.forEach((value) => {
      lines.push(labelled(CUSTODY_INCOME_LABELS, value))
      if (value === 'other' && session.financeCustodyIncomeOther) lines.push(session.financeCustodyIncomeOther)
    })
    rows.push(summaryRow(
      'Where does Alex get their money from in custody?',
      lines,
      summaryChangeHref('finances-custody-income', 'custody-income')
    ))
  }

  if (session.financeFurtherAssessment) {
    const lines = [labelled(YES_NO_UNKNOWN, session.financeFurtherAssessment)]
    if (session.financeFurtherAssessment === 'no' && session.financeFurtherAssessmentDetails) {
      lines.push(session.financeFurtherAssessmentDetails)
    }
    rows.push(summaryRow(
      "Is there anything about Alex's financial situation that may need further assessment?",
      lines,
      summaryChangeHref('finances-assessment', 'further-assessment'),
      { secondaryFrom: 1 }
    ))
  }

  if (skipsFurtherFinance(session)) return rows

  if (session.financeMoneyManagement) {
    const lines = [labelled(MONEY_LABELS, session.financeMoneyManagement)]
    if (session.financeMoneyManagementDetails) lines.push(session.financeMoneyManagementDetails)
    rows.push(summaryRow(
      'How good is Alex at managing their money?',
      lines,
      summaryChangeHref('finances-further', 'money-management'),
      { secondaryFrom: 1 }
    ))
  }

  if (Array.isArray(session.financeDebt) && session.financeDebt.length) {
    const lines = []
    session.financeDebt.forEach((value) => {
      lines.push(labelled(DEBT_LABELS, value))
      if (value === 'unknown' && session.financeDebtDetails && session.financeDebtDetails.unknown) {
        lines.push(session.financeDebtDetails.unknown)
      }
    })
    rows.push(summaryRow(
      'Is Alex affected by debt?',
      lines,
      summaryChangeHref('finances-further', 'debt'),
      session.financeDebt.includes('unknown') ? { secondaryFrom: 1 } : {}
    ))
  }

  for (const owner of selectedDebtOwners(session)) {
    if (!debtTypesAnswered(session, owner)) continue
    const { heading, id } = DEBT_TYPE_QUESTIONS[owner]
    const lines = []
    session.financeDebtTypes[owner].forEach((type) => {
      lines.push(labelled(DEBT_TYPE_LABELS, type))
      const detail = session.financeDebtDetails?.[owner]?.[type]
      if (detail) lines.push(detail)
    })
    rows.push(summaryRow(
      heading,
      lines,
      summaryChangeHref('finances-debt-types', id)
    ))
  }

  if (session.financeChanges) {
    const lines = [labelled(CHANGES_LABELS, session.financeChanges)]
    if (session.financeChangesDetails) lines.push(session.financeChangesDetails)
    rows.push(summaryRow(
      'Does Alex want to make changes to their finances?',
      lines,
      summaryChangeHref('finances-changes', 'changes'),
      { secondaryFrom: 1 }
    ))
  }

  return rows
}

const analysisRows = (session) => {
  const rows = []
  if (session.financeAnalysisStrengths) {
    rows.push(summaryRow(
      "Are there any strengths or protective factors related to Alex's finances?",
      [labelled(YES_NO_UNKNOWN, session.financeAnalysisStrengths), session.financeAnalysisStrengthsDetails],
      '#analysis-strengths',
      { secondaryFrom: 1 }
    ))
  }
  if (session.financeAnalysisHarm) {
    rows.push(summaryRow(
      "Are Alex's finances linked to risk of serious harm?",
      [labelled(YES_NO_UNKNOWN, session.financeAnalysisHarm), session.financeAnalysisHarmDetails],
      '#analysis-harm',
      { secondaryFrom: 1 }
    ))
  }
  if (session.financeAnalysisReoffending) {
    rows.push(summaryRow(
      "Are Alex's finances linked to risk of reoffending?",
      [labelled(YES_NO_UNKNOWN, session.financeAnalysisReoffending), session.financeAnalysisReoffendingDetails],
      '#analysis-reoffending',
      { secondaryFrom: 1 }
    ))
  }
  return rows
}

// Check-your-answers for the questions tab and analysis tab.
export const sectionQuestionsComplete = (session) => questionsAnswered(session)

export const renderSectionSummary = (session, target) => {
  const mount = target || document.querySelector('[data-fi-summary]')
  if (!mount) return

  const complete = !!session.financeComplete
  const rows = financeRows(session)
  const goButton = document.querySelector('[data-fi-go-analysis]')

  if (!rows.length) {
    mount.innerHTML = `<p class="govuk-body">You have not answered these questions yet.</p>
      <p class="govuk-body"><a class="govuk-link" href="finances.html">Answer finances questions</a></p>`
  } else {
    let followOn = ''
    if (!complete && !questionsAnswered(session)) {
      followOn = `<p class="govuk-body"><a class="govuk-link" href="${continueHref(session)}">Continue</a></p>`
    }
    mount.innerHTML = `<dl class="govuk-summary-list san-summary-list">${rows.join('')}</dl>${followOn}`
  }

  if (goButton) {
    const showButton = !complete && questionsAnswered(session)
    goButton.hidden = !showButton
    goButton.classList.toggle('san-go-analysis--hidden', !showButton)
  }

  renderAnalysisSummary(session)
}

const renderAnalysisSummary = (session) => {
  const mount = document.querySelector('[data-fi-analysis-summary]')
  const form = document.getElementById('san-finances-analysis-form')
  const notice = document.querySelector('[data-fi-analysis-not-required]')
  const questions = document.querySelector('[data-fi-analysis-questions]')
  if (!mount || !form) return

  if (analysisNotRequired(session)) {
    setHidden(mount, true)
    setHidden(notice, false)
    setHidden(questions, true)
    setHidden(form, !!session.financeComplete)
    return
  }

  setHidden(notice, true)
  setHidden(questions, false)

  if (!session.financeComplete) {
    setHidden(mount, true)
    setHidden(form, false)
    return
  }

  const rows = analysisRows(session)
  mount.innerHTML = rows.length
    ? `<dl class="govuk-summary-list san-summary-list">${rows.join('')}</dl>`
    : ''
  setHidden(mount, !rows.length)
  setHidden(form, true)
}

const showAnalysisForm = (focusId) => {
  if (analysisNotRequired(getSanSession())) {
    openAnalysisTab()
    return
  }
  const mount = document.querySelector('[data-fi-analysis-summary]')
  const form = document.getElementById('san-finances-analysis-form')
  setHidden(mount, true)
  setHidden(form, false)
  openAnalysisTab()
  if (!focusId) return
  const target = document.getElementById(focusId)
  if (target instanceof HTMLElement) {
    target.scrollIntoView()
    focusTargetField(target, { preventScroll: true })
  }
}

const openAnalysisTab = () => {
  const tab = document.querySelector('.govuk-tabs__tab[href="#practitioner-analysis"]')
  if (tab instanceof HTMLElement) tab.click()
}

const showCompletedAnalysis = () => {
  const hash = '#practitioner-analysis'
  if (window.location.hash === hash) {
    window.location.reload()
    return
  }
  window.location.assign(`finances-summary.html${hash}`)
}

const emptyFollowOnAnswers = () => ({
  financeMoneyManagement: '',
  financeMoneyManagementDetails: '',
  financeGambling: [],
  financeGamblingDetails: {},
  financeDebt: [],
  financeDebtTypes: {},
  financeDebtDetails: {},
  financeChanges: '',
  financeChangesDetails: ''
})

// Read and validate the current page.
const readQuestionAnswers = () => {
  const financeIncome = checkedValues('income')
  return {
    financeIncome,
    financeIncomeOther: financeIncome.includes('other') ? fieldValue('income-other-details') : '',
    financeBankAccount: ''
  }
}

const readCustodyIncomeAnswers = () => {
  const financeCustodyIncome = checkedValues('custody_income')
  return {
    financeCustodyIncome,
    financeCustodyIncomeOther: financeCustodyIncome.includes('other') ? fieldValue('custody-income-other-details') : ''
  }
}

const readAssessmentAnswers = () => {
  const financeFurtherAssessment = checkedValue('further_assessment')
  const answers = {
    financeFurtherAssessment,
    financeFurtherAssessmentDetails: financeFurtherAssessment === 'no' ? fieldValue('further-assessment-no-details') : ''
  }
  if (financeFurtherAssessment === 'no') return { ...answers, ...emptyFollowOnAnswers() }
  return answers
}

const readMoneyAnswers = () => {
  const financeMoneyManagement = checkedValue('money_management')
  return {
    financeMoneyManagement,
    financeMoneyManagementDetails: financeMoneyManagement ? fieldValue(`money-${financeMoneyManagement}-details`) : ''
  }
}

const applyDebtSelection = (financeDebt, unknownDetails, previous) => {
  const financeDebtTypes = { ...(previous.financeDebtTypes || {}) }
  const financeDebtDetails = { ...(previous.financeDebtDetails || {}) }
  if (financeDebt.includes('unknown') && unknownDetails) {
    financeDebtDetails.unknown = unknownDetails
  } else {
    delete financeDebtDetails.unknown
  }

  for (const owner of Object.keys(DEBT_TYPE_QUESTIONS)) {
    if (financeDebt.includes(owner)) continue
    delete financeDebtTypes[owner]
    delete financeDebtDetails[owner]
  }

  return { financeDebt, financeDebtTypes, financeDebtDetails }
}

const readDebtAnswers = (previous) => {
  const financeDebt = checkedValues('debt')
  const unknownDetails = financeDebt.includes('unknown') ? fieldValue('debt-unknown-details') : ''
  return applyDebtSelection(financeDebt, unknownDetails, previous)
}

const readDebtTypesAnswers = (previous) => {
  const financeDebtTypes = {}
  const financeDebtDetails = { ...(previous.financeDebtDetails || {}) }
  for (const owner of selectedDebtOwners(previous)) {
    const types = checkedValues(`${owner}_debt_types`)
    const details = {}
    types.forEach((type) => {
      const text = fieldValue(`debt-${owner}-${type}-details`)
      if (text) details[type] = text
    })
    financeDebtTypes[owner] = types
    if (Object.keys(details).length) financeDebtDetails[owner] = details
    else delete financeDebtDetails[owner]
  }
  return { financeDebtTypes, financeDebtDetails }
}

const readChangesAnswers = () => {
  const financeChanges = checkedValue('finance_changes')
  const changesWithDetails = ['maintain', 'active', 'know-how', 'need-help', 'thinking', 'no']
  return {
    financeChanges,
    financeChangesDetails: changesWithDetails.includes(financeChanges) ? fieldValue(`changes-${financeChanges}-details`) : ''
  }
}

const readAnalysisAnswers = () => {
  const financeAnalysisStrengths = checkedValue('analysis_strengths')
  const financeAnalysisHarm = checkedValue('analysis_harm')
  const financeAnalysisReoffending = checkedValue('analysis_reoffending')
  return {
    financeAnalysisStrengths,
    financeAnalysisStrengthsDetails: financeAnalysisStrengths ? fieldValue(`analysis-strengths-${financeAnalysisStrengths}-details`) : '',
    financeAnalysisHarm,
    financeAnalysisHarmDetails: financeAnalysisHarm ? fieldValue(`analysis-harm-${financeAnalysisHarm}-details`) : '',
    financeAnalysisReoffending,
    financeAnalysisReoffendingDetails: financeAnalysisReoffending ? fieldValue(`analysis-reoffending-${financeAnalysisReoffending}-details`) : ''
  }
}

const validateQuestions = (answers) => {
  const errors = []
  if (!answers.financeIncome.length) {
    errors.push({
      group: 'income',
      href: '#income',
      text: 'Select where Alex currently gets their money from'
    })
  }
  return errors
}

const validateAssessment = (answers) => {
  const errors = []
  if (!answers.financeFurtherAssessment) {
    errors.push({
      group: 'further-assessment',
      href: '#further-assessment',
      text: "Select if anything about Alex's financial situation may need further assessment"
    })
  }
  return errors
}

const validateMoney = (answers) => {
  const errors = []
  if (!answers.financeMoneyManagement) {
    errors.push({
      group: 'money-management',
      href: '#money-management',
      text: 'Select how good Alex is at managing their money'
    })
  }
  return errors
}

const validateDebt = (answers) => {
  const errors = []
  if (!answers.financeDebt.length) {
    errors.push({
      group: 'debt',
      href: '#debt',
      text: 'Select if Alex is affected by debt'
    })
  }
  return errors
}

const validateDebtTypes = (session) => missingDebtTypes(session).map((owner) => {
  const { id, error } = DEBT_TYPE_QUESTIONS[owner]
  return { group: id, href: `#${id}`, text: error }
})

const validateChanges = (answers) => {
  const errors = []
  if (!answers.financeChanges) {
    errors.push({
      group: 'changes',
      href: '#changes',
      text: 'Select if Alex wants to make changes to their finances'
    })
  }
  return errors
}

const readOverreliantAnswers = () => {
  const financeOverreliant = checkedValue('overreliant')
  return {
    financeOverreliant,
    financeOverreliantDetails: financeOverreliant === 'yes' ? fieldValue('overreliant-yes-details') : ''
  }
}

const validateOverreliant = (answers) => {
  const errors = []
  if (!answers.financeOverreliant) {
    errors.push({
      group: 'overreliant',
      href: '#overreliant',
      text: 'Select if Alex was over-reliant on family or friends for money before custody'
    })
  } else if (answers.financeOverreliant === 'yes' && !answers.financeOverreliantDetails) {
    errors.push({
      group: 'overreliant-details',
      href: '#overreliant-yes-details',
      text: 'Enter details about Alex being over-reliant on family or friends for money before custody'
    })
  }
  return errors
}

const validateCustodyIncome = (answers) => {
  if (answers.financeCustodyIncome.length) return []
  return [{
    group: 'custody-income',
    href: '#custody-income',
    text: "Select where Alex gets their money from in custody"
  }]
}

const validateAnalysis = (answers) => {
  const errors = []
  const questions = [
    ['financeAnalysisStrengths', 'analysis-strengths', 'Select if there are strengths or protective factors related to finances', 'Enter details about the strengths or protective factors'],
    ['financeAnalysisHarm', 'analysis-harm', "Select if Alex's finances are linked to risk of serious harm", 'Enter details about the link to risk of serious harm'],
    ['financeAnalysisReoffending', 'analysis-reoffending', "Select if Alex's finances are linked to risk of reoffending", 'Enter details about the link to risk of reoffending']
  ]

  questions.forEach(([key, id, missingAnswer, missingDetails]) => {
    if (!answers[key]) {
      errors.push({ group: id, href: `#${id}`, text: missingAnswer })
    } else if (answers[key] === 'yes' && !answers[`${key}Details`]) {
      errors.push({ group: id, href: `#${id}-yes-details`, text: missingDetails })
    }
  })

  return errors
}

const restoreQuestions = (session) => {
  selectChecks('income', session.financeIncome)
  setField('income-other-details', session.financeIncomeOther)
}

const restoreAssessment = (session) => {
  selectRadio('further_assessment', session.financeFurtherAssessment)
  if (session.financeFurtherAssessment === 'no') {
    setField('further-assessment-no-details', session.financeFurtherAssessmentDetails)
  }
}

const restoreMoney = (session) => {
  selectRadio('money_management', session.financeMoneyManagement)
  if (session.financeMoneyManagement) {
    setField(`money-${session.financeMoneyManagement}-details`, session.financeMoneyManagementDetails)
  }
}

const restoreDebt = (session) => {
  selectChecks('debt', session.financeDebt)
  if (Array.isArray(session.financeDebt) && session.financeDebt.includes('unknown') && session.financeDebtDetails) {
    setField('debt-unknown-details', session.financeDebtDetails.unknown)
  }
}

const restoreDebtTypes = (session) => {
  const owners = selectedDebtOwners(session)
  const single = owners.length === 1
  if (single) setSectionHeadingLayout(document.querySelector('.san-content-header'), true)
  for (const owner of owners) {
    const { id } = DEBT_TYPE_QUESTIONS[owner]
    const group = document.getElementById(id)?.parentElement
    if (single) {
      group?.classList.remove('san-question')
      setQuestionHeadingLayout(group, true)
    }
    setHidden(group, false)
    selectChecks(`${owner}_debt_types`, session.financeDebtTypes?.[owner])
    Object.entries(session.financeDebtDetails?.[owner] || {}).forEach(([key, value]) => {
      setField(`debt-${owner}-${key}-details`, value)
    })
  }
  if (single) setDocumentTitle()
}

const restoreChanges = (session) => {
  selectRadio('finance_changes', session.financeChanges)
  if (session.financeChanges) setField(`changes-${session.financeChanges}-details`, session.financeChangesDetails)
}

const restoreOverreliant = (session) => {
  selectRadio('overreliant', session.financeOverreliant)
  if (session.financeOverreliant === 'yes') setField('overreliant-yes-details', session.financeOverreliantDetails)
}

const restoreCustodyIncome = (session) => {
  selectChecks('custody_income', session.financeCustodyIncome)
  setField('custody-income-other-details', session.financeCustodyIncomeOther)
}

const restoreAnalysis = (session) => {
  selectRadio('analysis_strengths', session.financeAnalysisStrengths)
  if (session.financeAnalysisStrengths) setField(`analysis-strengths-${session.financeAnalysisStrengths}-details`, session.financeAnalysisStrengthsDetails)
  selectRadio('analysis_harm', session.financeAnalysisHarm)
  if (session.financeAnalysisHarm) setField(`analysis-harm-${session.financeAnalysisHarm}-details`, session.financeAnalysisHarmDetails)
  selectRadio('analysis_reoffending', session.financeAnalysisReoffending)
  if (session.financeAnalysisReoffending) setField(`analysis-reoffending-${session.financeAnalysisReoffending}-details`, session.financeAnalysisReoffendingDetails)
}

const ensureBackLink = (href) => {
  let back = document.querySelector('.assessment-layout__back-link')
  const column = document.querySelector('.govuk-grid-column-two-thirds-from-desktop')
  if (!column) return
  if (!back) {
    back = document.createElement('a')
    back.className = 'govuk-back-link assessment-layout__back-link assessment-layout__back-link--in-content'
    back.textContent = 'Back'
    column.insertBefore(back, column.firstChild)
  }
  back.setAttribute('href', href)
}

const seedExample = () => {
  const params = new URLSearchParams(window.location.search)
  if (params.get('example') !== 'complete') return
  const current = getSanSession()
  replaceSanSession({ ...current, ...EXAMPLE_COMPLETE })
  params.delete('example')
  const query = params.toString()
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
  window.history.replaceState({}, '', next)
}

// Wire up whichever finances page is currently loaded.
const initFinances = () => {
  const page = document.querySelector('[data-fi-page]')
  if (!page) return

  seedExample()
  const session = getSanSession()
  applyProgress(session)

  if (fromSummary()) ensureBackLink('finances-summary.html')

  const pageName = page.getAttribute('data-fi-page')
  if (pageName === 'questions') restoreQuestions(session)
  if (pageName === 'overreliant') {
    if (!needsOverreliant(session)) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances.html')
      return
    }
    restoreOverreliant(session)
  }
  if (pageName === 'custody-income') {
    if (!(Array.isArray(session.financeIncome) && session.financeIncome.length)) {
      window.location.assign('finances.html')
      return
    }
    if (!fromSummary() && needsOverreliant(session) && !session.financeOverreliant) {
      window.location.assign('finances-overreliant')
      return
    }
    restoreCustodyIncome(session)
    if (!fromSummary()) ensureBackLink(needsOverreliant(session) ? 'finances-overreliant.html' : 'finances.html')
  }
  if (pageName === 'assessment') {
    if (!(Array.isArray(session.financeIncome) && session.financeIncome.length)) {
      window.location.assign('finances.html')
      return
    }
    if (!fromSummary() && needsOverreliant(session) && !session.financeOverreliant) {
      window.location.assign('finances-overreliant')
      return
    }
    if (!fromSummary() && !(Array.isArray(session.financeCustodyIncome) && session.financeCustodyIncome.length)) {
      window.location.assign('finances-custody-income')
      return
    }
    restoreAssessment(session)
    if (!fromSummary() && needsOverreliant(session)) ensureBackLink('finances-overreliant.html')
  }
  if (pageName === 'further') {
    if (!entersFollowOn(session)) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances-assessment')
      return
    }
    restoreMoney(session)
    restoreDebt(session)
  }
  if (pageName === 'debt') {
    if (!entersFollowOn(session)) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances-assessment')
      return
    }
    const query = fromSummary() ? '?from=summary' : ''
    window.location.replace(`finances-further${query}#debt`)
    return
  }
  if (pageName === 'debt-types') {
    if (!entersFollowOn(session)) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances-assessment')
      return
    }
    if (!selectedDebtOwners(session).length) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances-further')
      return
    }
    restoreDebtTypes(session)
  }
  if (pageName === 'changes') {
    if (!entersFollowOn(session)) {
      window.location.assign(fromSummary() ? 'finances-summary.html' : 'finances-assessment')
      return
    }
    if (!fromSummary() && !debtAnswered(session)) {
      window.location.assign('finances-further')
      return
    }
    if (!fromSummary() && missingDebtTypes(session).length) {
      window.location.assign('finances-debt-types')
      return
    }
    if (!fromSummary()) {
      ensureBackLink(selectedDebtOwners(session).length ? 'finances-debt-types.html' : 'finances-further.html')
    }
    restoreChanges(session)
  }
  if (pageName === 'summary') {
    restoreAnalysis(session)
    renderSectionSummary(session)
    document.querySelector('[data-fi-go-analysis]')?.addEventListener('click', () => {
      openAnalysisTab()
    })
    document.querySelector('[data-fi-analysis-summary]')?.addEventListener('click', (event) => {
      const link = event.target.closest('[data-fi-edit-analysis]')
      if (!link) return
      event.preventDefault()
      showAnalysisForm(link.getAttribute('data-fi-edit-analysis'))
    })
    if (window.location.hash === '#practitioner-analysis') openAnalysisTab()
  }

  revealSoon()
  updateAllCharacterCounts()
  window.setTimeout(scrollToHash, 50)

  document.addEventListener('input', (event) => {
    if (event.target instanceof HTMLTextAreaElement) updateCharacterCount(event.target)
  })

  const questionsForm = document.getElementById('san-finances-form')
  questionsForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const answers = readQuestionAnswers()
    const errors = validateQuestions(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    const previous = getSanSession()
    const nextAnswers = keepOverreliantAnswers(answers, previous)
    setSanSession({ ...nextAnswers, financeComplete: false })
    const next = { ...previous, ...nextAnswers }
    if (needsOverreliant(next) && (!fromSummary() || overreliantTriggerChanged(next, previous) || !next.financeOverreliant)) {
      window.location.assign(fromSummary() ? 'finances-overreliant?from=summary' : 'finances-overreliant')
      return
    }
    if (!fromSummary() || !(Array.isArray(next.financeCustodyIncome) && next.financeCustodyIncome.length)) {
      window.location.assign(fromSummary() ? 'finances-custody-income?from=summary' : 'finances-custody-income')
      return
    }
    if (!fromSummary() || !next.financeFurtherAssessment) {
      window.location.assign(fromSummary() ? 'finances-assessment?from=summary' : 'finances-assessment')
      return
    }
    window.location.assign('finances-summary.html')
  })

  const assessmentForm = document.getElementById('san-finances-assessment-form')
  assessmentForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const answers = readAssessmentAnswers()
    const errors = validateAssessment(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    const previous = getSanSession()
    setSanSession({ ...answers, financeComplete: false })
    const next = { ...previous, ...answers }
    if (next.financeFurtherAssessment === 'yes' && (!fromSummary() || !followOnAnswered(next))) {
      window.location.assign(fromSummary() ? nextFollowOnPage(next, true) : 'finances-further')
      return
    }
    window.location.assign('finances-summary.html')
  })

  const furtherForm = document.getElementById('san-finances-further-form')
  furtherForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const previous = getSanSession()
    const answers = { ...readMoneyAnswers(), ...readDebtAnswers(previous) }
    const errors = [...validateMoney(answers), ...validateDebt(answers)]
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    setSanSession({ ...answers, financeComplete: false })
    const next = getSanSession()
    if (fromSummary() && followOnAnswered(next)) {
      window.location.assign('finances-summary.html')
      return
    }
    if (fromSummary()) {
      window.location.assign(nextFollowOnPage(next, true))
      return
    }
    window.location.assign(selectedDebtOwners(next).length ? 'finances-debt-types' : 'finances-changes')
  })

  const debtForm = document.getElementById('san-finances-debt-form')
  debtForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const previous = getSanSession()
    const answers = readDebtAnswers(previous)
    const errors = validateDebt(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    setSanSession({ ...answers, financeComplete: false })
    const next = getSanSession()
    if (fromSummary() && followOnAnswered(next)) {
      window.location.assign('finances-summary.html')
      return
    }
    if (fromSummary()) {
      window.location.assign(nextFollowOnPage(next, true))
      return
    }
    window.location.assign(selectedDebtOwners(next).length ? 'finances-debt-types' : 'finances-changes')
  })

  const debtTypesForm = document.getElementById('san-finances-debt-types-form')
  debtTypesForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const previous = getSanSession()
    const answers = readDebtTypesAnswers(previous)
    const errors = validateDebtTypes({ ...previous, ...answers })
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    setSanSession({ ...answers, financeComplete: false })
    const next = getSanSession()
    if (fromSummary() && followOnAnswered(next)) {
      window.location.assign('finances-summary.html')
      return
    }
    window.location.assign(fromSummary() ? nextFollowOnPage(next, true) : 'finances-changes')
  })

  const changesForm = document.getElementById('san-finances-changes-form')
  changesForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const answers = readChangesAnswers()
    const errors = validateChanges(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    setSanSession({ ...answers, financeComplete: false })
    window.location.assign('finances-summary.html')
  })

  const overreliantForm = document.getElementById('san-finances-overreliant-form')
  overreliantForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const answers = readOverreliantAnswers()
    const errors = validateOverreliant(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    const previous = getSanSession()
    setSanSession({ ...answers, financeComplete: false })
    if (!fromSummary() || !(Array.isArray(previous.financeCustodyIncome) && previous.financeCustodyIncome.length)) {
      window.location.assign(fromSummary() ? 'finances-custody-income?from=summary' : 'finances-custody-income')
      return
    }
    window.location.assign('finances-summary.html')
  })

  const custodyIncomeForm = document.getElementById('san-finances-custody-income-form')
  custodyIncomeForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    revealCheckedConditionals()
    const answers = readCustodyIncomeAnswers()
    const errors = validateCustodyIncome(answers)
    if (errors.length) {
      showErrors(errors)
      return
    }
    clearErrors()
    const previous = getSanSession()
    setSanSession({ ...answers, financeComplete: false })
    if (!fromSummary() || !previous.financeFurtherAssessment) {
      window.location.assign(fromSummary() ? 'finances-assessment?from=summary' : 'finances-assessment')
      return
    }
    window.location.assign('finances-summary.html')
  })

  const analysisForm = document.getElementById('san-finances-analysis-form')
  analysisForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    if (analysisNotRequired(getSanSession())) {
      clearErrors()
      setSanSession({ financeComplete: true })
      showCompletedAnalysis()
      return
    }
    revealCheckedConditionals()
    const answers = readAnalysisAnswers()
    const errors = validateAnalysis(answers)
    if (errors.length) {
      showErrors(errors)
      openAnalysisTab()
      return
    }
    clearErrors()
    setSanSession({ ...answers, financeComplete: true })
    showCompletedAnalysis()
  })
}

window.GOVUKPrototypeKit.documentReady(() => {
  if (!isSanPrisonJourney()) return
  initFinances()
})
