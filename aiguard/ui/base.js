const safe = Symbol()
const escape = (value) => {
  if (Array.isArray(value)) return value.map(escape).join('')
  if (value?.[safe] !== undefined) return value[safe]
  if (value == null || value === false) return ''
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
export function h(parts, ...items) {
  const markup = parts.reduce((out, text, i) => out + text + escape(items[i]), '')
  return { [safe]: markup, toString: () => markup }
}
export const $ = (selector) => document.querySelector(selector)
const paths = {
  alert: 'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5z M10 20q2 3 4 0 M12 1v2',
  history: 'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  site: 'M4 21V4l11-2v19 M15 8h5v13 M2 21h20 M8 8h3 M8 12h3 M8 16h3',
  camera: 'M3 6h12v12H3z M15 10l6-3v10l-6-3',
  users: 'M4 21v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3 M10 3a4 4 0 1 1-.01 0 M17 4q5 3 0 6 M18 14q4 1 3 6',
  chart: 'M4 20h16 M6 16v-5 M12 16V4 M18 16V8',
  book: 'M6 2h13v20H6a2 2 0 0 1-2-2V4q0-2 2-2 M4 18h15 M8 7h7 M8 11h5',
  exit: 'M10 4H3v16h7 M9 12h12l-5 5 M21 12l-5-5',
  eye: 'M2 12q10-15 20 0-10 15-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M2 2l20 20 M5 6q-2 2-3 6 6 9 14 6 M9 5q8-2 13 7l-3 4 M9 9q-2 6 6 6',
  arrow: 'M4 12h16l-6-6 M20 12l-6 6',
  back: 'M20 12H4l6 6 M4 12l6-6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  plus: 'M12 4v16 M4 12h16',
  close: 'M5 5l14 14 M5 19L19 5',
  check: 'M4 12l5 5L20 6',
  more: 'M4 6h16 M4 12h16 M4 18h16',
  play: 'M8 4l12 8-12 8z',
  flag: 'M12 3 2 21h20z M12 10v4 M12 17v.1',
  pin: 'M12 22Q4 14 4 9a8 8 0 1 1 16 0q0 5-8 13z M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  scan: 'M3 8V3h5 M16 3h5v5 M3 16v5h5 M16 21h5v-5 M3 12h18',
  refresh: 'M3 12a9 9 0 1 1 2 6 M3 5v7h7',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 11v5 M12 7v.2',
  down: 'M5 9l7 7 7-7',
}
export const icon = (name) =>
  h`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
export const brand = h`<div class="brand"><img src="/ui/mark.svg" width="32" height="36" alt="">AIGuard</div>`
export const roles = { admin: 'Administrador', operator: 'Operador', auditor: 'Auditor' }
export const results = {
  climbing: 'Posible ascenso',
  not_climbing: 'No se observa ascenso',
  inconclusive: 'Inconcluso',
}
export const answers = { climbing: 'Ascenso', not_climbing: 'Sin ascenso', inconclusive: 'Inconcluso' }
export const dispositions = { relevant: 'Relevante', false_alert: 'Falso aviso', uncertain: 'Incierto' }
export const states = { open: 'Sin tomar', taken: 'En gestión', closed: 'Cerrada', unalerted: 'Sin alerta' }
export const services = {
  ok: 'En línea',
  error: 'Falla de servicio',
  unavailable: 'Sin conexión',
  missing_model: 'Modelo ausente',
  window_full: 'Ventana de eventos llena',
  invalid_event: 'Evento inválido',
  clip_missing: 'Clip ausente',
  clip_limit: 'Clip demasiado extenso',
  clip_unavailable: 'Clip inaccesible',
  invalid_clip: 'Clip inválido',
  frame_error: 'No se pudieron leer las capturas',
  model_unavailable: 'Modelo sin conexión',
  invalid_response: 'Respuesta inválida',
  missing_end: 'Falta el fin del evento',
}
export const s = {}
export function reset() {
  for (const key of Object.keys(s)) delete s[key]
  Object.assign(s, {
    token: '',
    user: null,
    cams: [],
    site: null,
    status: null,
    queue: [],
    history: [],
    audit: [],
    users: [],
    page: '',
    camera: '',
    filter: '',
    tab: 'open',
    detail: null,
    offline: false,
    checks: null,
    edit: null,
    controller: new AbortController(),
    scroll: 0,
  })
}
reset()
export const admin = () => s.user?.role === 'admin'
export const operator = () => s.user?.role !== 'auditor'
export const cam = (name) => s.cams.find((c) => c.name === name)?.title || name
export const date = (seconds, format = 'full') => {
  if (!seconds) return 'Sin datos'
  const options = { timeZone: s.site?.timezone || 'America/Argentina/Buenos_Aires', hourCycle: 'h23' }
  if (format !== 'time') Object.assign(options, { day: '2-digit', month: 'short' })
  if (format !== 'day') Object.assign(options, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  try {
    return new Date(seconds * 1000).toLocaleString('es-AR', options)
  } catch {
    return new Date(seconds * 1000).toISOString()
  }
}
export const btn = (action, text, style = '', sym = '', id = '') => h`<button type="button"
  data-act="${action}" data-id="${id}" class="${style}">${sym && icon(sym)}${text}</button>`
export const note = (text, kind = '') =>
  h`<div class="note ${kind}">${icon(kind === 'warn' ? 'flag' : 'info')}<span>${text}</span></div>`
export const options = (items, chosen) =>
  Object.entries(items).map(
    ([key, text]) => h`<option value="${key}" ${key === chosen ? 'selected' : ''}>${text}</option>`,
  )
export const head = (title, action = '') =>
  h`<div class="heading"><h1 tabindex="-1">${title}</h1>${action}</div>`
export const empty = (sym, title, body) =>
  h`<div class="empty">${icon(sym)}<h3>${title}</h3><p>${body}</p></div>`
export const pill = (text, kind = '') => h`<span class="pill ${kind}">${text}</span>`
export const errorBox = h`<div role="alert" class="error" hidden></div>`
export const onDuty = () => s.cams.some((c) => c.enabled)
export function coverage() {
  if (s.offline) return 'Sin conexión con el servidor'
  if (!onDuty()) return 'Sin cámaras habilitadas'
  for (const [service, limit, display] of [
    ['frigate', 20, 'Frigate'],
    ['worker', 240, 'Procesamiento'],
  ]) {
    const record = s.status?.services.find((x) => x.service === service)
    if (!record) return display + ' sin comprobar'
    if (s.status.time - record.checked > limit) return display + ' sin actualizar'
    if (record.state !== 'ok') return display + ' · ' + (services[record.state] || 'Revisar')
  }
  const last = s.status?.services.find((x) => x.service === 'analysis')
  if (last && last.state !== 'ok') return services[last.state] || 'Revisar análisis'
  return ''
}
const errors = {
  not_open: 'Otro operador ya tomó o cerró el caso.',
  take_first: 'Tomá la alerta antes de resolverla.',
  analysis_pending: 'El análisis todavía está pendiente.',
  event_active: 'El evento sigue activo.',
  cannot_release: 'El caso cambió de responsable.',
  pause_before_edit: 'Pausá la cámara para cambiar las zonas.',
  site_required: 'Primero configurá el sitio.',
  name_taken: 'Ese alias ya está en uso.',
  reserved_name: 'Elegí otro alias.',
  protected_account: 'Esta cuenta está protegida.',
  clip_missing: 'La grabación ya no está disponible.',
}
export async function request(path, method = 'GET', data) {
  const signal = s.controller.signal
  let reply
  try {
    reply = await fetch('/v1/' + path, {
      method,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(path.endsWith('/clip') ? 45000 : 14500)]),
      body: data ? JSON.stringify(data) : undefined,
    })
    if (reply.ok) {
      if (reply.status === 204) return null
      return await (path.endsWith('/clip') ? reply.blob() : reply.json())
    }
  } catch {
    throw Object.assign(
      new Error(
        method === 'GET'
          ? 'No se pudo conectar. Revisá el servidor y volvé a intentar.'
          : 'Se perdió la respuesta. Verificá el estado antes de repetir la operación.',
      ),
      { status: 0 },
    )
  }
  const body = await reply.json().catch(() => ({}))
  const fallback = {
    401: 'Clave inválida o revocada.',
    403: 'Tu rol no permite esta acción.',
    404: 'El registro ya no está disponible.',
    409: 'El registro cambió. Revisá su estado.',
    410: 'La grabación ya no está disponible.',
    422: 'Revisá los campos indicados.',
    502: 'No se pudo obtener la grabación.',
  }
  throw Object.assign(
    new Error(errors[body.detail] || fallback[reply.status] || 'El servidor no pudo completar la operación.'),
    { status: reply.status, fields: body.fields || [] },
  )
}
