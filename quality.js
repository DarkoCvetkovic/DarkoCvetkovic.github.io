/* Keep the dated HTML snapshot available while loading the latest reports. */
(() => {
    const root = 'https://darkocvetkovic.github.io/crypto-price-trail/reports/'
    let crypto = JSON.parse(document.getElementById('quality-snapshot').textContent)
    const snapshot = crypto.data
    const fixedMarketRelease = document.querySelector('#crypto-qa[data-market-release-report]')
    let world = JSON.parse(document.getElementById('world-snapshot').textContent)
    let cryptoStatus = 'Checking for a newer report'
    let worldStatus = cryptoStatus
    const fallback = 'Refresh failed · showing bundled report'
    const refreshed = 'Refresh complete'
    const dash = '—'
    const count = value => Number.isInteger(value) && value >= 0 ? value : dash

    function stamp(card, iso) {
        card.querySelector('time').textContent = new Intl.DateTimeFormat(document.documentElement.lang, {
            dateStyle: 'medium'
        }).format(new Date(iso))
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
    }

    function rate(passed, total) {
        return Number.isInteger(passed) && total > 0 ? Number((100 * passed / total).toFixed(1)) + '%' : dash
    }

    function renderCrypto() {
        if (fixedMarketRelease) return
        const card = document.getElementById('crypto-qa')
        const {
            data,
            base
        } = crypto
        const s = data.suites
        card.querySelector('.refresh').textContent = message(cryptoStatus)
        stamp(card, data.date)
        const load = card.querySelector('.load-row')
        const { requests, errors, medianMs, report } = s.jmeter
        const passedRequests = Number.isInteger(requests) && Number.isInteger(errors) && errors >= 0 && errors <= requests ? requests - errors : null
        cells(load, [count(requests) + ' ' + message('requests'), count(passedRequests), count(passedRequests === null ? null : errors), message('N/A'), rate(passedRequests, requests)])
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
            cover(bars[i], message(label) + ' · ' + count(job.covered) + ' / ' + count(job.total), job.total > 0 ? Number((100 * job.covered / job.total).toFixed(1)) : null)
            let report = bars[i].querySelector('a')
            if (!report) {
                report = document.createElement('a')
                bars[i].append(report)
            }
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
        for (const key of ['unit', 'jvm', 'appium']) {
            const row = card.querySelector(`[data-package-suite="${key}"]`)
            const job = world.suites[key] || {}
            const anchor = row.querySelector('a')
            if (job.report === false) anchor.removeAttribute('href')
            else anchor.href = 'https://darkocvetkovic.github.io/reports/world-time-help/' + key + '/'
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

    function renderWebSummary(card) {
        const results = Array.from(card.querySelectorAll('table tbody:first-of-type tr'))
            .filter(row => row.cells.length === 6)
            .map(row => Array.from(row.cells).slice(1, 5).map(cell => Number(cell.textContent)))
        if (!results.length || results.some(([total, passed, failed, skipped]) =>
            ![total, passed, failed, skipped].every(value => Number.isInteger(value) && value >= 0)
            || total === 0 || total !== passed + failed + skipped)) return
        const [total, passed, suites, skipped] = results.reduce((sum, [tests, pass, fail, skip]) =>
            [sum[0] + tests, sum[1] + pass, sum[2] + Number(fail === 0 && pass > 0), sum[3] + skip], [0, 0, 0, 0])
        card.querySelector('[data-web-suites] b').textContent = suites + ' / ' + results.length
        card.querySelector('[data-web-tests] b').textContent = passed + ' / ' + total
        const skipNote = card.querySelector('[data-web-skipped]')
        skipNote.lastElementChild.textContent = skipped
        skipNote.hidden = !skipped
    }

    function render() {
        for (const card of document.querySelectorAll('#reports .report-cards article')) renderWebSummary(card)
        renderCrypto();
        renderWorld()
    }
    render()
    document.getElementById('language').addEventListener('change', render)
    if (!fixedMarketRelease) Promise.allSettled([root, root + 'preview/'].map(async base => {
        const data = await read(base + 'quality.json')
        if ((data.schemaVersion ?? 1) !== 1 || !Number.isSafeInteger(data.run) || !Number.isFinite(Date.parse(data.date)) || !['backend', 'frontend', 'cypress', 'playwright', 'selenium', 'jmeter'].every(key => data.suites?.[key]?.status)) throw Error('Invalid report')
        return {
            data,
            base
        }
    })).then(results => {
        const received = results.filter(r => r.status === 'fulfilled').map(r => r.value)
        crypto = [...received, crypto].sort((a, b) => b.data.run - a.data.run || b.data.attempt - a.data.attempt)[0]
        cryptoStatus = !received.length ? fallback : crypto.data === snapshot ? 'Bundled report is newer' :
            received.length < results.length ? 'Updated · one report source unavailable' : refreshed
        renderCrypto()
    })
    read('world-time-help-qa.json').then(data => {
        if ((data.schemaVersion ?? 1) !== 1 || !['unit','web','jvm','appium'].every(key => data.suites?.[key]) || !Number.isFinite(Date.parse(data.date))) throw Error('Invalid report')
        if (Date.parse(data.date) >= Date.parse(world.date)) {
            worldStatus = refreshed
            world = data;
        } else worldStatus = 'Bundled report is newer'
        renderWorld()
    }).catch(() => { worldStatus = fallback; renderWorld() })
})()
