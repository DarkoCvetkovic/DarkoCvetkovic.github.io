const languages = [['sr-Latn','Srpski (latinica)'],['pt','Português'],['en','English'],['es','Español'],['de','Deutsch'],['ja','日本語'],['fr','Français'],['zh-Hans','简体中文']]
const selector = document.querySelector('#language')
for (const [code, name] of languages) selector.add(new Option(name, code))
const savedLanguage = 'portfolio-language'
function initialLanguage() {
  try {
    const saved = localStorage.getItem(savedLanguage)
    if (languages.some(([code]) => code === saved)) return saved
  } catch {}
  for (const tag of navigator.languages || []) {
    try {
      const locale = new Intl.Locale(tag)
      if (locale.language === 'sr') return 'sr-Latn'
      if (locale.language === 'zh' && locale.maximize().script === 'Hans') return 'zh-Hans'
      if (languages.some(([code]) => code === locale.language)) return locale.language
    } catch {}
  }
  return ({'Asia/Shanghai':'zh-Hans','Asia/Urumqi':'zh-Hans','Asia/Tokyo':'ja','Europe/Belgrade':'sr-Latn','Europe/Lisbon':'pt','America/Sao_Paulo':'pt','Europe/Berlin':'de','Europe/Paris':'fr','Europe/Madrid':'es'})[Intl.DateTimeFormat().resolvedOptions().timeZone] || 'en'
}
const keys = ['sr-Latn','pt','es','de','ja','fr','zh-Hans']
const entries = []
function message(en) {
  const lang = selector.value
  return lang === 'en' ? en : translations[en]?.[keys.indexOf(lang)] ?? en
}
function bind(el, property, original) {
  if (original && translations[original]) entries.push({el,property,original})
}
const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
while (textWalker.nextNode()) {
  const node = textWalker.currentNode
  if (node.parentElement.closest('script,style,#language')) continue
  bind(node, 'nodeValue', node.nodeValue.trim().replace(/\s+/g,' '))
}
for (const el of document.querySelectorAll('[aria-label],[alt]')) {
  for (const attr of ['aria-label','alt']) bind(el,attr,el.getAttribute(attr))
}
function applyLanguage(lang) {
  selector.value = lang
  document.documentElement.lang = lang
  for (const {el,property,original} of entries) {
    if (property === 'nodeValue') el.nodeValue = ' ' + message(original) + ' '
    else el.setAttribute(property,message(original))
  }
  document.title = 'Darko Cvetković | ' + message('QA Automation Lead')
}
applyLanguage(initialLanguage())
selector.onchange = () => {
  applyLanguage(selector.value)
  try {localStorage.setItem(savedLanguage,selector.value)} catch {}
}
