/* Keep the dated HTML snapshot available while loading the latest reports. */
(() => {
    let crypto = JSON.parse(document.getElementById('quality-snapshot').textContent)
    let world = JSON.parse(document.getElementById('world-snapshot').textContent)
    let wave = JSON.parse(document.getElementById('wavevia-snapshot').textContent)
    const checking = 'Checking for a newer report'
    let worldStatus = checking
    const browserSuites = ['playwright', 'cypress', 'selenium']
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
        const s = crypto.suites
        stamp(card, crypto.date)
        if (crypto.outcome) card.querySelector('time').append(' · ' + message(crypto.outcome))
        renderBrowser(card, s)
        const load = card.querySelector('.load-row')
        if (s.jmeter.report === false) load.querySelector('a').removeAttribute('href')
        const { requests, errors, medianMs } = s.jmeter
        const passedRequests = Number.isInteger(requests) && Number.isInteger(errors) && errors >= 0 && errors <= requests ? requests - errors : null
        cells(load, [Number.isInteger(requests) ? requests + ' ' + message('requests') : dash, count(passedRequests), count(passedRequests === null ? null : errors), message('N/A'), rate(passedRequests, requests)])
        load.querySelector('.median').textContent = Number.isFinite(medianMs) ? medianMs + ' ms · ' + message('Median response') : ''
        const loadSummary = card.querySelector('[data-load-summary] b')
        loadSummary.textContent = passedRequests === null ? dash : passedRequests + ' / ' + requests
        const bars = card.querySelectorAll('.cov')
        for (const [i, key, label] of [
                [0, 'backend', 'Backend lines'],
                [1, 'frontend', 'Selected frontend lines']
            ]) {
            const job = s[key]
            cover(bars[i], message(label) + ' · ' + count(job.covered) + ' / ' + count(job.total), Number.isInteger(job.covered) && job.total > 0 ? Number((100 * job.covered / job.total).toFixed(1)) : null)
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
        if (world.suites.cypress && world.suites.selenium) {
            renderBrowser(card, world.suites)
        } else renderTotals(card, [world.suites.web])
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

    function renderBrowser(card, suites) {
        for (const key of browserSuites) {
            const job = suites[key]
            const row = card.querySelector(`[data-suite="${key}"]`)
            if (job.report === false) row.querySelector('a').removeAttribute('href')
            else if (job.href && /^reports\/[a-z0-9-]+\/[a-z]+\/(?:[a-z]+\.html)?$/.test(job.href)) {
                row.querySelector('a').href = job.href
            }
            cells(row, [count(job.total), count(job.passed), count(job.failed), count(job.skipped), rate(job.passed, job.total)])
        }
        const jobs = browserSuites.map(key => suites[key])
        const passed = jobs.filter(job => job.status === 'success').length
        const summary = card.querySelector('[data-web-suites] b')
        if (summary) summary.textContent = passed + ' / ' + jobs.length
        renderTotals(card, jobs)
    }

    function render() {
        renderCrypto()
        renderWorld()
        if (wave) {
            const card = document.getElementById('wavevia-qa')
            stamp(card, wave.date)
            if (wave.outcome) card.querySelector('time').append(' · ' + message(wave.outcome))
            renderBrowser(card, wave.suites)
        }
    }

    for (const [project, id] of [['crypto-price-trail','crypto'], ['wavevia-radio','wavevia']]) {
        read('reports/' + project + '/quality.json').then(data => {
            const card = document.getElementById(id + '-qa')
            if (data.schemaVersion !== 1 || !browserSuites.every(k => data.suites?.[k])) return
            if (!(Date.parse(data.date) >= Date.parse(card.querySelector('time').dateTime))) return
            if (id === 'crypto') crypto = data
            else wave = data
            render()
        }).catch(() => {}) // Keep the dated snapshot if the network is unavailable.
    }
    render()
    document.getElementById('language').addEventListener('change', render)
    read('world-time-help-qa.json').then(data => {
        if ((data.schemaVersion ?? 1) !== 1 || !['unit','web','jvm','appium'].every(key => data.suites?.[key]) || !Number.isFinite(Date.parse(data.date))) throw Error('Invalid report')
        if (Date.parse(data.date) >= Date.parse(world.date)) {
            worldStatus = refreshed
            world = data
        } else worldStatus = 'Bundled report is newer'
    }).catch(() => { worldStatus = fallback }).finally(renderWorld)
})()
