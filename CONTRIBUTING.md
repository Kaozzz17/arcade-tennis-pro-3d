# Guía de Contribución

¡Gracias por tu interés en mejorar **ARCADE TENNIS PRO 3D**!

## Flujo de trabajo

1. Haz un fork del repositorio y crea una rama desde `main`:
   ```bash
   git checkout -b feat/mi-mejora
   ```
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Ejecuta el servidor local de desarrollo:
   ```bash
   npm run dev
   ```
4. Antes de abrir un Pull Request, asegúrate de pasar todas las comprobaciones:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

## Convenciones

- **TypeScript estricto**: no uses `any` sin justificación y evita `// TODO` en código de producción.
- **Física determinista**: los cambios en `src/engine/` deben mantenerse desacoplados del DOM y de Three.js para que sean testeables con Vitest.
- **Persistencia**: cualquier cambio al formato de guardado en `src/career/schemas.ts` requiere actualizar los tests de migración en `tests/carrera.test.ts`.
- **Estilo**: usa `npm run format` (Prettier) antes de hacer commit.
