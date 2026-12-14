import {
  h,
  $,
  s,
  reset,
  icon,
  brand,
  roles,
  admin,
  operator,
  onDuty,
  request,
  coverage,
  btn,
  errorBox,
  date,
  options,
  answers,
  dispositions,
  note,
  head,
  empty,
} from './base.js'
import { operations, systemStatus } from './operations.js'
import { adminView, accountForm, submit } from './admin.js'

const app = $('#app'),
  dialog = $('#dialog'),
  mobile = matchMedia('(max-width: 880px)')
const routes = {
  alertas: ['Alertas', 'alert'],
  eventos: ['Eventos', 'history'],
  estado: ['Estado', 'pulse'],
  sitio: ['Sitio', 'site'],
  camaras: ['Cámaras', 'camera'],
  equipo: ['Equipo', 'users'],
  piloto: ['Métricas', 'chart'],
  auditoria: ['Auditoría', 'book'],
  inicio: ['Configuración inicial', 'site'],
  mas: ['Más', 'more'],
}
const groups = () => [
  ['Operación', ['alertas', 'eventos', 'estado']],
  ['Administración', admin() ? (s.site ? ['sitio', 'camaras', 'equipo'] : ['inicio']) : []],
  ['Evaluación', operator() && !admin() ? [] : ['piloto', 'auditoria']],
]
const allowed = () => [...groups().flatMap((g) => g[1]), 'mas', ...(admin() ? ['inicio'] : [])]
let timer,
  notice,
  version = 0,
  mediaURL,
  busy = false,
  delay = 3000
function toast(text) {
  clearTimeout(notice)
  $('#toast').textContent = text
  notice = setTimeout(() => ($('#toast').textContent = ''), 4200)
}
function dismiss() {
  if (dialog.open) dialog.close()
  const player = dialog.querySelector('video')
  if (player) {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  if (mediaURL) URL.revokeObjectURL(mediaURL)
  mediaURL = null
  dialog.replaceChildren()
}
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  if (!busy) dismiss()
})
function login(message = '') {
  version++
  clearTimeout(timer)
  s.controller.abort()
  dismiss()
  reset()
  busy = false
  toast('')
  history.replaceState(null, '', location.pathname)
  document.title = 'Ingresar · AIGuard'
  app.innerHTML = h`<div class="login"><div class="cover">
    ${brand}<div class="art" aria-hidden="true"></div>
    <div class="caption">${icon('lock')} Procesamiento local</div></div>
    <main><form id="login" class="form" autocomplete="off">
      ${brand}<h1>Ingresá a AIGuard</h1>
      <p>Usá tu clave personal para abrir el panel de vigilancia.</p>
      <label>Clave de acceso<span class="password"><input id="token" name="token" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" required>
      <button type="button" data-act="eye" aria-label="Mostrar clave">${icon('eye')}</button></span></label>
      ${errorBox}<button class="primary" type="submit">Ingresar ${icon('arrow')}</button>
      <details><summary>¿Cómo obtengo mi clave?</summary>
      <p>Pedile un acceso al administrador del sitio. Si es la primera instalación, generá la clave en el servidor con <code>python -m aiguard.db bootstrap</code>.</p></details>
    </form></main></div>`
  if (message) showError(message)
}
function showError(message, form = $(dialog.open ? 'dialog form' : '#app form')) {
  const box = form?.querySelector('.error')
  if (!box) return toast(message)
  box.hidden = false
  box.textContent = message
}
function link(route) {
  const [text, sym] = routes[route]
  return h`<a href="#/${route}" data-route="${route}">${icon(sym)}${text}
    ${route === 'alertas' && h`<span class="count"></span>`}</a>`
}
function menu(more = false) {
  return h`${groups()
    .slice(more ? 1 : 0)
    .map(
      ([label, pages]) =>
        pages.length > 0 &&
        h`<div class="navgroup">
    <strong>${label}</strong>${pages.map(link)}</div>`,
    )}
    <div class="profile"><span class="avatar">${s.user.name.slice(0, 2).toUpperCase()}</span>
    <div><b>${s.user.name}</b><small>${roles[s.user.role]}</small></div>
    <button type="button" class="logout" data-act="logout" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('exit')}</button></div>`
}
function shell() {
  app.innerHTML = h`<div class="workspace">
    <aside>${brand}<nav>${menu()}</nav></aside>
    <div class="canvas">
      <header><div class="place">${icon('site')}<b id="place"></b></div>
      <a id="connection" href="#/estado"></a></header>
      <div id="warning" role="status"></div>
      <main id="main"></main></div>
    <nav class="bottom">${['alertas', 'eventos', 'estado', 'mas'].map(link)}</nav>
    <div class="sr" id="announcer" aria-live="polite"></div>
    </div>`
}
function chrome() {
  const problem = coverage(),
    total = s.queue.filter((x) => x.state === 'open').length
  $('#place').textContent = s.site?.name || 'AIGuard'
  $('#connection').innerHTML = h`<i class="dot ${problem ? 'caution' : ''}"></i>
    ${s.offline ? 'Desconectado' : problem ? 'Revisar estado' : 'En línea'} <time>${date(s.status?.time, 'time')}</time>`
  const show = problem && (s.offline || (onDuty() && ['alertas', 'eventos'].includes(s.page)))
  const warning = show
    ? String(
        note(
          problem + '. Última consulta ' + date(s.status?.time) + '. Revisá la cobertura en Estado.',
          'warn',
        ),
      )
    : ''
  if ($('#warning').dataset.msg !== warning) {
    $('#warning').dataset.msg = warning
    $('#warning').innerHTML = warning
  }
  document.querySelectorAll('.count').forEach((el) => (el.textContent = total || ''))
  document.querySelectorAll('[data-route]').forEach((el) => {
    const route = el.dataset.route
    const more = route === 'mas' && !['eventos', 'alertas', 'estado'].includes(s.page)
    if (route === s.page || more) el.setAttribute('aria-current', 'page')
    else el.removeAttribute('aria-current')
  })
}
function paint() {
  chrome()
  const main = $('#main')
  const old = $('.items')?.scrollTop || 0
  const focus = document.activeElement
  const key = main.contains(focus)
    ? focus.id
      ? '#' + focus.id
      : focus.dataset.row
        ? '[data-row="' + focus.dataset.row + '"]'
        : focus.dataset.act
          ? '[data-act="' + focus.dataset.act + '"][data-id="' + (focus.dataset.id || '') + '"]'
          : null
    : null
  main.innerHTML =
    s.page === 'mas'
      ? h`${head('Más')}<nav class="extra">${menu(true)}</nav>`
      : s.page === 'estado'
        ? systemStatus()
        : ['eventos', 'alertas'].includes(s.page)
          ? operations()
          : adminView()
  main.dataset.page = s.page
  main.dataset.case = s.id || ''
  if ($('.items')) $('.items').scrollTop = old
  if (key) main.querySelector(key)?.focus({ preventScroll: true })
}
const queuePage = () => s.page === 'alertas' || s.page === 'eventos'
async function allAlerts(state) {
  const rows = []
  let cursor = ''
  while (true) {
    const batch = await request('events?limit=100&state=' + state + cursor)
    rows.push(...batch)
    if (batch.length < 100) return rows
    cursor = '&before=' + batch.at(-1).id
  }
}
function historyPage(before) {
  const query = new URLSearchParams({ limit: 30 })
  if (s.filter) query.set('state', s.filter)
  if (s.camera) query.set('camera', s.camera)
  if (before) query.set('before', before)
  return request('events?' + query)
}
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(() => sync(!!s.retry), delay)
}
async function sync(full = true, more = false, restore = 0) {
  if (!s.user) return
  clearTimeout(timer)
  const current = ++version
  const snapshot = () => JSON.stringify([s.offline, coverage(), s.cams, s.queue, s.detail, s.first])
  const previous = snapshot()
  try {
    const jobs = {
      status: request('status'),
      cams: request('cameras'),
      site: request('site'),
      open: allAlerts('open'),
      taken: allAlerts('taken'),
    }
    if (s.id) jobs.detail = request('events/' + s.id)
    if (s.page === 'alertas' && s.first) jobs.latest = request('events?limit=1')
    if (full) {
      if (s.page === 'eventos') jobs.history = historyPage(more ? s.history.at(-1)?.id : null)
      if (s.page === 'equipo') jobs.users = request('users')
      if (s.page === 'auditoria')
        jobs.audit = request('audit?limit=40' + (more ? '&before=' + s.audit.at(-1).id : ''))
      if (s.page === 'piloto') jobs.metrics = request('metrics')
    }
    const responses = await Promise.all(Object.values(jobs))
    if (current !== version) return
    const values = Object.fromEntries(Object.keys(jobs).map((k, i) => [k, responses[i]]))
    const { open, taken, latest, ...updates } = values
    const queue = [...new Map([...open, ...taken].map((r) => [r.id, r])).values()]
    if (
      queue.some(
        (r) => r.state === 'open' && !s.queue.some((o) => o.id === r.id && o.alert_at === r.alert_at),
      )
    ) {
      $('#announcer').textContent = 'Hay nuevas alertas sin tomar.'
    }
    if (latest?.length) s.first = false
    if (updates.history) {
      s.more = updates.history.length === 30
      if (more) updates.history = [...s.history, ...updates.history]
      while (s.more && updates.history.length < restore) {
        const next = await historyPage(updates.history.at(-1).id)
        if (version !== current) return
        updates.history.push(...next)
        s.more = next.length === 30
      }
    }
    if (updates.audit) {
      s.moreAudit = updates.audit.length === 40
      if (more) updates.audit = [...s.audit, ...updates.audit]
    }
    Object.assign(s, updates, { queue, offline: false })
    if (s.page === 'eventos' && s.detail) s.history = s.history.map((r) => (r.id === s.id ? s.detail : r))
    delay = 3000
    if (full || s.page === 'estado' || (queuePage() && previous !== snapshot())) paint()
    else chrome()
  } catch (e) {
    if (current !== version) return
    if (e.status === 401) return login(e.message)
    if (e.status === 404 && s.id) {
      toast(e.message)
      return go(s.page)
    }
    if (e.status === 403) {
      toast(e.message)
      return go('alertas')
    }
    s.offline = true
    delay = Math.min(30000, delay * 2)
    chrome()
    const last = $('#main').dataset
    const same = last.page === s.page && last.case === String(s.id || '') && $('.operation')
    if (full) s.retry = true
    if (same || (s.page === 'estado' && s.status)) paint()
    else if (full)
      $('#main').innerHTML =
        h`${empty('pulse', 'No se pudo actualizar', e.message)}${btn('refresh', 'Reintentar', '', 'refresh')}`
  } finally {
    if (current === version) {
      if (!s.offline) s.retry = false
      schedule()
    }
  }
}
function go(path) {
  const hash = '#/' + path
  if (location.hash === hash) return route()
  location.hash = hash
}
async function route() {
  if (!s.user) return
  dismiss()
  const [page, id] = location.hash.slice(2).split('/')
  if (!allowed().includes(page)) return go('alertas')
  const back = s.page === page && s.id && !id
  if (s.page === page && !s.id && id) {
    s.scroll = window.scrollY
    s.listLength = s.history.length
  }
  if (page !== s.page) s.scroll = 0
  if (s.page !== page) s.preview = null
  s.page = page
  s.id = queuePage() && /^[1-9][0-9]{0,15}$/.test(id) ? Number(id) : null
  s.detail = null
  s.checks = null
  s.edit = page === 'inicio' && s.site ? s.cams.find((c) => !c.enabled)?.name || '' : null
  document.title = routes[page][0] + ' · AIGuard'
  if (!queuePage() || !$('.operation')) $('#main').innerHTML = h`<p class="loading">Actualizando…</p>`
  await sync(true, false, back ? s.listLength : 0)
  if (s.page !== page) return
  if (mobile.matches || !id) window.scrollTo(0, back ? s.scroll : 0)
  if (!back) $('h1')?.focus({ preventScroll: true })
}
window.addEventListener('hashchange', route)
window.addEventListener('pagehide', () => login())
window.addEventListener('online', () => {
  if (s.user) sync(!!s.retry)
})
function modal(title, content, action = '', label = '', id = '') {
  dismiss()
  dialog.innerHTML = h`<div class="line"><h2 id="question">${title}</h2>
    <button aria-label="Cerrar" type="button" class="quiet" data-act="dismiss">${icon('close')}</button></div>
    <form class="form" id="confirm" data-command="${action}" data-id="${id}">${content}${errorBox}
    ${action && h`<div class="actions">${btn('dismiss', 'Cancelar', 'quiet')}${submit(label)}</div>`}</form>`
  dialog.showModal()
  dialog.querySelector('input,select')?.focus()
}
function choose(title, name, items) {
  return h`<label>${title}<select name="${name}" required><option value="">Elegí una opción</option>${options(items, '')}</select></label>`
}
function editCam(name) {
  s.edit = name
  s.checks = null
  paint()
  window.scrollTo(0, 0)
}
function cameraPayload(c, enabled) {
  return { title: c.title, inside: c.inside, wall: c.wall, enabled }
}
async function check() {
  const checks = await request('checks')
  s.checks = checks
  s.checked = Date.now() / 1000
  paint()
  $('.panel + .panel')?.scrollIntoView({ block: 'nearest' })
}
async function showClip(id) {
  modal('Grabación #' + id, h`<p>Obteniendo evidencia…</p>`)
  const pending = dialog.querySelector('form')
  try {
    const blob = await request('events/' + id + '/clip')
    if (!pending.isConnected) return
    mediaURL = URL.createObjectURL(blob)
    pending.innerHTML = h`<video controls playsinline preload="metadata" controlslist="nodownload" aria-label="Grabación del evento"></video>${errorBox}`
    const video = pending.querySelector('video')
    video.onerror = () => {
      if (pending.isConnected) showError('Este navegador no puede reproducir el formato de la cámara.')
    }
    video.src = mediaURL
  } catch (e) {
    if (!pending.isConnected) return
    if (e.status === 401) return login(e.message)
    if (pending.isConnected)
      pending.innerHTML = h`<p>${e.message}</p>${![403, 404, 410].includes(e.status) && btn('clip', 'Reintentar', '', 'refresh', id)}`
  }
}
async function mutate(path, method, data, message) {
  const result = await request(path, method, data)
  dismiss()
  await sync()
  if (s.user) toast(message)
  return result
}
async function command(action, id, data) {
  const event = 'events/' + id + '/'
  if (action === 'take' || action === 'release' || action === 'close') {
    if (action === 'take' && s.page === 'alertas') s.tab = 'taken'
    if (action === 'release') s.tab = 'open'
    await mutate(
      event + action,
      'POST',
      data,
      { take: 'Alerta a tu cargo.', release: 'Alerta liberada.', close: 'Alerta resuelta.' }[action],
    )
    if (!s.id && s.user && queuePage()) go(s.page + '/' + id)
  }
  if (action === 'label') await mutate(event + 'label', 'PUT', data, 'Etiqueta guardada.')
  if (action === 'pause' || action === 'enable') {
    const c = s.cams.find((x) => x.name === id)
    await request('cameras/' + id, 'PUT', cameraPayload(c, action === 'enable'))
    dismiss()
    s.edit = null
    s.checks = null
    if (action === 'enable') {
      s.first = true
      s.tab = 'open'
      go('alertas')
      toast('Cámara habilitada. Verificá la recepción con un evento autorizado.')
    } else {
      await sync()
      toast('Cámara pausada.')
    }
  }
  if (action === 'retention') await mutate('site', 'PUT', s.pendingSite, 'Configuración actualizada.')
  if (action === 'revoke') await mutate('users/' + id, 'DELETE', null, 'Acceso revocado.')
  if (action === 'account') {
    const account = await request('users', 'POST', data)
    modal(
      'Acceso creado',
      h`<p>Guardá la clave de ${data.name} antes de cerrar. No podrás volver a consultarla.</p>
      <code class="secret">${account.token}</code>${btn('dismiss', 'Ya la guardé', 'primary')}`,
    )
    await sync()
  }
}
async function act(action, id) {
  if (action === 'eye') {
    const t = $('#token')
    t.type = t.type === 'password' ? 'text' : 'password'
    const button = $('[data-act="eye"]')
    button.setAttribute('aria-label', t.type === 'text' ? 'Ocultar clave' : 'Mostrar clave')
    button.innerHTML = icon(t.type === 'text' ? 'hide' : 'eye')
  }

  if (action === 'refresh') return sync()
  if (action === 'more' || action === 'moreAudit') return sync(true, true)
  if (action === 'tab') {
    s.tab = id
    s.detail = null
    s.preview = null
    if (s.id) go(s.page)
    else paint()
    return
  }
  if (action === 'take') return command(action, id)
  if (action === 'release')
    modal(
      'Liberar alerta #' + id,
      h`<p>Otro operador podrá tomar el caso. La alerta seguirá pendiente.</p>`,
      action,
      'Liberar',
      id,
    )
  if (action === 'close')
    modal('Resolver alerta #' + id, choose('Resolución', 'disposition', dispositions), action, 'Resolver', id)
  if (action === 'label') {
    const row = s.detail || [...s.queue, ...s.history].find((r) => r.id === Number(id))
    modal(
      'Revisión del evento #' + id,
      h`${row.truth && note('Vas a reemplazar la etiqueta “' + answers[row.truth] + '”.', 'warn')}
      ${choose('¿Qué observaste en el video?', 'truth', answers)}`,
      action,
      'Guardar etiqueta',
      id,
    )
  }
  if (action === 'newCam') return editCam('')
  if (action === 'editCam') return editCam(id)
  if (action === 'cancelCam') return editCam(null)
  if (action === 'checks') return check()
  if (action === 'pause')
    modal(
      'Pausar cámara',
      h`<p>Se interrumpirá la recepción de nuevos eventos de ${s.cams.find((c) => c.name === id).title}. Frigate seguirá operando.</p>`,
      action,
      'Pausar',
      id,
    )
  if (action === 'enable') return command(action, id)
  if (action === 'account') modal('Crear acceso', accountForm(), action, 'Crear acceso')
  if (action === 'revoke')
    modal(
      'Revocar acceso',
      h`<p>${s.users.find((u) => u.id === Number(id)).name} perderá el acceso. Sus alertas en gestión volverán a quedar disponibles.</p>`,
      action,
      'Revocar acceso',
      id,
    )
}
async function submitForm(form) {
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]))
  if (form.id === 'login') {
    s.token = data.token
    const [user, site, cams] = await Promise.all([request('me'), request('site'), request('cameras')])
    Object.assign(s, { user, site, cams })
    shell()
    const page = admin() && (!site || !onDuty()) ? 'inicio' : 'alertas'
    history.replaceState(null, '', '#/' + page)
    return route()
  }
  if (form.id === 'confirm') return command(form.dataset.command, form.dataset.id, data)
  if (form.id === 'site') {
    data.retention_days = Number(data.retention_days)
    if (s.site && data.retention_days < s.site.retention_days) {
      s.pendingSite = data
      const cutoff = date(s.status.time - data.retention_days * 86400)
      return modal(
        'Reducir el historial',
        note(
          'Se eliminarán eventos y auditoría anteriores al ' +
            cutoff +
            ', incluso casos abiertos. No se puede deshacer.',
          'warn',
        ),
        'retention',
        'Eliminar y guardar',
      )
    }
    s.site = await request('site', 'PUT', data)
    shell()
    if (s.page === 'inicio') s.edit = ''
    await sync()
    toast('Sitio guardado.')
  }
  if (form.id === 'device') {
    if (data.wall === data.inside) return showError('Las dos zonas deben ser distintas.')
    const name = s.edit || data.name
    if (!s.edit && s.cams.some((c) => c.name === name))
      return showError('La cámara ya existe. Editala desde Cámaras.')
    delete data.name
    await request('cameras/' + name, 'PUT', { ...data, enabled: false })
    s.edit = name
    s.checks = null
    await sync()
    if (s.user) await check()
  }
}
async function run(button, fn) {
  if (busy) return
  busy = true
  const signal = s.controller.signal
  const form = button?.form
  if (button) {
    button.disabled = true
    button.setAttribute('aria-busy', 'true')
  }
  const box = form?.querySelector('.error')
  if (box) box.hidden = true
  try {
    await fn()
  } catch (e) {
    if (signal.aborted) return
    if (!s.user) {
      s.token = ''
      showError(e.message)
      return
    }
    if (e.status === 401) return login(e.message)
    if (e.status === 409 && s.page === 'alertas') s.tab = 'open'
    if ([0, 403, 404, 409].includes(e.status)) {
      if (!['account'].includes(form?.dataset.command)) dismiss()
      await sync()
    }
    if (e.fields?.length) {
      const field = form?.elements.namedItem(e.fields[0].path.at(-1))
      field?.focus()
    }
    if (s.user) showError(e.message)
  } finally {
    if (!signal.aborted) busy = false
    if (button) {
      button.disabled = false
      button.removeAttribute('aria-busy')
    }
  }
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  run(e.submitter, () => submitForm(e.target))
})
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]')
  if (!button) return
  const { act: action, id } = button.dataset
  if (action === 'dismiss') return dismiss()
  if (action === 'clip') return showClip(id)
  if (action === 'logout') return login('Sesión cerrada. Tu clave sigue vigente.')
  run(button, () => act(action, id))
})
document.addEventListener('change', (e) => {
  if (['camera', 'filter'].includes(e.target.id)) {
    s[e.target.id] = e.target.value
    if (s.id) go('eventos')
    else sync()
  }
})
document.addEventListener('input', (e) => {
  if (e.target.form?.id === 'device' && s.checks) {
    s.checks = null
    document.querySelectorAll('#device ~ .panel,#device ~ .note').forEach((el) => el.remove())
  }
})
login()
