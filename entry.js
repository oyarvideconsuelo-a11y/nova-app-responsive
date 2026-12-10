/* Cada página de sección (login.html, perfil.html, etc.) declara su ruta en
   <meta name="nova-route">. Este archivo la aplica antes de arrancar la app. */
(function () {
  var m = document.querySelector('meta[name="nova-route"]');
  if (m && !location.hash) location.hash = m.content;
})();
