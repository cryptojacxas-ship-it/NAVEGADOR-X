# Instrucciones para Copilot

- Mantén los cambios acotados y sigue los patrones existentes del proyecto.
- La interfaz está en React y TypeScript; el servidor y la aplicación de escritorio usan Node.js y Electron.
- Conserva las barreras de seguridad de Electron: `contextIsolation`, `sandbox` y sin `nodeIntegration` en el renderer. No expongas secretos al frontend.
- Distingue las funciones reales de las demostraciones de interfaz como se describe en el README; no presentes simulaciones como capacidades operativas.
- Usa `npm` y conserva `package-lock.json` cuando cambies dependencias.
- Para validar cambios, ejecuta `npm run lint`, `npm test` y, si afectan al renderer o la compilación, `npm run build`.
