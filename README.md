# THE LAB

Sandbox 3D de construcción, ingeniería y experimentación. Construye, experimenta y descubre.

## Jugar y desarrollar

| Qué                                         | Cómo                                                       |
| ------------------------------------------- | ---------------------------------------------------------- |
| Jugar, en una sola ventana                  | doble clic en `TheLab.vbs` (recompila solo si hay cambios) |
| Jugar en modo desarrollo                    | doble clic en `jugar.bat`, o `npm run dev`                 |
| Crear las versiones de Windows, Mac y Linux | doble clic en `crear-versiones.bat`                        |
| Crear solo una                              | `npm run package:win`, `package:mac`, `package:linux`      |
| Comprobarlo todo (lint, tests, compilación) | `npm run check`                                            |

Necesita Node.js 22.2 o más nuevo. Las versiones se guardan en `release/` y no necesitan instalar
nada: abren el juego en una ventana propia de Chrome o Edge. El `.exe` solo se puede crear desde
Windows; las otras dos, desde cualquier sistema. El número de versión sale de `package.json`.

`node_modules/`, `dist/` y `release/` se regeneran y se pueden borrar (`npm ci` recupera la primera).

## Controles

**Tab** cambia entre explorar y construir. **F3** muestra el rendimiento y **Esc** pausa.

**Explorar:** WASD para moverse, ratón para mirar, Espacio para saltar y Mayús para correr.

**Construir:**

| Acción                        | Control                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Volar, bajar y subir          | WASD, Q y E (con Mayús, más rápido)                                              |
| Mirar, desplazar, acercar     | arrastrar con el botón derecho, con el central, y la rueda                       |
| Encuadrar la selección        | F                                                                                |
| Colocar una pieza             | elegirla abajo y clic; con Mayús se colocan varias; R la gira antes de colocarla |
| Seleccionar                   | clic; con Mayús se añaden o quitan piezas                                        |
| Mover, rotar, escalar         | G, R, T (V vuelve a seleccionar)                                                 |
| Activar o quitar el ajuste    | X                                                                                |
| Ejes del gizmo: mundo o pieza | L                                                                                |
| Duplicar, eliminar            | Ctrl+D, Supr                                                                     |
| Deshacer, rehacer             | Ctrl+Z, Ctrl+Y                                                                   |

## Documentación

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitectura, decisiones, riesgos y hoja de ruta.
