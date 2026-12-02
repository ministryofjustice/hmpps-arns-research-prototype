import { getSanSession, setSanSession } from './session.js'

window.GOVUKPrototypeKit.documentReady(() => {
  const form = document.querySelector('form[data-hw-page]:not([data-hw-page="summary"]), form[data-pc-page]:not([data-pc-page="summary"])')
  if (!form) return

  const draftKey = form.id
  const fields = [...form.querySelectorAll('input[name], textarea[name], select[name]')]
    .filter(field => field.id && !['hidden', 'submit', 'button', 'reset'].includes(field.type))
  const draft = getSanSession().assessmentQuestionDrafts?.[draftKey]

  if (draft) {
    const choices = fields.filter(field => ['radio', 'checkbox'].includes(field.type))
    choices.forEach(field => {
      if (draft[field.id]) field.checked = false
    })
    choices.forEach(field => {
      if (draft[field.id]?.checked) field.click()
    })
    fields.forEach(field => {
      const saved = draft[field.id]
      if (saved && !['radio', 'checkbox'].includes(field.type)) {
        field.value = saved.value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }

  const saveDraft = () => {
    const answers = Object.fromEntries(fields.map(field => [
      field.id,
      ['radio', 'checkbox'].includes(field.type)
        ? { checked: field.checked }
        : { value: field.value }
    ]))
    setSanSession({
      assessmentQuestionDrafts: {
        ...getSanSession().assessmentQuestionDrafts,
        [draftKey]: answers
      }
    })
  }

  form.addEventListener('input', saveDraft)
  form.addEventListener('change', saveDraft)
  form.addEventListener('submit', () => {
    if (document.querySelector('[data-san-error-summary] .govuk-error-summary')) return
    const drafts = { ...getSanSession().assessmentQuestionDrafts }
    delete drafts[draftKey]
    setSanSession({ assessmentQuestionDrafts: drafts })
  })
})
