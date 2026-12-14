import {
  s,
  h,
  icon,
  btn,
  head,
  empty,
  pill,
  options,
  note,
  admin,
  operator,
  cam,
  date,
  states,
  results,
  answers,
  dispositions,
  services,
  coverage,
  onDuty,
} from './base.js'

/** @param {import('../../types/api').Event} row */
export function incident(row) {
  if (row.inside) return ['Persona en zona interior', 'hot', 'pin']
  if (row.result === 'climbing') return ['Posible ascenso', 'hot', 'flag']
  if (row.result === 'inconclusive') return ['Revisión necesaria', 'amber', 'eye']
  return [row.result ? results[row.result] : 'Persona junto al muro', '', 'scan']
}
function owner(row) {
  if (!row.owner) return ''
  return row.owner === s.user.id ? 'A mi cargo' : 'Operador #' + row.owner
}
function entry(row) {
  const [title, kind, sym] = incident(row)
  return h`<a href="#/${s.page}/${row.id}" data-row="${row.id}" class="item ${(s.id || s.preview) === row.id ? 'selected' : ''}"
    aria-current="${(s.id || s.preview) === row.id ? 'true' : 'false'}">
    <span class="symbol ${kind}">${icon(sym)}</span>
    <div class="summary"><div class="line"><b>${title}</b><small>#${row.id}</small></div>
    <span>${cam(row.camera)}</span>
    <div class="line meta"><time>${date(row.started)}</time>
    <span>${row.state === 'taken' ? owner(row) : states[row.state]}</span></div></div></a>`
}
function priority() {
  const list = s.queue
    .filter((x) => x.state === s.tab)
    .sort((a, b) => Number(b.inside) - Number(a.inside) || a.alert_at - b.alert_at)
  return list
}
function queue() {
  const list = priority()
  return h`<div class="tabs">${['open', 'taken'].map(
    (t) => h`<button data-act="tab" data-id="${t}"
    aria-pressed="${t === s.tab ? 'true' : 'false'}">${states[t]} <span>${s.queue.filter((x) => x.state === t).length}</span></button>`,
  )}</div>
    <div class="items">${
      list.length
        ? list.map(entry)
        : coverage()
          ? empty('pulse', 'Cobertura sin confirmar', 'Consultá Estado antes de dar el turno por cubierto.')
          : s.tab === 'taken'
            ? empty('users', 'Sin casos en gestión', 'Acá aparecen las alertas que tomó el equipo.')
            : empty(
                'check',
                s.first ? 'Esperando el primer evento' : 'Sin alertas pendientes',
                s.first
                  ? 'Hacé una prueba autorizada y comprobá que llegue a Eventos.'
                  : 'La bandeja se actualiza automáticamente.',
              )
    }</div>`
}
function history() {
  return h`<div class="filters"><label>Cámara<select id="camera">${options(
    { '': 'Todas las cámaras', ...Object.fromEntries(s.cams.map((c) => [c.name, c.title])) },
    s.camera,
  )}</select></label>
    <label>Estado<select id="filter">${options({ '': 'Todos', ...states }, s.filter)}</select></label></div>
    <div class="items">${s.history.length ? s.history.map(entry) : empty('history', 'Sin eventos', 'Revisá los filtros o consultá el grabador.')}
    ${s.more && btn('more', 'Cargar más', 'flat', 'down')}</div>`
}
export function operations() {
  const isQueue = s.page === 'alertas'
  const rows = isQueue ? priority() : s.history
  const lead = s.detail || rows.find((r) => r.id === s.preview) || rows[0]
  s.preview = lead?.id
  return h`<div class="operation ${s.id ? 'reading' : ''}">
    ${head(isQueue ? 'Alertas' : 'Eventos', h`<div class="inline">${btn('refresh', 'Actualizar', 'quiet', 'refresh')}</div>`)}
    ${isQueue && !onDuty() ? note(admin() ? 'Habilitá una cámara para comenzar a recibir eventos.' : 'Pedile a administración que habilite una cámara.', 'warn') : ''}
    <div class="split"><section class="list" aria-label="Bandeja">${isQueue ? queue() : history()}</section>
    <section class="detail" aria-label="Detalle del evento">${
      lead
        ? detail(lead)
        : empty(
            'scan',
            'Detalle del evento',
            'Seleccioná un caso para consultar la evidencia y el historial.',
          )
    }</section>
    </div></div>`
}
function detail(row) {
  const [title, kind, sym] = incident(row)
  const mine = row.owner === s.user.id
  const active = !row.result && (row.wall || !row.ended)
  const camera = s.cams.find((c) => c.name === row.camera)
  const timeline = [
    ['Detección', row.started],
    ['Recepción', row.received],
    ['Aviso en bandeja', row.alert_at],
    ['Análisis', row.analyzed],
    ['Toma · ' + owner(row), row.taken_at],
    ['Cierre · ' + dispositions[row.disposition], row.closed_at],
  ]
    .filter((x) => x[1])
    .sort((a, b) => a[1] - b[1])
  return h`<a class="back" href="#/${s.page}">${icon('back')}Volver a la lista</a>
  <div class="casehead">
    <div class="line"><span class="identifier">Evento #${row.id}</span>${pill(states[row.state], row.state === 'open' ? kind : '')}</div>
    <h2>${title}</h2>
    <div class="sub">${icon('camera')}${cam(row.camera)} <span>·</span> ${date(row.started)}</div>
    ${row.owner && h`<div class="sub">${icon('users')}${owner(row)}</div>`}
    ${
      operator() &&
      h`<div class="actions">
      ${row.state === 'open' && btn('take', 'Tomar alerta', 'primary', 'check', row.id)}
      ${row.state === 'taken' && mine && (active ? pill('Esperando fin y análisis', 'amber') : btn('close', 'Resolver alerta', 'primary', 'check', row.id))}
      ${row.state === 'taken' && (mine || admin()) && btn('release', 'Liberar', '', '', row.id)}
    </div>`
    }
  </div>
  ${
    operator() &&
    h`<div class="film">
    <div class="film-top">${icon('camera')} ${cam(row.camera)} <span>${date(row.started, 'time')}</span></div>
    ${row.ended ? btn('clip', 'Ver grabación', 'play', 'play', row.id) : h`<p>${row.issue ? 'No se recibió el fin del evento' : 'Evento en curso'}</p>`}
    <small>${icon('lock')} Acceso restringido</small></div>`
  }
  <div class="section"><h3>Observaciones</h3>
    <dl><dt>Zona</dt><dd>${[row.wall && 'Muro', row.inside && 'Interior'].filter(Boolean).join(' · ')}</dd>
    <dt>Modelo local</dt><dd>${results[row.result] || (row.wall ? 'Análisis pendiente' : 'No requerido')}</dd>
    ${row.observation && h`<dt>Detalle</dt><dd>${row.observation}</dd>`}
    ${row.issue && h`<dt>Incidencia</dt><dd>${services[row.issue] || row.issue} · Intentos ${row.attempts}/3</dd>`}
    ${row.disposition && h`<dt>Resolución</dt><dd>${dispositions[row.disposition]}</dd>`}
    <dt>Revisión humana</dt><dd>${row.truth ? answers[row.truth] + ' · #' + row.reviewer : 'Sin etiqueta'}</dd></dl>
    ${operator() && btn('label', row.truth ? 'Cambiar etiqueta' : 'Etiquetar observación', 'link', 'eye', row.id)}
    ${camera && !camera.enabled && active && note('Cámara pausada. La revisión puede quedar en espera.', 'warn')}
  </div>
  <div class="section"><h3>Actividad del caso</h3><ol class="timeline">${timeline.map(([label, at]) => h`<li>${label}<time>${date(at)}</time></li>`)}</ol></div>`
}
export function systemStatus() {
  const warn = coverage()
  return h`${head('Estado', btn('refresh', 'Actualizar', 'quiet', 'refresh'))}
    ${warn && note(warn + '. Verificá la cobertura en Frigate y mantené la supervisión manual.', 'warn')}
    <div class="panel"><h2>Servicios locales</h2>
    ${[
      ['frigate', 'Recepción de Frigate', 20],
      ['worker', 'Procesamiento', 240],
      ['analysis', 'Último análisis', 0],
    ].map(([key, name, max]) => {
      const record = s.status.services.find((x) => x.service === key)
      const stale = max && record && s.status.time - record.checked > max
      return h`<div class="row"><div><b>${name}</b><small>Control · ${date(record?.checked)}  /  Último éxito · ${date(record?.last_ok)}</small></div>
      ${pill(
        !record ? 'Sin comprobar' : stale ? 'Sin actualizar' : services[record.state] || 'Revisar',
        !record ? '' : stale || record.state !== 'ok' ? 'amber' : 'good',
      )}</div>`
    })}
    <dl><dt>Modelo</dt><dd>${s.status.model}</dd><dt>Cámaras habilitadas</dt><dd>${s.status.enabled_cameras}</dd>
    <dt>En cola o en análisis</dt><dd>${s.status.pending}</dd><dt>Sin resolver</dt><dd>${s.status.open_alerts}</dd></dl>
    ${admin() && btn('checks', 'Comprobar conexiones', '', 'refresh')}</div>
    ${diagnosis()}`
}
export function diagnosis(name = '') {
  const d = s.checks
  if (!d) return ''
  const test = (label, ok) =>
    h`<div class="row">${label}${pill(ok ? 'Correcto' : 'Revisar', ok ? 'good' : 'amber')}</div>`
  return h`<div class="panel"><h2>Conexiones</h2><p>Prueba del ${date(s.checked)}. Confirmá la recepción con un evento autorizado.</p>
    ${test('Frigate', d.frigate === 'ok')}${test(d.ollama === 'missing_model' ? 'Ollama · falta el modelo' : 'Ollama y modelo', d.ollama === 'ok')}
    ${d.cameras
      .filter((c) => !name || name === c.name)
      .map(
        (c) => h`<h3>${cam(c.name)}</h3>
      ${test('Cámara registrada en Frigate', c.exists)}${test('Zona de muro', c.wall)}
      ${test('Zona interior', c.inside)}${test('Grabación habilitada', c.recording)}`,
      )}</div>`
}
