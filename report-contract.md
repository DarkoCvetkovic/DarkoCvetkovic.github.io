# QA report packages, version 1

Publish each JSON summary with the native reports from the same run. Crypto packages identify the run and attempt and use an ISO date. World Time Help packages use their ISO date. An optional numeric schemaVersion of 1 identifies this contract. Existing unversioned packages use the same fields.

Browser and unit suites publish total, passed, failed and skipped as nonnegative integer counts of final test outcomes. Omit unavailable fields. A successful job or Playwright expected outcome count alone does not establish the number of passing tests. If every case passed, failures and skips are zero. Additional outcome categories can leave the displayed counts below total. Pass rate uses passed divided by total, including skips. JMeter publishes request and error counts; successful requests equal requests minus errors. A zero denominator has no pass rate.

Keep each tool's report availability flag and existing directory alongside the summary. Coverage counts describe covered and total lines, separately from test outcomes. Refresh each dated bundled fallback from the same package as its native links.

For Crypto Price Trail, publish a dated portfolio summary and link to the public results page. The public page contains test names, runner labels, final outcomes, durations, and aggregate performance and coverage figures from the same run. Keep the original HTML reports, attachments, stack traces, source snippets and execution logs in the project repository as private artifacts.
