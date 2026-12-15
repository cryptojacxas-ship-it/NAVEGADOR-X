# Diagnóstico de rendimiento — Navegador X 0.3.7-alpha

**Fecha:** 2026-10-25  
**Rama:** `arena/b9e0a435-navegador-x`

## Alcance

La Edición de Escritorio usa Electron y `<webview>`; la Edición Web usa un `iframe` sujeto a CSP y `X-Frame-Options`. Este documento no mezcla ambas rutas: la lentitud de navegación de la aplicación instalada debe medirse en Electron, no en el fallback web.

El síntoma aportado es una degradación ligera después de aproximadamente una semana de uso. El repositorio no permite reproducir por sí solo la carga, la memoria y la red del equipo del usuario, por lo que no se declara una causa única sin una prueba prolongada.

## Validación ejecutada

| Comprobación | Resultado |
|---|---|
| `npm run lint` | Correcto (`tsc --noEmit`) |
| `npm run verify` | Correcto: 12 archivos, 100 pruebas |
| `npm run build` | Correcto; Vite muestra avisos no bloqueantes de selector CSS y chunks dinámicos/estáticos |
| `npm run build:electron` | Correcto; `electron-dist/main.cjs` y `preload.cjs` generados |
| `npm run build:desktop` | Correcto |
| `npm run check:pages` | Correcto; referencias del build comprobadas bajo `/NAVEGADOR-X/` |
| `npm run release:check -- v0.3.7-alpha` | Correcto; etiqueta y `package.json` coinciden |
| QA visual Electron en este entorno | Pendiente: no hay `DISPLAY` ni `Xvfb` disponible |

Los tests de React emiten un aviso conocido de Recharts (`width(-1)`/`height(-1)`) porque jsdom no proporciona el tamaño del contenedor; no provoca fallos.

## Hallazgos corregidos

### 1. El historial recibía estados de carga, no solo navegaciones

`BrowserViewport` publicaba `viewport.state` al iniciar, terminar y preparar una carga. `App` trataba cada estado como una visita, incrementando contadores y disparando el autoguardado de IndexedDB varias veces por navegación. Además, el historial no tenía límite.

Ahora:

- `viewport.navigated` se emite únicamente ante `did-navigate`/`did-navigate-in-page`.
- El historial escucha ese evento, no los estados intermedios.
- La lista en memoria y la sesión persistida se limitan a 200 entradas.
- La edición web registra la URL solicitada porque no puede observar la navegación dentro de un `iframe` de otro origen.

Esto elimina trabajo innecesario y evita que una sesión de muchos días haga crecer indefinidamente el estado serializado.

### 2. IndexedDB abría una conexión nueva en cada operación

El autoguardado de sesión y la persistencia del chat llamaban repetidamente a `indexedDB.open()` sin reutilizar la conexión. Se añadió `src/lib/idb.ts`, que mantiene una conexión por base de datos y la invalida correctamente ante `versionchange`/`close`. Se aplica a:

- sesión de navegación;
- instantánea de perfil;
- conversación de IA.

### 3. `proxy:ensure` podía acumular listeners de Electron

Cada llamada a `proxy:ensure` volvía a registrar el listener de descargas y el interceptor del bloqueador para la misma partición. Se hizo idempotente la preparación de sesiones con un registro de particiones ya preparadas. También se usa esa ruta única para inicializar la partición compartida al arrancar.

Este era un problema real de persistencia de listeners, especialmente visible al aplicar o cambiar varias veces el proxy durante una sesión larga. No se debe confundir con una prueba de que el proxy sea la causa de toda la lentitud.

## Sospechas que siguen necesitando medición

- memoria y CPU de la ventana principal frente a los procesos `webview`;
- número de particiones dedicadas creadas durante la sesión;
- tiempo real de carga (`viewport.loadend`) con conexión directa y con proxy;
- tamaño y comportamiento de la caché persistente de Chromium;
- refrescos periódicos de paneles cuando están montados (`QuickStats`, actividad, bloqueador, inspector de runtime);
- snapshots de Firebase solo cuando hay cuenta o se abre el panel correspondiente;
- descargas finalizadas retenidas en el mapa de la sesión principal;
- diferencia entre un perfil restaurado y un perfil limpio.

## Prueba reproducible recomendada en Windows

1. Anotar versión, número de pestañas, proxy activo y si la sesión se restauró.
2. Abrir `Dashboard` y registrar durante cinco minutos las métricas reales de memoria, CPU y procesos que muestra el panel.
3. Repetir con un perfil limpio y con una sesión restaurada de una semana.
4. En ambos perfiles ejecutar el mismo flujo: 10 navegaciones, 10 recargas, abrir/cerrar el panel de descargas y dejar una pestaña con actividad durante 30 minutos.
5. Repetir el flujo con proxy directo y con el proxy real configurado. Medir también el botón de prueba de red.
6. Si la memoria o el número de procesos crece sin volver a bajar al cerrar la pestaña, conservar el registro de `system:metrics` y revisar el proceso concreto antes de cambiar más intervalos.
7. Si solo aumenta el tiempo de carga con proxy, aislar la red/proxy; si aumenta el tiempo de interacción de la interfaz con CPU estable, perfilar React/DOM; si crece un proceso webview concreto, inspeccionar la página y su caché.

## Seguridad de dependencias

`npm audit --omit=dev --audit-level=high` sigue reportando 15 vulnerabilidades en el árbol instalado. La corrección automática completa propone cambios mayores de Firebase; no se ejecutó `npm audit fix --force`. Esto queda separado del diagnóstico de rendimiento y requiere una actualización de dependencias con pruebas de compatibilidad.
