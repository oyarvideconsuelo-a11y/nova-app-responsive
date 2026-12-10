# Nova · ayudante universitario

Prototipo navegable de una app para estudiantes universitarios, hecho en HTML, CSS y JavaScript, sin build ni dependencias, a partir de los frames de Figma.

Qué se puede hacer: registrarse, armar un plan de estudio con metas, estudiar con un timer por bloques, cargar fechas importantes, sumarse a grupos de estudio (foro, chat, avisos y apuntes de la comunidad), guardar y compartir apuntes, y ver en un mapa cafés y bibliotecas para estudiar.

> Estado: **prototipo de front-end**. No hay backend: los datos viven en el navegador (`localStorage`) y el login es simulado.

## Probarlo online

**https://oyarvideconsuelo-a11y.github.io/nova-app-responsive/**

Se publica con GitHub Pages y no hay que instalar nada. Funciona en celular, tablet y computadora: la app detecta el dispositivo al abrir y se adapta sola.

- Cuenta de prueba: `demo@nova.app` / `nova1234`
- Los datos se guardan solo en tu navegador. Si abrís el sitio desde otro dispositivo o navegador, empieza de cero.
- Agregá `?rapido` a la dirección para que el timer cuente segundos en vez de minutos.
- Cada sección tiene su propia dirección, por ejemplo `.../perfil.html` o `.../foro.html`. Si no iniciaste sesión, te lleva al login.

## Correrlo en tu compu

Hace falta un servidor local (no alcanza con doble clic) para que cargue el mapa:

```bash
python3 -m http.server 8000
```

Después abrí http://localhost:8000.

## Estructura del repo

Todos los archivos están en la raíz, sin carpetas, para poder subirlos directo desde la web de GitHub.

| Archivos | Qué son |
|---|---|
| `index.html` | página de entrada (arranca en el login) |
| `login.html`, `registro.html`, `registro-datos.html`, `bienvenida.html`, `menu.html`, `plan-de-estudio.html`, `metas.html`, `sesion-de-estudio.html`, `fechas-importantes.html`, `grupos.html`, `foro.html`, `chat.html`, `cafes-y-bibliotecas.html`, `perfil.html`, `datos-personales.html`, `apuntes.html`, `privacidad.html` | una página de entrada por sección |
| `styles.css` | única hoja de estilos |
| `app.js` | rutas, pantallas y lógica |
| `entry.js` | abre cada página en su sección |
| `security.js` | validación de archivos y limpieza de texto |
| `icons.js`, `motion.js` | íconos y transiciones |
| `leaflet.js`, `leaflet.css` y las imágenes `layers*.png`, `marker-*.png` | mapa (Leaflet 1.9.4, alojado acá, sin CDN) |
| `lugares.kml` | 27 cafés y bibliotecas del mapa |
| `logo.svg`, `sombrero.png`, `favicon.png`, `avatar-1/2/3.png` | imágenes |
| `dela-gothic-one.woff2`, `roboto-400/500/700.woff2` | tipografías |
| `SECURITY.md`, `BACKEND-JAVA.md`, `openapi.yaml`, `security_check.py` | seguridad y guía para el backend |

Las pantallas se dibujan con JavaScript desde `app.js`: los `.html` son el contenedor de cada sección.

## Secciones

Plan de estudio · Sesión de estudio · Fechas importantes · Grupos de estudio · Cafés y bibliotecas de estudio · Perfil

- **Plan de estudio:** concentra las metas y las prioridades de la semana. Sin metas muestra un plan de ejemplo.
- **Perfil:** datos personales, grupos, metas anuales y apuntes.
- **Grupos:** cada grupo tiene avisos de fechas, apuntes de la comunidad (con subida de archivos), foro y chat de estudio.

## Diseño

Estética plana 2026. Hover, activo y foco usan colores sólidos al 100 %, sin tintas ni transparencias.

| Token | Valor |
|---|---|
| fondo | `#0A0708` |
| granate | `#8B1E2D` (hover `#A3283A`, activo `#731726`) |
| granate medio / profundo | `#5A111C` / `#3A0A12` |
| mandarina | `#FF9100` (hover y activo `#FF6D00`) |
| mandarina de tarjeta | `#E96500` |
| cobre | `#6B2F00` |
| cal | `#F1EEE6` |
| tinta | `#1F0B00` |

Tipografías: Dela Gothic One (títulos) y Roboto (texto), alojadas en el repo.

## Accesibilidad

Revisado con axe-core (WCAG 2.2 AA) en todas las pantallas: 0 violaciones. Contraste de texto de al menos 4,5:1, letra mínima de 14 px, áreas táctiles de al menos 44 px, foco visible y respeto de `prefers-reduced-motion`.

## Seguridad y privacidad

Política de contenido (CSP) estricta, validación de archivos subidos por tipo, extensión, tamaño y firma, limpieza de texto, consentimiento explícito en el registro y borrado de cuenta y datos desde Perfil. El detalle está en [`SECURITY.md`](SECURITY.md).

Como el sitio se publica en GitHub Pages, no hay servidor propio: no se pueden configurar cabeceras HTTP, y la CSP viaja en una etiqueta `<meta>` de cada página.

No hay inteligencia artificial en la app. El filtro contra inyección de prompts (`screenForLLM`) está escrito pero no conectado a nada.

## Pendiente para el backend

Los puntos marcados con `TODO(backend)` en `app.js` indican qué función reemplazar por una llamada a la API.

- `openapi.yaml`: contrato de la API.
- `BACKEND-JAVA.md`: guía para Java con Spring Security (Argon2, CSRF, CSP, límite de intentos, escaneo de archivos, autorización por objeto, Ley 25.326).
- Falta la interfaz para reportar y bloquear usuarios en foro y chat.
- Las alarmas se guardan pero no suenan (falta Notification API o service worker).
- Los apuntes se guardan en el navegador, con un máximo de 1,5 MB.
- Los mosaicos del mapa vienen de CARTO.

## Contenido de ejemplo

Los nombres, grupos, avisos, apuntes y preguntas (Economía 3 y 4, Derecho 2, Matemática) son inventados para mostrar cómo se ve cada pantalla. Hay que reemplazarlos al conectar datos reales.

## Licencia

BSD-2-Clause. Leaflet se distribuye con su propia licencia (BSD-2-Clause).
