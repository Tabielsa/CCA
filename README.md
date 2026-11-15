# Motor CCA

Herramienta para calcular, interpretar y gestionar la **Capacidad Constructiva Adicional** (CCA) del Código Urbanístico de la Ciudad de Buenos Aires (Título 10.1 y 10.13, Ley 6.776, Dec. 129/25).

- **Emisores:** cuántos m² de CCA genera un proyecto en el Área de Desarrollo Prioritario Sur, un inmueble catalogado o una Área de Promoción de Espacios Verdes.
- **Receptoras:** qué envolvente adicional puede recibir una parcela sobre los ejes y polígonos del Plano 10.1, y hacia dónde puede ir una cifra de CCA.
- **Conciliación:** cruce entre lo que se genera y lo que se puede recibir.

Cada resultado lleva su **traza normativa**: artículo de cada parámetro, operaciones, restricciones, supuestos y faltantes. "Indeterminado" es una respuesta legítima, no un error.

## Avisos

- **No reemplaza el trámite.** Determinan la pertenencia territorial, la Constitución del Estado Parcelario y la emisión del certificado los organismos competentes.
- **Plano 10.1 reconstruido.** Se armó desde el texto del Código, el callejero y el parcelario oficiales. No es la geometría oficial: la pertenencia de cada parcela es una estimación, y en los bordes dudosos queda indeterminada.
- **Parcelario con fecha.** Parcelario del Código Urbanístico (BA Data), archivo del 13/05/2025, sin fecha de corte declarada (`3_territorio/parcelario.json`). Las subdivisiones y los englobamientos posteriores no están.
- **Sin precios de mercado.** Ninguna cifra es un valor de mercado.

## Estructura

| Carpeta | Contenido |
|---|---|
| `1_normativa/` | Fuentes primarias (BO, CUR, Dec. 129/25, Res. 98/26) y cotejo |
| `2_parametros/` | `params.json`: coeficientes, umbrales y plazos, cada uno con su `_art` |
| `3_territorio/` | Plano 10.1 reconstruido, índice parcelario, teselas del parcelario y scripts de construcción |
| `4_reglas/`, `5_calculo/` | Reglas de admisibilidad y cálculo |
| `6_interfaz/calculadora/` | Calculadora web (Vite, React, MapLibre) |
| `7_visualizacion/` | Estilo de mapa, capas, volumen 3D y teselas (módulos puros) |
| `8_registro/` | Certificados, valuación y conciliación (etapa congelada) |
| `motor/` | Fachada del motor, traza, tests y validación |

El mapa completo del proyecto, con etapas y principios, está en [`index.md`](index.md).

## Uso

Requiere Node 20.19 o posterior.

```bash
node verificar.mjs                              # tests del motor, la arquitectura y los escenarios
npm --prefix 6_interfaz/calculadora ci
npm --prefix 6_interfaz/calculadora run dev     # calculadora en http://localhost:5174
npm --prefix 6_interfaz/calculadora run build   # versión de producción en 6_interfaz/calculadora/dist
```

Desde Node:

```js
import { cargarModelo } from "./motor/node.js";
import { evaluarReceptora } from "./motor/index.js";
const M = cargarModelo();
const r = evaluarReceptora(M, { parcela: { smp: "025-002-010" } });
console.log(r.validacion, r.restricciones);
```

## Despliegue

`vercel.json` corre los tests antes de compilar: si un test falla, no se publica. La compilación lee archivos de las capas superiores del repositorio, así que la raíz del proyecto en Vercel es la raíz del repositorio.

## Servicios externos

- Mapa base: OpenFreeMap (datos de OpenStreetMap).
- Búsqueda por dirección: normalizador de direcciones de USIG (GCBA). Solo devuelve un punto; la parcela se identifica con el parcelario propio.

El cálculo no depende de ninguno de los dos.
