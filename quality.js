/* Render the most recent published Crypto Price Trail regression, including failed jobs. */
(() => {
  const root = 'https://darkocvetkovic.github.io/crypto-price-trail/reports/'
  const host = document.querySelector('#reports .evidence')
  const tools = {cypress:'Cypress', playwright:'Playwright', selenium:'Selenium', jmeter:'JMeter'}
  const labels = {
    en:['Pass','Fail','Cancelled','Skipped','Unavailable','requests','errors','expected','flaky','skipped','lines','CI run','selected frontend modules'],
    'sr-Latn':['Prošlo','Pad','Otkazano','Preskočeno','Nedostupno','zahteva','grešaka','očekivanih','nestabilnih','preskočenih','linija','CI izvršavanje','odabrani frontend moduli'],
    pt:['Aprovado','Falhou','Cancelado','Ignorado','Indisponível','requisições','erros','esperados','instáveis','ignorados','linhas','Execução CI','módulos frontend selecionados'],
    es:['Correcto','Falló','Cancelado','Omitido','No disponible','solicitudes','errores','esperados','inestables','omitidos','líneas','Ejecución CI','módulos frontend seleccionados'],
    de:['Bestanden','Fehlgeschlagen','Abgebrochen','Übersprungen','Nicht verfügbar','Anfragen','Fehler','erwartet','instabil','übersprungen','Zeilen','CI-Lauf','ausgewählte Frontend-Module'],
    ja:['成功','失敗','キャンセル','スキップ','取得不可','リクエスト','エラー','期待どおり','不安定','スキップ','行','CI実行','対象フロントエンドモジュール'],
    fr:['Réussi','Échec','Annulé','Ignoré','Indisponible','requêtes','erreurs','conformes','instables','ignorés','lignes','Exécution CI','modules frontend sélectionnés'],
    'zh-Hans':['通过','失败','已取消','已跳过','暂无数据','请求','错误','符合预期','不稳定','跳过','行','CI 运行','指定前端模块']
  }
const evidenceCopy = {
  en: [
    'I built the automated checks for Crypto Price Trail, a cryptocurrency tracker. They follow a user from sign-in to a recorded trade, verify that only the owner can edit a transaction, and check that price updates resume after a data outage.',
    'CI suites passed', 'Browser checks with expected outcomes', 'Median API response', 'Browser workflows and API data', 'Chromium, Firefox and WebKit', 'Java browser regression', 'API load baseline',
  ],
  'sr-Latn': [
    'Za Crypto Price Trail, aplikaciju za praćenje kriptovaluta, napravio sam automatizovane provere. Prate korisnika od prijave do evidentirane trgovine, proveravaju da samo vlasnik može da izmeni transakciju i da se cene osveže nakon prekida izvora podataka.',
    'Uspešni CI paketi', 'Provere u pregledačima sa očekivanim ishodom', 'Medijana odziva API-ja', 'Tokovi u pregledaču i API podaci', 'Chromium, Firefox i WebKit', 'Regresija u pregledaču kroz Javu', 'Osnovni test opterećenja API-ja',
  ],
  pt: [
    'Criei os testes automatizados do Crypto Price Trail, um rastreador de criptomoedas. Eles acompanham o usuário do login ao registro de uma operação, verificam que apenas o titular pode alterá-la e confirmam a recuperação dos preços após uma interrupção dos dados.',
    'Suítes de CI aprovadas', 'Verificações de navegador com resultado esperado', 'Resposta mediana da API', 'Fluxos no navegador e dados da API', 'Chromium, Firefox e WebKit', 'Regressão no navegador com Java', 'Carga de referência da API',
  ],
  es: [
    'Creé las pruebas automatizadas de Crypto Price Trail, un rastreador de criptomonedas. Siguen al usuario desde el acceso hasta el registro de una operación, verifican que solo el titular pueda editarla y comprueban la recuperación de precios tras un corte de datos.',
    'Conjuntos de CI aprobados', 'Pruebas de navegador con resultado esperado', 'Mediana de respuesta de la API', 'Flujos de navegador y datos de la API', 'Chromium, Firefox y WebKit', 'Regresión en navegador con Java', 'Prueba de carga de referencia',
  ],
  de: [
    'Für den Kryptotracker Crypto Price Trail habe ich automatisierte Tests entwickelt. Sie prüfen den Weg von der Anmeldung bis zum gebuchten Handel, die Eigentümerrechte beim Ändern von Transaktionen und die Kurserholung nach einem Ausfall der Datenquelle.',
    'Erfolgreiche CI-Testsuiten', 'Browserprüfungen mit erwartetem Ergebnis', 'Mediane API-Antwortzeit', 'Browserabläufe und API-Daten', 'Chromium, Firefox und WebKit', 'Browser-Regression mit Java', 'API-Lastmessung',
  ],
  ja: [
    '暗号資産トラッカーCrypto Price Trailの自動テストを構築しました。ログインから取引記録までの操作、所有者だけが取引を編集できること、データ配信の中断後に価格更新が再開することを検証しています。',
    '成功したCIスイート', '期待どおりの結果となったブラウザ検証', 'API応答時間の中央値', 'ブラウザ操作とAPIデータ', 'Chromium、Firefox、WebKit', 'Javaによるブラウザ回帰テスト', 'API基準負荷テスト',
  ],
  fr: [
    'J’ai conçu les tests automatisés de Crypto Price Trail, un outil de suivi des cryptomonnaies. Ils couvrent le parcours de la connexion à l’enregistrement d’une transaction, vérifient que seul son propriétaire peut la modifier et contrôlent la reprise des cours après une interruption des données.',
    'Suites CI réussies', 'Vérifications navigateur au résultat attendu', 'Réponse médiane de l’API', 'Parcours navigateur et données API', 'Chromium, Firefox et WebKit', 'Régression navigateur en Java', 'Charge de référence de l’API',
  ],
  'zh-Hans': [
    '我为加密货币跟踪工具 Crypto Price Trail 构建了自动化测试，覆盖从登录到交易记录的流程，验证只有所有者才能修改交易，并检查数据源中断后价格能否恢复更新。',
    '通过的 CI 套件', '结果符合预期的浏览器检查', 'API 响应时间中位数', '浏览器流程与 API 数据', 'Chromium、Firefox 和 WebKit', 'Java 浏览器回归测试', 'API 基准负载测试',
  ],
}

  let current = JSON.parse(document.getElementById("quality-snapshot").textContent)
  function node(tag,text){
    const el=document.createElement(tag)
    if(text!==undefined) el.textContent=text
    return el
  }
  function link(url,text){
    const el=node('a',text)
    el.href=url
    return el
  }
  function render(){
    if(!current) return
    const {data,base}=current
    const locale=document.documentElement.lang
    const t=labels[locale]||labels.en
    const status={success:t[0],failure:t[1],cancelled:t[2],skipped:t[3]}
    const stamp=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'}).format(new Date(data.date))
    const url='https://github.com/DarkoCvetkovic/crypto-price-trail/actions/runs/'+data.run+'/attempts/'+data.attempt
    const [intro,suitesLabel,browserLabel,medianLabel,...scope] = evidenceCopy[locale] || evidenceCopy.en
    const overview=node('div')
    overview.className='qa-overview'
    const lead=node('p',intro)
    const highlights=node('div')
    highlights.className='qa-highlights'
    const suiteNames=['cypress','playwright','selenium','jmeter','backend','frontend']
    const passed=suiteNames.filter(key=>data.suites[key].status==='success').length
    const pw=data.suites.playwright
    const loadTest=data.suites.jmeter
    function highlight(value,label,note,state){
      const tile=node('div')
      tile.dataset.state=state
      tile.append(node('span',label),node('strong',value),node('small',note))
      highlights.append(tile)
    }
    highlight(passed+' / '+suiteNames.length,suitesLabel,stamp,passed===suiteNames.length?'success':'attention')
    highlight(Number.isFinite(pw.expected)?pw.expected+' / '+pw.total:'—','Playwright · '+browserLabel,
      Number.isFinite(pw.flaky)?pw.flaky+' '+t[8]+' · '+pw.skipped+' '+t[9]:t[4],pw.status)
    highlight(Number.isFinite(loadTest.medianMs)?loadTest.medianMs+' ms':'—',medianLabel,
      Number.isFinite(loadTest.requests)?loadTest.requests+' '+t[5]+' · '+loadTest.errors+' '+t[6]:t[4],loadTest.status)
    overview.append(lead,highlights)
    const runs=node('div');runs.className='runpanel'
    runs.append(node('h3',message('Published executions')))
    for(const [index,[key,name]] of Object.entries(tools).entries()){
      const job=data.suites[key], row=node('div'), title=node('div'), metrics=node('div')
      row.className='run'
      title.append(node('strong',name),node('small',scope[index]))
      const outcome=node('small',status[job.status]||t[4]);outcome.className='qa-outcome';outcome.dataset.status=job.status
      if(key==='jmeter' && Number.isFinite(job.requests)){
        metrics.append(node('b',job.requests+' '+t[5]),node('small',job.errors+' '+t[6]+' · p50 '+job.medianMs+' ms'))
      }else if(Number.isFinite(job.total)){
        metrics.append(node('b',(job.expected??job.passed)+' / '+job.total))
        if(key==='playwright') metrics.append(node('small',t[7]+' · '+job.flaky+' '+t[8]+' · '+job.skipped+' '+t[9]))
      }else{metrics.append(node('small',t[4]))}
      metrics.append(outcome)
      row.append(title,metrics)
      if(job.report)row.append(link(base+key+'/',message('Report ↗')))
      runs.append(row)
    }
    const sources=node('div');sources.className='qa-sources'
    sources.append(link(url,t[11]+' #'+data.run+' ↗'),link('https://github.com/DarkoCvetkovic/crypto-price-trail/actions/workflows/daily-tests.yml',message('Browse execution history ↗')))
    runs.append(sources,node('small',data.branch+' · '+data.commit.slice(0,7)))
    const cov=node('div');cov.className='covpanel'
    cov.append(node('h3',message('Line coverage')))
    for(const [key,name] of [['backend','Spring Boot backend'],['frontend','Vue frontend']]){
      const job=data.suites[key]
      if(key==='frontend')cov.append(node('hr'))
      const badge=node('small',status[job.status]||t[4])
      badge.className='coverage-status'
      badge.dataset.status=job.status
      const heading=node('div')
      heading.className='coverage-heading'
      heading.append(node('strong',name),document.createTextNode(' '),badge)
      cov.append(heading)
      if(job.total>0){
        const meter=node('meter')
        meter.max=job.total;meter.value=job.covered;meter.setAttribute('aria-label',name)
        cov.append(node('b',new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1}).format(job.covered/job.total)),meter,
          node('p',job.covered+' / '+job.total+' '+t[10]+(key==='frontend'?' · '+t[12]:'')))
      }else{cov.append(node('p',t[4]))}
      const actions=node('div')
      actions.className='coverage-actions'
      if(job.report) actions.append(link(base+key+'/',message(key==='backend'?'Inspect JaCoCo coverage ↗':'Inspect Vitest coverage ↗')))
      if(actions.childElementCount) cov.append(document.createTextNode("\n"),actions)
    }
    host.replaceChildren(overview,runs,cov)
    document.querySelector('#reports .localnote')?.remove()
  }
  async function load(base){
    const resp=await fetch(base+'quality.json',{cache:'no-cache',signal:AbortSignal.timeout(8000)})
    if(!resp.ok)throw Error('Unpublished')
    const data=await resp.json()
    if(!Number.isSafeInteger(data.run)||!Number.isSafeInteger(data.attempt)||!Number.isFinite(Date.parse(data.date))||
       typeof data.branch!=='string'||typeof data.commit!=='string'||
       !['backend','frontend',...Object.keys(tools)].every(key=>data.suites?.[key]?.status))throw Error('Invalid report')
    return {data,base}
  }
  render()
  Promise.allSettled([load(root),load(root+'preview/')]).then(results=>{
    const published=results.filter(r=>r.status==='fulfilled').map(r=>r.value)
    current=[current,...published].sort((a,b)=>b.data.run-a.data.run||b.data.attempt-a.data.attempt)[0]
    render()
  })
  document.querySelector('#language').addEventListener('change',render)
})()
