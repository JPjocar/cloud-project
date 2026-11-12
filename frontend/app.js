const $ = selector => document.querySelector(selector);
let courses = [];
let selectedId = '';
let filter = '';
let pendingEnrollment = null;

function notice(message, isError = false) {
  $('#notice').hidden = false;
  $('#notice').textContent = message;
  $('#notice').classList.toggle('error', isError);
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, { ...options, signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json', ...options.headers } });
  } catch {
    $('#status-dot').className = 'status-dot error';
    $('#instance').textContent = 'Sin conexión con el servicio';
    throw new Error(options.method === 'POST' ? 'No se recibió confirmación. Consulta las matrículas por código de estudiante antes de volver a intentar.' : 'No se pudo conectar al servicio. Comprueba los contenedores e intenta nuevamente.');
  }
  let data;
  try { data = await response.json(); } catch { throw new Error('El servicio devolvió una respuesta inesperada. Intenta nuevamente.'); }
  const instance = data.instanceId || response.headers.get('X-Instance-Id');
  if (instance) {
    $('#instance').textContent = `Última respuesta: ${instance}`;
    $('#status-dot').className = `status-dot ${response.status < 500 ? 'ok' : 'error'}`;
  }
  if (!response.ok) throw new Error(data.error?.message || 'No se pudo completar la operación.');
  return data;
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function showSelection() {
  selectedId = $('#course-select').value;
  const course = courses.find(c => String(c.id) === selectedId);
  $('#selection-summary').textContent = course ? `${course.code} · ${course.remaining} de ${course.capacity} cupos disponibles al consultar.` : 'Elige un curso del catálogo.';
  document.querySelectorAll('.course-card').forEach(card => card.classList.toggle('selected', card.dataset.id === selectedId));
}

async function loadCourses() {
  const result = await api('/api/courses');
  courses = result.data;
  const grid = $('#courses');
  grid.replaceChildren();
  const select = $('#course-select');
  select.replaceChildren(new Option('Selecciona un curso', ''));
  for (const course of courses) {
    const card = element('article', 'course-card');
    card.dataset.id = String(course.id);
    card.append(element('span', 'course-code', course.code), element('h3', '', course.name));
    const bottom = element('div', 'course-bottom');
    const seats = element('div', 'seats', course.remaining > 0 ? `${course.remaining} cupos libres` : 'Sin cupos');
    seats.append(element('span', 'capacity', `Capacidad: ${course.capacity} estudiantes`));
    const button = element('button', 'select-course', course.remaining ? 'Seleccionar ↗' : 'Curso completo');
    button.type = 'button';
    button.disabled = course.remaining === 0;
    button.addEventListener('click', () => { select.value = String(course.id); showSelection(); $('#student-id').focus(); });
    bottom.append(seats, button);
    card.append(bottom);
    grid.append(card);
    const option = new Option(`${course.code} · ${course.name}${course.remaining ? '' : ' (sin cupos)'}`, String(course.id));
    option.disabled = course.remaining === 0;
    select.add(option);
  }
  if (!courses.length) grid.append(element('p', '', 'No hay cursos disponibles.'));
  const selected = courses.find(c => String(c.id) === selectedId);
  select.value = selected?.remaining > 0 ? selectedId : '';
  showSelection();
}

async function loadEnrollments() {
  const result = await api(`/api/enrollments${filter ? `?studentId=${encodeURIComponent(filter)}` : ''}`);
  const tbody = $('#enrollments');
  tbody.replaceChildren();
  for (const item of result.data) {
    const tr = document.createElement('tr');
    const student = element('td', '', item.student_name);
    student.append(element('small', '', item.student_id));
    const course = element('td', '', item.course_name);
    course.append(element('small', '', item.course_code));
    const status = element('td');
    status.append(element('span', 'confirmed', 'Confirmada'));
    tr.append(element('td', '', `#${String(item.id).padStart(4, '0')}`), student, course, element('td', '', new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.created_at))), status);
    tbody.append(tr);
  }
  if (!result.data.length) {
    const tr = document.createElement('tr');
    const td = element('td', '', filter ? 'No hay matrículas para este estudiante.' : 'Aún no hay matrículas. Registra la primera desde el formulario.');
    td.colSpan = 5;
    tr.append(td);
    tbody.append(tr);
  }
}

async function refresh() {
  $('#refresh').disabled = true;
  try {
    await loadCourses();
    await loadEnrollments();
  } catch (error) { notice(error.message, true); }
  finally { $('#refresh').disabled = false; }
}

$('#refresh').addEventListener('click', refresh);
$('#course-select').addEventListener('change', showSelection);
$('#enrollment-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#submit');
  button.disabled = true;
  button.textContent = 'Registrando…';
  let confirmed = false;
  try {
    const body = JSON.stringify({ studentId: $('#student-id').value, studentName: $('#student-name').value, courseId: Number($('#course-select').value) });
    if (pendingEnrollment?.body !== body) pendingEnrollment = { body, key: crypto.randomUUID() };
    const result = await api('/api/enrollments', { method: 'POST', headers: { 'Idempotency-Key': pendingEnrollment.key }, body });
    confirmed = true;
    pendingEnrollment = null;
    notice(`Matrícula #${result.data.id} confirmada para ${result.data.student_name}. Atendida por ${result.instanceId}.${result.replayed ? ' Se recuperó la confirmación del intento anterior.' : ''}`);
    await loadCourses();
    await loadEnrollments();
  } catch (error) {
    notice(confirmed ? `Tu matrícula quedó confirmada. No se pudo actualizar la vista: ${error.message}` : error.message, true);
  } finally {
    button.disabled = false;
    button.replaceChildren(document.createTextNode('Confirmar matrícula '), element('span', '', '→'));
  }
});
$('#filter-form').addEventListener('submit', async event => {
  event.preventDefault();
  filter = $('#filter-student').value.trim().toUpperCase();
  try { await loadEnrollments(); } catch (error) { notice(error.message, true); }
});
$('#clear-filter').addEventListener('click', async () => {
  filter = '';
  $('#filter-student').value = '';
  try { await loadEnrollments(); } catch (error) { notice(error.message, true); }
});
function summaryCard(label, value, detail) {
  const card = element('article', 'summary-card');
  card.append(element('p', '', label), element('strong', '', String(value)), element('small', '', detail));
  return card;
}
async function loadAdmin() {
  $('#refresh-admin').disabled = true;
  $('#admin-summary').setAttribute('aria-busy', 'true');
  try {
    const [overview, list] = await Promise.all([api('/api/admin/overview'), api('/api/courses')]);
    const data = overview.data;
    $('#admin-summary').replaceChildren(summaryCard('Cursos', data.courses, 'Oferta académica'), summaryCard('Matrículas', data.enrolled, 'Confirmadas en PostgreSQL'), summaryCard('Cupos libres', data.remaining, `De ${data.capacity} cupos totales`));
    $('#admin-courses').replaceChildren();
    for (const course of list.data) {
      const row = document.createElement('tr');
      const name = element('td', '', course.name);
      name.append(element('small', '', course.code));
      const progress = element('td');
      const bar = document.createElement('progress');
      bar.max = course.capacity; bar.value = course.enrolled;
      bar.setAttribute('aria-label', `Ocupación de ${course.name}`);
      progress.append(bar, element('small', '', `${Math.round(course.enrolled / course.capacity * 100)} %`));
      row.append(name, element('td', '', String(course.capacity)), element('td', '', String(course.enrolled)), element('td', '', String(course.remaining)), progress);
      $('#admin-courses').append(row);
    }
  } catch (error) { notice(error.message, true); }
  finally { $('#refresh-admin').disabled = false; $('#admin-summary').removeAttribute('aria-busy'); }
}
async function loadSystem() {
  $('#refresh-system').disabled = true;
  $('#system-summary').setAttribute('aria-busy', 'true');
  try {
    const [system, results, events] = await Promise.all([api('/api/system'), api('/api/lab/results'), api('/api/lab/events')]);
    $('#system-checked').textContent = `Comprobado: ${new Date(system.checkedAt).toLocaleString('es-PE')}. Disponibilidad observada en esta consulta.`;
    $('#system-summary').replaceChildren(summaryCard('Instancias disponibles', `${system.availableReplicas} / ${system.configuredReplicas}`, 'Aplicación y conexión a la base de datos'), summaryCard('Estado', system.availableReplicas === system.configuredReplicas ? 'Operativo' : 'Degradado', 'Comprobación de instancias configuradas'), summaryCard('Últimos experimentos', results.data.length, 'Hasta 30 ejecuciones guardadas'));
    $('#instance-cards').replaceChildren();
    for (const instance of system.instances) {
      const card = element('article', `instance-card ${instance.ready ? '' : 'unavailable'}`);
      card.append(element('span', `status-dot ${instance.ready ? 'ok' : 'error'}`), element('h3', '', instance.id), element('p', '', instance.ready ? `Disponible · ${instance.responseMs} ms de comprobación` : 'No disponible en esta comprobación'));
      $('#instance-cards').append(card);
    }
    $('#grafana-link').href = system.monitoring.grafana;
    $('#prometheus-link').href = system.monitoring.prometheus;
    $('#lab-results').replaceChildren();
    for (const result of results.data) {
      const summary = result.summary;
      const row = document.createElement('tr');
      for (const value of [result.scenario, result.replicas, summary.rps.toFixed(1), `${summary.mean_ms.toFixed(1)} ms`, `${summary.p95_ms.toFixed(1)} ms`, `${(summary.error_rate * 100).toFixed(2)} %`]) row.append(element('td', '', String(value)));
      $('#lab-results').append(row);
    }
    if (!results.data.length) {
      const row = document.createElement('tr'); const cell = element('td', '', 'Aún no hay resultados. Ejecuta una prueba del laboratorio.'); cell.colSpan = 6; row.append(cell); $('#lab-results').append(row);
    }
    $('#lab-events').replaceChildren();
    for (const event of events.data) {
      const item = element('li'); item.append(element('small', '', new Date(event.created_at).toLocaleString('es-PE')), element('p', '', event.message)); $('#lab-events').append(item);
    }
    if (!events.data.length) $('#lab-events').append(element('li', '', 'Aún no se han registrado eventos.'));
  } catch (error) { notice(error.message, true); }
  finally { $('#refresh-system').disabled = false; $('#system-summary').removeAttribute('aria-busy'); }
}
$('.workspace').dataset.view = 'enrollment';
$('.history').dataset.view = 'enrollment';
document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-tab]').forEach(tab => tab.removeAttribute('aria-current'));
  button.setAttribute('aria-current', 'page');
  document.querySelectorAll('[data-view]').forEach(view => { view.hidden = view.dataset.view !== button.dataset.tab; });
  $('#notice').hidden = true;
  if (button.dataset.tab === 'admin') loadAdmin(); else if (button.dataset.tab === 'system') loadSystem(); else refresh();
}));
$('#refresh-admin').addEventListener('click', loadAdmin);
$('#refresh-system').addEventListener('click', loadSystem);
refresh();
