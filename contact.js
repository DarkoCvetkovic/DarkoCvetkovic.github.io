const dialog = document.querySelector('#contact-dialog')
const form = document.querySelector('#message-form')
const delivery = document.querySelector('#delivery')
const send = document.querySelector('#submit-message')
const localPreview = ['localhost','127.0.0.1'].includes(location.hostname) && location.port === '5274'
const endpoint = localPreview ? 'http://127.0.0.1:5275/api/contact' : './api/contact'
const validationOnly = new URLSearchParams(location.search).get('contact') === 'test'
let mode = 'offline'
let widget
async function openContact() {
  if(dialog.open) return
  dialog.showModal()
  if (validationOnly) {
    form.hidden = false
    send.disabled = false
    send.textContent = message('Check form')
    delivery.textContent = message('Form preview · validation only. Nothing is sent or stored.')
    return
  }
  delivery.textContent = message('Direct messaging is unavailable right now. You can reach me on LinkedIn below.')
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
