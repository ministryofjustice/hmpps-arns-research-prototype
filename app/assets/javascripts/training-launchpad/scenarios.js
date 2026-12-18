export const services = {
  'sentence-plan': 'Sentence Plan',
  'strengths-and-needs': 'Strengths and Needs (SAN)'
}

const firstNames = ['Alex', 'Casey', 'Jamie', 'Jordan', 'Morgan', 'Riley']
const pncSuffixes = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const randomNumber = (max) => Math.floor(Math.random() * max)
const number = (min, max) => min + randomNumber(max - min + 1)
const pick = (values) => values[randomNumber(values.length)]
export const versionKeys = ['sentencePlanVersion', 'sanAssessmentVersion']
const mockVersion = value => value === 'Random' ? pick(['Version 1', 'Version 2']) : ''

const mockFields = {
  givenName: () => pick(firstNames),
  familyName: () => `Example ${number(10, 99)}`,
  dateOfBirth: () => `${number(1970, 2000)}-${String(number(1, 12)).padStart(2, '0')}-${String(number(1, 28)).padStart(2, '0')}`,
  crn: () => `DEMO-${number(100000, 999999)}`,
  pnc: () => `${number(1990, 2026)}/${number(1000000, 9999999)}${pick(pncSuffixes)}`,
  oasysAssessmentPk: () => String(number(1000000, 9999999)),
  gender: () => pick(['Male', 'Female', 'Not specified']),
  location: () => pick(['Community', 'Prison']),
  sexuallyMotivatedOffenceHistory: () => pick(['Yes', 'No']),
  sentencePlanVersion: value => value === 'Random' ? 'Version 1' : '',
  sanAssessmentVersion: mockVersion,
  practitionerIdentifier: () => `DEMO-P${number(100, 999)}`,
  practitionerDisplayName: () => `Demo practitioner ${number(10, 99)}`
}

export function randomiseFields (fields, keys = Object.keys(mockFields), scoreScales) {
  const randomised = { ...fields }
  for (const key of keys) {
    if (Object.hasOwn(mockFields, key)) {
      randomised[key] = mockFields[key](fields[key])
    } else if (key.endsWith('Score')) {
      randomised[key] = String(number(0, scoreScales?.[key.slice(0, -5)] ?? 10))
    }
  }
  return randomised
}

export function samplePersonFields (fields, sequence) {
  return {
    ...fields,
    givenName: firstNames[(sequence - 1) % firstNames.length],
    familyName: `Example ${100 + sequence}`,
    crn: `DEMO-${200000 + sequence}`,
    stubbedCrn: 'None',
    pnc: `1993/${5000000 + sequence}A`,
    oasysAssessmentPk: String(4000000 + sequence)
  }
}

export const needs = [
  ['acc', 'Accommodation'],
  ['ete', 'Education, training and employability'],
  ['finance', 'Finance'],
  ['drug', 'Drug use'],
  ['alcohol', 'Alcohol use'],
  ['health', 'Health and wellbeing'],
  ['relationships', 'Personal relationships and community'],
  ['thinking', 'Thinking, behaviours and attitudes'],
  ['lifestyle', 'Lifestyle and associates']
]

const definitions = [
  ['default', 'Default', 'Scenario with fully randomised subject details and practitioner details.', 'Random person, starts at Sentence Plan', 'Community', false, [6, 3, '', 2, '', 5, '']],
  ['national-rollout', 'SP National Rollout', 'Scenario configured for Sentence Plan national rollout in a community/probation setting.', 'Community case, starts at Sentence Plan', 'Community', false, [3, 0, 7, 0, 0, 2, 3]],
  ['private-beta', 'SP Private Beta', 'Scenario configured for Sentence Plan with private beta access.', 'Community case, starts at Sentence Plan or SAN', 'Community', true, [3, 0, 7, 0, 0, 2, 3]],
  ['entrant-training', 'PQiP/PSO Entrant Training', 'Scenario configured for PQiP/PSO entrant training.', 'Probation case study, starts at Sentence Plan', 'Community', false, [6, 3, 1, 2, 0, 10, 3]],
  ['pom', 'POM Module 8', 'Scenario configured for POM Module 8 in a prison setting.', 'Prison case study, starts at Sentence Plan', 'Prison', false, [5, 4, '', 1, '', 7, 2]],
  ['san-community', 'SAN v2 Community', 'Scenario configured for Strengths and Needs (SAN) and Sentence Plan training in a community/probation setting.', 'Probation case study, starts at Sentence Plan or SAN', 'Community', true, [5, 1, 5, 1, 4, 3, 6]],
  ['san-prison', 'SAN v2 Prison', 'Scenario configured for Strengths and Needs (SAN) and Sentence Plan training in a prison setting.', 'Prison case study, starts at Sentence Plan or SAN', 'Prison', true, [5, 4, '', 1, '', 7, 2]]
]

export const presets = definitions.map(([id, name, description, hint, location, san, scores], index) => {
  const scoreKeys = ['acc', 'ete', 'drug', 'alcohol', 'relationships', 'thinking', 'lifestyle']
  return {
    id,
    description,
    hint,
    services: san ? Object.keys(services) : ['sentence-plan'],
    flags: san ? ['SAN Private Beta'] : [],
    random: id === 'default' ? Object.keys(mockFields) : [],
    fields: {
      name,
      location,
      givenName: firstNames[index % firstNames.length],
      familyName: `Example ${index + 1}`,
      dateOfBirth: '1985-06-15',
      gender: 'Not known',
      sexuallyMotivatedOffenceHistory: 'No',
      stubbedCrn: 'None',
      crn: `DEMO-10000${index + 1}`,
      pnc: `1993/${String(4344369 + index)}${pncSuffixes[index + 9]}`,
      oasysAssessmentPk: String(3423805 + index),
      sentencePlanVersion: '',
      sanAssessmentVersion: '',
      practitionerIdentifier: 'DEMO-P100',
      practitionerDisplayName: 'Demo practitioner',
      accessMode: 'Read and write',
      planAccessMode: 'Read and write',
      ...Object.fromEntries(scoreKeys.flatMap((key, i) => {
        const score = scores[i]
        if (score === '') return []
        return [
          [`${key}Score`, String(score)],
          [`${key}Threshold`, score >= 6 ? 'Yes' : 'No'],
          [`${key}Harm`, key === 'acc' || key === 'ete' ? 'Yes' : 'No'],
          [`${key}Reoffending`, 'No'],
          [`${key}Strengths`, 'No']
        ]
      }))
    }
  }
})

export const exampleSessions = [
  ['san-prison', '2026-12-03T14:29:00'],
  ['private-beta', '2026-12-01T15:12:00'],
  ['private-beta', '2026-11-30T09:06:00'],
  ['private-beta', '2026-06-30T11:15:00', true],
  ['default', '2026-06-30T11:14:00', true],
  ['default', '2026-06-29T15:28:00', true]
].map(([presetId, createdAt, completed = false], i) => {
  const { fields, flags, services } = presets.find(({ id }) => id === presetId)
  return {
    id: `example-${i + 1}`,
    createdAt,
    completed,
    fields: { ...fields, givenName: firstNames[i], familyName: `Example ${i + 1}`, crn: `DEMO-10001${i}` },
    flags,
    services
  }
})

export const additionalTrainerSessions = presets.filter(({ id }) =>
  ['national-rollout', 'entrant-training', 'pom', 'san-community'].includes(id)
).flatMap((scenario, i) => ['Not started', 'In progress', 'Completed'].map((status, j) => ({
  id: `trainer-${scenario.id}-sample-${j + 1}`,
  scenarioId: scenario.id,
  createdAt: `2026-11-${28 - j * 4 - i}T10:00:00Z`,
  status,
  fields: samplePersonFields(scenario.fields, 101 + i * 3 + j),
  flags: scenario.flags,
  services: scenario.services
})))
