/* Keep the dated HTML snapshot available while loading the latest reports. */
(() => {
    const root = 'https://darkocvetkovic.github.io/crypto-price-trail/reports/'
    let crypto = JSON.parse(document.getElementById('quality-snapshot').textContent)
    const snapshot = crypto.data
    let world = JSON.parse(document.getElementById('world-snapshot').textContent)
    let cryptoStatus = 'Checking for a newer report'
    let worldStatus = cryptoStatus
    const waveviaRepo = 'https://github.com/DarkoCvetkovic/world-radio'
    const waveviaReport = 'https://raw.githubusercontent.com/DarkoCvetkovic/world-radio/qa-reports/quality.json'
    const cryptoReport = 'https://raw.githubusercontent.com/DarkoCvetkovic/crypto-price-trail/gh-pages/reports/quality.json'
    const browserSuites = ['playwright', 'cypress', 'selenium']
    let wavevia = null
    let waveviaStatus = cryptoStatus
    const fallback = 'Refresh failed · showing bundled report'
    const refreshed = 'Refresh complete'
    const dash = '—'
    const count = value => Number.isInteger(value) && value >= 0 ? value : dash

    function stamp(card, iso) {
        const time = card.querySelector('time')
        const date = new Date(iso)
        time.dateTime = date.toISOString()
        time.textContent = new Intl.DateTimeFormat(document.documentElement.lang, {
            dateStyle: 'medium', timeZone: 'UTC'
        }).format(date)
    }

    function cells(row, values) {
        values.forEach((value, index) => {
            row.cells[index + 1].textContent = value
        })
    }

    function cover(row, label, value) {
        const valid = Number.isFinite(value)
        row.querySelector('strong').textContent = valid ? value + '%' : dash
        const meter = row.querySelector('meter')
        meter.hidden = !valid
        if (valid) meter.value = value
        if (label) row.querySelector('div').firstChild.textContent = label
        meter.setAttribute('aria-label', row.querySelector('div').textContent)
    }

    function rate(passed, total) {
        return Number.isInteger(passed) && total > 0 ? Number((100 * passed / total).toFixed(1)) + '%' : dash
    }

    function renderCrypto() {
        const card = document.getElementById('crypto-qa')
        const {
            data,
            base
        } = crypto
        const s = data.suites
        card.querySelector('.refresh').textContent = message(cryptoStatus)
        stamp(card, data.date)
        renderBrowser(card, s, (key, job) => job.report ? base + key + '/' : null)
        const load = card.querySelector('.load-row')
        const { requests, errors, medianMs, report } = s.jmeter
        const passedRequests = Number.isInteger(requests) && Number.isInteger(errors) && errors >= 0 && errors <= requests ? requests - errors : null
        cells(load, [Number.isInteger(requests) ? requests + ' ' + message('requests') : dash, count(passedRequests), count(passedRequests === null ? null : errors), message('N/A'), rate(passedRequests, requests)])
        load.querySelector('.median').textContent = Number.isFinite(medianMs) ? medianMs + ' ms · ' + message('Median response') : ''
        const link = load.querySelector('a')
        if (report) link.href = base + 'jmeter/'
        else link.removeAttribute('href')
        const loadSummary = card.querySelector('[data-load-summary] b')
        loadSummary.textContent = passedRequests === null ? dash : passedRequests + ' / ' + requests
        const bars = card.querySelectorAll('.cov')
        for (const [i, key, label] of [
                [0, 'backend', 'Backend lines'],
                [1, 'frontend', 'Selected frontend lines']
            ]) {
            const job = s[key]
            cover(bars[i], message(label) + ' · ' + count(job.covered) + ' / ' + count(job.total), Number.isInteger(job.covered) && job.total > 0 ? Number((100 * job.covered / job.total).toFixed(1)) : null)
            const report = bars[i].querySelector('a')
            report.textContent = message(key === 'backend' ? 'Inspect JaCoCo coverage ↗' : 'Inspect Vitest coverage ↗')
            if (job.report) report.href = base + key + '/'
            else report.removeAttribute('href')
        }
    }

    function renderWorld() {
        if (!world) return
        const card = document.getElementById('world-qa')
        card.querySelector('.refresh').textContent = message(worldStatus)
        stamp(card, world.date)
        if (world.outcome) card.querySelector('time').append(' · ' + message(world.outcome))
        const bars = card.querySelectorAll('.cov')
        for (const key of ['web', 'unit', 'jvm', 'appium']) {
            const row = card.querySelector(`[data-package-suite="${key}"]`)
            const job = world.suites[key] || {}
            const anchor = row.querySelector('a')
            if (job.report) anchor.href = 'reports/world-time-help/' + key + '/'
            else anchor.removeAttribute('href')
            cells(row, [count(job.total), count(job.passed), count(job.failed), count(job.skipped), rate(job.passed, job.total)])
            if (key === 'appium') {
                const summary = card.querySelector('[data-appium-summary]')
                const {total, passed, failed, skipped} = job
                const countsValid = [total, passed, failed, skipped].every(value => Number.isInteger(value) && value >= 0)
                const reportDate = new Date(job.date ?? world.date)
                summary.hidden = job.report === false || !countsValid || total === 0 || total !== passed + failed + skipped || !Number.isFinite(+reportDate)
                if (!summary.hidden) {
                    summary.querySelector('b').textContent = passed + ' / ' + total
                    const time = summary.querySelector('time')
                    time.dateTime = reportDate.toISOString()
                    time.textContent = new Intl.DateTimeFormat(document.documentElement.lang, {dateStyle:'medium', timeZone:'UTC'}).format(reportDate)
                }
            }
        }
        renderTotals(card, [world.suites.web])
        for (const [i, key] of ['lines', 'statements', 'branches', 'functions'].entries()) {
            cover(bars[i], null, world.suites.unit?.coverage?.[key])
        }
    }
    async function read(url) {
        const response = await fetch(url, {
            cache: 'no-cache',
            signal: AbortSignal.timeout(8000)
        })
        if (!response.ok) throw Error('Report unavailable')
        return response.json()
    }

    function renderTotals(card, suites) {
        const valid = suites.every(({ total, passed, skipped }) =>
            [total, passed, skipped].every(value => Number.isInteger(value) && value >= 0)
            && total > 0 && passed + skipped <= total)
        const total = suites.reduce((sum, job) => sum + (job.total ?? 0), 0)
        const passed = suites.reduce((sum, job) => sum + (job.passed ?? 0), 0)
        const skipped = suites.reduce((sum, job) => sum + (job.skipped ?? 0), 0)
        card.querySelector('[data-web-tests] b').textContent = valid ? passed + ' / ' + total : dash
        const skipNote = card.querySelector('[data-web-skipped]')
        skipNote.lastElementChild.textContent = valid ? skipped : 0
        skipNote.hidden = !valid || !skipped
    }

    function renderBrowser(card, suites, reportLink) {
        for (const key of browserSuites) {
            const job = suites[key]
            const row = card.querySelector(`[data-suite="${key}"]`)
            cells(row, [count(job.total), count(job.passed), count(job.failed), count(job.skipped), rate(job.passed, job.total)])
            const anchor = row.querySelector('a')
            const url = reportLink(key, job)
            if (url) anchor.href = url
            else anchor.removeAttribute('href')
        }
        const jobs = browserSuites.map(key => suites[key])
        const passed = jobs.filter(job => job.status === 'success').length
        card.querySelector('[data-web-suites] b').textContent = passed + ' / ' + jobs.length
        renderTotals(card, jobs)
    }

    function renderWavevia() {
        const card = document.getElementById('wavevia-qa')
        card.querySelector('.refresh').textContent = message(waveviaStatus)
        if (!wavevia) return
        stamp(card, wavevia.date)
        const run = waveviaRepo + '/actions/runs/' + wavevia.run
        card.querySelector('[data-run-link]').href = run
        card.querySelector('[data-run-commit]').textContent = wavevia.commit.slice(0, 7)
        renderBrowser(card, wavevia.suites, () => run)
    }

    function validBrowserReport(data) {
        return (data.schemaVersion ?? 1) === 1
            && Number.isSafeInteger(data.run) && data.run > 0
            && Number.isSafeInteger(data.attempt) && data.attempt > 0
            && Number.isFinite(Date.parse(data.date))
            && browserSuites.every(key => ['success', 'failure', 'cancelled', 'skipped'].includes(data.suites?.[key]?.status))
    }

    function compareRuns(a, b) {
        return a.run - b.run || a.attempt - b.attempt
    }

    function render() {
        renderCrypto()
        renderWorld()
        renderWavevia()
    }

    render()
    document.getElementById('language').addEventListener('change', render)
    read(cryptoReport).then(data => {
        if (!validBrowserReport(data) || data.branch !== 'main'
            || !['backend', 'frontend', 'jmeter'].every(key => data.suites?.[key]?.status)) throw Error('Invalid report')
        const order = compareRuns(data, snapshot)
        if (order > 0) crypto = {data, base: root}
        cryptoStatus = order < 0 ? 'Bundled report is newer' : refreshed
    }).catch(() => { cryptoStatus = fallback }).finally(renderCrypto)

    read('world-time-help-qa.json').then(data => {
        if ((data.schemaVersion ?? 1) !== 1 || !['unit','web','jvm','appium'].every(key => data.suites?.[key]) || !Number.isFinite(Date.parse(data.date))) throw Error('Invalid report')
        if (Date.parse(data.date) >= Date.parse(world.date)) {
            worldStatus = refreshed
            world = data
        } else worldStatus = 'Bundled report is newer'
    }).catch(() => { worldStatus = fallback }).finally(renderWorld)

    read(waveviaReport).then(data => {
        if (!validBrowserReport(data) || !/^[a-f0-9]{40}$/.test(data.commit)) throw Error('Invalid report')
        if (Date.parse(data.date) < Date.parse(document.querySelector('#wavevia-qa time').dateTime)) {
            waveviaStatus = 'Bundled report is newer'
            return
        }
        wavevia = data
        waveviaStatus = refreshed
    }).catch(() => { waveviaStatus = fallback }).finally(renderWavevia)
})()
