---
name: memora-check
description: Compare source aliases across two agent versions offline to detect regressions, recoveries and abstentions. Detecta regresiones, recuperaciones y abstenciones entre dos versiones de un agente sin conexión.
---

# Memora Check

Run from this skill’s directory with Node.js 22 or later. Ejecuta desde la carpeta de esta habilidad con Node.js 22 o posterior.

```sh
node scripts/check.mjs --demo
node scripts/check.mjs assets/cases.json
```

## English

Both commands use the same synthetic example. Expect one regression and exit 1. For a real comparison, replace the file argument with a local file explicitly selected by the user. Use only anonymous aliases. Never send evidence elsewhere.

Use a UTF-8 JSON array of 1–100 cases in a regular file up to 64 KiB. Each case has exactly four fields as in the example. Use a unique `id`, the approved `expected` source, and the observed `baseline` and `candidate` sources. Aliases use 1–64 ASCII letters, digits, dots, underscores or hyphens. Use JSON `null` for an explicit abstention, including when silence is expected. Never fill missing observations with `null`.

Report the counters from stdout. `regressions` counts newly wrong cases, `persistent` still wrong, `recoveries` newly correct and `kept` still correct. `abstentions` counts candidate silences, including `correctAbstentions`. Exit 0 means PASS for all candidate sources, 1 means FAIL for any mismatch and 2 means HOLD for invalid input. On HOLD request corrected evidence. The check measures exact source matches only. It cannot judge full answers or authorize a release.

## Español

Ambos comandos usan el mismo ejemplo sintético. Se espera una regresión y código de salida 1. Para otra comparación, usa únicamente un archivo local seleccionado por el usuario con alias anónimos. Nunca envíes la evidencia a terceros.

Usa una lista JSON UTF-8 de 1 a 100 casos en un archivo regular de hasta 64 KiB. Cada caso debe tener los cuatro campos del ejemplo, con un `id` único, la fuente aprobada en `expected` y las fuentes observadas en `baseline` y `candidate`. Cada alias acepta de 1 a 64 letras ASCII, dígitos, puntos, guiones o guiones bajos. Usa `null` para una abstención explícita, incluso cuando se espera silencio. Nunca lo uses para completar datos faltantes.

Reporta los totales de la salida. `regressions` indica errores nuevos, `persistent` errores persistentes, `recoveries` recuperaciones y `kept` aciertos conservados. `abstentions` incluye todas las abstenciones de la candidata y `correctAbstentions` las acertadas. La salida 0 indica PASS si todas las fuentes coinciden, 1 indica FAIL ante cualquier error y 2 indica HOLD si hay datos inválidos. En HOLD pide corregir la evidencia. La comparación exacta de fuentes no valida respuestas completas ni autoriza publicaciones.
