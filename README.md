# Tesi — Tareas, Enfoque y Notas

Aplicación web progresiva (**PWA**) de productividad personal en español con icono personalizado, lista de tareas con prioridades, temporizador Pomodoro vinculado a tareas y notas rápidas con búsqueda y fijación.

## Características
- **Tareas:** progreso diario con anillo SVG, prioridades (Alta, Media, Baja), filtros y guardado en `localStorage`.
- **Enfoque (Pomodoro):** modos de 25, 5 y 15 min (ajustables en bloques de ±5 min), tarea vinculada, estadísticas de sesión y aviso sonoro.
- **Notas rápidas:** etiquetas de color, búsqueda instantánea y fijación de notas importantes.
- **Instalable y sin conexión:** incluye `manifest.json`, *service worker* (`sw.js`) e iconos en `icons/`.
- **Tema claro y oscuro:** con soporte automático del sistema y botón de cambio manual.

## Instalar en tu celular

### Opción 1 — App web (Android y iPhone) con GitHub Pages
1. En este repositorio, ve a **Settings → Pages**.
2. En **Source**, elige **Deploy from a branch** → rama `main` y carpeta `/ (root)` → **Save**.
3. Abre la URL `https://<tu-usuario>.github.io/<repositorio>/` en tu celular:
   - **Android (Chrome):** menú `⋮` → **Instalar aplicación** / **Añadir a pantalla de inicio**.
   - **iPhone (Safari):** **Compartir** → **Añadir a pantalla de inicio**.

### Opción 2 — APK directo para Android
Descarga [Tesi.apk](./Tesi.apk) en tu teléfono Android, ábrelo y pulsa **Instalar**.
*(Firmado con clave de depuración para instalación directa personal.)*
