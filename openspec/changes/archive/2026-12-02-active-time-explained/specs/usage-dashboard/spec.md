## ADDED Requirements

### Requirement: Active time is explained
`ACTIVE_TIME_NOTE` SHALL say that a minute counts only when a website is open in the browser window in front and the keyboard or mouse was used in the last 60 seconds, and that reading without touching the computer, other apps and PDF files saved on the computer are not counted. It SHALL be shown under the overview's activity cards (when there is a child), on the usage page for today and the week, and in the daily digest and the weekly report (text and HTML).

#### Scenario: Wording
File: `apps/web/src/components/active-time-note.test.ts`
- **WHEN** the note is read
- **THEN** it contains `keyboard or mouse`, `60 seconds`, `browser window in front`, `other apps`, `PDF` and `saved on the computer`

#### Scenario: On the dashboard
File: `apps/web/src/components/active-time-note.test.ts`
- **WHEN** the overview cards render with one child, with none and with an error, and the usage page renders today and the week
- **THEN** the note is under the cards only with a child, and on both usage views

#### Scenario: In the e-mails
File: `apps/web/src/lib/digest/content.test.ts`, `apps/web/src/lib/digest/weekly-report.test.ts`
- **WHEN** the daily digest and the weekly report are built
- **THEN** both the text and the HTML contain the note
