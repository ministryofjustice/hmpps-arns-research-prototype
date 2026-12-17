# Tiering assessment prototype

Prototype for the **Tiering assessment** (service name in the header: **ARNS**).

## Requirements

- Node.js 24 (see `.nvmrc`)

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Run container locally with production setting
Build docker image
```
docker build --no-cache -t research-prototype .
```
Run docker container with production setting
```
docker run --rm \
  --name research-prototype-test \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e USE_HTTPS=false \
  -e PASSWORD=secret \
  research-prototype
```

## Prototype structure

Add pages under `app/views/`. Organise journeys by version folder:

- `app/views/01/` – version 01 pages (served at `/01/…`)
- `app/views/02/` – version 02 pages (served at `/02/…`)
- `app/views/includes/` – shared HTML partials (fork into version-specific includes only when a version diverges)

Each version has its own JavaScript under `app/assets/javascripts/02/` (version 01 scripts stay at `app/assets/javascripts/tiering-*.js`). Shared utilities (`offences-data.js`, `conviction-date.js`, etc.) live at the javascripts root and are imported by both versions.

## SAN Community research navigation

The `/san-research/` side navigation enables all nine sections, including
Employment and education, Health and wellbeing, Personal relationships and
community, Thinking, behaviours and attitudes, and Offence analysis.
Existing section progress and resume logic is unchanged. Prison research,
isolated drug practitioner-analysis links and training copies are unchanged.

## SAN Prison accommodation journey

The `/san-prison/` journey stores its answers separately from the other prototypes.

- Settled accommodation asks whether the person plans to return after release. Yes
  continues to location suitability; No and Unknown ask about release accommodation plans.
- Temporary accommodation has a separate type screen, retaining optional expected end
  dates. Approved premises, CAS2, CAS3 and Unknown go to release plans. Immigration
  and short term accommodation ask whether the person plans to return.
- Release plans of Yes require details, then ask who the person plans to live with
  before suitability. No skips suitability and goes to the changes question.
- No accommodation retains the existing reasons and changes questions.
- Suitability concerns, summaries and practitioner analysis continue as before.

With the prototype running and Playwright available (as for the storyboard scripts),
run `node --test scripts/test-san-prison-accommodation.mjs` to check this journey.

## SAN training copies

Training is a separate snapshot of the current Community and Prison prototypes:

- Community entry: `/san#community-training`
- Prison entry: `/san#prison-training`
- Pages and local includes: `app/views/san-training/community/` and `app/views/san-training/prison/`
- Section scripts: `app/assets/javascripts/san-training/community/` and `app/assets/javascripts/san-training/prison/`
- Answers use `sanTrainingCommunityAssessment` and `sanTrainingPrisonAssessment` in session storage.

Each Training Start button clears only its own training answers and drafts. It does
not call the shared server-side clear-data endpoint. The original `/san/`,
`/san-research/` and `/san-prison/` journeys keep their own code and storage.
Shared GOV.UK/MOJ components and application styling remain common foundations.
Make training changes inside the training folders, not the research folders.

Prison training's drug last-used screen uses the question as its main heading.
"Add another drug" is hidden. Selecting Other on the drug selection page still
opens a name and last-used group; existing entries remain editable and saved.
The before-custody wording applies when use in custody is No; Yes retains the
last-six-months wording. Community training is unchanged.
Prison training's injection timing screen also uses a "Drug use" caption and
the question as its main heading, retaining the before-custody wording for No.

Community training's current drug-support screen uses "Drug use" as its main
heading, with the support and motivation questions as subheadings.

## Training launchpad

Open `/training-launchpad` from the home page or the top navigation. The
Reference tab starts at `/training-launchpad/select-a-scenario`. The Design tab
opens Training environment Home at `/training-launchpad/design/home`. Learners
and trainers both open All scenarios, with linked scenario names and expandable previews. Trainers can also navigate to
Your sessions. On each trainer scenario page, Customise scenario opens the editor for that scenario, and Latest session and Session history show its records from Your sessions. In the Design trainer scenario preview and each saved session, the Person and Criminogenic needs tabs separate the case details. Each provided need score shows its scale, for example `3 out of 6` for Accommodation.
The Dev tab (`/training-launchpad#dev`) opens the trainer scenario list directly at `/training-launchpad/dev/trainer/select-a-scenario`, without a role-selection Home page.
On the Dev trainer selection page, Default, SP National Rollout, SP Private Beta, PQiP/PSO Entrant Training and POM Module 8 use the Reference controls. Both SAN v2 presets and saved custom scenarios retain the trainer selection controls; only SAN v2 Community and SAN v2 Prison offer **Randomise all details**. Customise scenario and Your sessions use the Reference design for every scenario.
For Dev-only changes, edit `app/views/training-launchpad/dev/`,
`app/assets/javascripts/training-launchpad-dev/`, `app/assets/stylesheets/training-launchpad-dev.css`
and the `/training-launchpad/dev/:role/:page` handler in `app/routes.js`.
Dev starts with its own example data and keeps saved scenarios, sessions, learner progress and drafts separate from Design and Reference.
The two Design roles share the list and individual scenario template in `app/views/training-launchpad/design/scenarios.html`.
Trainer-only actions are scoped to the trainer role. Learner session-list links
redirect to the scenario table; the sessions template is retained for later.
On the learner route, all scenarios appear in one list with expandable details. Each description lists the services
(including the SAN version when known), setting, and whether case details are randomised or set.
Each scenario opens on Person, with sub-navigation to switch to Criminogenic needs. Learner scores show the same scale as trainer scores, for example `3 out of 6`.
Start and Continue open a SAN or Sentence Plan placeholder in a new tab.
Each learner scenario heading links to a standalone page with the scenario details,
a Back to all scenarios link, and expandable session history for that scenario in this browser.
Person and Criminogenic needs details appear in the scenario preview, not in individual learner session cards.
All scenarios has no Start actions. The scenario page lists its sessions newest first,
with the latest above Session history. Create new session adds a Not started session and moves the previous latest into history.
Only a newly created session has a green border, and the border returns to normal after leaving or reloading the page.
Initial history includes example sessions and preserves previously saved learner progress.
Each session card shows its Start or Continue actions even when collapsed. A Not started card offers Start buttons for its available services;
choosing one starts that existing session. Continue session reopens the saved service. In the expanded card, Reset session opens a confirmation page
and sets only that session to Not started, retaining its original case details, creation time and position.
Delete session, beside Reset session, opens a separate confirmation screen. Confirming removes only the selected learner session.
Delete all sessions appears below the last session and requires confirmation before clearing the current scenario's latest session and history.
Learner sessions are stored separately from trainer sessions. Reference retains the sidebar. On Customise scenario, trainers can edit text and score fields directly or use Randomise all details to populate them before editing.
The Research tab (`/training-launchpad#research`) reports the review by eight
ARNS participants. Results, Changes, About and References are keyboard-accessible
report tabs. The charts count people, not notes; “View more” identifies the
reviewers behind each figure. Without JavaScript the sections appear together.
The print/PDF link includes every section and the expanded participant data.
Customise scenario and Your sessions are separate pages, and the HMPPS Assess
and plan link returns to the launchpad index.
Templates and scripts are in their own `training-launchpad/` folders under
`app/views/` and `app/assets/javascripts/`. The journey's stylesheet is
`app/assets/stylesheets/training-launchpad.css`.

The sessions list starts with fictional examples. Reference stores its saved
scenarios and mock sessions under `arnsTrainingLaunchpad` in local storage.
The two Design routes share `arnsTrainingLaunchpadDesign`, so starting or
resetting a Design session does not change Reference data.
Session timestamps update while the list is open: they use minutes for the
first hour (even across midnight), then same-day hours, yesterday's time, or
the date and time for older sessions, using the browser's local time.
Reset all sessions opens a confirmation page and leaves saved scenarios intact.
Deleting a saved scenario also requires confirmation and leaves existing sessions intact.
A short-lived session storage entry carries the preview into Customise scenario
separately for each prototype. Generate link is a placeholder and does not
open a session preview or navigate.
The training footer's support tray shows a fixed example preferences ID.
Only the linked Accessibility and Cookies policy pages have a separate
Report a problem section for copying example request and trace IDs. Neither
section sends reports or connects to ServiceNow.

With the prototype running and Playwright available, run
`node --test scripts/test-training-launchpad.mjs` to check the launchpad journey.

## SAN PA experiment

The SAN PA experiment is an isolated copy of the Community and Prison training
journeys. Its templates and browser modules live under
`app/views/san-pa-experiment/` and `app/assets/javascripts/san-pa-experiment/`,
and its routes start at `/san-pa-experiment/community/` and
`/san-pa-experiment/prison/`. It uses separate session-storage keys from both
training and research journeys.

Health and Personal relationships pages have sub-navigation between the question
journey and practitioner analysis, with the section's Complete/Incomplete tag at
the right-hand end of the navigation row rather than beside the section heading.
Saving the final "Does Alex want to make changes..." question opens a separate
Check your answers page with Change links and a "Go to practitioner analysis"
button. Saving changes made from that review returns to Check your answers.
Practitioner analysis answers and details are saved as drafts as they are entered,
so switching to assessment questions and back retains them without marking the
section complete. Drafts are separate for each section and variant and are cleared
when starting a fresh experiment.
Assessment question forms in these sections also retain unfinished selections and
text when switching views or refreshing. Successful Save and continue submissions
replace those page drafts with the journey's saved answers.
While assessment questions remain unfinished, practitioner analysis shows a
secondary "Continue with assessment questions" button that returns to the same
screen as the Assessment questions navigation link. Once the questions are saved
and complete, the green "Mark as complete" action is available.
An Important notification banner above the practitioner analysis heading also
appears while assessment questions are unfinished and is hidden when complete.

With the prototype running, run
`node --test scripts/test-san-pa-experiment.mjs` to check the routes and session
isolation, navigation, copied page routes, and analysis draft persistence.
The draft test requires Playwright and Chromium, or an installed Chrome browser
with `PLAYWRIGHT_CHANNEL=chrome`.

Both training variants ask about changes to thinking, behaviours and attitudes
on a separate page after the main questions and before the sexual-harm questions.
Employment status uses current-employment wording in Community training and
before-custody wording only in Prison training, including on summary pages.

Open `storyboards/san-training/index.html` for the training storyboards, then choose
Community, Prison or Training environment (TA). The two SAN storyboards use the research storyboard scenarios, captured directly
from their own training routes with synthetic answers. Right-click any screenshot
to copy its image into Miro, download its PNG, or drag the ordered PNGs from a
section's images folder onto the board.

Regenerate both journey storyboards with `node scripts/capture-san-training.mjs`.
To refresh only one section of one variant, use
`node scripts/capture-san-training.mjs --variant prison --section thinking`;
other sections keep their existing captures.
Repeat `--section` to refresh several sections for both variants in one run:
`node scripts/capture-san-training.mjs --section employment --section finances --section relationships --section thinking --section offence`.
The generator checks the training route, loaded training modules and Beta banner
before every capture, and records each PNG's source URL and SHA-256 in
`captures.json` beside its storyboard. It never copies research or Community
screenshots into Prison, and writes only inside `storyboards/san-training/`.
Community's separate overview page has been removed.

Regenerate the Training environment storyboard with `node scripts/capture-training-launchpad.mjs`
while the prototype is running. It captures only the Reference prototype in a
fresh browser context and records the source URLs and SHA-256 hashes. The
restart and service-launch storyboards stop where the prototype stops: it has
no restart action, and Generate link does not navigate.

Card titles use the visible page heading (not hidden questions) and selected tab.
Every scenario includes its completion flow: summary, practitioner analysis,
three answered questions and the completed state with the blue navigation tick.
The existing exceptions remain: no further financial assessment, no drug use and
never drunk alcohol show "Practitioner analysis not required"; offence analysis
also shows this message and is marked complete from its Practitioner analysis
tab after reviewing the summary. Completion is checked
immediately after submission and again after refresh. Community training now
updates the completed state immediately, matching Prison.

Relationship captures include the victim-details screen after answering Yes to
being a victim of domestic abuse; those details are entered on that screen rather
than pre-filled before the branch. Both training variants check this sequence and
the No-children/No-abuse route, which skips child details, perpetrator follow-ups
and victim details.
Children are described in the first two steps, without individual child-list or
delete screens. Victim cards retain their detail and removal screens. Prison
finance captures include the separate income-in-custody question.
Both Training drug-use journeys show per-drug questions without period headings
or a divider, and hide period headings on the drug-use summary.
Employment captures show the heading layout for both one and multiple support
areas, with answers selected in each.

With the prototype running and Playwright installed, run
`node --test scripts/test-san-training.mjs` for training, deep-link and isolation checks.
Both scripts accept `BASE_URL` (default `http://localhost:3000`).

### Training accessibility

Both training variants use GOV.UK's character-count JavaScript component for
static and dynamically generated textareas. The shared training form helper
preserves each field's label, hints and existing character limit. With JavaScript,
users can type or paste beyond that limit without losing text; the component
provides visible feedback and polite, delayed screen-reader announcements.
Overlong visible answers prevent form submission and show linked summary and
inline errors. Hidden conditional answers do not block submission.

Children's details have associated labels and hints. Training layouts have one
banner and a footer landmark, and drug summaries use H2 group headings with H3
drug-card headings. In-place section completion focuses the updated H1, including
its accessible "Complete" status; completion flows that navigate or reload retain
their existing behaviour. Research and reference copies are unchanged.

Run `node --test scripts/test-san-training-accessibility.mjs` with the prototype
running for label, counter, validation, keyboard, focus, landmark, heading,
reflow and isolation checks.

The axe warning about `aria-expanded` on conditional radios is a
[known GOV.UK component issue](https://accessibility-manual.dwp.gov.uk/tools-and-resources/known-accessibility-issues#aria-attributes-not-allowed-on-conditional-reveals).
Keep the library-generated ARIA: it communicates revealed content to assistive
technology. The tests check keyboard access, expanded state and the browser
accessibility tree, but do not verify spoken screen-reader output or suppress
axe findings.

Before accessibility sign-off, manually test both variants with NVDA on Windows
and VoiceOver with Safari on macOS:

- Read the children questions and instructions, reveal their details, and
  navigate by fields and headings.
- Type and paste around the 128, 400, 2,000 and 4,000-character limits. Pause to
  hear count feedback, submit an overlong answer, follow its error link and correct it.
- Select conditional radio options, confirm the follow-up input is discoverable,
  and check that collapsed inputs are absent from reading and keyboard order.
- Complete practitioner analysis and confirm the updated heading and completion
  status are announced; navigate the resulting summary and its Change links.
- Navigate the banner, main content and footer by landmarks.

Character-count behaviour follows the
[GOV.UK component guidance](https://design-system.service.gov.uk/components/character-count/).
Automated checks are not a substitute for these screen-reader sessions.

## Deploy

Hosted on MoJ Cloud Platform. Pushes to `main` trigger the CD workflow in `.github/workflows/cd-main.yaml`.
