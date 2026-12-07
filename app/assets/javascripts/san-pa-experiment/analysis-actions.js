import { getSanSession } from './session.js'

export const initAnalysisAction = (form, section, questionsComplete) => {
  const hasQuestionDrafts = Object.keys(getSanSession().assessmentQuestionDrafts || {})
    .some(key => key.startsWith(`san-${section}-`))
  const canComplete = questionsComplete && !hasQuestionDrafts
  document.querySelector('[data-san-assessment-questions-notification]').hidden = canComplete
  const button = form.querySelector('button[type="submit"]')
  button.textContent = canComplete ? 'Mark as complete' : 'Continue with assessment questions'
  button.classList.toggle('govuk-button--secondary', !canComplete)

  if (!canComplete) {
    form.addEventListener('submit', event => {
      event.preventDefault()
      event.stopImmediatePropagation()
      window.location.assign(document.querySelector('[data-san-section-questions]').href)
    }, { capture: true })
  }
}
