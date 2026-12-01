/* Render the most recent published CoinPulse regression, including failed jobs. */
(() => {
  const root = 'https://darkocvetkovic.github.io/coinpulse/reports/'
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
  let current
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
    const url='https://github.com/DarkoCvetkovic/coinpulse/actions/runs/'+data.run+'/attempts/'+data.attempt
    const runs=node('div');runs.className='runpanel'
    runs.append(node('h3',message('Published executions')),node('small',stamp+' · '+data.branch+' · '+data.commit.slice(0,7)))
    for(const [key,name] of Object.entries(tools)){
      const job=data.suites[key], row=node('div'), title=node('div'), metrics=node('div')
      row.className='run'
      title.append(node('strong',name),node('small',status[job.status]||t[4]))
      if(key==='jmeter' && Number.isFinite(job.requests)){
        metrics.append(node('b',job.requests+' '+t[5]),node('small',job.errors+' '+t[6]+' · p50 '+job.medianMs+' ms'))
      }else if(Number.isFinite(job.total)){
        metrics.append(node('b',(job.expected??job.passed)+' / '+job.total))
        if(key==='playwright') metrics.append(node('small',t[7]+' · '+job.flaky+' '+t[8]+' · '+job.skipped+' '+t[9]))
      }else{metrics.append(node('small',t[4]))}
      row.append(title,metrics)
      if(job.report)row.append(link(base+key+'/',message('Report ↗')))
      runs.append(row)
    }
    runs.append(link(url,t[11]+' #'+data.run+' ↗'),node('br'),link('https://github.com/DarkoCvetkovic/coinpulse/actions/workflows/daily-tests.yml',message('Browse execution history ↗')))
    const cov=node('div');cov.className='covpanel'
    cov.append(node('small',stamp),node('h3',message('Line coverage')))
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
    host.replaceChildren(runs,cov)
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
  Promise.allSettled([load(root),load(root+'preview/')]).then(results=>{
    const published=results.filter(r=>r.status==='fulfilled').map(r=>r.value)
    current=published.sort((a,b)=>b.data.run-a.data.run||b.data.attempt-a.data.attempt)[0]
    render()
  })
  document.querySelector('#language').addEventListener('change',render)
})()
