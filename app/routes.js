//
// For guidance on how to create routes see:
// https://prototype-kit.service.gov.uk/docs/create-routes
//

const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

const offencesDataPath = path.join(__dirname, 'data', 'offences.json')
const offenceBrowseCategoriesPath = path.join(__dirname, 'data', 'offence-browse-categories.json')
const offenceBrowseCategories = JSON.parse(
  fs.readFileSync(offenceBrowseCategoriesPath, 'utf8')
)

const formatLongUkDate = (date) =>
  date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })

/** Date of the latest commit on origin/main (last merge/push to main). */
const getUxHandoverLastUpdatedLabel = () => {
  const repoRoot = path.join(__dirname, '..')
  const refs = ['origin/main', 'main']

  for (const ref of refs) {
    try {
      const gitTimestamp = execSync(`git log -1 --format=%ct ${ref}`, {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim()
      if (gitTimestamp) {
        return formatLongUkDate(new Date(parseInt(gitTimestamp, 10) * 1000))
      }
    } catch (error) {
      // Try the next ref.
    }
  }

  return formatLongUkDate(new Date())
}

/** Alex's date of birth – keep in sync with assessment offender header / JS session helpers */
const OFFENDER_DATE_OF_BIRTH = { day: 2, month: 10, year: 1969 }
const DEFAULT_FIRST_SANCTION_DATE = { day: '15', month: '5', year: '2012' }
const normaliseDatePart = (value) => String(value == null ? '' : value).trim()

const isValidDateParts = (parts) => {
  const day = parseInt(parts.day, 10)
  const month = parseInt(parts.month, 10)
  const year = parseInt(parts.year, 10)

  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return false
  if (month < 1 || month > 12 || day < 1 || year < 1000) return false

  const parsed = new Date(year, month - 1, day)
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  )
}

const calculateAgeOnDate = (dateOfBirth, targetDate) => {
  if (!isValidDateParts(dateOfBirth) || !isValidDateParts(targetDate)) return null

  const dob = new Date(dateOfBirth.year, dateOfBirth.month - 1, dateOfBirth.day)
  const target = new Date(
    parseInt(targetDate.year, 10),
    parseInt(targetDate.month, 10) - 1,
    parseInt(targetDate.day, 10)
  )

  let age = target.getFullYear() - dob.getFullYear()
  const birthdayNotYetThisYear =
    target.getMonth() < dob.getMonth() ||
    (target.getMonth() === dob.getMonth() && target.getDate() < dob.getDate())

  if (birthdayNotYetThisYear) age -= 1
  return age >= 0 ? age : null
}

const getFirstSanctionAgeLocals = (query = {}) => {
  const submittedDay = normaliseDatePart(query.first_sanction_date_day)
  const submittedMonth = normaliseDatePart(query.first_sanction_date_month)
  const submittedYear = normaliseDatePart(query.first_sanction_date_year)
  const hasSubmittedDate = Boolean(submittedDay || submittedMonth || submittedYear || query.calculateAge)

  const dateParts = {
    day: submittedDay || (hasSubmittedDate ? '' : DEFAULT_FIRST_SANCTION_DATE.day),
    month: submittedMonth || (hasSubmittedDate ? '' : DEFAULT_FIRST_SANCTION_DATE.month),
    year: submittedYear || (hasSubmittedDate ? '' : DEFAULT_FIRST_SANCTION_DATE.year)
  }

  let firstSanctionCalculatedAge = null
  if (query.calculateAge) {
    firstSanctionCalculatedAge = calculateAgeOnDate(OFFENDER_DATE_OF_BIRTH, dateParts)
  }

  return {
    firstSanctionDateDay: dateParts.day,
    firstSanctionDateMonth: dateParts.month,
    firstSanctionDateYear: dateParts.year,
    firstSanctionCalculatedAge
  }
}

router.use((req, res, next) => {
  if (req.path.startsWith('/san-prison')) {
    res.locals.sanVariant = 'prison'
    res.locals.sanPrisonBase = '/san-prison'
  } else if (req.path.startsWith('/san-research')) {
    res.locals.sanVariant = 'community'
    res.locals.sanResearchBase = '/san-research'
  }
  res.locals.offenceBrowseCategories = offenceBrowseCategories
  if (req.path.startsWith('/02') || req.path.startsWith('/03') || req.path.startsWith('/dev')) {
    res.locals.predictorsSectionCaption = 'Reoffending predictors'
    res.locals.useReoffendingServiceNavigation = true
    res.locals.hideOffenderViewAnswers = true
  }
  if (/^\/dev\/ux-handover(\.html)?$/.test(req.path)) {
    res.locals.uxHandoverLastUpdated = getUxHandoverLastUpdatedLabel()
  }
  if (/^\/(01|02|dev)\/a2(b)?(\.html)?$/.test(req.path)) {
    Object.assign(res.locals, getFirstSanctionAgeLocals(req.query))
  }
  next()
})

// TODO ACT-879: Temporary workaround - serve Prototype Kit core scripts outside the blocked /plugin-assets/govuk-prototype-kit path
router.get('/public/kit-fallback/:filename', (req, res, next) => {
  const allowedFiles = ['kit.js', 'auto-store-data.js']
  if (!allowedFiles.includes(req.params.filename)) {
    return next()
  }
  res.sendFile(
      path.join(__dirname, '../node_modules/govuk-prototype-kit/lib/assets/javascripts', req.params.filename)
  )
})

router.get('/training-launchpad/design/:role/:page', (req, res, next) => {
  const { role } = req.params
  const page = req.params.page.replace(/\.html$/, '')
  const view = role === 'learner' && page === 'my-learning' ? 'your-sessions' : page
  if (!['learner', 'trainer'].includes(role)) return next()
  if (['select-a-scenario', 'scenario'].includes(view)) {
    return res.render('training-launchpad/design/scenarios', { launchpadRole: role, individualScenario: view === 'scenario' })
  }
  if (['reset-session', 'delete-all-sessions'].includes(view) || (view === 'delete-session' && (role === 'learner' || req.query.scenario || req.query.from === 'sessions'))) {
    return res.render('training-launchpad/design/confirm-session', { launchpadRole: role, sessionAction: view })
  }
  if (['strengths-and-needs', 'sentence-plan'].includes(view)) {
    return res.render('training-launchpad/design/service-placeholder.njk', {
      trainingService: view === 'sentence-plan' ? 'Sentence Plan (SP)' : 'Strengths and Needs (SAN)'
    })
  }
  if (role === 'learner' && ['reset-scenario', 'delete-scenario'].includes(view)) {
    return res.redirect('/training-launchpad/design/learner/select-a-scenario')
  }
  if (![
    'your-sessions', 'customise-scenario', 'delete-scenario', 'delete-session', 'reset-sessions'
  ].includes(view)) return next()

  res.render(`training-launchpad/${view}`, { launchpadRole: role })
})

router.get(['/training-launchpad/dev/home', '/training-launchpad/dev/home.html'], (req, res) => {
  res.redirect('/training-launchpad/dev/trainer/select-a-scenario')
})

const devReferenceScenarios = ['default', 'national-rollout', 'private-beta', 'entrant-training', 'pom']

router.get('/training-launchpad/dev/:role/:page', (req, res, next) => {
  const { role } = req.params
  const page = req.params.page.replace(/\.html$/, '')
  const base = 'training-launchpad/dev'
  if (role === 'learner') {
    if (['my-learning', 'your-sessions', 'reset-sessions', 'delete-session', 'delete-scenario'].includes(page)) {
      return res.redirect(`/${base}/learner/select-a-scenario`)
    }
    if (['strengths-and-needs', 'sentence-plan'].includes(page)) {
      return res.render(`${base}/service-placeholder.njk`, {
        trainingService: page === 'sentence-plan' ? 'Sentence Plan (SP)' : 'Strengths and Needs (SAN)'
      })
    }
    if (['select-a-scenario', 'reset-scenario'].includes(page)) {
      return res.render(`${base}/learner/${page}`, { launchpadRole: role })
    }
  }
  if (!['learner', 'trainer'].includes(role) || ![
    'your-sessions', 'select-a-scenario', 'customise-scenario', 'delete-scenario', 'delete-session', 'reset-sessions'
  ].includes(page)) return next()
  const referenceView = role === 'trainer' && (
    page === 'customise-scenario' ||
    (page === 'select-a-scenario' && devReferenceScenarios.includes(req.query.scenario || 'default'))
  )
  res.render(`${base}/${page}`, {
    launchpadBase: `/${base}/${role}`,
    launchpadRole: referenceView ? null : role,
    devReferenceScenarios: role === 'trainer' ? devReferenceScenarios : []
  })
})

router.get('/san-training/:variant/:page', (req, res, next) => {
  const variant = req.params.variant
  const view = String(req.params.page || '').replace(/\.html$/, '')
  if (!['community', 'prison'].includes(variant) || !/^[a-z0-9-]+$/i.test(view)) {
    next()
    return
  }

  res.locals.sanVariant = variant
  res.locals.sanResearchBase = '/san-training/community'
  res.locals.sanPrisonBase = '/san-training/prison'
  res.render(`san-training/${variant}/${view}`, (error, html) => {
    if (error) {
      next()
      return
    }
    res.send(html)
  })
})

router.get('/san-pa-experiment/:variant/:page', (req, res, next) => {
  const variant = req.params.variant
  const view = String(req.params.page || '').replace(/\.html$/, '')
  if (!['community', 'prison'].includes(variant) || !/^[a-z0-9-]+$/i.test(view)) {
    next()
    return
  }

  res.locals.sanVariant = variant
  res.locals.sanResearchBase = '/san-pa-experiment/community'
  res.locals.sanPrisonBase = '/san-pa-experiment/prison'
  res.render(`san-pa-experiment/${variant}/${view}`, (error, html) => {
    if (error) {
      next()
      return
    }
    res.send(html)
  })
})

router.get('/san-prison/:page', (req, res, next) => {
  const view = String(req.params.page || '').replace(/\.html$/, '')
  if (!/^[a-z0-9-]+$/i.test(view)) {
    next()
    return
  }

  res.render(`san-prison/${view}`, (error, html) => {
    if (error) {
      next()
      return
    }
    res.send(html)
  })
})

router.get('/api/offences', (req, res) => {
  fs.readFile(offencesDataPath, 'utf8', (error, data) => {
    if (error) {
      res.status(500).json({ error: 'Could not load offences data' })
      return
    }
    res.type('application/json').send(data)
  })
})

module.exports = router
