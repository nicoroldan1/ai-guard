import {
  s,
  h,
  head,
  btn,
  note,
  options,
  pill,
  roles,
  errorBox,
  date,
  empty,
  services,
  dispositions,
  answers,
  results,
} from './base.js'
import { diagnosis } from './operations.js'

const field = (name, label, value = '', hint = '', identifier = false) => h`<label>${label}
  <input name="${name}" value="${value}" required maxlength="${identifier ? 64 : 90}"
    ${identifier ? h`pattern="[a-zA-Z0-9_\\-]+" title="Usá letras sin acentos, números, guiones o guiones bajos."` : ''}>
  ${hint && h`<small>${hint}</small>`}</label>`
export const submit = (text) => h`<button class="primary" type="submit">${text}</button>`
function site(wizard) {
  const current = s.site
  return h`<form class="panel form" id="site">
    ${field('name', 'Nombre del sitio', current?.name, 'Por ejemplo, Las Acacias')}
    ${field('timezone', 'Zona horaria', current?.timezone || 'America/Argentina/Buenos_Aires', 'Usá un identificador IANA. Los horarios del panel siguen esta zona.')}
    <label>Conservación del historial (días)<input type="number" name="retention_days" min="1" max="30" required value="${current?.retention_days || 7}"></label>
    ${note('Afecta a eventos y auditoría, incluso si hay casos abiertos. Frigate administra sus grabaciones por separado.')}
    ${errorBox}<div class="actions">${submit(wizard ? 'Guardar y continuar' : 'Guardar cambios')}</div></form>`
}
function camera(wizard) {
  const c = s.cams.find((x) => x.name === s.edit)
  const check = s.checks?.cameras.find((x) => x.name === s.edit)
  const ready =
    check && check.exists && check.wall && check.inside && check.recording && s.checks.ollama === 'ok'
  return h`<form class="panel form" id="device">
    <h2>${c ? 'Editar cámara' : 'Vincular cámara'}</h2>
    ${
      c
        ? h`<div class="line">${c.name}${pill('Pausada')}</div>`
        : field('name', 'Identificador en Frigate', '', 'Respetá mayúsculas y minúsculas.', true)
    }
    ${field('title', 'Nombre visible', c?.title, 'Por ejemplo, Portón norte')}
    <div class="fields">${field('wall', 'Zona de muro', c?.wall, '', true)}${field('inside', 'Zona interior', c?.inside, '', true)}</div>
    <small>Usá los nombres exactos de Frigate. La cámara quedará pausada hasta que la habilites.</small>
    ${errorBox}<div class="actions">${submit('Guardar y comprobar')}
    ${btn('cancelCam', 'Volver', 'quiet')}</div></form>
    ${c && !s.checks && btn('checks', 'Comprobar conexión', '', 'refresh')}
    ${c && diagnosis(c.name)}
    ${
      c &&
      s.checks &&
      (ready
        ? h`<div class="panel"><h3>Todo listo para la prueba</h3>
      <p>${c.title} · Muro ${c.wall} · Interior ${c.inside}</p>${btn('enable', 'Habilitar cámara', 'primary', 'check', c.name)}</div>`
        : note('Revisá las conexiones y los nombres. Guardá los cambios para repetir la prueba.', 'warn'))
    }`
}
function cameras() {
  return h`<div class="panel">${
    s.cams.length
      ? s.cams.map(
          (c) => h`<div class="row">
    <div><b>${c.title} ${pill(c.enabled ? 'Habilitada' : 'Pausada', c.enabled ? 'good' : '')}</b>
    <small>${c.name} · Muro ${c.wall} · Interior ${c.inside}</small></div>
    ${c.enabled ? btn('pause', 'Pausar', '', '', c.name) : btn('editCam', 'Configurar', '', '', c.name)}</div>`,
        )
      : empty('camera', 'Sin cámaras', 'Vinculá una cámara configurada en Frigate.')
  }</div>
    ${s.cams.length ? btn('checks', 'Comprobar conexiones', '', 'refresh') : ''}${diagnosis()}`
}
function team() {
  return h`<div class="panel">${s.users.map(
    (u) => h`<div class="row">
    <div><b>${u.name} ${u.id === s.user.id ? '(vos)' : ''}</b><small>#${u.id} · ${roles[u.role]} · Alta ${date(u.created_at, 'day')}</small></div>
    ${!u.active ? pill('Revocado') : u.id === 1 || u.id === s.user.id ? pill('Activo', 'good') : btn('revoke', 'Revocar', 'danger', '', u.id)}</div>`,
  )}</div>
    <div class="panel"><h2>Permisos por rol</h2><dl>
    <dt>Operador</dt><dd>Atiende alertas, ve grabaciones y etiqueta eventos.</dd>
    <dt>Auditor</dt><dd>Consulta eventos, métricas y auditoría. Sin video ni cambios.</dd>
    <dt>Administrador</dt><dd>Opera, audita y gestiona el sitio, las cámaras y el equipo.</dd></dl></div>`
}
export function accountForm() {
  return h`${field('name', 'Alias individual', '', 'Usá hasta 64 letras sin acentos, números, guiones o guiones bajos.', true)}
    <label>Rol<select name="role">${options(roles, 'operator')}</select></label>
    ${note('La clave se muestra una sola vez. Entregala por un canal privado.')}`
}
function metrics() {
  const m = s.metrics
  const seconds = (x) =>
    x == null ? 'Sin datos' : x.toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' s'
  return h`<div class="panel"><h2>Seguimiento del piloto</h2><p>Historial conservado de los últimos ${s.site?.retention_days || 7} días.</p>
    ${[
      ['Eventos recibidos', m.events],
      ['Alertas emitidas', m.alerts],
      ['Análisis completados', m.analyzed],
      ['Resultados inconclusos', m.inconclusive],
      ['Eventos etiquetados', m.labeled],
      ['Falsos avisos al cierre', m.false_alerts],
      ['Ascensos etiquetados que el modelo descartó', m.model_misses],
      ['Ascensos indicados por el modelo y descartados al revisar', m.model_false_positives],
      ['Demora media hasta el aviso', seconds(m.avg_alert_seconds)],
      ['Demora media hasta la toma', seconds(m.avg_take_seconds)],
    ].map(([k, v]) => h`<div class="row">${k}<strong>${v}</strong></div>`)}
    ${note('Las discrepancias se calculan sobre eventos etiquetados. Compará con las escenas del grabador para detectar omisiones.')}</div>`
}
const auditText = {
  'event.received': 'Evento recibido',
  'event.updated': 'Evento actualizado',
  'alert.inside': 'Aviso de zona interior',
  'alert.climbing': 'Aviso de posible ascenso',
  'alert.inconclusive': 'Aviso de revisión',
  'alert.reopened': 'Aviso reabierto',
  'alert.taken': 'Alerta tomada',
  'alert.released': 'Alerta liberada',
  'clip.requested': 'Solicitud de grabación',
  'site.configured': 'Sitio configurado',
  'camera.paused': 'Cámara pausada',
  'camera.enabled': 'Cámara habilitada',
  'user.revoked': 'Acceso revocado',
  'admin.rotated': 'Clave de administrador renovada',
}
function actionText(a) {
  const k = a.split('.').at(-1)
  if (a.startsWith('review.')) return 'Etiqueta · ' + answers[k]
  if (a.startsWith('decision.')) return 'Modelo · ' + results[k]
  if (a.startsWith('alert.closed.')) return 'Cierre · ' + dispositions[k]
  if (a.startsWith('analysis.')) return 'Análisis · ' + services[k]
  if (a.startsWith('user.created.')) return 'Alta · ' + roles[k]
  return auditText[a] || a
}
function audit() {
  return h`<div class="panel">${
    s.audit.length
      ? s.audit.map((a) => {
          const group = a.action.split('.')[0]
          const subject =
            group === 'camera'
              ? a.subject
              : group === 'site'
                ? a.subject + ' días'
                : ['user', 'admin'].includes(group)
                  ? 'Cuenta #' + a.subject
                  : 'Evento #' + a.subject
          return h`<div class="row"><div><b>${actionText(a.action)}</b><small>${a.actor === 'system' ? 'Sistema' : a.actor} · ${subject}</small></div>
      <time>${date(a.at)}</time></div>`
        })
      : empty('book', 'Sin registros', 'La actividad del sitio aparecerá acá.')
  }
  ${s.moreAudit && btn('moreAudit', 'Cargar más', 'flat', 'down')}</div>`
}
export function adminView() {
  switch (s.page) {
    case 'inicio': {
      const step = s.site ? 2 : 1
      return h`${head('Configuración inicial')}<div class="steps"><b>Paso ${step} de 2</b>${step === 1 ? 'Datos del sitio' : 'Primera cámara'}</div>
        ${!s.site ? site(true) : s.edit !== null ? camera(true) : h`${cameras()}${btn('newCam', 'Vincular cámara', 'primary', 'plus')}`}`
    }
    case 'sitio':
      return h`${head('Sitio')}${site(false)}`
    case 'camaras':
      return h`${head('Cámaras', s.edit === null ? btn('newCam', 'Vincular cámara', 'primary', 'plus') : '')}
      ${s.edit === null ? cameras() : camera(false)}`
    case 'equipo':
      return h`${head('Equipo', btn('account', 'Crear acceso', 'primary', 'plus'))}${team()}`
    case 'piloto':
      return h`${head('Métricas', btn('refresh', 'Actualizar', 'quiet', 'refresh'))}${metrics()}`
    case 'auditoria':
      return h`${head('Auditoría', btn('refresh', 'Actualizar', 'quiet', 'refresh'))}${audit()}`
  }
}
