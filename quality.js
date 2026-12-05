/* Keep the dated HTML snapshot available while loading the latest reports. */
(() => {
    const root = 'https://darkocvetkovic.github.io/crypto-price-trail/reports/'
    let crypto = JSON.parse(document.getElementById('quality-snapshot').textContent)
    const snapshot = crypto.data
    const verifiedPasses = new Map([[snapshot.run + ':' + snapshot.attempt, snapshot.suites.playwright.passed]])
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
        const card = document.getElementById('crypto-qa')
        const {
            data,
            base
        } = crypto
        const s = data.suites
        card.querySelector('.refresh').textContent = message(cryptoStatus)
        stamp(card, data.date)
        const metrics = card.querySelectorAll('.metric b')
        metrics[0].textContent = Object.values(s).filter(job => job.status === 'success').length + ' / 6'
        const browser = [s.cypress, s.playwright, s.selenium]
        const pwPassed = s.playwright.passed ?? verifiedPasses.get(data.run + ':' + data.attempt)
        metrics[1].textContent = Number.isInteger(pwPassed) ? pwPassed + ' / ' + s.playwright.total : message('Awaiting report')
        metrics[2].textContent = count(s.jmeter.requests)
        const rows = card.querySelectorAll('tbody tr')
        browser.forEach((job, i) => {
            const passed = i === 1 ? pwPassed : job.passed
            const pending = i === 1 && job.report && !verifiedPasses.has(data.run + ':' + data.attempt) ? message('Awaiting report') : dash
            cells(rows[i], [count(job.total), Number.isInteger(passed) ? passed : pending,
                count(job.failed ?? (job.total > 0 && job.total === passed ? 0 : null)),
                count(job.skipped ?? (job.total > 0 && job.total === passed ? 0 : null)),
                Number.isInteger(passed) ? rate(passed, job.total) : pending])
            if (job.report) {
                const key = ['cypress', 'playwright', 'selenium'][i]
                const link = document.createElement('a')
                link.href = base + key + '/'
                link.textContent = ['Cypress', 'Playwright', 'Selenium'][i]
                rows[i].cells[0].replaceChildren(link)
            } else {
                rows[i].cells[0].textContent = ['Cypress', 'Playwright', 'Selenium'][i]
            }
        })
        const load = card.querySelector('.load-row')
        const { requests, errors, medianMs, report } = s.jmeter
        const passedRequests = Number.isInteger(requests) && Number.isInteger(errors) && errors >= 0 && errors <= requests ? requests - errors : null
        cells(load, [count(requests) + ' ' + message('requests'), count(passedRequests), count(passedRequests === null ? null : errors), message('N/A'), rate(passedRequests, requests)])
        load.querySelector('.median').textContent = Number.isFinite(medianMs) ? medianMs + ' ms · ' + message('Median response') : ''
        const link = load.querySelector('a')
        if (report) link.href = base + 'jmeter/'
        else link.removeAttribute('href')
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
        const metrics = card.querySelectorAll('.metric b')
        const rows = card.querySelectorAll('tbody tr')
        const bars = card.querySelectorAll('.cov')
        for (const [i, key] of ['unit', 'web', 'jvm', 'appium'].entries()) {
            const job = world.suites[key] || {}
            const anchor = rows[i].querySelector('a')
            if (job.report === false) anchor.removeAttribute('href')
            else anchor.href = 'https://darkocvetkovic.github.io/reports/world-time-help/' + key + '/'
            metrics[i].textContent = count(job.total)
            cells(rows[i], [count(job.total), count(job.passed), count(job.failed), count(job.skipped), rate(job.passed, job.total)])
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

    async function countPlaywrightPasses(base, data) {
        const response = await fetch(base + 'playwright/index.html', {cache:'no-cache', signal:AbortSignal.timeout(15000)})
        if (!response.ok) throw Error('Playwright report unavailable')
        const html = await response.text()
        const match = html.match(/<template id="playwrightReportBase64">data:application\/zip;base64,([^<]+)<\/template>/)
        if (!match) throw Error('Playwright archive missing')
        const archive = fflate.unzipSync(Uint8Array.from(atob(match[1]), ch => ch.charCodeAt(0)), {
            filter: entry => /^(report|[a-f0-9]+)\.json$/.test(entry.name)
        })
        const readJson = name => JSON.parse(fflate.strFromU8(archive[name]))
        const summary = readJson('report.json')
        const tests = summary.files.flatMap(file => readJson(file.fileId + '.json').tests)
        if (tests.length !== data.suites.playwright.total || summary.stats.expected !== data.suites.playwright.expected)
            throw Error('Report metrics have changed')
        const current = await read(base + 'quality.json')
        if (current.run !== data.run || current.attempt !== data.attempt) throw Error('Report revision has changed')
        return tests.filter(test => test.results.at(-1)?.status === 'passed').length
    }
    function render() {
        renderCrypto();
        renderWorld()
    }
    render()
    document.getElementById('language').addEventListener('change', render)
    Promise.allSettled([root, root + 'preview/'].map(async base => {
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
        const {base,data} = crypto
        const key = data.run + ':' + data.attempt
        if (data.suites.playwright.report && !Number.isInteger(data.suites.playwright.passed) && !verifiedPasses.has(key)) {
            countPlaywrightPasses(base,data).then(passed => {
                verifiedPasses.set(key,passed)
                renderCrypto()
            }).catch(() => {
                verifiedPasses.set(key, null)
                const rows = document.querySelectorAll('#crypto-qa tbody tr')
                rows[1].cells[2].textContent = message('Open report')
                const link = rows[1].cells[0].querySelector('a')
                if (link) rows[1].cells[2].replaceChildren(Object.assign(link.cloneNode(false),{textContent:message('Open report')}))
                rows[1].cells[5].textContent = message('Unavailable')
                document.querySelectorAll('#crypto-qa .metric b')[1].textContent = message('Unavailable')
            })
        }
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