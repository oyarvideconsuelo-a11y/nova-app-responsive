/* Nova — ayudante universitario
   App de una sola página con rutas por hash (#/menu, #/timer, ...). JS vanilla, sin build.

   TODO(backend): todo se guarda en localStorage (objeto `store`). Reemplazar por llamadas a una API.
   TODO(backend): quitar la cuenta demo, `seedDemo()` y `SAMPLE_GROUPS` / `SAMPLE_QUESTIONS`.
   La sesión es solo del lado del cliente: no es seguridad real. */
(() => {
'use strict';

/* ============ utilidades ============ */
const VIEW = document.getElementById('view');
const TOAST = document.getElementById('toast');
const safeImg = u => (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(u || '') ? u : '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const DAYS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const dayLabel = s => { const d = parseISO(s); return `${cap(DAYS[d.getDay()])} ${d.getDate()}`; };
const shortDate = s => { const d = parseISO(s); return `${d.getDate()}/${d.getMonth()+1}`; };
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const uid = () => Math.random().toString(36).slice(2, 9);

const mem = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem('nova:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
  set(k, v) { try { localStorage.setItem('nova:' + k, JSON.stringify(v)); } catch (e) { mem[k] = v; } },
  del(k) { try { localStorage.removeItem('nova:' + k); } catch (e) { delete mem[k]; } }
};

function icon(name, cls = '') {
  const d = window.NOVA_ICONS[name];
  if (!d) return '';
  return `<svg class="i ${cls}" viewBox="${d[0]}" aria-hidden="true" focusable="false">${d[1]}</svg>`;
}

let toastTimer;
function toast(msg) {
  TOAST.textContent = msg; TOAST.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { TOAST.hidden = true; }, 3200);
}
/* Activa o apaga un botón según una condición (aria-disabled, sigue enfocable y anuncia su estado) */
function gate(btn, ok) { btn.setAttribute('aria-disabled', ok ? 'false' : 'true'); }
function gateForm(form, btnSel, test) {
  const btn = form.querySelector(btnSel), upd = () => gate(btn, test(form));
  form.addEventListener('input', upd); upd();
  form.addEventListener('submit', e => { if (btn.getAttribute('aria-disabled') === 'true') { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  return upd;
}
const go = h => { if (location.hash === h) render(); else location.hash = h; };

/* ============ sesión y datos ============ */
const session = () => store.get('session', null);
const users = () => store.get('users', {});
const me = () => { const s = session(); return s ? users()[s.email] : null; };
const ukey = k => `u:${(session() || {}).email}:${k}`;
const uget = (k, d) => store.get(ukey(k), d);
const uset = (k, v) => store.set(ukey(k), v);

const SAMPLE_TASKS = [
  {id:'t1', title:'Parcial de Economía 3', date:'2026-10-10', progress:30, done:false},
  {id:'t2', title:'Entrega de investigación', date:'2026-10-14', progress:50, done:false},
  {id:'t3', title:'Parcial de Álgebra', date:'2026-10-20', progress:0, done:false},
  {id:'t4', title:'TP de Microeconomía', date:'2026-10-02', progress:100, done:true},
  {id:'t5', title:'Entrega de Matemática', date:'2026-10-03', progress:100, done:true},
  {id:'t6', title:'Entrega de Derecho 2', date:'2026-10-05', progress:100, done:true}
];
const SAMPLE_NOTES = [
  {name:'Resumen Economía 3 - Unidad 2.txt', body:'Unidad 2: inflación y política monetaria.\n- Causas: demanda, costos, expectativas.\n- Herramientas del BCRA: tasa de interés, encajes.\n- Para el parcial: repasar el modelo IS-LM.', shared:['economia-3']},
  {name:'Guía de ejercicios - Derivadas.txt', body:'Guía de Matemática: derivadas.\n1) Regla de la cadena.\n2) Derivada de un cociente.\n3) Optimización con restricciones.', shared:[]},
  {name:'Modelos de parcial Derecho 2.txt', body:'Modelos de parcial de Derecho 2 (2024-2025).\nTemas que se repiten: contratos, obligaciones, responsabilidad civil.', shared:['derecho-2']},
  {name:'Fórmulas para el final de Microeconomía.txt', body:'Elasticidad precio = %ΔQ / %ΔP.\nExcedente del consumidor = área bajo la demanda y sobre el precio.', shared:[]}
];
const noteFrom = (x, i) => ({id:'n' + (i + 1), name:x.name, desc:`${Math.max(1, Math.round(x.body.length / 1024 * 10) / 10 || 1)} KB · ${x.shared.length ? 'compartido en ' + x.shared.map(g => (getGroup(g) || {}).name).join(', ') : 'solo para vos'}`, type:'text/plain', data:'data:text/plain;charset=utf-8,' + encodeURIComponent(x.body), shared:x.shared});
const DEMO_PROFILE = {name:'Sofía', surname:'Prueba', age:'21', career:'Licenciatura en Economía', university:'Universidad de Buenos Aires', city:'Buenos Aires', photo:null};
function seedDemo() {
  const u = users();
  // limpieza de una prioridad de prueba y apuntes de ejemplo para la cuenta demo
  if (u['demo@nova.app']) {
    const k = 'u:demo@nova.app:tasks', t = store.get(k, null);
    if (t && t.some(x => x.title === 'Hjvd')) store.set(k, t.filter(x => x.title !== 'Hjvd'));
    const ek = 'u:demo@nova.app:events', ev = store.get(ek, null);
    if (ev && ev.some(x => x.name === 'Hjvd')) store.set(ek, ev.filter(x => x.name !== 'Hjvd'));
    if (store.get('u:demo@nova.app:notes', null) == null) store.set('u:demo@nova.app:notes', SAMPLE_NOTES.map(noteFrom));
    return;
  }
  u['demo@nova.app'] = {email:'demo@nova.app', password:'nova1234', profile:DEMO_PROFILE};
  store.set('users', u);
  store.set('u:demo@nova.app:tasks', SAMPLE_TASKS);
  store.set('u:demo@nova.app:notes', SAMPLE_NOTES.map(noteFrom));
  store.set('u:demo@nova.app:groups', ['economia-3']);
}

const SAMPLE_GROUPS = [
  {id:'economia-3', name:'Economía 3', sub:'FCE - UBA'},
  {id:'economia-4', name:'Economía 4', sub:'FCE - UBA'},
  {id:'derecho-2', name:'Derecho 2', sub:'FCE - UBA'},
  {id:'matematica', name:'Matemática', sub:'FCE - UBA'}
];
const SAMPLE_QUESTIONS = [
  {id:'q1', who:'Juana', av:1, text:'Yo ya rendí, el quiera tengo apuntes que estoy vendiendo', stars:6, mine:false},
  {id:'q2', who:'Sofía', av:2, text:'Buenas, algunx tiene apuntes para el final?Lo quiero rendir ahora', stars:12, mine:false},
  {id:'q3', who:'Mateo', av:3, text:'Alguien que quiera juntarse a estudiar por Palermo? Estoy libre el Lunes', stars:5, mine:false},
  {id:'q4', who:'Juana', av:1, text:'Saben si en esta mesa toman algo parecido a las anteriores? Tienen modelos de finales?', stars:3, mine:false}
];
const getGroup = id => SAMPLE_GROUPS.find(g => g.id === id);

/* ============ intros por sección ============ */
const INTROS = {
  timer:{ic:'alarm', title:'Organizá tu sesión de estudio', sub:'Bloques de enfoque con pausas para rendir más.'},
  calendario:{ic:'calendar_month', title:'Tus fechas importantes', sub:'Cargá exámenes y entregas y activá alarmas para no olvidarte.'},
  foro:{ic:'groups', title:'Compartí tu opinión', sub:'Preguntá y respondé en el foro de tu materia.'},
  chat:{ic:'person_add', title:'Consultá a tus compañeros', sub:'Resolvé dudas con quien cursa lo mismo que vos.'},
  perfil:{ic:'person', title:'Personalizá tu perfil', sub:'Contanos qué estudiás y dónde.'},
  metas:{ic:'check', title:'Organiza tus metas', sub:'Mirá tus prioridades de la semana y avanzá de a poco.'},
  apuntes:{ic:'bookmarks', title:'Ordená tus apuntes', sub:'Guardá tus archivos en un solo lugar.'},
  mapa:{ic:'location_on', title:'Cafés y bibliotecas para estudiar', sub:'Bibliotecas y espacios cerca tuyo.'}
};
const introSeen = () => uget('intros', {});
function introHTML(key) {
  const d = INTROS[key];
  return `<main class="intro" id="contenido" tabindex="-1"><span class="intro__disc" aria-hidden="true">${icon(d.ic, 'i--xl')}</span><h1 class="intro__title">${esc(d.title)}</h1><p class="intro__sub">${esc(d.sub)}</p><button class="btn btn--cal" data-action="intro-ok" data-key="${key}">Continuar</button></main>`;
}

/* ============ piezas de interfaz ============ */
const NAV = {
  back:(href)=>({icon:'chevron_left', href:href||'#/menu', label:'Volver'}),
  add:{icon:'person_add', href:'#/grupos', label:'Buscar grupos'},
  notes:{icon:'bookmarks', href:'#/apuntes', label:'Mis apuntes'}
};
function chromeHTML(s) {
  const back = s.back ? `<a class="icon-btn" href="${s.back}" aria-label="Volver">${icon('chevron_left')}</a>` : '';
  const title = s.title ? `<h1 class="topbar__title">${esc(s.title)}</h1>` : '<span class="topbar__spacer"></span>';
  return `<header class="topbar">${back}${title}<a class="icon-btn" href="#/menu" aria-label="Menú principal">${icon('menu')}</a></header>`;
}
function navHTML(s) {
  if (!s.nav) return '';
  const n = s.nav;
  const left = n.left || NAV.back(s.back);
  const right = n.right || {icon:'person', href:'#/perfil', label:'Perfil'};
  const item = (it, cur) => it.action
    ? `<button type="button" data-action="${it.action}" aria-label="${it.label}">${icon(it.icon)}</button>`
    : `<a href="${it.href}" aria-label="${it.label}"${cur ? ' aria-current="page"' : ''}>${icon(it.icon)}</a>`;
  return `<nav class="bottomnav" aria-label="Principal">${item(left, n.current === 'left')}${item({icon:'home', href:'#/menu', label:'Inicio'}, n.current === 'home')}${item(right, n.current === 'right')}</nav>`;
}
const field = (label, name, o = {}) => `<label class="field${o.eye ? ' field--eye' : ''}"><span>${label}</span><input name="${name}" type="${o.type || 'text'}" ${o.value != null ? `value="${esc(o.value)}"` : ''} ${o.auto ? `autocomplete="${o.auto}"` : ''} ${o.min ? `minlength="${o.min}"` : ''} ${o.required === false ? '' : 'required'} ${o.placeholder ? `placeholder="${esc(o.placeholder)}"` : ''}>${o.eye ? `<button type="button" class="eye" data-action="eye" aria-label="Mostrar contraseña" aria-pressed="false">${icon('visibility')}</button>` : ''}</label>`;
const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const FACEBOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#F1EEE6" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>';

/* Semáforo de estado: la luz encendida indica dónde está la tarea (arriba: por empezar, medio: en curso, abajo: lista) */
const ESTADOS = {pend:'Por empezar', curso:'En curso', listo:'Lista'};
const estado = t => t.done ? 'listo' : (t.progress > 0 ? 'curso' : 'pend');
function semaforo(e, big) {
  const luces = ['pend','curso','listo'].map(k => `<i class="luz luz--${k}${k === e ? ' is-on' : ''}"></i>`).join('');
  return `<span class="semaforo${big ? ' semaforo--l' : ''}" role="img" aria-label="Estado: ${ESTADOS[e].toLowerCase()}">${luces}</span>`;
}

/* ============ pantallas ============ */
const S = {};

S.inicio = () => ({
  bare:true,
  html:`<main class="screen screen--center screen--no-nav" id="contenido" tabindex="-1" style="gap:20px"><div class="glow glow--splash"></div><img class="logo logo--xl" src="logo.svg" alt=""><h1 class="wordmark">Nova<small>ayudante universitario</small></h1></main>`,
  setup(el) {
    const next = () => go(session() ? '#/menu' : '#/login');
    const t = setTimeout(next, 800);
    cleanups.push(() => clearTimeout(t));
    el.addEventListener('click', () => { clearTimeout(t); next(); });
  }
});

S.login = () => ({
  bare:true,
  html:`<main class="screen screen--no-nav" id="contenido" tabindex="-1" style="padding-top:40px"><div class="glow glow--auth"></div>
  <form class="auth" id="f-login" novalidate>
    <img class="logo" src="logo.svg" alt="" style="margin-bottom:6px">
    <h1 class="sr-only">Iniciá sesión</h1>
    ${field('Mail','email',{type:'email',auto:'username',placeholder:'abcde@hijk.com'})}
    ${field('Contraseña','password',{type:'password',auto:'current-password',eye:true})}
    <button class="btn btn--block" type="submit">Entrar</button>
    <p class="form-error" id="err" role="alert"></p>
    <p class="alt">¿Todavía no tenés cuenta?<a class="link" href="#/registro">Crear cuenta</a></p>
    <p class="alt muted" style="font-size:13px">Cuenta de prueba: demo@nova.app · nova1234</p>
    <div class="social">
      <button class="btn btn--dark" type="button" data-action="social">${GOOGLE}Seguir con Google</button>
      <button class="btn btn--dark" type="button" data-action="social">${FACEBOOK}Seguir con Facebook</button>
    </div>
  </form></main>`,
  setup(el) {
    el.querySelector('#f-login').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target, email = f.email.value.trim().toLowerCase(), pw = f.password.value;
      const err = el.querySelector('#err');
      if (!email || !pw) { err.textContent = 'Completá el mail y la contraseña.'; return; }
      const u = users()[email];
      if (!u || u.password !== pw) { err.textContent = 'Revisá el mail y la contraseña: no coinciden con ninguna cuenta.'; return; }
      store.set('session', {email});
      go(store.get('onboarded:' + email, false) ? '#/menu' : '#/bienvenida/1');
    });
  }
});

/* TODO(backend/legal): texto definitivo a cargo de quien administre los datos (Ley 25.326, Argentina) */
S.privacidad = () => ({
  back:'#/registro', title:'Privacidad', nav:{},
  html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Política de privacidad</h1>
  <div class="stack stack--l"><p class="h-title">Tus datos, en simple</p>
  <section><h2 class="sec-h">Qué guardamos</h2><p>Tu mail, tu nombre, tu carrera, tu foto, tus metas, fechas, apuntes y lo que publicás en foros y chats.</p></section>
  <section><h2 class="sec-h">Para qué</h2><p>Solo para que Nova funcione: armar tu plan, avisarte de tus fechas y conectarte con tus grupos. No vendemos tus datos.</p></section>
  <section><h2 class="sec-h">Qué podés hacer</h2><p>Ver, corregir o borrar tus datos cuando quieras: en Perfil, Ajustes, «Borrar mi cuenta y mis datos».</p></section>
  <p class="plan-note">Texto de ejemplo para el prototipo. Antes de publicar la app, reemplazalo por la política legal definitiva.</p>
  <a class="btn btn--block" href="#/registro">Volver</a></div></main>`
});
S.registro = () => ({
  bare:true,
  html:`<main class="screen screen--no-nav" id="contenido" tabindex="-1" style="padding-top:40px"><div class="glow glow--auth"></div>
  <form class="auth" id="f-reg" novalidate>
    <img class="logo" src="logo.svg" alt="" style="margin-bottom:6px">
    <h1 class="h-title center">Creá tu cuenta</h1>
    <div class="steps" role="img" aria-label="Paso 1 de 2"><i aria-current="step"></i><i></i></div>
    ${field('Mail','email',{type:'email',auto:'email',placeholder:'abcde@hijk.com'})}
    ${field('Contraseña (8 caracteres o más)','password',{type:'password',auto:'new-password',eye:true,min:8})}
    <label class="consent"><input type="checkbox" id="consent" name="consent"><span>Leí y acepto la <a class="link" href="#/privacidad">política de privacidad</a></span></label>
    <p class="form-error" id="err" role="alert"></p>
    <button class="btn btn--block" type="submit" id="reg-go" aria-disabled="true">Seguir</button>
    <p class="alt"><a class="link" href="#/login">Ya tengo cuenta</a></p>
  </form></main>`,
  setup(el) {
    const fr = el.querySelector('#f-reg'); gateForm(fr, '#reg-go', f => f.consent.checked && f.email.value.trim() && f.password.value.length >= 8);
    el.querySelector('#consent').addEventListener('change', () => fr.dispatchEvent(new Event('input')));
    el.querySelector('#f-reg').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target, email = f.email.value.trim().toLowerCase(), pw = f.password.value;
      const err = el.querySelector('#err');
      if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Revisá el mail: parece incompleto.'; return; }
      if (pw.length < 8) { err.textContent = 'La contraseña necesita al menos 8 caracteres.'; return; }
      const u = users();
      if (u[email]) { err.textContent = 'Ese mail ya tiene una cuenta. Iniciá sesión.'; return; }
      u[email] = {email, password:pw, profile:{}}; store.set('users', u);
      store.set('session', {email});
      go('#/registro/datos');
    });
  }
});

function datosScreen(first) {
  const p = (me() || {}).profile || {};
  return {
    bare:true,
    html:`<main class="screen${first ? ' screen--no-nav' : ''}" id="contenido" tabindex="-1" style="padding-top:28px">
    <form class="stack" id="f-datos" novalidate>
      <h1 class="sr-only">Datos personales</h1>
      ${first ? '<div class="steps" role="img" aria-label="Paso 2 de 2"><i></i><i aria-current="step"></i></div>' : ''}
      <div class="photo"><div class="photo-pick" id="photo">${p.photo ? `<img src="${safeImg(p.photo)}" alt="Tu foto">` : '<span>Foto</span>'}</div><label class="photo-add" aria-label="Agregar foto">${icon('add')}<input type="file" id="photo-in" accept="image/*" class="sr-only"></label></div>
      ${field('Nombre','name',{value:p.name,auto:'given-name'})}
      ${field('Apellido','surname',{value:p.surname,auto:'family-name'})}
      ${field('Edad','age',{type:'number',value:p.age,required:false})}
      <div style="height:6px"></div>
      ${field('Carrera universitaria','career',{value:p.career})}
      ${field('Universidad en la que cursás','university',{value:p.university})}
      ${field('Ciudad','city',{value:p.city,required:false})}
      <p class="form-error" id="err" role="alert"></p>
      <button class="btn btn--block" type="submit">${first ? 'Guardar y seguir' : 'Actualizar datos personales'}</button>
      ${first ? '' : '<a class="link center" href="#/perfil">Cancelar</a>'}
    </form></main>`,
    setup(el) {
      let photo = p.photo || null;
      el.querySelector('#photo-in').addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        const chk = await NOVA_SEC.checkUpload(f, 'image'); if (!chk.ok) { toast(chk.why); e.target.value = ''; return; }
        const img = new Image(), url = URL.createObjectURL(f);
        img.onload = () => {
          const c = document.createElement('canvas'), s = 256, r = Math.min(img.width, img.height);
          c.width = c.height = s; c.getContext('2d').drawImage(img, (img.width - r)/2, (img.height - r)/2, r, r, 0, 0, s, s);
          photo = c.toDataURL('image/jpeg', .85); URL.revokeObjectURL(url);
          el.querySelector('#photo').innerHTML = `<img src="${photo}" alt="Tu foto">`;
        };
        img.src = url;
      });
      el.querySelector('#f-datos').addEventListener('submit', e => {
        e.preventDefault();
        const f = e.target, err = el.querySelector('#err');
        const prof = {name:f.name.value.trim(), surname:f.surname.value.trim(), age:f.age.value.trim(), career:f.career.value.trim(), university:f.university.value.trim(), city:f.city.value.trim(), photo};
        if (!prof.name || !prof.surname || !prof.career || !prof.university) { err.textContent = 'Completá nombre, apellido, carrera y universidad.'; return; }
        const u = users(), s = session(); u[s.email].profile = prof; store.set('users', u);
        if (first) { go('#/bienvenida/1'); } else { toast('Datos actualizados'); go('#/perfil'); }
      });
    }
  };
}
S.datos = () => datosScreen(false);
S['registro/datos'] = () => datosScreen(true);

S.bienvenida = ([n]) => {
  const first = n !== '2';
  const body = first
    ? `<main class="intro intro--orange" id="contenido" tabindex="-1"><img class="logo logo--xl" src="logo.svg" alt=""><h1 class="intro__title">Bienvenida a Nova</h1><p class="intro__sub">Tu ayudante para organizar la facultad.</p><button class="btn btn--cal" data-action="goto" data-to="#/bienvenida/2">Continuar</button></main>`
    : `<main class="intro" id="contenido" tabindex="-1"><span class="intro__disc" aria-hidden="true">${icon('check', 'i--xl')}</span><h1 class="intro__title">Ya está tu cuenta</h1><p class="intro__sub">Empecemos por organizar tu semana de estudio.</p><button class="btn btn--cal" data-action="onboarded">Empezar</button></main>`;
  return {bare:true, html:body};
};

S.menu = () => {
  const p = (me() || {}).profile || {};
  return {
    bare:true,
    html:`<main class="screen screen--no-nav" id="contenido" tabindex="-1" style="padding-top:36px"><div class="glow glow--menu"></div>
  <img class="logo logo--s" src="logo.svg" alt="">
  <h1 class="greet">Hola${p.name ? ', ' + esc(p.name) : ''}</h1>
  <p class="greet__sub">¿Qué querés hacer hoy?</p>
  <ul class="menu-list">
    <li><a href="#/plan">Plan de estudio</a></li>
    <li><a href="#/timer">Sesión de estudio</a></li>
    <li><a href="#/calendario">Fechas importantes</a></li>
    <li><a href="#/grupos">Grupos de estudio</a></li>
    <li><a href="#/mapa">Cafés y bibliotecas de estudio</a></li>
    <li><a href="#/perfil">Perfil</a></li>
  </ul></main>`
  };
};

/* ---------- Timer ---------- */
const T = {min:null, phases:[], idx:0, endAt:0, left:0, running:false, paused:false, done:0, taskId:null, h:null};
const MIN_MAX = 240;
const unit = () => /[?&]rapido\b/.test(location.search) ? 1 : 60;
const hms = s => `${pad(Math.floor(s/3600))}:${pad(Math.floor(s%3600/60))}:${pad(s%60)}`;
function timerStart(taskId) {
  T.phases = [{t:'foco', s:T.min*unit()}]; T.idx = 0; T.done = 0; if (taskId) T.taskId = taskId;
  T.endAt = Date.now() + T.phases[0].s*1000; T.running = true; T.paused = false;
}
function timerLeft() { return T.paused ? T.left : Math.max(0, Math.round((T.endAt - Date.now())/1000)); }
function timerTick() {
  if (!T.running || T.paused) return;
  if (Date.now() >= T.endAt) {
    if (T.phases[T.idx].t === 'foco') T.done++;
    T.idx++;
    if (T.idx >= T.phases.length) { timerFinish(); return; }
    T.endAt = Date.now() + T.phases[T.idx].s*1000;
  }
  paintTimer();
}
function timerFinish() {
  const ok = T.done > 0, taskId = T.taskId; T.taskId = null;
  T.running = false; T.paused = false; T.idx = 0;
  if (ok) {
    if (taskId) { const t = uget('tasks', []); const k = t.find(x => x.id === taskId); if (k && !k.done) { k.progress = Math.min(100, k.progress + 10); uset('tasks', t); } }
    go('#/felicitaciones/sesion');
  } else { paintTimer(); toast('Sesión terminada'); }
}
function announce(m) { const r = document.getElementById('live'); if (r) r.textContent = m; }
function paintTimer() {
  const dial = document.getElementById('dial'); if (!dial) return;
  const time = document.getElementById('dial-time'), phase = document.getElementById('dial-phase');
  const ph = T.phases[T.idx], left = T.running ? timerLeft() : (T.min ? T.min*60 : 0);
  time.textContent = hms(left);
  dial.setAttribute('aria-label', `Tiempo restante ${hms(left)}`);
  const frac = T.running && ph ? 1 - left/ph.s : 0;
  dial.style.setProperty('--a', (360*frac) + 'deg');
  dial.classList.toggle('dial--paused', T.paused);
  if (T.running) { phase.hidden = false; phase.textContent = T.paused ? 'En pausa' : 'Estudiando'; } else phase.hidden = true;
  const b1 = document.getElementById('t-main'), b2 = document.getElementById('t-second'), fld = document.getElementById('t-hint'), inp = document.getElementById('t-min');
  if (b1) { b1.textContent = !T.running ? 'Empezar' : (T.paused ? 'Reanudar' : 'Pausar'); gate(b1, T.running || !!T.min); }
  if (b2) b2.hidden = !T.running;
    if (inp) inp.hidden = T.running;
  if (T.running) dial.setAttribute('role', 'timer'); else dial.removeAttribute('role');
}
S.timer = () => ({
  intro:'timer', back:'#/menu', title:'Sesión de estudio', nav:{},
  html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Sesión de estudio</h1>
    <div class="dial" id="dial"><span class="dial__time" id="dial-time">00:00:00</span><input id="t-min" class="dial__input" inputmode="numeric" autocomplete="off" aria-label="Minutos de estudio, de 1 a ${MIN_MAX}" aria-describedby="t-hint"><span class="dial__phase" id="dial-phase" hidden></span></div>
    <p class="sr-only" id="t-hint">Tocá el reloj y escribí los minutos, de 1 a ${MIN_MAX}.</p>
    <div class="stack"><button class="btn btn--block" id="t-main" data-action="t-main" aria-disabled="true">Empezar</button><button class="btn btn--block btn--dark" id="t-second" data-action="t-second" hidden>Terminar sesión</button></div>
    <div class="sr-only" id="live" aria-live="polite"></div></main>`,
  setup(el) {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    if (q.get('task')) { T.taskId = q.get('task'); history.replaceState(null, '', '#/timer'); }
    const inp = el.querySelector('#t-min'); if (T.min) inp.value = T.min;
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 3);
      const n = +inp.value; T.min = n >= 1 && n <= MIN_MAX ? n : null; paintTimer();
      el.querySelector('#t-hint').textContent = inp.value && !T.min ? `Escribí un número de 1 a ${MIN_MAX}.` : `Tocá el reloj y escribí los minutos, de 1 a ${MIN_MAX}.`;
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (T.min) el.querySelector('#t-main').click(); } });
    paintTimer();
    T.h = setInterval(timerTick, 100);
    cleanups.push(() => clearInterval(T.h));
  }
});

/* ---------- Hojas modales ---------- */
let sheetOpen = null;
function openSheet(inner, o = {}) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="scrim scrim--clear" data-action="close-sheet"></div><div class="sheet${o.free ? ' sheet--free' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.label || '')}">${inner}</div>`;
  VIEW.append(...wrap.children);
  const sh = VIEW.querySelector('.sheet');
  sheetOpen = {sh, scrim:VIEW.querySelector('.scrim'), prev:document.activeElement, o};
  (sh.querySelector('button, input') || sh).focus();
}
function closeSheet() {
  if (!sheetOpen) return;
  sheetOpen.sh.remove(); sheetOpen.scrim.remove();
  const p = sheetOpen.prev; sheetOpen = null; if (p && p.focus) p.focus();
}
document.addEventListener('keydown', e => {
  if (!sheetOpen) return;
  if (e.key === 'Escape') { closeSheet(); return; }
  if (e.key === 'Tab') {
    const f = [...sheetOpen.sh.querySelectorAll('button, input, a[href]')].filter(x => !x.disabled);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

S.felicitaciones = ([kind, gid]) => {
  const meta = kind === 'meta';
  return {
    back:'#/menu', nav:{},
    html:`<main class="screen screen--center" id="contenido" tabindex="-1"><section class="card card--modal center"><h1 class="h-display">${meta ? 'Muy bien' : '¡Bien hecho!'}</h1><p>${meta ? 'Guardamos tu meta. Ahora vamos por ella' : 'Completaste tu sesión de estudio de hoy'}</p>${meta ? `<a class="btn btn--cal btn--block" style="margin-top:22px" href="#/plan/${esc(gid || '')}">Plan de estudio</a>` : ''}</section></main>`
  };
};

/* ---------- Prioridades / metas ---------- */
const tasks = () => uget('tasks', []);
S.metas = ([id]) => {
  const all = tasks();
  if (id) return metaDetail(all.find(t => t.id === id), all);
  const done = all.filter(t => t.done), prog = all.filter(t => !t.done).sort((a, b) => a.date.localeCompare(b.date));
  const feat = prog[0];
  const chip = t => `<li><a class="chip" href="#/metas/${t.id}"><span class="chip__name">${esc(t.title)}</span><span class="chip__date">${shortDate(t.date)}</span></a></li>`;
  const group = (list, e, label) => `<section class="prior" aria-label="${label}"><h2 class="prior__h">${semaforo(e)}<span>${label} <small>${list.length}</small></span></h2><ul class="chips">${list.map(chip).join('')}</ul></section>`;
  return {
    intro:'metas', back:'#/plan', title:'Esta semana', nav:{},
    html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Tus prioridades de la semana</h1>
    ${all.length ? `<div class="stack stack--l">${feat ? `<p class="kicker">Lo próximo</p>` + featureCard(feat) + `<button class="btn btn--block" data-action="start-block" data-id="${feat.id}">Estudiar ahora</button>` : ''}
    ${prog.length > 1 ? group(prog.slice(1), 'pend', 'Para después') : ''}${done.length ? group(done, 'listo', 'Listas') : ''}</div>`
    : `<div class="empty"><p class="h-title">Todavía no hay prioridades</p><p>Cargá un examen o una entrega en fechas importantes y aparece acá.</p><a class="btn" href="#/calendario">Ir a fechas importantes</a></div>`}</main>`
  };
};
function featureCard(t) {
  const [, m, d] = t.date.split('-').map(Number), e = estado(t);
  return `<section class="feature" aria-label="${esc(t.title)}"><div class="feature__top">${semaforo(e, true)}<div><div class="feature__name">${esc(t.title)}</div><div class="feature__date">Para el ${d}/${m}</div></div></div>
  <div class="progress"><div class="progress__label">${t.progress}%<small>completado</small></div><div class="progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${t.progress}" aria-label="Avance de ${esc(t.title)}"><span style="width:${t.progress}%"></span></div></div></section>`;
}
function metaDetail(t, all) {
  if (!t) return {back:'#/metas', title:'Meta', nav:{}, html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Meta</h1><div class="empty"><p>Esa prioridad ya no existe.</p><a class="btn" href="#/metas">Volver a mis prioridades</a></div></main>`};
  return {
    back:'#/metas', title:'Meta', nav:{},
    html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">${esc(t.title)}</h1><div class="stack stack--l">${featureCard(t)}<div class="stack">${t.done ? '' : `<button class="btn btn--block" data-action="start-block" data-id="${t.id}">Estudiar ahora</button>`}<a class="btn btn--block btn--dark" href="#/metas">Volver a mis prioridades</a><button class="btn btn--block btn--dark" data-action="del-task" data-id="${t.id}">Eliminar esta prioridad</button></div></div></main>`
  };
}

/* ---------- Calendario ---------- */
const events = () => uget('events', []);
let cal = null;
function calState() { if (!cal) { const n = new Date(); cal = {y:n.getFullYear(), m:n.getMonth(), sel:iso(n), picked:false}; } return cal; }
function calGrid() {
  const c = calState(), first = new Date(c.y, c.m, 1), n = new Date(c.y, c.m + 1, 0).getDate();
  const ev = new Set(events().map(e => e.date)), today = iso(new Date());
  const dows = ['D','L','M','M','J','V','S'], names = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  let h = dows.map((d, i) => `<span class="dow" aria-label="${names[i]}">${d}</span>`).join('');
  for (let i = 0; i < first.getDay(); i++) h += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const s = `${c.y}-${pad(c.m+1)}-${pad(d)}`, dt = new Date(c.y, c.m, d);
    h += `<button type="button" class="cal-day${ev.has(s) ? ' has-event' : ''}" data-action="cal-pick" data-date="${s}" aria-pressed="${s === c.sel}" ${s === today ? 'aria-current="date"' : ''} aria-label="${DAYS[dt.getDay()]} ${d} de ${MONTHS[c.m]}${ev.has(s) ? ', con eventos' : ''}">${d}</button>`;
  }
  return h;
}
function calAgenda() {
  const c = calState(), list = events().filter(e => e.date === c.sel).sort((a, b) => a.start.localeCompare(b.start));
  const body = list.length
    ? `<ul class="agenda" style="margin-bottom:14px">${list.map(e => `<li style="background:var(--cobre-deep);border-color:var(--cobre);color:var(--cal)"><time datetime="${e.start}" style="color:var(--mandarina)">${e.start}</time><span style="flex:1">${esc(e.name)}</span><button type="button" class="icon-btn" style="color:var(--cal)" data-action="ask-del-event" data-id="${e.id}" aria-label="Eliminar ${esc(e.name)}">${icon('delete')}</button></li>`).join('')}</ul>`
    : `<p class="agenda__empty" style="margin-bottom:14px">No hay eventos este día</p>`;
  return `${body}<button class="btn btn--block" data-action="cal-add">${c.picked ? 'Agregar evento' : 'Elegí un día'}</button>`;
}
S.calendario = () => {
  const c = calState();
  return {
    intro:'calendario', back:'#/menu', title:'Fechas importantes', nav:{},
    html:`<main class="screen screen--flush" id="contenido" tabindex="-1"><h2 class="sr-only">Elegí un día</h2>
    <div class="band band--center" style="gap:4px"><button class="icon-btn" style="color:var(--cal)" data-action="cal-day" data-d="-1" aria-label="Día anterior">${icon('chevron_left')}</button><p class="band__title" id="cal-day-title" aria-live="polite" style="min-width:12ch;text-align:center;text-transform:none;font-size:24px">${dayLabel(c.sel)}</p><button class="icon-btn" style="color:var(--cal)" data-action="cal-day" data-d="1" aria-label="Día siguiente">${icon('chevron_right')}</button></div>
    <div style="padding:10px 14px 0"><div style="display:flex;justify-content:space-between;align-items:center;gap:4px"><p class="h-sub" id="cal-month-title" aria-live="polite" style="margin:0;padding-left:6px;font-size:20px">${cap(MONTHS[c.m])} ${c.y}</p><span style="display:flex"><button class="icon-btn" data-action="cal-month" data-d="-1" aria-label="Mes anterior">${icon('chevron_left')}</button><button class="icon-btn" data-action="cal-month" data-d="1" aria-label="Mes siguiente">${icon('chevron_right')}</button></span></div>
    <div class="cal-grid" id="cal-grid">${calGrid()}</div></div>
    <section class="card card--orange" style="margin:22px 20px 0;padding:22px 18px" id="cal-card" aria-label="Eventos del día">${calAgenda()}</section></main>`
  };
};
function calRepaint() {
  const c = calState();
  const g = document.getElementById('cal-grid'); if (!g) return;
  g.innerHTML = calGrid();
  document.getElementById('cal-card').innerHTML = calAgenda();
  document.getElementById('cal-day-title').textContent = dayLabel(c.sel);
  const t = document.getElementById('cal-month-title'); if (t) t.textContent = `${cap(MONTHS[c.m])} ${c.y}`;
}
let draft = null;
S['evento/hora'] = ([date]) => {
  const d = date || calState().sel;
  const hrs = Array.from({length:24}, (_, i) => `${pad(i)}:00`);
  return {
    back:'#/calendario', title:cap(MONTHS[parseISO(d).getMonth()]),
    html:`<main class="screen screen--flush screen--has-dock" id="contenido" tabindex="-1"><div class="band"><h2 class="band__title" style="text-transform:none">${dayLabel(d)}</h2></div>
    <div class="hours" role="group" aria-label="Elegí el horario de inicio">${hrs.map(h => `<button type="button" class="hour" data-action="pick-hour" data-h="${h}" aria-pressed="false">${h}</button>`).join('')}</div>
    <form class="dock" id="f-name" novalidate><p class="hint" id="hint" aria-live="polite">Elegí un horario para seguir.</p><p class="form-error" id="err" role="alert"></p><div class="pill-input"><input name="name" placeholder="Elegí un horario primero" aria-label="Nombre del evento" autocomplete="off" disabled><button class="send" type="submit" aria-label="Continuar" aria-disabled="true">${icon('check')}</button></div></form></main>`,
    setup(el) {
      draft = {date:d, start:null, name:''};
      const form = el.querySelector('#f-name'), inp = form.name;
      const sync = () => { gate(form.querySelector('.send'), !!draft.start && inp.value.trim().length > 0); };
      draft.sync = () => {
        const on = !!draft.start; inp.disabled = !on;
        inp.placeholder = on ? 'Nombre del evento' : 'Elegí un horario primero';
        el.querySelector('#hint').textContent = on ? (inp.value.trim() ? '' : `Empieza a las ${draft.start}. Ahora ponele un nombre.`) : 'Elegí un horario para seguir.';
        sync(); if (on && document.activeElement && document.activeElement.classList.contains('hour') === false) inp.focus();
      };
      form.addEventListener('input', () => draft.sync());
      form.addEventListener('submit', e => {
        if (form.querySelector('.send').getAttribute('aria-disabled') === 'true') { e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
      el.querySelector('#f-name').addEventListener('submit', e => {
        e.preventDefault();
        const name = e.target.name.value.trim();
        if (!name) { el.querySelector('#err').textContent = 'Ponele un nombre al evento.'; return; }
        draft.name = name; go('#/evento/nuevo');
      });
    }
  };
};
S['evento/nuevo'] = () => {
  if (!draft || !draft.start) return {redirect:'#/calendario'};
  const [h, m] = draft.start.split(':').map(Number);
  draft.end = `${pad((h + 1) % 24)}:${pad(m)}`; draft.sameDay = true; draft.dayBefore = false;
  return {
    bare:true,
    html:`<main class="screen" id="contenido" tabindex="-1" style="display:flex;flex-direction:column;padding-top:36px"><h1 class="sr-only">Nuevo evento</h1>
    <label class="sr-only" for="ev-name">Nombre de evento</label><input class="name-input" id="ev-name" value="${esc(draft.name)}" autocomplete="off">
    <div style="height:56px"></div>
    <div class="line-row"><span class="h-sub">Inicio</span><span style="display:flex;gap:12px;align-items:center"><span>${dayLabel(draft.date)}</span><input type="time" id="t-start" value="${draft.start}" aria-label="Hora de inicio"></span></div>
    <div class="line-row"><span class="h-sub">Fin</span><input type="time" id="t-end" value="${draft.end}" aria-label="Hora de fin"></div>
    <div class="stack stack--s" style="margin-top:28px">
      <div class="switch-row"><span id="al1">Avisarme ese día</span><button type="button" class="switch" role="switch" aria-checked="true" aria-labelledby="al1" data-action="alarm" data-k="sameDay"></button></div>
      <div class="switch-row"><span id="al2">Avisarme el día anterior</span><button type="button" class="switch" role="switch" aria-checked="false" aria-labelledby="al2" data-action="alarm" data-k="dayBefore"></button></div></div>
    <p class="form-error" id="err" role="alert" style="margin-top:12px"></p>
    <div class="actions-bar"><button type="button" data-action="goto" data-to="#/calendario">Cancelar</button><button type="button" data-action="save-event">Guardar</button></div></main>`
  };
};
S['evento/confirmado'] = ([id]) => {
  const e = events().find(x => x.id === id);
  if (!e) return {redirect:'#/calendario'};
  const [, m, d] = e.date.split('-').map(Number), hasAlarm = e.alarm.sameDay || e.alarm.dayBefore;
  return {
    nav:{left:NAV.notes}, title:'',
    html:`<main class="screen screen--center" id="contenido" tabindex="-1"><section class="card card--modal center"><h1 class="h-sub" style="font-family:var(--font-body);font-weight:400;font-size:17px">${hasAlarm ? 'Te avisamos el' : 'Evento guardado para'}</h1><p style="display:flex;align-items:center;justify-content:center;gap:12px;font:400 30px/1 var(--font-title)">${hasAlarm ? icon('notifications_fill','i--l') : ''}<span>${d}/${m}<br>${e.start.replace(':','')}HS</span></p><p class="h-title" style="text-transform:uppercase">${esc(e.name)}</p></section></main>`
  };
};

/* ---------- Grupos y foro ---------- */
const joined = () => uget('groups', []);
S.grupos = () => ({
  intro:'foro', back:'#/menu', title:'Grupos', nav:{},
  html:`<main class="screen screen--flush" id="contenido" tabindex="-1"><h2 class="sr-only">Buscá tu grupo</h2>
  <form class="search" role="search" onsubmit="return false"><div class="pill-input"><input id="q" type="search" placeholder="Buscar materia" aria-label="Buscar grupos por materia" autocomplete="off"></div></form>
  <div class="group-list" id="glist" aria-live="polite">${groupList('')}</div></main>`,
  setup(el) { el.querySelector('#q').addEventListener('input', e => { el.querySelector('#glist').innerHTML = groupList(e.target.value); }); }
});
function groupList(q) {
  const list = SAMPLE_GROUPS.filter(g => norm(g.name).includes(norm(q.trim())));
  if (!list.length) return `<div class="empty"><p class="h-title">No hay grupos con ese nombre</p><p>Probá con otra palabra.</p></div>`;
  return list.map(g => `<button type="button" class="group" data-action="goto" data-to="#/grupo/${g.id}" aria-pressed="false"><span class="group__disc" aria-hidden="true">${icon('groups')}</span><span><span class="group__name">${esc(g.name)}</span><span class="group__sub">${esc(g.sub)}</span></span></button>`).join('');
}
S.grupo = ([id]) => {
  const g = getGroup(id); if (!g) return {redirect:'#/grupos'};
  const already = joined().includes(id);
  return {
    back:'#/grupos', nav:{left:NAV.add},
    html:`<main class="screen" id="contenido" tabindex="-1" style="display:flex;flex-direction:column;gap:22px;align-items:center;text-align:center"><div><h1 class="h-display" style="font-size:36px;text-transform:uppercase">${esc(g.name)}</h1><p class="h-sub" style="margin-top:6px;text-transform:uppercase;color:var(--cal)">${esc(g.sub)}</p></div>
    <span class="join-disc" aria-hidden="true">${icon('groups','i--xl')}</span>
    <p>${already ? 'Ya sos parte de este grupo.' : '¿Querés unirte a este grupo?'}</p>
    ${already
      ? `<div class="confirm-actions"><span class="round-btn round-btn--no" aria-disabled="true" role="img" aria-label="No disponible: ya sos parte del grupo">${icon('close')}</span><span class="round-btn" aria-disabled="true" role="img" aria-label="No disponible: ya sos parte del grupo">${icon('check')}</span></div><a class="btn" href="#/foro/${id}">Ir al foro</a>`
      : `<div class="confirm-actions"><a class="round-btn round-btn--no" href="#/grupos" aria-label="No unirme">${icon('close')}</a><button class="round-btn" data-action="join" data-id="${id}" aria-label="Unirme al grupo">${icon('check')}</button></div>`}</main>`
  };
};
/* Contenido de ejemplo de cada grupo (TODO(backend): GET /groups/{id}/avisos, /notes, /questions) */
const GROUP_SEED = {
  'economia-3': {aviso:{who:'Juana', av:1, title:'Mesa de final', text:'Abrió la inscripción: mesa del 15/12 a las 9:00, aula 210. Hay tiempo hasta el 12/12.', date:'2026-12-15'}, final:{who:'Sofía', av:2, text:'¿Alguien sabe qué temas entran en el final de ahora? ¿Va todo el programa o desde la unidad 3?'}, notes:[['Resumen unidad 3 - Inflación.txt','Mateo','Inflación: causas por demanda, por costos y por expectativas. Repasar IS-LM.'],['Modelos de final 2024.txt','Juana','Modelos de final de los últimos tres años, con los temas que más se repiten.']]},
  'economia-4': {aviso:{who:'Mateo', av:3, title:'Cierre de cursada', text:'El TP integrador se entrega el 10/12 por el campus. Después se rinde en la mesa del 19/12.', date:'2026-12-19'}, final:{who:'Juana', av:1, text:'¿Alguien sabe si el final de ahora incluye el caso del TP integrador o es solo teoría?'}, notes:[['Guía de repaso - Economía 4.txt','Sofía','Temas del final: crecimiento, ciclo económico y política fiscal.']]},
  'derecho-2': {aviso:{who:'Sofía', av:2, title:'Fecha de final', text:'La mesa es el 17/12 a las 14:00. Llevar DNI y libreta.', date:'2026-12-17'}, final:{who:'Mateo', av:3, text:'¿Alguien sabe cómo es el final de ahora, oral o escrito? ¿Entran los casos de jurisprudencia?'}, notes:[['Cuadro de contratos.txt','Juana','Cuadro comparativo de contratos típicos y sus elementos.'],['Preguntas frecuentes del oral.txt','Sofía','Preguntas que suelen tomar en el oral.']]},
  'matematica': {aviso:{who:'Mateo', av:3, title:'Mesa de final', text:'Final de Matemática el 16/12 a las 10:00. Se puede llevar calculadora simple.', date:'2026-12-16'}, final:{who:'Juana', av:1, text:'¿Alguien sabe si en el final de ahora entra optimización con restricciones? No la vimos en clase.'}, notes:[['Fórmulas de derivadas.txt','Sofía','Tabla de derivadas e integrales básicas.'],['Ejercicios resueltos - Final 2025.txt','Mateo','Cinco ejercicios del final pasado con resolución paso a paso.']]}
};
const gSeed = id => GROUP_SEED[id] || {aviso:null, final:null, notes:[]};
const questions = id => store.get('foro:' + id, [...(gSeed(id).final ? [{id:'f-' + id, ...gSeed(id).final, stars:4, mine:false}] : []), ...(id === 'economia-3' ? SAMPLE_QUESTIONS : [])]);
const gNotes = id => store.get('gnotes:' + id, gSeed(id).notes.map(([name, who, body], i) => ({id:`s${i}`, name, who, data:'data:text/plain;charset=utf-8,' + encodeURIComponent(body)})));
const avisos = id => store.get('avisos:' + id, gSeed(id).aviso ? [{id:'a1', ...gSeed(id).aviso}] : []);
function groupExtras(id) {
  const av = avisos(id), nt = gNotes(id), shortD = d => { const [, m, dd] = d.split('-').map(Number); return `${dd}/${m}`; };
  return `<section class="g-sec" aria-labelledby="g-av"><h2 id="g-av" class="g-sec__h">Avisos</h2>${av.length ? av.map(a => `<article class="aviso"><span class="aviso__date" aria-label="Fecha ${shortD(a.date)}">${icon('calendar_month','i--s')}${shortD(a.date)}</span><div><strong>${esc(a.title)}</strong><p>${esc(a.text)}</p><p class="aviso__who">Lo publicó ${esc(a.who)}</p></div></article>`).join('') : '<p class="g-empty">Todavía no hay avisos.</p>'}</section>
  <section class="g-sec" aria-labelledby="g-nt"><h2 id="g-nt" class="g-sec__h">Apuntes de la comunidad</h2>${nt.length ? `<ul class="notes notes--g">${nt.map(n => `<li class="note">${icon('bookmark_fill')}<div class="note__t"><strong>${esc(n.name)}</strong><span>Subido por ${esc(n.who)}</span></div><button class="icon-btn" data-action="dl-gnote" data-g="${id}" data-id="${esc(n.id)}" aria-label="Descargar ${esc(n.name)}">${icon('download')}</button></li>`).join('')}</ul>` : '<p class="g-empty">Todavía nadie subió apuntes.</p>'}
  <label class="btn btn--block btn--dark g-upload">${icon('add')}<span>Subir un apunte al grupo</span><input type="file" id="gnote-in" class="sr-only" accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"></label></section>
  <h2 class="g-sec__h g-sec__h--q">Preguntas</h2>`;
}

S.foro = ([id]) => {
  const g = getGroup(id); if (!g) return {redirect:'#/grupos'};
  return {
    back:`#/grupo/${id}`, title:'Foro',
    html:`<main class="screen screen--flush screen--has-dock" id="contenido" tabindex="-1"><div class="band"><div><h2 class="band__title">${esc(g.name)}</h2><p class="band__sub">${esc(g.sub)}</p></div></div>
    <div id="g-extras">${groupExtras(id)}</div><ul class="q-list" id="qlist" aria-live="polite">${qList(id)}</ul>
    <form class="dock" id="f-q" novalidate><div class="pill-input"><input name="text" placeholder="Escribí tu pregunta" aria-label="Escribí tu pregunta" autocomplete="off"><button class="send" type="submit" aria-label="Publicar" aria-disabled="true">${icon('check')}</button></div></form></main>`,
    setup(el) {
      el.querySelector('#gnote-in').addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        const chk = await NOVA_SEC.checkUpload(f, 'note'); if (!chk.ok) { toast(chk.why); e.target.value = ''; return; }
        const rd = new FileReader();
        rd.onload = () => {
          const p = (me() || {}).profile || {}, list = gNotes(id);
          list.unshift({id:uid(), name:NOVA_SEC.cleanName(f.name), who:p.name || 'Vos', data:rd.result});
          try { store.set('gnotes:' + id, list); } catch (err) { toast('No hay espacio para guardar el archivo.'); return; }
          // TODO(backend): POST /groups/{id}/notes (multipart); el servidor lo escanea antes de publicarlo
          render(); toast('Apunte subido al grupo');
        };
        rd.readAsDataURL(f);
      });
      const fq = el.querySelector('#f-q'); const upd = gateForm(fq, '.send', f => f.text.value.trim().length > 0);
      fq.addEventListener('submit', e => {
        e.preventDefault(); const t = e.target.text.value.trim(); if (!t) return;
        const list = questions(id); const p = (me() || {}).profile || {};
        list.unshift({id:uid(), who:p.name || 'Vos', av:3, text:t, stars:0, mine:true, photo:p.photo || null}); store.set('foro:' + id, list);
        e.target.reset(); upd(); el.querySelector('#qlist').innerHTML = qList(id); toast('Pregunta publicada');
      });
    }
  };
};
function qList(id) {
  const favs = uget('favs', {}), list = questions(id);
  if (!list.length) return `<li class="empty"><p class="h-title">Todavía no hay preguntas</p><p>Hacé la primera y empezá la conversación.</p></li>`;
  return list.map(q => {
    const fav = !!favs[q.id], stars = q.stars + (fav ? 1 : 0);
    return `<li class="q"><div class="q__who"><img src="${safeImg(q.photo) || `avatar-${q.av}.png`}" alt="${esc(q.who)}" width="40" height="40">${q.mine ? '' : `<button type="button" data-action="goto" data-to="#/chat/confirmar/${encodeURIComponent(q.who)}" aria-label="Enviar mensaje privado a ${esc(q.who)}">${icon('person_add','i--s')}</button>`}</div>
    <div class="q__body"><p>${esc(q.text)}</p>${q.note ? `<p class="q__note">${icon('bookmark_fill','i--s')}<span>${esc(q.note)}</span></p>` : ''}<p class="q__stars">${icon('star_fill','i--s')}<span>${stars}</span></p></div>
    <div class="q__side"><button type="button" data-action="fav" data-id="${q.id}" aria-pressed="${fav}" aria-label="${fav ? 'Quitar de favoritas' : 'Marcar como favorita'}">${icon(fav ? 'star_fill' : 'star')}</button><button type="button" data-action="reply" data-who="${esc(q.who)}" aria-label="Responder a ${esc(q.who)}">${icon('edit')}</button></div></li>`;
  }).join('');
}
S['chat/confirmar'] = ([who]) => {
  const name = decodeURIComponent(who || '');
  return {
    back:'#/grupos', nav:{left:NAV.add},
    html:`<main class="screen screen--center" id="contenido" tabindex="-1"><section class="card card--modal center"><h1 class="h-sub" style="font-family:var(--font-body);font-weight:400;font-size:19px;line-height:1.4">Chat de estudio<br>con ${esc(name)}</h1><p style="margin-top:10px">Para consultar dudas o compartir apuntes de la materia.</p><div class="confirm-actions"><a class="round-btn round-btn--no" href="#/grupos" aria-label="Cancelar">${icon('close')}</a><a class="round-btn" href="#/chat/${encodeURIComponent(name)}" aria-label="Abrir chat de estudio con ${esc(name)}">${icon('check')}</a></div></section></main>`
  };
};
const AVATAR_OF = {Juana:1, 'Sofía':2, Mateo:3};
S.chat = ([who]) => {
  const name = decodeURIComponent(who || ''), key = 'chat:' + (session() || {}).email + ':' + name;
  const seed = name === 'Juana' ? [{me:false,t:'Buenas, como va?\nVos también rendís el 15?'},{me:true,t:'Holi, con algunos nervios. Este examen... vos? sí, rindo economía 3'},{me:false,t:'Estamos en la misma, queres que nos juntemos a estudiar? Le puedo decir a Fede también'}] : [];
  const msgs = () => store.get(key, seed);
  const bubbles = () => msgs().map(m => `<li class="bubble ${m.me ? 'bubble--out' : 'bubble--in'}" style="white-space:pre-line">${esc(m.t)}</li>`).join('') || `<li class="empty"><p>Todavía no hay mensajes. Escribí el primero.</p></li>`;
  return {
    intro:'chat', back:'#/grupos',
    html:`<main class="screen screen--flush screen--has-dock" id="contenido" tabindex="-1"><div class="band"><div class="chat-head" style="flex:1"><img src="avatar-${AVATAR_OF[name] || 1}.png" alt=""><h1>${''}<strong>${esc(name)}</strong></h1></div><span style="display:flex"><button class="icon-btn" data-action="toast" data-m="Agregaste a ${esc(name)} a favoritos" aria-label="Marcar como favorita">${icon('star_fill')}</button><button class="icon-btn" data-action="toast" data-m="Pronto vas a poder agregar contactos" aria-label="Agregar contacto">${icon('add')}</button><button class="icon-btn" data-action="toast" data-m="Gracias, vamos a revisar esta conversación" aria-label="Reportar conversación">${icon('error')}</button></span></div>
    <ul class="chat-log" id="clog" aria-live="polite">${bubbles()}</ul>
    <form class="dock" id="f-chat" novalidate><div class="pill-input"><input name="text" placeholder="Escribí un mensaje" aria-label="Mensaje para ${esc(name)}" autocomplete="off"><button class="send" type="submit" aria-label="Enviar" aria-disabled="true">${icon('check')}</button></div></form></main>`,
    setup(el) {
      const log = el.querySelector('#clog'); el.scrollTo({top:el.scrollHeight});
      const fc = el.querySelector('#f-chat'); const updc = gateForm(fc, '.send', f => f.text.value.trim().length > 0);
      fc.addEventListener('submit', e => {
        e.preventDefault(); const t = e.target.text.value.trim(); if (!t) return;
        const list = msgs(); list.push({me:true, t}); store.set(key, list);
        e.target.reset(); updc(); log.innerHTML = bubbles(); el.scrollTo({top:el.scrollHeight});
      });
    }
  };
};

/* ---------- Perfil ---------- */
const goals = () => uget('goals', []);
const notes = () => uget('notes', []);
S.perfil = () => {
  const p = (me() || {}).profile || {}, js = joined(), y = new Date().getFullYear(), g = goals(), n = notes();
  const line = (v, label) => `<div class="data"><dt>${label}</dt><dd>${v ? esc(v) : '<span class="data__empty">Sin completar</span>'}</dd></div>`;
  return {
    intro:'perfil', back:'#/menu', title:'Perfil', nav:{right:{icon:'settings', action:'settings', label:'Ajustes'}},
    html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Perfil</h1>
    <div class="avatar${p.photo ? ' avatar--photo' : ''}"><svg viewBox="0 0 176 176" aria-hidden="true"><circle cx="88" cy="70" r="33" fill="#8B1E2D"/><path d="M30 160c4-34 28-52 58-52s54 18 58 52a88 88 0 0 1-116 0z" fill="#8B1E2D"/></svg>${p.photo ? `<span class="avatar__photo" role="img" aria-label="Tu foto" style="background-image:url('${safeImg(p.photo)}')"></span>` : ''}<img src="sombrero.png" alt=""></div>
    <div class="sec-title"><h2>Datos personales</h2></div>
    <section class="card card--orange stack stack--s" aria-label="Datos personales"><dl class="data-grid">${line([p.name, p.surname].filter(Boolean).join(' '), 'Nombre y apellido')}${line(p.age, 'Edad')}${line(p.career, 'Carrera universitaria')}${line(p.university, 'Universidad')}${line(p.city, 'Ciudad')}</dl><a class="btn btn--block" href="#/datos">Editar datos personales</a></section>
    <div class="sec-title"><h2>Grupos</h2></div>
    <section class="card card--orange" aria-label="Grupos">${js.length ? `<ul class="data-list" style="margin-bottom:14px">${js.map(id => { const g2 = getGroup(id); return g2 ? `<li><a href="#/foro/${id}" style="color:var(--tinta);font-weight:500">${esc(g2.name)} · ${esc(g2.sub)}</a></li>` : ''; }).join('')}</ul>` : '<p style="margin-bottom:14px">Todavía no sos parte de ningún grupo.</p>'}<a class="btn btn--block" href="#/grupos">Buscar grupos</a></section>
    <div class="sec-title"><h2>Metas anuales</h2></div>
    <section class="card card--orange stack stack--s" aria-label="Metas anuales">${g.length ? `<ul class="data-list" style="margin-bottom:4px">${g.slice(0, 3).map(x => `<li><strong>${esc(x.name)}</strong> · hasta el ${shortDate(x.endDate || x.date)}</li>`).join('')}${g.length > 3 ? `<li>y ${g.length - 3} más</li>` : ''}</ul>` : '<p>Todavía no cargaste metas.</p>'}<a class="btn btn--block" href="#/plan">${g.length ? 'Ver mi plan de estudio' : 'Armar mi plan de estudio'}</a></section>
    <div class="sec-title"><h2>Apuntes</h2></div><section class="card card--orange stack stack--s" aria-label="Apuntes">${n.length ? `<ul class="data-list" style="margin-bottom:4px">${n.slice(0, 3).map(x => `<li><strong>${esc(x.name.replace(/\.[a-z0-9]+$/i, ''))}</strong>${(x.shared || []).length ? ' · en foro' : ''}</li>`).join('')}${n.length > 3 ? `<li>y ${n.length - 3} más</li>` : ''}</ul><p>Compartilos en los foros de tus grupos.</p>` : '<p>Todavía no tenés apuntes. Subilos y compartilos en los foros.</p>'}<a class="btn btn--block" href="#/apuntes">Ir a mis apuntes</a></section></main>`
  };
};
S['meta/nueva'] = () => {
  const today = iso(new Date());
  return {
    bare:true,
    html:`<main class="screen" id="contenido" tabindex="-1" style="display:flex;flex-direction:column;padding-top:36px"><h1 class="sr-only">Nueva meta</h1>
    <label class="sr-only" for="g-name">Nombre de la meta</label><input class="name-input" id="g-name" placeholder="Nombre de la meta" autocomplete="off" required>
    <div style="height:56px"></div>
    <div class="line-row"><span class="h-sub">Inicio</span><span style="display:flex;gap:10px;align-items:center"><input type="date" id="g-d1" value="${today}" aria-label="Fecha de inicio"><input type="time" id="g-t1" value="15:00" aria-label="Hora de inicio"></span></div>
    <div class="line-row"><span class="h-sub">Fin</span><span style="display:flex;gap:10px;align-items:center"><input type="date" id="g-d2" value="${today}" aria-label="Fecha de fin"><input type="time" id="g-t2" value="16:00" aria-label="Hora de fin"></span></div>
    <p class="form-error" id="err" role="alert" style="margin-top:12px"></p>
    <div class="actions-bar"><button type="button" data-action="goto" data-to="#/plan">Cancelar</button><button type="button" data-action="save-goal" aria-disabled="true">Guardar</button></div></main>`,
    setup(el) { const n = el.querySelector('#g-name'); n.addEventListener('input', () => gate(el.querySelector('[data-action=save-goal]'), n.value.trim().length > 0)); }
  };
};


/* ---------- Plan de estudio ---------- */
const planState = () => uget('plan', {});
const stepsDone = () => planState().done || {};
function monthsBetween(from, to) {
  const out = []; let y = from.getFullYear(), m = from.getMonth();
  while ((y < to.getFullYear() || (y === to.getFullYear() && m <= to.getMonth())) && out.length < 12) { out.push({y, m}); m++; if (m > 11) { m = 0; y++; } }
  return out;
}
function monthSteps(goal, i, total, ym) {
  const base = [];
  if (i === 0) base.push(`Armá el temario de «${goal.name}» y juntá el material`, 'Reservá tus sesiones de estudio en tus fechas importantes');
  if (i > 0 && i < total - 1) base.push('Avanzá con un tema nuevo por semana', 'Hacé una autoevaluación a mitad de mes');
  if (i === total - 1) base.push('Repasá todo el temario', 'Resolvé ejercicios o modelos anteriores', `Preparate para cerrar «${goal.name}»`);
  const due = tasks().filter(t => !t.done && t.date.startsWith(`${ym.y}-${pad(ym.m + 1)}`)).map(t => ({id:`t:${t.id}`, text:`Prepará: ${t.title} (${shortDate(t.date)})`}));
  return base.map((text, n) => ({id:`m:${goal.id}:${ym.y}-${pad(ym.m + 1)}:${n}`, text})).concat(due.map(d => ({...d, id:`m:${goal.id}:${d.id}`})));
}
function dailySteps(goal) {
  const day = iso(new Date());
  const base = ['Un bloque de estudio de 25 minutos con el timer', 'Repasá tus apuntes del día (10 minutos)', 'Anotá una duda para llevar al foro o a tu grupo'];
  const mine = (planState().extra || {})[goal.id] || [];
  return base.map((text, n) => ({id:`d:${goal.id}:${day}:${n}`, text})).concat(mine.map(x => ({id:`d:${goal.id}:${day}:${x.id}`, text:x.text, own:true})));
}
S.plan = ([gid]) => {
  const g = goals();
  if (!g.length) {
    const eg = {name:'Aprobar Economía 3'}, hoy = ['Un bloque de estudio de 25 minutos con el timer', 'Repasá tus apuntes del día (10 minutos)', 'Anotá una duda para llevar al foro o a tu grupo'];
    const meses = [['Diciembre', 'este mes', ['Armá el temario de «Aprobar Economía 3» y juntá el material', 'Reservá tus sesiones de estudio en tus fechas importantes']], ['Enero', '', ['Avanzá con un tema nuevo por semana', 'Hacé una autoevaluación a mitad de mes']], ['Febrero', '', ['Repasá todo el temario', 'Resolvé ejercicios o modelos anteriores', 'Preparate para cerrar «Aprobar Economía 3»']]];
    const row = (t, on) => `<li><button type="button" class="step" role="checkbox" aria-checked="${on}" data-demo="1"><span class="step__box" aria-hidden="true">${icon('check','i--s')}</span><span class="step__text">${esc(t)}</span></button></li>`;
    return {
      back:'#/menu', title:'Plan de estudio', nav:{},
      html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Plan de estudio</h1>
      <section class="plan-sec"><p class="h-title" style="margin-bottom:6px">Armá tu plan de estudio</p><p style="margin-bottom:16px">Sumá una meta y te armamos los pasos de cada día y de cada mes. Así se ve un plan:</p><a class="btn btn--block" href="#/meta/nueva">Agregar una meta</a></section>
      <div class="plan-example" aria-label="Ejemplo de plan de estudio"><p class="plan-example__tag">Ejemplo</p>
      <section class="plan-head"><p class="kicker">Tu meta</p><h2 class="plan-head__name">${esc(eg.name)}</h2><p class="plan-head__dates">1/12 a 28/2</p>
      <div class="progress"><div class="progress__label" id="ex-pct">0%<small>de los pasos</small></div><div class="progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Avance del plan de ejemplo" id="ex-bar"><span style="width:0%"></span></div></div></section>
      <section class="plan-sec" aria-labelledby="ex-hoy"><h2 id="ex-hoy" class="sec-h">Hoy</h2><ul class="steps-list">${hoy.map((t, i) => row(t, i === 0)).join('')}</ul></section>
      <section class="plan-sec" aria-labelledby="ex-mes"><h2 id="ex-mes" class="sec-h">Mes a mes</h2>${meses.map(([m, tag, st], i) => `<article class="month${i === 0 ? ' month--now' : ''}"><h3>${m}${tag ? ` <small>${tag}</small>` : ''}</h3><ul class="steps-list">${st.map(t => row(t, false)).join('')}</ul></article>`).join('')}</section></div>
      <a class="btn btn--block btn--dark" href="#/metas">Ver prioridades de la semana</a></main>`,
      setup(el) {
        const upd = () => { const all = [...el.querySelectorAll('.plan-example .step')], n = all.filter(x => x.getAttribute('aria-checked') === 'true').length, pct = Math.round(n * 100 / all.length);
          el.querySelector('#ex-pct').firstChild.textContent = pct + '%'; const bar = el.querySelector('#ex-bar'); bar.setAttribute('aria-valuenow', pct); bar.firstElementChild.style.width = pct + '%'; };
        el.querySelectorAll('.step[data-demo]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); upd(); }));
        upd();
      }
    };
  }
  const goal = g.find(x => x.id === gid) || g[g.length - 1];
  const now = new Date(), end = parseISO(goal.endDate || goal.date);
  const months = monthsBetween(now, end < now ? now : end);
  const done = stepsDone();
  const dSteps = dailySteps(goal);
  const mBlocks = months.map((ym, i) => ({ym, steps:monthSteps(goal, i, months.length, ym)}));
  const all = dSteps.concat(...mBlocks.map(b => b.steps));
  const doneN = all.filter(s => done[s.id]).length, pct = all.length ? Math.round(doneN * 100 / all.length) : 0;
  const row = s => `<li><button type="button" class="step" role="checkbox" aria-checked="${!!done[s.id]}" data-action="step" data-id="${esc(s.id)}"><span class="step__box" aria-hidden="true">${icon('check','i--s')}</span><span class="step__text">${esc(s.text)}</span></button></li>`;
  return {
    back:'#/menu', title:'Plan de estudio', nav:{},
    html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">Plan de estudio de ${esc(goal.name)}</h1>
    <section class="plan-sec" aria-labelledby="p-metas"><h2 id="p-metas" class="sec-h">Mis metas</h2><ul class="chips chips--goals" aria-label="Elegí una meta">${g.map(x => `<li><a class="chip chip--goal" href="#/plan/${x.id}"${x.id === goal.id ? ' aria-current="true"' : ''}><span class="chip__name">${esc(x.name)}</span></a></li>`).join('')}<li><a class="chip chip--goal chip--new" href="#/meta/nueva">+ Nueva meta</a></li></ul>
      <a class="card card--link" href="#/metas"><span><strong>Prioridades de esta semana</strong><small>Exámenes y entregas que se vienen</small></span>${icon('chevron_right')}</a></section>
    <section class="plan-head"><p class="kicker">Tu meta</p><h2 class="plan-head__name">${esc(goal.name)}</h2><p class="plan-head__dates">${shortDate(goal.date)} a ${shortDate(goal.endDate || goal.date)}</p>
    <div class="progress"><div class="progress__label">${pct}%<small>de los pasos</small></div><div class="progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Avance del plan"><span style="width:${pct}%"></span></div></div></section>
    <section class="plan-sec" aria-labelledby="p-hoy"><h2 id="p-hoy" class="sec-h">Hoy</h2><ul class="steps-list">${dSteps.map(row).join('')}</ul>
      <form class="pill-input plan-add" id="f-step" novalidate><input name="text" placeholder="Sumar un paso para hoy" aria-label="Sumar un paso para hoy" autocomplete="off"><button class="send" type="submit" aria-label="Agregar paso" aria-disabled="true">${icon('add')}</button></form>
      <button class="btn btn--block" data-action="start-block" data-id="">Estudiar ahora</button></section>
    <section class="plan-sec" aria-labelledby="p-mes"><h2 id="p-mes" class="sec-h">Mes a mes</h2>
    ${mBlocks.map((b, i) => `<article class="month${i === 0 ? ' month--now' : ''}"><h3>${cap(MONTHS[b.ym.m])} ${b.ym.y}${i === 0 ? ' <small>este mes</small>' : ''}</h3><ul class="steps-list">${b.steps.map(row).join('')}</ul></article>`).join('')}</section>
    <p class="plan-note">Los pasos son una guía armada con las fechas de tu meta. Marcá los que ya hiciste y sumá los tuyos.</p></main>`,
    setup(el) {
      gateForm(el.querySelector('#f-step'), '.send', f => f.text.value.trim().length > 0);
      el.querySelector('#f-step').addEventListener('submit', e => {
        e.preventDefault(); const t = e.target.text.value.trim(); if (!t) return;
        const st = planState(); st.extra = st.extra || {}; (st.extra[goal.id] = st.extra[goal.id] || []).push({id:uid(), text:t}); uset('plan', st); render();
      });
    }
  };
};

/* ---------- Apuntes ---------- */
S.apuntes = () => {
  const n = notes();
  const row = x => `<li class="note">${icon('bookmark_fill')}<div class="note__t"><strong>${esc(x.name)}</strong><span>${esc(x.desc)}</span></div><span class="note__acts"><button class="icon-btn" data-action="share-note" data-id="${x.id}" aria-label="Compartir ${esc(x.name)} en un foro">${icon('share')}</button><button class="icon-btn" data-action="dl" data-id="${x.id}" aria-label="Descargar ${esc(x.name)}">${icon('download')}</button></span></li>`;
  return {
    intro:'apuntes', back:'#/perfil', title:'', nav:{left:NAV.notes, current:'left'},
    html:`<main class="screen screen--flush" id="contenido" tabindex="-1"><div class="band band--center" style="gap:14px"><h1 class="band__title" style="text-transform:none;font-size:24px">Mis apuntes</h1><label class="add-btn" style="cursor:pointer" aria-label="Agregar apunte">${icon('add')}<input type="file" id="note-in" class="sr-only" accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"></label></div>
    ${n.length ? `<ul class="notes">${n.map(row).join('')}</ul>` : `<div class="empty"><p class="h-title">Todavía no tenés apuntes</p><p>Subí tu primer archivo con el botón +.</p></div>`}</main>`,
    setup(el) {
      el.querySelector('#note-in').addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        const chk = await NOVA_SEC.checkUpload(f, 'note'); if (!chk.ok) { toast(chk.why); e.target.value = ''; return; }
        const r = new FileReader();
        r.onload = () => {
          const list = notes(); list.unshift({id:uid(), name:NOVA_SEC.cleanName(f.name), desc:`${Math.max(1, Math.round(f.size/1024))} KB · ${new Date().toLocaleDateString('es-AR')}`, type:f.type, data:r.result});
          try { uset('notes', list); } catch (err) { toast('No hay espacio para guardar el archivo.'); return; }
          render(); toast('Apunte agregado');
        };
        r.readAsDataURL(f);
      });
    }
  };
};

/* ---------- Mapa (KML) ---------- */
S.mapa = () => ({
  intro:'mapa', back:'#/menu', title:'Cafés y bibliotecas', nav:{left:NAV.add},
  html:`<main class="screen screen--flush" id="contenido" tabindex="-1" style="padding-bottom:0"><h1 class="map-title">Cafés y bibliotecas de estudio</h1><div id="map-host" class="map-host"><section class="card card--modal center" style="margin:24px 20px"><h2 class="h-sub" style="font-size:22px">Pantalla en construcción</h2></section></div></main>`,
  setup() { loadKml(); }
});
const GMAPS = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q + ', Buenos Aires, Argentina');
function parseKml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) return [];
  const out = [];
  [...doc.getElementsByTagName('Placemark')].forEach(p => {
    const get = t => { const n = p.getElementsByTagName(t)[0]; return n ? n.textContent.trim() : ''; };
    const data = n => { const d = [...p.getElementsByTagName('Data')].find(x => x.getAttribute('name') === n); return d ? d.textContent.trim() : ''; };
    const c = get('coordinates'); if (!c) return;
    const pts = c.split(/\s+/).map(s => s.split(',').map(Number)).filter(a => a.length >= 2 && !a.some(isNaN)).map(a => [a[1], a[0]]);
    if (!pts.length) return;
    const f = p.parentElement && p.parentElement.tagName === 'Folder' ? p.parentElement.getElementsByTagName('name')[0].textContent.trim() : 'Lugares';
    out.push({name:get('name') || 'Lugar', cat:f, address:data('direccion'), detail:data('detalle') || get('description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), pts});
  });
  return out;
}
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); }); }
async function loadKml() {
  let places;
  try { const r = await fetch('lugares.kml', {cache:'no-cache'}); if (!r.ok) return; places = parseKml(await r.text()); } catch (e) { return; }
  const host = document.getElementById('map-host'); if (!host || !places.length) return;
  let leafletOk = true;
  try {
    if (!window.L) {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'leaflet.css'; document.head.append(css);
      await loadScript('leaflet.js');
    }
  } catch (e) { leafletOk = false; }
  if (!document.getElementById('map-host')) return;
  const cats = ['Todos', ...new Set(places.map(p => p.cat))];
  let cat = 'Todos', map = null, layers = [];
  host.innerHTML = `<div id="map" role="application" aria-label="Mapa de cafés y bibliotecas"></div>
    <div class="map-body"><div class="map-filters" role="group" aria-label="Filtrar por tipo">${cats.map(c => `<button type="button" class="filter" data-cat="${esc(c)}" aria-pressed="${c === 'Todos'}">${esc(c)}</button>`).join('')}</div>
    <p class="map-note">Ubicaciones aproximadas. Tocá «Cómo llegar» para abrir la dirección exacta.</p>
    <ul class="map-list" id="map-list"></ul></div>`;
  if (leafletOk && window.L) {
    map = L.map('map', {zoomControl:true, attributionControl:false}).setView([-34.598, -58.42], 12);
    { const st = document.createElement('style'); st.textContent = '.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.95) contrast(.9) saturate(.6)}.map-title{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}'; document.head.append(st); }
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>', maxZoom:19}).addTo(map);
    L.control.attribution({prefix:false, position:'bottomright'}).addTo(map);
    layers = places.map(p => L.marker(p.pts[0], {icon:L.divIcon({className:'', html:`<div class="pin pin--${p.cat.startsWith('Caf') ? 'cafe' : p.cat.includes('nacionales') ? 'nac' : 'mun'}"></div>`, iconSize:[26, 26], iconAnchor:[13, 26]}), title:p.name}).bindPopup(`<strong>${esc(p.name)}</strong><br>${esc(p.address)}`));
  } else { document.getElementById('map').hidden = true; }
  const draw = () => {
    const shown = places.map((p, i) => ({p, i})).filter(x => cat === 'Todos' || x.p.cat === cat);
    document.getElementById('map-list').innerHTML = shown.map(({p, i}) => `<li class="place"><div class="place__top"><span class="place__cat">${esc(p.cat)}</span></div><h2>${esc(p.name)}</h2><p class="place__addr">${esc(p.address)}</p><p class="place__detail">${esc(p.detail)}</p><div class="place__acts"><a class="btn btn--cal" href="${GMAPS(p.address || p.name)}" target="_blank" rel="noopener">Cómo llegar</a>${map ? `<button type="button" class="btn btn--ghost" data-ver="${i}">Ver en el mapa</button>` : ''}</div></li>`).join('');
    if (map) {
      layers.forEach(l => map.removeLayer(l));
      shown.forEach(x => layers[x.i].addTo(map));
      if (shown.length) map.fitBounds(shown.map(x => places[x.i].pts[0]), {padding:[30, 30], maxZoom:15});
      setTimeout(() => map.invalidateSize(), 50);
    }
  };
  host.querySelector('.map-filters').addEventListener('click', e => { const b = e.target.closest('.filter'); if (!b) return; cat = b.dataset.cat; host.querySelectorAll('.filter').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  host.addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if (!b || !map) return; const i = +b.dataset.ver; document.getElementById('map').scrollIntoView({block:'nearest', behavior:'smooth'}); map.setView(places[i].pts[0], 16); layers[i].openPopup(); });
  draw();
}

S.notfound = () => ({back:'#/menu', html:`<main class="screen" id="contenido" tabindex="-1"><h1 class="sr-only">No encontrada</h1><div class="empty"><p class="h-title">No encontramos esa pantalla</p><a class="btn" href="#/menu">Ir al menú</a></div></main>`});

/* ============ acciones ============ */
const cleanups = [];
const actions = {
  'goto': b => go(b.dataset.to),
  'step': b => { const st = planState(); st.done = st.done || {}; const id = b.dataset.id, on = b.getAttribute('aria-checked') !== 'true'; if (on) st.done[id] = true; else delete st.done[id]; uset('plan', st); b.setAttribute('aria-checked', on); const bar = document.querySelector('[aria-label="Avance del plan"]'); if (bar) { const all = document.querySelectorAll('.step'); const n = [...all].filter(x => x.getAttribute('aria-checked') === 'true').length, pct = all.length ? Math.round(n * 100 / all.length) : 0; bar.setAttribute('aria-valuenow', pct); bar.firstElementChild.style.width = pct + '%'; bar.previousElementSibling.firstChild.textContent = pct + '%'; } },
  'eye': b => { const i = b.closest('.field').querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Ocultar contraseña' : 'Mostrar contraseña'); },
  'social': () => toast('Por ahora entrá con tu mail y contraseña.'),
  'toast': b => toast(b.dataset.m),
  'onboarded': () => { store.set('onboarded:' + session().email, true); go('#/menu'); },
  'intro-ok': b => { const s = introSeen(); s[b.dataset.key] = true; uset('intros', s); render(); },
  'settings': () => openSheet(`<h2 class="h-sub" style="margin-bottom:10px">Ajustes</h2><p class="muted" style="margin-bottom:14px">${esc((session() || {}).email || '')}</p><button class="btn btn--block" data-action="logout">Cerrar sesión</button><button class="btn btn--block btn--dark" style="margin-top:10px" data-action="ask-del-account">Borrar mi cuenta y mis datos</button><button class="btn btn--block btn--ghost" style="margin-top:10px" data-action="close-sheet">Cerrar</button>`, {label:'Ajustes', free:true}),
  'logout': () => { closeSheet(); store.del('session'); go('#/login'); },
  'close-sheet': () => closeSheet(),
  'ask-del-event': b => {
    const e = events().find(x => x.id === b.dataset.id); if (!e) return;
    openSheet(`<h2 class="h-sub" style="font-size:20px;margin-bottom:6px">¿Eliminar esta fecha?</h2><p style="margin-bottom:16px">«${esc(e.name)}» se borra y no se puede deshacer.</p><div class="stack"><button class="btn btn--block" data-action="del-event-ok" data-id="${e.id}">Eliminar</button><button class="btn btn--block btn--dark" data-action="close-sheet">Cancelar</button></div>`, {label:'Eliminar fecha', free:true});
  },
  'del-event-ok': b => { uset('events', events().filter(x => x.id !== b.dataset.id)); closeSheet(); calRepaint(); toast('Fecha eliminada'); },
  'ask-del-account': () => openSheet(`<h2 class="h-sub" style="font-size:20px;margin-bottom:6px">¿Borrar tu cuenta?</h2><p style="margin-bottom:16px">Se borran tu perfil, metas, fechas, apuntes y publicaciones guardadas. No se puede deshacer.</p><div class="stack"><button class="btn btn--block" data-action="del-account-ok">Sí, borrar todo</button><button class="btn btn--block btn--dark" data-action="close-sheet">Cancelar</button></div>`, {label:'Borrar cuenta', free:true}),
  'del-account-ok': () => {
    // TODO(backend): DELETE /api/v1/me (borra la cuenta y sus datos en el servidor)
    const em = (session() || {}).email; if (!em) return;
    const u = users(); delete u[em]; store.set('users', u);
    Object.keys(localStorage).filter(k => k.startsWith('nova:u:' + em + ':')).forEach(k => localStorage.removeItem(k));
    store.del('session'); closeSheet(); go('#/login'); toast('Tu cuenta y tus datos se borraron');
  },
  't-main': () => {
    if (!T.running) { if (!T.min) { toast('Escribí cuántos minutos vas a estudiar.'); return; } timerStart(); }
    else if (T.paused) { T.paused = false; T.endAt = Date.now() + T.left*1000; }
    else { T.left = timerLeft(); T.paused = true; }
    paintTimer();
  },
  't-second': () => { if (T.running) timerFinish(); },
  'del-task': b => openSheet(`<h2 class="h-sub" style="font-size:20px;margin-bottom:6px">¿Eliminar esta prioridad?</h2><p style="margin-bottom:16px">No se puede deshacer.</p><div class="stack"><button class="btn btn--block" data-action="del-task-ok" data-id="${b.dataset.id}">Eliminar</button><button class="btn btn--block btn--dark" data-action="close-sheet">Cancelar</button></div>`, {label:'Eliminar prioridad', free:true}),
  'del-task-ok': b => { uset('tasks', tasks().filter(x => x.id !== b.dataset.id)); closeSheet(); toast('Prioridad eliminada'); go('#/metas'); },
  'start-block': b => go(`#/timer${b.dataset.id ? '?task=' + b.dataset.id : ''}`),
  'cal-pick': b => { const c = calState(); c.sel = b.dataset.date; c.picked = true; const d = parseISO(c.sel); c.y = d.getFullYear(); c.m = d.getMonth(); calRepaint(); const nb = document.querySelector(`[data-date="${c.sel}"]`); if (nb) nb.focus(); },
  'cal-day': b => { const c = calState(), d = parseISO(c.sel); d.setDate(d.getDate() + +b.dataset.d); c.sel = iso(d); c.y = d.getFullYear(); c.m = d.getMonth(); c.picked = true; calRepaint(); },
  'cal-month': b => { const c = calState(); const d = new Date(c.y, c.m + +b.dataset.d, 1); c.y = d.getFullYear(); c.m = d.getMonth(); calRepaint(); },
  'cal-add': () => { const c = calState(); if (!c.picked) { toast('Tocá un día para agregar una fecha importante.'); const g = document.querySelector('.cal-day'); if (g) g.focus(); return; } go('#/evento/hora/' + c.sel); },
  'pick-hour': b => { document.querySelectorAll('.hour').forEach(x => x.setAttribute('aria-pressed', x === b)); draft.start = b.dataset.h; if (draft.sync) { draft.sync(); const i = document.querySelector('#f-name input'); if (i) i.focus({preventScroll:true}); } },
  'alarm': b => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on); draft[b.dataset.k] = on; },
  'save-event': () => {
    const name = document.getElementById('ev-name').value.trim(), st = document.getElementById('t-start').value, en = document.getElementById('t-end').value, err = document.getElementById('err');
    if (!name) { err.textContent = 'Ponele un nombre al evento.'; return; }
    if (!st || !en || en <= st) { err.textContent = 'La hora de fin tiene que ser después de la de inicio.'; return; }
    const e = {id:uid(), name, date:draft.date, start:st, end:en, alarm:{sameDay:draft.sameDay, dayBefore:draft.dayBefore}};
    const list = events(); list.push(e); uset('events', list);
    const t = tasks(); t.push({id:e.id, title:name, date:draft.date, progress:0, done:false}); uset('tasks', t);
    draft = null; go('#/evento/confirmado/' + e.id);
  },
  'join': b => { const id = b.dataset.id, j = joined(); if (!j.includes(id)) { j.push(id); uset('groups', j); toast('Te uniste al grupo'); } go('#/foro/' + id); },
  'fav': b => { const f = uget('favs', {}); f[b.dataset.id] = !f[b.dataset.id]; uset('favs', f); const id = (location.hash.match(/foro\/([^/?]+)/) || [])[1]; document.getElementById('qlist').innerHTML = qList(id); const nb = document.querySelector(`[data-action="fav"][data-id="${b.dataset.id}"]`); if (nb) nb.focus(); },
  'reply': b => { const i = document.querySelector('#f-q input'); i.value = `@${b.dataset.who} `; i.focus(); },
  'save-goal': b => { if (b.getAttribute('aria-disabled') === 'true') { toast('Poné un nombre a tu meta para guardarla.'); return; }
    const name = document.getElementById('g-name').value.trim(), err = document.getElementById('err');
    const d1 = document.getElementById('g-d1').value, t1 = document.getElementById('g-t1').value, d2 = document.getElementById('g-d2').value, t2 = document.getElementById('g-t2').value;
    if (!name) { err.textContent = 'Poné un nombre a tu meta.'; return; }
    if (`${d2}T${t2}` <= `${d1}T${t1}`) { err.textContent = 'El fin tiene que ser posterior al inicio.'; return; }
    const gid = uid(); const g = goals(); g.push({id:gid, name, date:d1, start:t1, end:t2, endDate:d2}); uset('goals', g); go('#/felicitaciones/meta/' + gid);
  },
  'share-note': b => {
    const n = notes().find(x => x.id === b.dataset.id); if (!n) return;
    const js = joined().map(getGroup).filter(Boolean);
    if (!js.length) { toast('Primero sumate a un grupo para compartir apuntes.'); return; }
    openSheet(`<h2 class="sheet__h">Compartir en un foro</h2><p class="sheet__p">${esc(n.name)}</p><ul class="sheet__list">${js.map(g => `<li><button type="button" class="btn btn--block${(n.shared || []).includes(g.id) ? ' btn--dark' : ''}" data-action="do-share" data-id="${n.id}" data-g="${g.id}">${esc(g.name)} · ${esc(g.sub)}${(n.shared || []).includes(g.id) ? ' (ya compartido)' : ''}</button></li>`).join('')}</ul>`, {label:'Compartir en un foro'});
  },
  'do-share': b => {
    const all = notes(), n = all.find(x => x.id === b.dataset.id), g = getGroup(b.dataset.g); if (!n || !g) return;
    if ((n.shared || []).includes(g.id)) { toast('Ya compartiste este apunte en ' + g.name); return; }
    n.shared = [...(n.shared || []), g.id]; n.desc = n.desc.replace(/ · .*$/, '') + ' · compartido en ' + n.shared.map(i => getGroup(i).name).join(', '); uset('notes', all);
    const p = (me() || {}).profile || {}, key = 'foro:' + g.id, list = questions(g.id);
    list.unshift({id:uid(), who:p.name || 'Vos', av:3, text:'Les comparto mi apunte para estudiar.', note:n.name, stars:0, mine:true, photo:p.photo || null}); store.set(key, list);
    const gl = gNotes(g.id); gl.unshift({id:uid(), name:n.name, who:p.name || 'Vos', data:n.data}); store.set('gnotes:' + g.id, gl);
    closeSheet(); render(); toast('Apunte compartido en ' + g.name);
  },
  'dl-gnote': b => { const n = gNotes(b.dataset.g).find(x => x.id === b.dataset.id); if (!n) return; const a = document.createElement('a'); a.href = n.data; a.download = n.name; document.body.append(a); a.click(); a.remove(); },
  'dl': b => { const n = notes().find(x => x.id === b.dataset.id); if (!n) return; const a = document.createElement('a'); a.href = n.data; a.download = n.name; document.body.append(a); a.click(); a.remove(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]'); if (!b || !VIEW.contains(b)) return;
  const fn = actions[b.dataset.action]; if (fn) fn(b);
});

/* ============ router ============ */
const PUBLIC = ['inicio', 'login', 'registro', 'registro/datos', 'privacidad'];
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
function render() {
  if (!REDUCED.matches && document.startViewTransition && VIEW.children.length) {
    try { document.startViewTransition(doRender); return; } catch (e) { /* sigue sin transición */ }
  }
  doRender();
}
function doRender() {
  cleanups.splice(0).forEach(f => f());
  closeSheet();
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
  let parts = raw.split('/').filter(Boolean);
  let key = parts[0] || 'inicio', args = parts.slice(1);
  if (parts.length > 1 && S[parts[0] + '/' + parts[1]]) { key = parts[0] + '/' + parts[1]; args = parts.slice(2); }
  if (!S[key]) { key = 'notfound'; args = []; }
  const logged = !!session();
  if (!logged && !PUBLIC.includes(key)) { return go('#/login'); }
  if (logged && (key === 'login' || key === 'registro')) { return go('#/menu'); }
  const s = S[key](args);
  if (s.redirect) return go(s.redirect);
  if (s.intro && !introSeen()[s.intro]) { VIEW.innerHTML = introHTML(s.intro); document.title = INTROS[s.intro].title + ' · Nova'; focusMain(); return; }
  VIEW.innerHTML = (s.bare ? '' : chromeHTML(s)) + s.html + navHTML(s);
  document.title = (document.querySelector('h1') ? document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim() : 'Nova') + ' · Nova';
  const main = document.getElementById('contenido');
  if (s.setup) s.setup(main);
  focusMain();
}
function focusMain() { const m = document.getElementById('contenido'); if (m) { m.scrollTop = 0; m.focus({preventScroll:true}); } }
/* Detecta si se usa en celular, tablet o computadora y deja la clase en <html> para que el CSS se acomode */
const mqCoarse = matchMedia('(pointer: coarse)');
function detectDevice() {
  const w = window.innerWidth, touch = mqCoarse.matches || navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches;
  const kind = w < 700 ? 'phone' : (w < 1100 || touch) && w < 1100 ? 'tablet' : 'desktop';
  const r = document.documentElement; r.dataset.device = kind; r.dataset.input = touch ? 'touch' : 'mouse'; r.dataset.orient = w > window.innerHeight ? 'landscape' : 'portrait';
}
detectDevice(); window.addEventListener('resize', detectDevice); mqCoarse.addEventListener('change', detectDevice);
window.addEventListener('hashchange', render);
seedDemo();
render();
})();
/* iOS solo aplica :active si hay un listener de toque */
document.addEventListener('touchstart', () => {}, {passive:true});

/* Listas horizontales (.chips): rueda del mouse, arrastre con mouse y teclado */
(() => {
  const SCROLLERS = '.chips, .map-filters';
  let drag = null, moved = false, hov = null, raf = 0;
  document.addEventListener('wheel', e => {
    const c = e.target.closest && e.target.closest(SCROLLERS); if (!c || c.scrollWidth <= c.clientWidth || e.ctrlKey) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const atStart = c.scrollLeft <= 0 && d < 0, atEnd = c.scrollLeft + c.clientWidth >= c.scrollWidth - 1 && d > 0;
    if (atStart || atEnd) return;
    e.preventDefault(); c.scrollLeft += d;
  }, {passive:false});
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const c = e.target.closest && e.target.closest(SCROLLERS); if (!c || c.scrollWidth <= c.clientWidth) return;
    drag = {c, x:e.clientX, left:c.scrollLeft}; moved = false;
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) > 5) { moved = true; drag.c.classList.add('is-dragging'); }
    if (moved) drag.c.scrollLeft = drag.left - dx;
  });
  // acercar el mouse a un borde: la lista se desplaza sola hacia ese lado (sin botones)
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const loop = () => { if (!hov || drag) { raf = 0; return; } hov.c.scrollLeft += hov.v * 9; raf = requestAnimationFrame(loop); };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || drag || calm.matches) return;
    const c = e.target.closest && e.target.closest(SCROLLERS);
    if (!c || c.scrollWidth <= c.clientWidth) { hov = null; return; }
    const r = c.getBoundingClientRect(), z = r.width * .22, x = e.clientX - r.left;
    const v = x < z ? -(1 - x / z) : x > r.width - z ? (1 - (r.width - x) / z) : 0;
    hov = v ? {c, v} : null; if (hov && !raf) raf = requestAnimationFrame(loop);
  });
  document.addEventListener('pointerout', e => { if (hov && !(e.relatedTarget && hov.c.contains(e.relatedTarget))) hov = null; });
  const end = () => { if (drag) drag.c.classList.remove('is-dragging'); drag = null; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  // flechas del teclado dentro de la lista
  document.addEventListener('keydown', e => {
    const c = e.target.closest && e.target.closest(SCROLLERS); if (!c || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    const items = [...c.querySelectorAll('a,button')], i = items.indexOf(document.activeElement); if (i < 0) return;
    const n = items[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (n) { e.preventDefault(); n.focus(); n.scrollIntoView({inline:'nearest', block:'nearest'}); }
  });
})();

