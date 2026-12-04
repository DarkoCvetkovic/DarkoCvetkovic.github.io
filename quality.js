/* Keep the dated HTML snapshot available while loading the latest reports. */
(() => {
    const root = 'https://darkocvetkovic.github.io/crypto-price-trail/reports/'
    let crypto = JSON.parse(document.getElementById('quality-snapshot').textContent)
    const snapshot = crypto.data
    let world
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
        stamp(card, data.date)
        const metrics = card.querySelectorAll('.metric b')
        metrics[0].textContent = Object.values(s).filter(job => job.status === 'success').length + ' / 6'
        const browser = [s.cypress, s.playwright, s.selenium]
        metrics[1].textContent = browser.every(job => Number.isInteger(job.total)) ? browser.reduce((sum, job) => sum + job.total, 0) : dash
        metrics[2].textContent = count(s.jmeter.requests)
        const rows = card.querySelectorAll('tbody tr')
        browser.forEach((job, i) => {
            const saved = data.run === snapshot.run && data.attempt === snapshot.attempt ? snapshot.suites.playwright.passed : null
            const passed = job.passed ?? (i === 1 ? saved : null)
            const expectedOnly = i === 1 && !Number.isInteger(passed) && Number.isInteger(job.expected)
            cells(rows[i], [count(job.total), expectedOnly ? job.expected + " (" + message("Expected outcomes") + ")" : count(passed), count(job.skipped ?? (job.total > 0 && job.total === job.passed ? 0 : null)), expectedOnly ? rate(job.expected, job.total) + " (" + message("Expected outcomes") + ")" : rate(passed, job.total)])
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
        const load = card.querySelector('.load-report')
        const values = load.querySelectorAll('dd')
        values[0].textContent = count(s.jmeter.requests)
        values[1].textContent = count(s.jmeter.errors)
        values[2].textContent = Number.isFinite(s.jmeter.medianMs) ? s.jmeter.medianMs + ' ms' : dash
        const link = load.querySelector('a')
        if (s.jmeter.report) link.href = base + 'jmeter/'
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
        stamp(card, world.date)
        if (world.outcome) card.querySelector('time').append(' · ' + message(world.outcome))
        const metrics = card.querySelectorAll('.metric b')
        const rows = card.querySelectorAll('tbody tr')
        const bars = card.querySelectorAll('.cov')
        for (const [i, key] of ['unit', 'web', 'jvm', 'appium'].entries()) {
            const job = world.suites[key] || {}
            metrics[i].textContent = count(job.total)
            cells(rows[i], [count(job.total), count(job.passed), count(job.skipped), rate(job.passed, job.total)])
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

    function render() {
        renderCrypto();
        renderWorld()
    }
    render()
    document.getElementById('language').addEventListener('change', render)
    Promise.allSettled([root, root + 'preview/'].map(async base => {
        const data = await read(base + 'quality.json')
        if (!Number.isSafeInteger(data.run) || !Number.isFinite(Date.parse(data.date)) || !['backend', 'frontend', 'cypress', 'playwright', 'selenium', 'jmeter'].every(key => data.suites?.[key]?.status)) throw Error('Invalid report')
        return {
            data,
            base
        }
    })).then(results => {
        crypto = [crypto, ...results.filter(r => r.status === 'fulfilled').map(r => r.value)].sort((a, b) => b.data.run - a.data.run || b.data.attempt - a.data.attempt)[0]
        renderCrypto()
    })
    read('world-time-help-qa.json').then(data => {
        if (data.suites && Number.isFinite(Date.parse(data.date))) {
            world = data;
            renderWorld()
        }
    }).catch(() => {})
})()