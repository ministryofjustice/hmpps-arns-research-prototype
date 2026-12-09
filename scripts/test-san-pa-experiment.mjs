import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, readdir } from 'node:fs/promises'

const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')

const completeQuestionAnswers = {
  health: {
    healthPhysical: 'no', healthMental: 'no', healthLearning: 'no',
    healthCope: 'well', healthAttitude: 'positive', healthGambling: ['no'],
    healthSelfHarm: 'no', healthSuicide: 'no', healthChanges: 'no-answer'
  },
  relationships: {
    relationshipsChildren: ['no'], relationshipsFamily: 'stable',
    relationshipsChildhood: 'stable', relationshipsChildhoodBehaviour: 'no',
    relationshipsBelonging: 'no', relationshipsPartner: 'none',
    relationshipsStatus: 'happy', relationshipsHistory: 'stable',
    relationshipsBehaviour: 'no', relationshipsVictim: 'no',
    relationshipsChanges: 'no-answer'
  }
}

test('Community Research hides Prototype 2 while retaining its panel for later', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)

  try {
    await page.goto(`${baseUrl}/san#community-research`)
    await page.waitForLoadState('networkidle')
    const research = page.locator('#community-research')
    assert.equal(await research.isVisible(), true)
    assert.equal(await research.getByText('Prototype 1', { exact: true }).count(), 1)
    assert.deepEqual(await research.locator('.assessment-research-prototypes__title-tag--prototype').allTextContents(), ['Prototype 1'])
    assert.equal(await research.getByText('Start SAN Practitioner Analysis Prototype', { exact: true }).count(), 0)

    const panel = await readFile(new URL('../app/views/includes/san-pa-experiment-community-prototype-2.html', import.meta.url), 'utf8')
    assert.match(panel, /Prototype 2/)
    assert.match(panel, /Dec 2026/)
    assert.match(panel, /Start SAN Practitioner Analysis Prototype/)
    assert.match(panel, /Addition of tabs to navigate between ‘Assessment questions’ and ‘Practitioner analysis’/)
  } finally {
    await context.close()
    await browser.close()
  }
})

test('community and prison routes render independently', async () => {
  for (const variant of ['community', 'prison']) {
    const response = await fetch(`${baseUrl}/san-pa-experiment/${variant}/accommodation`)
    assert.equal(response.status, 200)

    const html = await response.text()
    const heading = variant === 'community'
      ? /Does Alex currently have somewhere to live\?/
      : /Did Alex have somewhere to live before custody\?/
    assert.match(html, heading)
    assert.ok(html.includes(`/san-pa-experiment/${variant}/accessibility.html`))
    assert.ok(html.includes(`/san#${variant}-experiments`))
  }
})

test('all copied journey pages have working routes', async () => {
  for (const variant of ['community', 'prison']) {
    const directory = new URL(`../app/views/san-pa-experiment/${variant}/`, import.meta.url)
    const pages = (await readdir(directory)).filter(file => file.endsWith('.html') && file !== 'layout.html')

    for (const page of pages) {
      let response
      try {
        response = await fetch(`${baseUrl}/san-pa-experiment/${variant}/${page}`)
      } catch (error) {
        assert.fail(`${variant}/${page}: ${error.message}`)
      }
      assert.equal(response.status, 200, `${variant}/${page}`)
    }
  }
})

test('selected side-navigation links stay visible, disabled and targeted correctly', async () => {
  const inactiveSections = {
    accommodation: 'accommodation.html',
    employment: 'employment.html',
    finances: 'finances.html',
    drugs: 'drugs.html',
    alcohol: 'alcohol.html',
    thinking: 'thinking-behaviours.html',
    offence: 'offence-analysis.html'
  }

  for (const variant of ['community', 'prison']) {
    const response = await fetch(`${baseUrl}/san-pa-experiment/${variant}/accommodation`)
    const html = await response.text()

    for (const [section, target] of Object.entries(inactiveSections)) {
      const link = html.match(new RegExp(`<a\\b[^>]*data-san-section-link="${section}"[^>]*>`))?.[0]
      assert.ok(link, `${variant}/${section} link remains in the menu`)
      assert.ok(link.includes(`href="${target}"`), `${variant}/${section} keeps its page target`)
      assert.ok(link.includes('san-side-navigation__link--disabled'), `${variant}/${section} is visibly disabled`)
      assert.ok(link.includes('data-san-nav-disabled'))
      assert.ok(link.includes('aria-disabled="true"'))
      assert.ok(link.includes('tabindex="-1"'))
    }

    for (const section of ['health', 'relationships']) {
      const link = html.match(new RegExp(`<a\\b[^>]*data-san-section-link="${section}"[^>]*>`))?.[0]
      assert.ok(link, `${variant}/${section} link remains in the menu`)
      assert.ok(!link.includes('aria-disabled="true"'), `${variant}/${section} remains active`)
    }
  }
})

test('health and relationship pages have question and analysis sub-navigation', async () => {
  const sections = [
    {
      name: 'health',
      questionPage: 'health-questions.html',
      questionHref: 'health.html',
      summaryPage: 'health-summary.html',
      backLink: true
    },
    {
      name: 'relationships',
      questionPage: 'personal-relationships-questions.html',
      questionHref: 'personal-relationships-children.html',
      summaryPage: 'personal-relationships-summary.html',
      backLink: true
    }
  ]

  for (const variant of ['community', 'prison']) {
    const basePath = `/san-pa-experiment/${variant}`

    for (const section of sections) {
      const questionResponse = await fetch(`${baseUrl}${basePath}/${section.questionPage}`)
      assert.equal(questionResponse.status, 200)
      const questionHtml = await questionResponse.text()
      const questionNav = questionHtml.match(/<nav class="moj-sub-navigation[^"]*"[\s\S]*?<\/nav>/)?.[0]
      assert.ok(questionNav, `${variant}/${section.name} has sub-navigation`)
      const questionLink = questionNav.match(/<a\b[^>]*>Assessment questions<\/a>/)?.[0]
      const analysisLink = questionNav.match(/<a\b[^>]*>Practitioner analysis<\/a>/)?.[0]
      assert.ok(questionLink?.includes(`href="${basePath}/${section.questionHref}"`))
      assert.ok(questionLink?.includes('data-san-section-questions="true"'))
      assert.ok(analysisLink?.includes(`href="${basePath}/${section.summaryPage}"`))
      assert.ok(questionLink.includes('aria-current="page"'))
      assert.ok(!analysisLink.includes('aria-current="page"'))

      if (section.backLink) {
        const backLinkIndex = questionHtml.indexOf('class="govuk-back-link assessment-layout__back-link assessment-layout__back-link--in-content"')
        const navigationIndex = questionHtml.search(/<nav class="moj-sub-navigation[^"]*"/)
        const headingIndex = questionHtml.indexOf('<h1', navigationIndex)
        assert.ok(backLinkIndex >= 0 && backLinkIndex < navigationIndex, `${variant}/${section.name} Back link appears above sub-navigation`)
        assert.ok(navigationIndex < headingIndex, `${variant}/${section.name} sub-navigation appears above the H1`)
      }

      const summaryResponse = await fetch(`${baseUrl}${basePath}/${section.summaryPage}`)
      assert.equal(summaryResponse.status, 200)
      const summaryHtml = await summaryResponse.text()
      const summaryNav = summaryHtml.match(/<nav class="moj-sub-navigation[^"]*"[\s\S]*?<\/nav>/)?.[0]
      assert.ok(summaryNav, `${variant}/${section.name} summary has sub-navigation`)
      const summaryAnalysisLink = summaryNav.match(/<a\b[^>]*>Practitioner analysis<\/a>/)?.[0]
      assert.ok(summaryAnalysisLink?.includes('aria-current="page"'))
      assert.doesNotMatch(summaryHtml, /class="govuk-tabs(?:\s|")/, `${variant}/${section.name} has no old tabs`)
      assert.match(summaryHtml, /<div id="practitioner-analysis">/, `${variant}/${section.name} shows practitioner analysis`)
      assert.doesNotMatch(summaryHtml, /View assessment answers|id="summary"/, `${variant}/${section.name} has no assessment answers reveal`)
    }
  }
})

test('practitioner analysis tab opens at the top of the page', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)

  try {
    for (const variant of ['community', 'prison']) {
      for (const { questionPage, summaryPage } of [
        { questionPage: 'health-questions.html', summaryPage: 'health-summary.html' },
        { questionPage: 'personal-relationships-questions.html', summaryPage: 'personal-relationships-summary.html' }
      ]) {
        await page.goto(`${baseUrl}/san-pa-experiment/${variant}/${questionPage}`)
        await page.waitForLoadState('networkidle')
        await page.locator('[data-san-section-sub-navigation]').evaluate((navigation) => navigation.scrollIntoView())
        await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
        await page.waitForURL(`${baseUrl}/san-pa-experiment/${variant}/${summaryPage}`)
        await page.waitForLoadState('networkidle')
        assert.equal(await page.evaluate(() => window.location.hash), '')
        assert.equal(await page.evaluate(() => window.scrollY), 0)
      }
    }
  } finally {
    await context.close()
    await browser.close()
  }
})

test('section status tags sit at the end of the question and analysis tab row', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)

  try {
    for (const variant of ['community', 'prison']) {
      for (const section of ['health', 'relationships']) {
        const prefix = section === 'health' ? 'health' : 'personal-relationships'
        const questionPage = section === 'health' ? 'health.html' : 'personal-relationships-children.html'
        await page.goto(`${baseUrl}/san-pa-experiment/${variant}/${questionPage}`)
        await page.waitForLoadState('networkidle')

        for (const complete of [false, true]) {
          await page.evaluate(({ variant, section, complete, answers }) => {
            sessionStorage.setItem(`sanPaExperiment${variant === 'community' ? 'Community' : 'Prison'}Assessment`,
              JSON.stringify({ ...answers, [`${section}Complete`]: complete }))
          }, { variant, section, complete, answers: completeQuestionAnswers[section] })

          for (const route of [questionPage, `${prefix}-check-answers.html`, `${prefix}-summary.html`]) {
            await page.goto(`${baseUrl}/san-pa-experiment/${variant}/${route}`)
            await page.waitForLoadState('networkidle')
            const row = page.locator('.san-pa-experiment-section-sub-navigation-row')
            const tag = row.locator('[data-san-status]')
            assert.equal(await tag.innerText(), complete ? 'Complete' : 'Incomplete')
            assert.equal(await page.locator('[data-san-status]').count(), 1)
            assert.equal(await page.locator('.san-content-header [data-san-status]').count(), 0)

            for (const width of [1280, 375]) {
              await page.setViewportSize({ width, height: 900 })
              const navigationBounds = await row.locator('nav').boundingBox()
              const tagBounds = await tag.boundingBox()
              const rowBounds = await row.boundingBox()
              assert.ok(tagBounds.x >= navigationBounds.x + navigationBounds.width, `${variant}/${route}: tag follows tabs at ${width}px`)
              assert.ok(Math.abs((tagBounds.y + tagBounds.height / 2) - (navigationBounds.y + navigationBounds.height / 2)) < 1)
              assert.ok(rowBounds.x + rowBounds.width <= width, `${variant}/${route}: row fits viewport`)
            }
          }
        }
      }
    }
  } finally {
    await context.close()
    await browser.close()
  }
})

test('children question guidance and details fields work in both experiment variants', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)

  try {
    for (const variant of ['community', 'prison']) {
      await page.goto(`${baseUrl}/san-pa-experiment/${variant}/personal-relationships-children.html`)
      await page.waitForLoadState('networkidle')

      assert.equal(await page.getByText('This refers to any children (under 18 years) Alex has regular contact with, even if they do not have parental responsibility.', { exact: true }).count(), 1)
      assert.equal(await page.getByText('Contact can be in person, by phone or by video call.', { exact: true }).count(), 1)

      const detailsHint = 'Include the name, age and sex of any children, their relationship to Alex and details of any current contact.'
      const livedWith = page.locator('#children-lived-with')
      await livedWith.check()
      assert.match(await page.locator('label[for="relationships-children-details"]').getAttribute('class'), /govuk-visually-hidden/)
      assert.equal(await page.locator('#conditional-children-lived-with').getByText(detailsHint, { exact: true }).isVisible(), true)
      await page.locator('#relationships-children-details').fill('Sam, 10, female, Alex’s child; weekly visits')

      const notLivedWith = page.locator('#children-not-lived-with')
      await notLivedWith.check()
      assert.match(await page.locator('label[for="relationships-children-not-lived-with-details"]').getAttribute('class'), /govuk-visually-hidden/)
      assert.equal(await page.locator('#conditional-children-not-lived-with').getByText(detailsHint, { exact: true }).isVisible(), true)
      await page.locator('#relationships-children-not-lived-with-details').fill('Jamie, 12, male, Alex’s child; video calls')
      await page.getByRole('button', { name: 'Save and continue' }).click()
      await page.waitForURL(/personal-relationships-child-details\.html$/)

      const storageKey = `sanPaExperiment${variant === 'community' ? 'Community' : 'Prison'}Assessment`
      assert.equal(await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).relationshipsChildrenNotLivedWithDetails, storageKey), 'Jamie, 12, male, Alex’s child; video calls')

      await page.goBack()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator('#relationships-children-details').inputValue(), 'Sam, 10, female, Alex’s child; weekly visits')
      assert.equal(await page.locator('#relationships-children-not-lived-with-details').inputValue(), 'Jamie, 12, male, Alex’s child; video calls')

      await page.goto(`${baseUrl}/san-pa-experiment/${variant}/personal-relationships-check-answers.html`)
      await page.waitForLoadState('networkidle')
      assert.equal(await page.getByText('Sam, 10, female, Alex’s child; weekly visits', { exact: true }).count(), 1)
      assert.equal(await page.getByText('Jamie, 12, male, Alex’s child; video calls', { exact: true }).count(), 1)
    }
  } finally {
    await context.close()
    await browser.close()
  }
})

test('analysis drafts survive navigation and reload without completing the section', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.setDefaultTimeout(10000)

  try {
    for (const variant of ['community', 'prison']) {
      for (const section of ['health', 'relationships']) {
        const basePath = `/san-pa-experiment/${variant}`
        const file = section === 'health' ? 'health' : 'personal-relationships'
        const start = section === 'health' ? 'health.html' : 'personal-relationships-children.html'
        const form = page.locator(`#san-${section}-analysis-form`)
        const key = variant === 'community' ? 'sanPaExperimentCommunityAssessment' : 'sanPaExperimentPrisonAssessment'
        await page.goto(`${baseUrl}${basePath}/${start}`)
        await page.waitForLoadState('networkidle')
        await page.locator('[data-san-section-sub-navigation]').waitFor()
        await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
        await page.waitForLoadState('networkidle')
        await form.waitFor()

        assert.equal(await form.locator('textarea[maxlength]').count(), 0)
        assert.equal(await form.locator('[data-san-character-count]').count(), 0)
        await form.locator('#analysis-strengths-yes').check()
        const details = `${variant} ${section} draft ${'x'.repeat(2100)}`
        await form.locator('#analysis-strengths-yes-details').fill(details)
        await form.locator('#analysis-harm-no').check()
        await form.locator('#analysis-harm-no-details').fill('Optional harm details')
        const continueButton = form.getByRole('button', { name: 'Continue with assessment questions', exact: true })
        assert.ok((await continueButton.getAttribute('class')).includes('govuk-button--secondary'))
        await continueButton.click()
        await page.waitForURL(`${baseUrl}${basePath}/${start}`)
        await page.waitForLoadState('networkidle')
        await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
        await page.waitForLoadState('networkidle')
        await form.waitFor()
        assert.equal(await form.locator('#analysis-strengths-yes').isChecked(), true)
        assert.equal(await form.locator('#analysis-strengths-yes-details').inputValue(), details)
        assert.equal(await form.locator('#analysis-harm-no').isChecked(), true)
        assert.equal(await form.locator('#analysis-harm-no-details').inputValue(), 'Optional harm details')
        assert.equal(await form.locator('[name="analysis_reoffending"]:checked').count(), 0)
        assert.equal(await page.evaluate(({ key, section }) => JSON.parse(sessionStorage.getItem(key))[`${section}Complete`], { key, section }), false)

        await page.evaluate(({ key, answers }) => {
          sessionStorage.setItem(key, JSON.stringify({
            ...JSON.parse(sessionStorage.getItem(key)), ...answers
          }))
        }, { key, answers: completeQuestionAnswers[section] })
        await page.reload()
        await page.waitForLoadState('networkidle')
        await form.locator('#analysis-reoffending-no').check()
        assert.ok(!(await form.getByRole('button', { name: 'Mark as complete' }).getAttribute('class')).includes('govuk-button--secondary'))
        await form.getByRole('button', { name: 'Mark as complete' }).click()
        await form.waitFor({ state: 'hidden' })
        const summary = page.locator(section === 'health' ? '[data-hw-analysis-summary]' : '[data-san-analysis-summary]')
        await summary.locator('a').first().click()
        await form.locator('#analysis-strengths-yes-details').fill(`${details} edited`)
        await page.reload()
        await page.waitForLoadState('networkidle')
        await form.waitFor()
        assert.equal(await form.locator('#analysis-strengths-yes-details').inputValue(), `${details} edited`)
        await form.locator('#analysis-strengths-yes-details').fill('')
        await page.reload()
        await page.waitForLoadState('networkidle')
        await form.waitFor()
        assert.equal(await form.locator('#analysis-strengths-yes-details').inputValue(), '')
        assert.ok(page.url().includes(`${file}-summary.html`))
      }
    }
    assert.deepEqual(pageErrors, [])
  } finally {
    await context.close()
    await browser.close()
  }
})

test('analysis action requires complete saved questions and resumes the remembered screen', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)

  try {
    await page.goto(`${baseUrl}/san`)
    for (const variant of ['community', 'prison']) {
      const key = variant === 'community' ? 'sanPaExperimentCommunityAssessment' : 'sanPaExperimentPrisonAssessment'
      for (const section of ['health', 'relationships']) {
        const prefix = `${baseUrl}/san-pa-experiment/${variant}`
        const file = section === 'health' ? 'health' : 'personal-relationships'
        const changesKey = `${section}Changes`
        const answers = completeQuestionAnswers[section]
        await page.evaluate(({ key, answers, changesKey }) => {
          sessionStorage.setItem(key, JSON.stringify({ ...answers, [changesKey]: '' }))
        }, { key, answers, changesKey })
        await page.goto(`${prefix}/${file}-questions.html`)
        await page.waitForLoadState('networkidle')
        const questionUrl = page.url()
        await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
        await page.waitForLoadState('networkidle')
        const button = page.getByRole('button', { name: 'Continue with assessment questions', exact: true })
        const banner = page.locator('[data-san-assessment-questions-notification]')
        assert.equal(await banner.isVisible(), true)
        assert.equal(await banner.getByRole('heading', { name: 'Important', exact: true }).count(), 1)
        const sectionName = section === 'relationships' ? 'personal relationships and community' : 'health and wellbeing'
        assert.equal(await banner.locator('.govuk-notification-banner__heading').innerText(), `You’ll need to complete the assessment questions to mark the ${sectionName} section as complete.`)
        assert.ok((await button.getAttribute('class')).includes('govuk-button--secondary'))
        assert.equal(await page.getByRole('link', { name: 'Assessment questions', exact: true }).getAttribute('href'), new URL(questionUrl).pathname)
        assert.equal(await page.getByRole('button', { name: 'Mark as complete' }).count(), 0)
        await button.click()
        await page.waitForLoadState('networkidle')
        assert.equal(page.url(), questionUrl)

        await page.evaluate(({ key, answers }) => {
          sessionStorage.setItem(key, JSON.stringify({
            ...JSON.parse(sessionStorage.getItem(key)), ...answers
          }))
        }, { key, answers })
        await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
        await page.waitForLoadState('networkidle')
        assert.equal(await page.getByRole('button', { name: 'Mark as complete', exact: true }).isVisible(), true)
        assert.equal(await banner.isVisible(), false)

        const missingKey = section === 'health' ? 'healthLearning' : 'relationshipsBehaviour'
        await page.evaluate(({ key, missingKey }) => {
          sessionStorage.setItem(key, JSON.stringify({
            ...JSON.parse(sessionStorage.getItem(key)), [missingKey]: ''
          }))
        }, { key, missingKey })
        await page.reload()
        await page.waitForLoadState('networkidle')
        assert.equal(await button.isVisible(), true)
        assert.equal(await banner.isVisible(), true)

        await page.evaluate(({ key, answers, section }) => {
          sessionStorage.setItem(key, JSON.stringify({
            ...JSON.parse(sessionStorage.getItem(key)), ...answers,
            assessmentQuestionDrafts: { [`san-${section}-questions-form`]: {} }
          }))
        }, { key, answers, section })
        await page.reload()
        await page.waitForLoadState('networkidle')
        assert.equal(await button.isVisible(), true)
        assert.equal(await banner.isVisible(), true)
      }
    }
  } finally {
    await context.close()
    await browser.close()
  }
})

test('assessment question drafts survive switching views and clear after saving', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(10000)
  const toggleAnalysis = async () => {
    const questionsUrl = page.url()
    await page.getByRole('link', { name: 'Practitioner analysis', exact: true }).click()
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Assessment questions', exact: true }).click()
    await page.waitForLoadState('networkidle')
    assert.equal(page.url(), questionsUrl)
  }

  try {
    for (const variant of ['community', 'prison']) {
      const basePath = `/san-pa-experiment/${variant}`
      const key = variant === 'community' ? 'sanPaExperimentCommunityAssessment' : 'sanPaExperimentPrisonAssessment'
      await page.goto(`${baseUrl}${basePath}/health.html`)
      await page.waitForLoadState('networkidle')
      await page.locator('#physical-yes').check()
      await page.locator('#physical-yes-details').fill(`${variant} physical health draft`)
      await toggleAnalysis()
      assert.equal(await page.locator('#physical-yes').isChecked(), true)
      assert.equal(await page.locator('#physical-yes-details').inputValue(), `${variant} physical health draft`)
      assert.equal(await page.locator('[name="health_mental"]:checked').count(), 0)
      await page.locator('#physical-yes-details').fill('')
      await page.reload()
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator('#physical-yes-details').inputValue(), '')
      await page.locator('#mental-no').check()
      await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
      await page.waitForURL(/\/health-questions(?:\.html)?$/)
      await page.waitForLoadState('networkidle')
      assert.equal(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)).assessmentQuestionDrafts['san-health-start-form'], key), undefined)
      await page.locator('#learning-no').check()
      await toggleAnalysis()
      assert.equal(await page.locator('#learning-no').isChecked(), true)

      await page.goto(`${baseUrl}${basePath}/personal-relationships-children.html`)
      await page.waitForLoadState('networkidle')
      await page.locator('#children-lived-with').check()
      await page.locator('#relationships-children-details').fill(`${variant} children draft`)
      await toggleAnalysis()
      assert.equal(await page.locator('#children-lived-with').isChecked(), true)
      assert.equal(await page.locator('#relationships-children-details').inputValue(), `${variant} children draft`)
      await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
      await page.waitForURL(/personal-relationships-child-details\.html$/)
      await page.waitForLoadState('networkidle')
      const parentingChoice = variant === 'community' ? 'yes' : 'no'
      await page.locator(`#parenting-${parentingChoice}`).check()
      await page.locator(`#parenting-${parentingChoice}-details`).fill(`${variant} parenting draft`)
      await toggleAnalysis()
      assert.equal(await page.locator(`#parenting-${parentingChoice}`).isChecked(), true)
      assert.equal(await page.locator(`#parenting-${parentingChoice}-details`).inputValue(), `${variant} parenting draft`)
    }
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await browser.close()
  }
})

test('final assessment question opens check your answers before practitioner analysis', async () => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL })
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(10000)

  try {
    await page.goto(`${baseUrl}/san`)
    for (const variant of ['community', 'prison']) {
      const key = variant === 'community' ? 'sanPaExperimentCommunityAssessment' : 'sanPaExperimentPrisonAssessment'
      for (const section of ['health', 'relationships']) {
        const prefix = `${baseUrl}/san-pa-experiment/${variant}`
        const file = section === 'health' ? 'health' : 'personal-relationships'
        await page.evaluate(({ key, answers, section }) => {
          sessionStorage.setItem(key, JSON.stringify({ ...answers, [`${section}Changes`]: '' }))
        }, { key, answers: completeQuestionAnswers[section], section })
        await page.goto(`${prefix}/${file}-changes.html`)
        await page.waitForLoadState('networkidle')
        await page.locator('#changes-no-answer').check()
        await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
        await page.waitForURL(`${prefix}/${file}-check-answers.html`)
        await page.waitForLoadState('networkidle')
        const sectionHeading = section === 'health' ? 'Health and wellbeing' : 'Personal relationships and community'
        assert.equal(await page.getByRole('heading', { level: 1, name: new RegExp(`^${sectionHeading}`) }).count(), 1)
        assert.equal(await page.locator('.moj-sub-navigation__link[aria-current="page"]').innerText(), 'Assessment questions')
        const changesRow = page.locator('.govuk-summary-list__row').filter({ hasText: 'Does Alex want to make changes' })
        assert.equal(await changesRow.count(), 1)
        assert.match(await changesRow.innerText(), /I do not want to answer/)
        assert.ok(await page.locator('.govuk-summary-list__row').count() > 3)

        await changesRow.getByRole('link', { name: /^Change/ }).click()
        await page.waitForLoadState('networkidle')
        assert.equal(await page.locator('#changes-no-answer').isChecked(), true)
        await page.locator('#changes-not-applicable').check()
        await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
        await page.waitForURL(`${prefix}/${file}-check-answers.html`)
        await page.waitForLoadState('networkidle')
        assert.match(await changesRow.innerText(), /Not applicable/)
        await page.getByRole('button', { name: 'Go to practitioner analysis', exact: true }).click()
        await page.waitForURL(`${prefix}/${file}-summary.html#practitioner-analysis`)
        await page.waitForLoadState('networkidle')
        assert.equal(await page.getByRole('button', { name: 'Mark as complete', exact: true }).isVisible(), true)
        await page.getByRole('link', { name: 'Assessment questions', exact: true }).click()
        await page.waitForURL(`${prefix}/${file}-check-answers.html`)
        await page.waitForLoadState('networkidle')
        assert.match(await changesRow.innerText(), /Not applicable/)
      }
    }
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await browser.close()
  }
})

test('experiment session data is separate from training and by variant', async () => {
  const values = new Map()
  globalThis.window = { location: { pathname: '' } }
  globalThis.sessionStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    get length() { return values.size },
    key: index => [...values.keys()][index] ?? null
  }

  const experiment = await import('../app/assets/javascripts/san-pa-experiment/session.js')
  const training = await import('../app/assets/javascripts/san-training/session.js')
  const {
    assessmentQuestionScreenHref,
    rememberAssessmentQuestionScreen
  } = experiment

  window.location.pathname = '/san-pa-experiment/community/accommodation'
  experiment.setSanSession({ marker: 'experiment' })
  window.location.pathname = '/san-pa-experiment/prison/accommodation'
  experiment.setSanSession({ marker: 'prison' })
  window.location.pathname = '/san-training/community/accommodation'
  training.setSanSession({ marker: 'training' })

  await experiment.resetSanSessionForFreshStart('community')

  window.location.pathname = '/san-pa-experiment/community/accommodation'
  assert.deepEqual(experiment.getSanSession(), {})
  assert.equal(assessmentQuestionScreenHref('health', '/san-pa-experiment/community/health.html'), '/san-pa-experiment/community/health.html')
  rememberAssessmentQuestionScreen('health', '/san-pa-experiment/community/health-questions.html')
  assert.equal(assessmentQuestionScreenHref('health', '/san-pa-experiment/community/health.html'), '/san-pa-experiment/community/health-questions.html')
  rememberAssessmentQuestionScreen('relationships', '/san-pa-experiment/community/personal-relationships-people.html')
  assert.equal(assessmentQuestionScreenHref('relationships', '/san-pa-experiment/community/personal-relationships-children.html'), '/san-pa-experiment/community/personal-relationships-people.html')
  window.location.pathname = '/san-pa-experiment/prison/accommodation'
  assert.equal(assessmentQuestionScreenHref('health', '/san-pa-experiment/prison/health.html'), '/san-pa-experiment/prison/health.html')
  assert.equal(experiment.getSanSession().marker, 'prison')
  window.location.pathname = '/san-training/community/accommodation'
  assert.equal(training.getSanSession().marker, 'training')
})
