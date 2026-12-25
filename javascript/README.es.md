[In English](README.md)

# Memora Checks

Compara una ejecución candidata de recuperación contra una línea base aprobada. Falla la compilación cuando una respuesta previamente correcta se rompe, incluso si la puntuación general mejora.

El módulo ES de Node.js 20+ incluye declaraciones de TypeScript y el comando `memora-check`. No tiene dependencias en tiempo de ejecución. Las verificaciones sobre archivos existentes se ejecutan localmente sin servidor, modelo ni cuenta.

[Inicio rápido desde el código fuente y comentarios](https://github.com/danielfullsite/memora-checks#readme) · [GitHub Action independiente](https://github.com/danielfullsite/memora-action)

## ¿Por qué RAG sigue recuperando documentos desactualizados?

La política actual aparece en primer lugar, pero una revisión obsoleta llega al modelo en segundo lugar. Recall@2 sigue siendo 100%. [Compara tus propios IDs ordenados localmente](https://memora.services/rag-stale-documents?utm_source=npm&utm_medium=referral&utm_campaign=stale_rag) · [Detector en español](https://memora.services/es/fuentes-obsoletas-rag?utm_source=npm&utm_medium=referral&utm_campaign=stale_rag).

[Ejecuta el ejemplo en Python o Node.js](https://github.com/danielfullsite/memora-checks/tree/main/examples/stale-rag) con un fixture fallido y otro corregido. Repite después de cada reindexación con LangChain o LlamaIndex. El ejemplo verifica los k resultados principales por separado de la comparación de primer resultado del SDK.

## Instalar desde npm

```sh
npm install --save-dev --ignore-scripts memora-checks@0.1.9
```

Consulta [el paquete npm](https://www.npmjs.com/package/memora-checks). Para revisión del código fuente, este repositorio sigue disponible.

## Ve qué preguntas perdieron su fuente

`memora-checks` compara resultados ordenados, pregunta por pregunta. Funciona como el [comando de Python](https://github.com/danielfullsite/memora-checks/tree/main/python) e imprime el mismo informe.

```sh
npx memora-checks --demo
```

```
recall@2: 0.5 before, 0.5 after (2 questions)
1 worse, 1 better, 0 mixed, 0 lower
  WORSE refund window?: lost returns-v2 (rank 1 -> rank 3)
```

Registra cada versión con tu propio recuperador y luego compara ambos archivos:

```js
import { record } from "memora-checks/ranked";

const questions = { "How long do refunds take?": ["returns-v2"] }; // question: expected source IDs
await record("after.jsonl", questions, async (question) => (await search(question)).map((hit) => hit.id));
```

```sh
npx memora-checks before.jsonl after.jsonl --k 5
```

`--k` es cuántos resultados llegan a tu modelo. El comando sale con 0 cuando ninguna pregunta empeoró, 1 cuando más de `--max-lost` lo hicieron (por defecto 0) y 2 cuando no puede comparar. `--json` imprime la comparación completa. Cada línea de un archivo es `{"id", "relevant", "retrieved"}`, con un `group` opcional, o `abstain: true` para una pregunta que no debería devolver nada. Escribe los IDs mayores que 2^53 como texto.

`load`, `compare`, `compareRuns` y `text` de `memora-checks/ranked` hacen lo mismo dentro de una prueba.

### Tu propio archivo de resultados

¿Ya guardas resultados por pregunta? Indica tus campos y omite la conversión. Funcionan tanto archivos JSON Lines como JSON, y los puntos acceden a campos anidados.

```sh
memora-checks before.json after.json --k 5 \
  --fields rows=results,id=query_id,relevant=gold,retrieved=hits.ids \
  --same dataset,index
```

`--same` se detiene con salida 2 cuando los dos archivos indican que usaron distintos datos, índice o configuración. En JSON Lines, escríbelos una vez en una línea como `{"event": "run", "index": "2026-12"}`.

Si solo guardas si cada pregunta fue un acierto, usa `hit` y omite `--k`: `--fields rows=per_query,id=query_id,hit=hit_at_5`.

### Una búsqueda que no siempre devuelve lo mismo

Coloca varias ejecuciones de cada versión en dos carpetas:

```sh
memora-checks runs/before runs/after --k 5
```

Una pregunta cuenta como peor solo cuando todas las ejecuciones anteriores tenían su fuente y ninguna ejecución posterior la tiene. Lo que cambia entre ejecuciones de la misma versión se lista aparte.

### Informar sin bloquear

`--report-only` siempre sale con 0 a menos que los archivos no puedan compararse. `--github-summary` también escribe la lista en la página de resumen de un trabajo de GitHub Actions.

## Prueba una regresión conocida

En el directorio de tu proyecto, crea dos archivos CSV UTF-8. El candidato recupera una nota cuando debería abstenerse. También corrige un error previo. Ambas versiones puntúan 2/3.

**baseline.csv**

```csv
question,expected,actual
Where do I live?,city,city
What is my rent?,,
Who is my manager?,manager,
```

**candidate.csv**

```csv
question,expected,actual
Where do I live?,city,city
What is my rent?,,city
Who is my manager?,manager,manager
```

```sh
./node_modules/.bin/memora-check baseline.csv candidate.csv --max-regressions 0 --json
```

El comando sale con 1 porque el candidato devolvió `city` para la pregunta sobre el alquiler. Para este ejercicio, reemplaza **candidate.csv** con la salida simulada de un agente corregido. La pregunta del alquiler ahora tiene un resultado vacío y la respuesta sobre el gerente sigue correcta.

```csv
question,expected,actual
Where do I live?,city,city
What is my rent?,,
Who is my manager?,manager,manager
```

Ejecuta el mismo comando con la línea base original y la política.

```sh
./node_modules/.bin/memora-check baseline.csv candidate.csv --max-regressions 0 --json
```

El comando sale con 0 con 3/3 correctas y cero regresiones. Para un agente real, corrige la recuperación y regenera el candidato a partir de las respuestas reales del agente. Mantén sin cambios las respuestas esperadas y la línea base.

El CLI también acepta arreglos JSON u objetos que contengan un arreglo `cases`, incluidos los exportados de Memora Test. Las puntuaciones almacenadas se ignoran. Cada archivo puede contener de 1 a 100,000 filas y como máximo 64 MiB. Su extensión selecciona el analizador.

- Cada fila necesita `question`, `expected` y `actual` no vacíos. Los dos últimos son el ID de nota esperado y el primer ID de nota devuelto. Usa JSON `null` para ninguna nota o deja la celda CSV en blanco. CSV también trata la palabra `null` como vacía, sin importar mayúsculas o minúsculas.
- Los IDs son texto no vacío o enteros seguros, comparados como cadenas recortadas y sensibles a mayúsculas y minúsculas. Por ejemplo, 7 coincide con "7" y difiere de "07".
- Usa las mismas preguntas, categorías opcionales e IDs esperados en ambos archivos, en el mismo orden. Cada pregunta debe ser única dentro de su categoría. El emparejamiento ignora los espacios externos y respeta mayúsculas y minúsculas.
- Una regresión es una transición de correcto a incorrecto. Una corrección va en sentido contrario. Cambiar un ID incorrecto por otro ID incorrecto cuenta como corrección sin cambios.
- `--max-regressions` tiene un valor por defecto de 0 y acepta enteros de 0 a 100000. `--min-accuracy` tiene un valor por defecto de 0 y acepta un porcentaje entero de 0 a 100. Ambos umbrales son inclusivos. El mínimo de precisión aplica solo al candidato.

## SDK

Después de instalar el SDK local en tu aplicación, guarda este ejemplo en `check.mjs` y ejecuta `node check.mjs`. Reemplaza la búsqueda en el mapa con tu propio recuperador.

```js
import { check, collect, summarize } from "memora-checks";

const baseline = [
  { question: "Where do I live?", expected: "city", actual: "city" },
  { question: "What is my rent?", expected: null, actual: null },
];
const lookup = new Map([["Where do I live?", "city"]]);
const candidate = await collect(
  baseline,
  async (question) => lookup.get(question) ?? null,
);
const result = check(baseline, candidate, {
  maxRegressions: 0,
  minAccuracy: 75,
});
console.log(summarize(result));
if (!result.passed) process.exitCode = 1;
```

### collect(rows, retrieve, options)

Acepta etiquetas o una línea base existente. Valida el conjunto de referencia completo antes de hacer llamadas. El callback recibe `(question, { category, index })` con un índice basado en cero. Nunca recibe el ID esperado, la respuesta anterior ni campos adicionales. Puede devolver un ID de nota, null o una promesa de cualquiera de los dos. Se ejecuta secuencialmente y se detiene en el primer error lanzado o valor de retorno inválido. Un resultado `undefined` es un error. La promesa devuelta se resuelve a un nuevo arreglo de filas de casos con IDs normalizados. Un callback remoto puede transmitir preguntas y generar cargos.

### check(baselineRows, candidateRows, options)

Acepta dos arreglos de casos sin procesar. Las opciones son `maxRegressions`, `minAccuracy` y `lang`. Ambas funciones del SDK aceptan `lang` establecido en `"en"` o `"es"` para los mensajes de validación. Las entradas inválidas lanzan un error. Una falla de umbral devuelve un resultado normal con `passed` establecido en false.

El resultado contiene `passed`, `baseline`, `candidate`, `comparison` y ambos umbrales. Ambos informes incluyen casos. La comparación incluye `wins`, `losses`, `unchanged`, `delta`, `pValue` y los `changes` individuales. Los casos modificados usan números basados en uno. Mantén el resultado completo en privado.

### summarize(result)

Devuelve los mismos campos agregados que `--json` del CLI. Los conteos incluyen casos respondibles, primeras notas correctas (`hits`) y abstenciones correctas (`rejected`). La precisión y su cambio firmado (`delta`) son fracciones. El valor p bilateral exacto de McNemar es descriptivo y no afecta la compuerta. Su interpretación estadística asume pares independientes y puede no ser fiable cuando muchas preguntas comparten un perfil.

## GitHub Actions

Confirma tu línea base aprobada y usa el comando de pruebas de tu proyecto para generar el candidato en cada pull request. En un trabajo con checkout, el SDK instalado desde fuente revisada y Node.js 20+ configurado, añade estos pasos. Reemplaza `npm run collect` con tu propio comando de generación de candidato.

```yaml
- run: npm ci
- run: npm run collect
- run: npx --offline memora-check baseline.json candidate.json --max-regressions 0 --min-accuracy 75 --github-summary
```

Tanto la salida de terminal como el resumen del trabajo de GitHub contienen únicamente métricas agregadas. `--github-summary` añade Markdown al archivo `GITHUB_STEP_SUMMARY` del runner al pasar o fallar. `--json` puede usarse con él.

El enlace opcional **Review counts in Memora** en ese Markdown abre una instantánea editable. El fragmento después de `#` contiene solo el total, los conteos correctos de ambas ejecuciones, correcciones, regresiones y ambos umbrales. Omite preguntas, IDs, nombres de categorías y rutas. El CLI no realiza solicitudes de red. Cualquiera con el enlace puede ver o cambiar estos números, así que confía en el resultado original de CI para decisiones de lanzamiento.

| Salida | Significado                                                             |
| ------ | ----------------------------------------------------------------------- |
| 0      | Ambos umbrales cumplidos                                                |
| 1      | Uno o ambos umbrales no cumplidos                                       |
| 2      | Entrada inválida, argumentos incorrectos, casos incompatibles o error de escritura de resumen |

Ejecuta el ejemplo sintético en el [inicio rápido raíz](https://github.com/danielfullsite/memora-checks#readme) para una comparación emparejada reproducible.

## Licencia

Esta distribución independiente está bajo licencia Apache-2.0; consulta LICENSE y NOTICE. Los servicios alojados de Memora y los módulos propietarios no están incluidos.

## Privacidad del CLI / CLI privacy

Checks 0.1.9 no transmite datos de uso ni crea un identificador incluso con MEMORA_TELEMETRY_URL configurada. Usa `--no-telemetry` o `MEMORA_TELEMETRY=0` para desactivar la medición. El aviso aparece en stderr. El SDK sigue siendo local.

Checks 0.1.9 does not transmit usage data or create an installation ID, even with MEMORA_TELEMETRY_URL set. Use `--no-telemetry` or `MEMORA_TELEMETRY=0` to opt out. The notice goes to stderr. SDK calls remain local.
