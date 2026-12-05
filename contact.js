const dialog = document.querySelector('#contact-dialog')
const form = document.querySelector('#message-form')
const delivery = document.querySelector('#delivery')
const send = document.querySelector('#submit-message')
const localPreview = ['localhost','127.0.0.1'].includes(location.hostname) && location.port === '5274'
const endpoint = localPreview ? 'http://127.0.0.1:5275/api/contact' : './api/contact'
const validationOnly = new URLSearchParams(location.search).get('contact') === 'test'
const configuredEndpoint = form.dataset.formspreeEndpoint
const formspree = /^https:\/\/formspree\.io\/f\/[a-zA-Z0-9]+$/.test(configuredEndpoint) &&
  configuredEndpoint === configuredEndpoint.trim() ? configuredEndpoint : null
let mode = 'offline'
let submission = 'idle'
function lockDraft(locked) {
  form.elements.firstName.readOnly = locked
  form.elements.email.readOnly = locked
  form.elements.message.readOnly = locked
  form.elements.topic.disabled = locked
  send.disabled = locked
}
const finish = document.querySelector('#finish-contact')
finish.onclick = () => dialog.close()
let widget
async function openContact() {
  if(dialog.open) return
  if (submission === 'accepted') {
    form.reset()
    submission = 'idle'
    dialog.classList.remove('confirmed')
    dialog.style.removeProperty('height')
    dialog.setAttribute('aria-labelledby', 'contact-title')
    finish.hidden = true
  }
  dialog.showModal()
  if (validationOnly) {
    form.hidden = false
    send.disabled = false
    send.textContent = message('Check form')
    delivery.textContent = message('Form preview · validation only. Nothing is sent or stored.')
    return
  }
  if (formspree) {
    mode = 'formspree'
    form.hidden = false
    document.querySelector('#contact-processor').hidden = false
    lockDraft(submission === 'pending')
    if (submission === 'idle') delivery.textContent = ''
    return
  }
  delivery.textContent = message('Direct messaging is unavailable right now. You can reach me on LinkedIn below.')
  if (!localPreview && form.dataset.sameOrigin !== 'true') return
  if (mode === 'direct') { delivery.textContent = ''; return }
  try {
    const response = await fetch(endpoint, {signal:AbortSignal.timeout(4000)})
    if (!response.ok) return
    const config = await response.json()
    if (!config.enabled) return
    if(localPreview && config.preview){mode='preview';form.hidden=false;send.disabled=false;delivery.textContent=message('Local preview: messages are saved on this computer.');return}
    if(!config.siteKey)return
    if (!window.turnstile) {
      await new Promise((resolve,reject) => {
        const script=document.createElement('script')
        script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.onload=resolve; script.onerror=reject; document.head.append(script)
      })
    }
    if(widget===undefined) widget=window.turnstile.render('#challenge',{sitekey:config.siteKey,action:'contact'})
    mode='direct';form.hidden=false;send.disabled=false;send.textContent=message('Send message');delivery.textContent=''
  } catch { send.disabled=true }
}
document.querySelector('nav a[href="#contact"]').onclick=e=>{e.preventDefault();openContact()}
document.querySelector('#close-contact').onclick=()=>dialog.close()
form.onsubmit=async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(form))
  if(!data.message.trim()||!data.firstName.trim()){delivery.textContent=message('Enter your name and message.');return}
  if (validationOnly) {
    delivery.textContent = message('Form is valid. Nothing was sent or stored.')
    return
  }
  if(mode==='offline'||send.disabled)return
  if (mode === 'formspree') {
    if (data._gotcha) {
      delivery.textContent = message('Submission blocked.')
      return
    }
    const payload = new FormData(form)
    const topics = ['QA opportunity', 'Collaboration', 'Project question', 'Other']
    const topic = topics.includes(data.topic) ? data.topic : 'Other'
    const reference = crypto.randomUUID().slice(-12)
    payload.set('subject', `Portfolio contact · ${topic} · ${reference}`)
    submission = 'pending'
    lockDraft(true)
    send.textContent = delivery.textContent = message('Submitting…')
    try {
      const response = await fetch(formspree, {
        method: 'POST', body: payload, headers: {Accept: 'application/json'},
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
      })
      if (response.status === 429) {
        delivery.textContent = message('Too many submissions. Please wait and try again.')
        return
      }
      if (!response.ok) throw Error()
      const result = await response.json()
      if (result.ok !== true) throw Error()
      submission = 'accepted'
      if (dialog.open) {
        dialog.style.height = dialog.getBoundingClientRect().height + 'px'
        dialog.classList.add('confirmed')
        dialog.setAttribute('aria-labelledby', 'delivery')
        delivery.textContent = message('Message sent')
        finish.hidden = false
        dialog.scrollTop = 0
        finish.focus()
      }
    } catch {
      delivery.textContent = message('Delivery could not be confirmed. Please try again or contact me on LinkedIn.')
    } finally {
      if (submission === 'pending') submission = 'idle'
      send.textContent = message('Send message')
      lockDraft(submission === 'accepted')
      if (dialog.open && (document.activeElement === document.body || document.activeElement === send)) {
        delivery.focus({preventScroll: true})
      }
    }
    return
  }
  const token=mode==='preview'?'':window.turnstile.getResponse(widget)
  if(mode==='direct'&&!token){delivery.textContent=message('Complete the verification first.');return}
  send.disabled=true
  try{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,lastName:'',website:'',token}),signal:AbortSignal.timeout(20000)})
    if(!r.ok||!(await r.json()).ok)throw Error()
    delivery.textContent=mode==='preview'?message('Thank you. Your message was saved in the local preview inbox.'):message('Thank you. Your message was accepted for delivery.');form.reset()
  }catch{delivery.textContent=message('Delivery could not be confirmed. Please try again or contact me on LinkedIn.')}
  finally{send.disabled=false;if(mode==='direct')window.turnstile.reset(widget)}
}

document.querySelector('#footer-contact').onclick = openContact

const infoDialog = document.querySelector('#footer-info')
let infoTrigger
function selectInfo(button) {
  const topic = button.dataset.info
  infoDialog.querySelector('#info-heading').textContent = button.textContent.trim()
  for (const panel of infoDialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== topic
  for (const tab of infoDialog.querySelectorAll('[data-info]')) tab.setAttribute('aria-pressed', String(tab.dataset.info === topic))
  infoDialog.scrollTop = 0
}
for (const button of document.querySelectorAll('[data-info]')) button.onclick = () => {
  if (!infoDialog.open) {
    infoTrigger = button
    infoDialog.showModal()
  }
  selectInfo(button)
  infoDialog.querySelector('#info-heading').focus({preventScroll:true})
}
infoDialog.querySelector('.info-head button').onclick = () => infoDialog.close()
infoDialog.onclose = () => infoTrigger?.focus({preventScroll:true})
infoDialog.querySelector('a').onclick = () => {
  infoTrigger = null
  infoDialog.close()
  requestAnimationFrame(() => document.querySelector('#reports').scrollIntoView())
}

if (validationOnly) openContact()
