import { assessmentQuestionScreenHref, rememberAssessmentQuestionScreen } from './session.js'

const ANALYSIS_PAGES = {
  health: 'health-summary.html',
  relationships: 'personal-relationships-summary.html'
}

const currentScreen = () => {
  const { pathname, search, hash } = window.location
  return `${pathname}${search}${hash}`
}

const updateQuestionLink = () => {
  const navigation = document.querySelector('[data-san-section-sub-navigation]')
  if (!navigation) return

  const section = navigation.getAttribute('data-san-section-sub-navigation')
  const questionLink = navigation.querySelector('[data-san-section-questions]')
  if (!section || !questionLink) return

  const analysisPage = ANALYSIS_PAGES[section]
  const currentPage = window.location.pathname.split('/').pop()
  if (analysisPage && currentPage !== analysisPage) {
    rememberAssessmentQuestionScreen(section, currentScreen())
  }

  const fallback = questionLink.getAttribute('href')
  const href = assessmentQuestionScreenHref(section, fallback)
  if (href) questionLink.setAttribute('href', href)
}

window.GOVUKPrototypeKit.documentReady(() => {
  updateQuestionLink()
  window.addEventListener('hashchange', updateQuestionLink)
  window.addEventListener('popstate', updateQuestionLink)
})
