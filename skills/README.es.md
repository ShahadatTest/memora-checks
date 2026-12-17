# Memora Skills

**Cambió la política de devoluciones. ¿Ya lo saben tus agentes?**

Prueba gratis tres habilidades locales con Node.js 22 o posterior. Los scripts funcionan sin cuenta de Memora, claves ni llamadas a modelos. [English](README.md)

| Petición | Habilidad |
|---|---|
| «Busca errores nuevos y abstenciones en estas dos versiones» | [memora-check](memora-check/SKILL.md) |
| «¿Qué agentes siguen usando el plazo anterior?» | [memora-impact](memora-impact/SKILL.md) |
| «Conserva esta prueba para la siguiente actualización» | [memora-protect](memora-protect/SKILL.md) |

## Instalar en un proyecto

Revisa los archivos y ejecuta el comando en tu proyecto. Selecciona Claude Code, Codex, Cursor u otro cliente compatible. El instalador descarga las habilidades. También puedes copiar una carpeta completa en el directorio de habilidades de tu cliente.

```sh
npx skills@1.11.0 add danielfullsite/memora-checks --project --skill memora-check memora-impact memora-protect
```

## Probar desde una copia del repositorio

Ejecuta cada comando por separado. Los ejemplos son sintéticos.

```sh
node skills/memora-check/scripts/check.mjs --demo
node skills/memora-impact/scripts/report.mjs --demo
node skills/memora-protect/scripts/protect.mjs --demo
```

Los primeros dos comandos terminan con FAIL a propósito. Primero se perdió una fuente correcta. Después dos agentes citaron la nueva política y siguieron ofreciendo 14 días en lugar de 30. El tercer comando demuestra que una prueba detecta la falla y reconoce la corrección.

## Tu primera prueba

1. Copia [el ejemplo](memora-check/assets/cases.json) a una carpeta privada. Usa identificadores anónimos. Registra la fuente que debería recuperarse y las fuentes que obtuviste en cada versión. Usa `null` solo cuando sepas que no se esperaba una fuente o que el agente se abstuvo. Una medición faltante debe quedar pendiente.
2. Ejecuta el primer comando de abajo. Revisa todas las expectativas antes de usar el segundo. Guarda su salida JSON como un archivo nuevo, `test.json`, separado de los cambios del candidato.
3. Mide tu agente otra vez. Prepara las observaciones con [este formato](memora-protect/assets/fixed.json). Compara con la ejecución anterior y repite en la siguiente versión.

```sh
node skills/memora-check/scripts/check.mjs /ruta/casos.json
node skills/memora-protect/scripts/protect.mjs --approve /ruta/casos.json
node skills/memora-protect/scripts/protect.mjs --check /ruta/test.json /ruta/actual.json --previous /ruta/anterior.json
```

PASS (0) indica coincidencia. FAIL (1) indica errores. HOLD (2) pide revisar evidencia incompleta o inválida. Para usarlo en [GitHub Actions](github-actions.md) necesitas un adaptador que genere resultados nuevos y confirme la revisión que midió. Instalar la habilidad por sí sola no activa GitHub ni la sincronización con la nube.

El texto libre necesita un adaptador que lo traduzca a valores comprobables. Mantén conversaciones, datos personales y credenciales fuera de los archivos. Tu asistente puede procesar contexto de forma remota.

## Usar Protect en GitHub

[Descarga el kit de GitHub Actions](https://raw.githubusercontent.com/danielfullsite/memora-checks/main/skills/kits/memora-protect-github.zip) sin registro. Ábrelo en una carpeta vacía y revisa `MEMORA-GITHUB.es.md`.

El kit incluye el comparador y una plantilla para el último commit de cada envío a `main`. Añade tu prueba aprobada y un adaptador que ejecute tu agente. El flujo compara fuentes después del envío. Para condicionar un despliegue a este resultado, configura esa dependencia por separado. Se aplican los límites y costos de GitHub.

SHA-256 `68e44ec58f5c0cfe6bcc73b4212c7541d442d3008ff9c53c641b62a5db6a1c6c`

[Cuéntanos si te sirvió](https://github.com/danielfullsite/memora-checks/issues/4) con datos agregados y sin datos de clientes. Indica si usaste casos propios y, después de otra actualización, si volviste a ejecutar la prueba. La participación es voluntaria y pública.
