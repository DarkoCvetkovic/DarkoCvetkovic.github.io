# QA report packages, version 1

Publish each JSON summary with the native reports from the same run. Crypto packages identify the run and attempt and use an ISO date. World Time Help packages use their ISO date. An optional numeric schemaVersion of 1 identifies this contract. Existing unversioned packages use the same fields.

Browser and unit suites publish total, passed, failed and skipped as nonnegative integer counts of final test outcomes. Omit unavailable fields. A successful job or Playwright expected outcome count alone does not establish the number of passing tests. If every case passed, failures and skips are zero. Additional outcome categories can leave the displayed counts below total. Pass rate uses passed divided by total, including skips. JMeter publishes request and error counts; successful requests equal requests minus errors. A zero denominator has no pass rate.

Keep each tool's report availability flag and existing directory alongside the summary. Coverage counts describe covered and total lines, separately from test outcomes. Refresh each dated bundled fallback from the same package as its native links.

For Crypto Price Trail, link each tool to its own public report from the same run as the dated portfolio summary. The public copies retain the native Playwright, Mochawesome, Allure, and JMeter views with test outcomes and aggregate metrics. Keep source coverage views, original test bodies, failure details, parameters, traces, screenshots, attachments and raw logs in the private project repository.
