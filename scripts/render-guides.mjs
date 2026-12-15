// Requires a Chromium browser listening on localhost:9223 (DevTools protocol).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
const root = fileURLToPath(new URL('../', import.meta.url))
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (!/^\/guides\/[a-z0-9/.-]+$/.test(path) || path.includes('..')) { res.writeHead(404).end(); return }
  try { res.setHeader('Content-Type', path.endsWith('.png') ? 'image/png' : path.endsWith('.woff2') ? 'font/woff2' : 'text/html; charset=utf-8'); res.end(readFileSync(`${root}public${path}`)) }
  catch { res.writeHead(404).end() }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const tabs = await (await fetch('http://127.0.0.1:9223/json')).json()
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map()
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result) }
})
function send(method, params = {}) { return new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })) }) }
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1250, deviceScaleFactor: 1, mobile: false })
mkdirSync(`${root}output/guide-previews`, { recursive: true })
for (const name of ['arkham-roles-et-guide', 'arkham-roles', 'arkham-guide-joueurs']) {
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/guides/${name}.html` })
  await new Promise(resolve => setTimeout(resolve, 900))
  const check = await send('Runtime.evaluate', { expression: `(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode())); return [...document.querySelectorAll('.sheet')].map(s=>({height:s.clientHeight,scroll:s.scrollHeight,contentBottom:Math.max(...[...s.children].filter(c=>c.tagName!=='FOOTER').map(c=>c.getBoundingClientRect().bottom)),footerTop:s.querySelector('footer').getBoundingClientRect().top,roles:s.querySelectorAll('.role').length}))})()`, awaitPromise: true, returnByValue: true })
  if (check.exceptionDetails) throw new Error(JSON.stringify(check.exceptionDetails))
  if (check.result.value.length !== (name === 'arkham-roles-et-guide' ? 2 : 1)) throw new Error(`Pages manquantes : ${name}`)
  console.log(name, check.result.value)
  for (const page of check.result.value) if (page.scroll > page.height || page.contentBottom > page.footerTop - 8) throw new Error(`Débordement : ${name}`)
  // Rasterisation à plus de 450 dpi pour les emblèmes de 13 mm du PDF.
  // Les PNG sources et la version HTML conservent leur résolution originale.
  await send('Runtime.evaluate', { expression: `(async()=>{for(const img of document.images){if(Math.max(img.naturalWidth,img.naturalHeight)<=256)continue;const canvas=document.createElement('canvas');const ratio=256/Math.max(img.naturalWidth,img.naturalHeight);canvas.width=Math.round(img.naturalWidth*ratio);canvas.height=Math.round(img.naturalHeight*ratio);const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,canvas.width,canvas.height);img.src=canvas.toDataURL('image/png');await img.decode()}})()`, awaitPromise: true })
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 })
  writeFileSync(`${root}public/guides/${name}.pdf`, Buffer.from(pdf.data, 'base64'))
  if (name !== 'arkham-roles-et-guide') {
    await send('Runtime.evaluate', { expression: `document.querySelector('.toolbar').style.display='none'; window.scrollTo(0,0)` })
    const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    writeFileSync(`${root}output/guide-previews/${name}.png`, Buffer.from(png.data, 'base64'))
    const economy = await send('Runtime.evaluate', { expression: `document.body.classList.add('economy'); ({background:getComputedStyle(document.querySelector('.sheet')).backgroundImage,ink:document.querySelector('.banner strong') ? getComputedStyle(document.querySelector('.banner strong')).color : null})`, returnByValue: true })
    if (economy.result.value.background !== 'none' || (economy.result.value.ink && economy.result.value.ink !== 'rgb(36, 69, 54)')) throw new Error('Contraste du mode fond blanc incorrect')
  }
}
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/guides/emblemes.html` })
await new Promise(resolve => setTimeout(resolve, 600))
const gallery = await send('Runtime.evaluate', { expression: `(async()=>{await Promise.all([...document.images].map(i=>i.decode()));return {height:document.documentElement.scrollHeight,count:document.querySelectorAll('article').length}})()`, awaitPromise: true, returnByValue: true })
if (gallery.exceptionDetails || gallery.result.value.count !== 22) throw new Error('Galerie incomplète')
const galleryPng = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1200, height: gallery.result.value.height, scale: 1 } })
writeFileSync(`${root}output/guide-previews/emblemes.png`, Buffer.from(galleryPng.data, 'base64'))
ws.close()
server.close()
