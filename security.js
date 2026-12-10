/* Nova · seguridad del lado del cliente.
   Todo texto que escribe la persona o que viene de un archivo pasa por acá antes de guardarse o mostrarse.
   Nota: el navegador no es un firewall. Este módulo reduce superficie de ataque; el filtrado de red
   (WAF, rate limit, cabeceras) vive en el servidor: ver SECURITY.md. */
(() => {
  'use strict';
  // Caracteres de control y de dirección de texto (bidi) que se usan para esconder o invertir contenido.
  const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁯﻿]/g;
  const MAX_TEXT = 300;

  const clean = (v, max = MAX_TEXT) => String(v == null ? '' : v).replace(HIDDEN, '').slice(0, max);
  const cleanName = v => clean(v, 120).replace(/[\\/:*?"<>|]+/g, '_').replace(/^\.+/, '').trim() || 'archivo';

  // Subidas: se valida tipo, extensión y firma real del archivo (no solo lo que declara el navegador).
  const KINDS = {
    image: {max: 8 * 1024 * 1024, ext: ['jpg', 'jpeg', 'png', 'webp'], mime: /^image\/(jpeg|png|webp)$/},
    note:  {max: 1.5 * 1024 * 1024, ext: ['pdf', 'doc', 'docx', 'txt', 'png', 'jpg', 'jpeg'], mime: /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|text\/plain|image\/(png|jpeg))$/}
  };
  const SIGS = {pdf: [0x25, 0x50, 0x44, 0x46], png: [0x89, 0x50, 0x4E, 0x47], jpg: [0xFF, 0xD8, 0xFF], jpeg: [0xFF, 0xD8, 0xFF], docx: [0x50, 0x4B], doc: [0xD0, 0xCF, 0x11, 0xE0], webp: [0x52, 0x49, 0x46, 0x46]};
  async function checkUpload(file, kind) {
    const k = KINDS[kind]; if (!file || !k) return {ok: false, why: 'Archivo no válido.'};
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!k.ext.includes(ext)) return {ok: false, why: 'Ese tipo de archivo no está permitido.'};
    if (file.type && !k.mime.test(file.type)) return {ok: false, why: 'Ese tipo de archivo no está permitido.'};
    if (file.size > k.max) return {ok: false, why: `El archivo pesa más de ${k.max / 1024 / 1024} MB. Probá con uno más liviano.`};
    const sig = SIGS[ext];
    if (sig) {
      const head = new Uint8Array(await file.slice(0, sig.length).arrayBuffer());
      if (!sig.every((b, i) => head[i] === b)) return {ok: false, why: 'El contenido no coincide con el tipo del archivo.'};
    }
    return {ok: true};
  }

  // Inyección de prompts. Hoy la app no tiene ningún modelo conectado, así que nada de lo que se escribe
  // se interpreta como instrucción. Cuando el backend sume IA, TODO texto de personas, apuntes o mapas
  // entra únicamente por screenForLLM(): lo marca como dato, neutraliza delimitadores y avisa si parece una orden.
  const INJECTION = [
    /ignor(a|ar|e|ing)?\s+(todas?\s+)?(las\s+|your\s+|previous\s+|prior\s+|all\s+)?(instrucciones|instructions|reglas|rules)/i,
    /(olvid[aá]|forget|disregard)\s+.{0,40}(instrucciones|instructions|prompt)/i,
    /(system|sistema)\s*(prompt|message|mensaje)/i,
    /(act[uú]a|actuá|behave|pretend|fingí)\s+(como|as|like)\s/i,
    /<\s*\/?\s*(system|assistant|instructions?)\s*>/i,
    /\b(revel[aá]|reveal|print|mostr[aá])\s+.{0,30}(prompt|instrucciones|api\s*key|contraseña|password)/i
  ];
  function screenForLLM(text, label = 'texto_de_usuario') {
    const t = clean(text, 2000).replace(/[<>]/g, ch => (ch === '<' ? '‹' : '›'));
    const flagged = INJECTION.some(re => re.test(t));
    return {flagged, wrapped: `<${label} tipo="dato_no_confiable">${t}</${label}>`, text: t};
  }

  // Guardia global: limpia lo que se escribe en cualquier campo de texto y le pone tope de largo.
  document.addEventListener('input', e => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    if (!['text', 'search', 'email', 'tel', 'url', 'password', 'textarea'].includes(el.type)) return;
    const max = el.maxLength > 0 ? el.maxLength : MAX_TEXT, v = clean(el.value, max);
    if (v !== el.value) { const p = el.selectionStart; el.value = v; try { el.setSelectionRange(p, p); } catch (_) {} }
  }, true);

  window.NOVA_SEC = {clean, cleanName, checkUpload, screenForLLM};
})();
