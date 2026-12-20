# Escenarios de usuario y limitaciones

Prueba del 15/11/2026, antes de subir a GitHub, Vercel y Supabase. Cada escenario se corrió contra el motor y, cuando dependía de la interfaz, en la versión de producción (`vite preview`). Los que fijan comportamiento quedaron como tests en `motor/test/escenarios.test.js`.

## 1. Desarrollador que quiere refaccionar un frente

> "Me entero de que puedo refaccionar el frente de un edificio. Estimo la superficie con fotos. ¿Cuántos metros me llevo y hacia dónde?"

Prueba con 002-012-025 (Montserrat, Microcentro, APH 1): Estructural, Casa de altos, SupC estimada en 1.400 m².

| Hipótesis | Resultado |
|---|---|
| Solo el frente (la obra no alcanza a todo el edificio) | **No admisible, sin m².** La puesta en valor tiene que alcanzar al bien en su totalidad (Dec. 129/25 Anexo I art. 7). La cifra de 546 m² se muestra solo como referencia. |
| Todo el edificio, Conservación y Restauración | 546 m² (1.400 × 0,6 × 1,3 × 1,0). En Microcentro no rige el tope de SupC. |
| Todo el edificio, con Rehabilitación | 1.456 m². Supera la SupC porque está en Microcentro (CUR 10.1.3.2). |
| Edificio no catalogado | Indeterminado, con la razón: el parcelario no lo registra como catalogado, así que no hay régimen por esta vía. |
| "¿Hacia dónde?", sin parcela receptora | Los 8 ejes quedan indeterminados. **La herramienta no orienta el destino:** ver limitación L1. |

**Lo que se corrigió con este escenario**
- Si faltaba un coeficiente (por ejemplo, el uso), el motor cortaba antes de evaluar las condiciones y escondía el "no admisible" por la intervención parcial. Ahora el incumplimiento decisivo se muestra igual.
- Nueva fuente "Estimación propia (fotos, a ojo)": se acepta, y la salida avisa que no sirve para el trámite y que la SupC sale de la Constitución del Estado Parcelario.
- Edificio no catalogado: ahora dice por qué (indicio del parcelario), en vez de "faltan coeficientes".

**Lo que la herramienta no hace ni debe hacer:** estimar superficies a partir de imágenes. Street View no se puede usar para extraer parámetros (instrucciones del proyecto), y la SupC del trámite es la de la Constitución del Estado Parcelario.

## 2. Desarrollador en el Sur, obra nueva

- 016-003-020 en Barracas: 4.760 m², indeterminado hasta declarar las 7 condiciones. Es correcto, pero en la primera pantalla todo aparece indeterminado (L4).
- 080-095-040 en Lugano, en borde dudoso: el polígono no se estima y el resultado queda indeterminado. Es correcto.

## 3. Propietario sobre un eje que quiere recibir

- Cabildo, 025-002-010, frente medido de 16,78 m: no admisible, porque ningún caso admite menos de 20 o 25 m.
- El mismo lote declarando 30 m (englobando lotes vecinos): caso A.1 con 60 m de plano límite, indeterminado porque el frente medido cambia el caso. Es correcto, pero la herramienta no sabe englobar (L2).

**Dato de fondo:** sobre los 1.497 frentistas a ejes, muy pocos lotes aislados alcanzan el frente mínimo.

| Eje | Parcelas | Frente ≥ 20 m | ≥ 25 m | ≥ 34 m |
|---|---|---|---|---|
| Av. Cabildo | 416 | 27 | 16 | 2 |
| Av. Rivadavia 2 | 195 | 15 | 8 | 4 |
| Av. Rivadavia 1 | 187 | 11 | 5 | 2 |
| Av. Alberdi | 149 | 6 | 5 | 3 |
| Av. Córdoba 2 | 144 | 6 | 1 | 0 |
| Av. Córdoba 1 | 107 | 6 | 4 | 2 |
| Av. Acoyte | 63 | 8 | 6 | 5 |
| Entorno Azopardo | 93 | sin medir | sin medir | sin medir |

En la práctica, recibir CCA exige englobar parcelas.

## 4. Usuario que escribe el SMP como puede

"45-86-9", "16 44 38" o "45/73a/6a" no se encontraban. **Corregido:** el SMP se normaliza (ceros, mayúsculas, separadores) y al salir del campo queda escrito en formato oficial. Si el formato no se reconoce, la ficha lo dice. Si el SMP es válido pero no figura en el índice, también lo dice, en vez de un mensaje genérico.

## 5. Propietario de un estacionamiento en Balvanera (APEV)

009-029-017b: indeterminado. Falta la capacidad constructiva Entre Medianeras de la Unidad de Edificabilidad (Título 6, no extraído), y el usuario no suele tenerla (L5). Desde el 11/12/2026 la calculadora sugiere la superficie medida sobre el parcelario (unos 101 m²), así que la condición de 600 m² sale "no cumple" salvo que el usuario cargue otra superficie.

## 6. Entornos

| Entorno | Resultado | Acción |
|---|---|---|
| Versión de producción (`vite build` y `vite preview`) | Funciona: calculadora, mapa, volumen 3D y worker de MapLibre | Configuración `calculadora-prod` en `.claude/launch.json` |
| Acceso por red local (http con IP, por ejemplo desde un celular) | **No cargaba:** `crypto.subtle` solo existe con https o localhost | Corregido: carga igual y la huella figura como "no calculada (conexión sin https)". En Vercel (https) no ocurre |
| Celular, peso inicial | Bajaba 1,4 MB de JavaScript al abrir | Corregido: el mapa y el volumen se bajan al usarse. Inicial: 342 KB (103 KB comprimido) más el índice (624 KB comprimido) |
| Mapa base caído (OpenFreeMap) | Mapa en blanco sin explicación | Corregido: aviso; el cálculo no depende del mapa |
| GitHub | El proyecto no es un repositorio git | Hay un `.gitignore`. Los archivos más pesados: CUR en PDF (8 MB) y `parcelas_cca.csv` (7 MB), ambos debajo del límite de 100 MB |
| Vercel | Sin probar en Vercel | Raíz `6_interfaz/calculadora`, build `npm run build`, salida `dist`. La compilación lee archivos de las capas superiores: dejar activa la opción que incluye archivos fuera de la raíz |
| Supabase | Nada lo usa todavía | El registro (etapa 8, congelada) es lo único que necesitaría persistencia |

## Limitaciones abiertas: propuestas que necesitan validación

Todas cambian el resultado comercial o la interpretación, así que quedan como propuestas.

- ~~**L1. "¿Hacia dónde?"**~~ Hecho el 15/11/2026: `destinosPorEje`. Con la cifra traspasada, la receptora sin parcela lista 37 candidatas en 7 ejes. Entorno Azopardo no se filtra porque no tiene frente medido (L7). Al elegir una candidata se evalúa, con el frente medido como sugerencia.
- ~~**L2. Englobamiento.**~~ Hecho el 15/11/2026. Se suman parcelas por SMP, o con un clic las linderas sobre el mismo eje. La contigüidad se verifica sobre el parcelario (`3_territorio/englobamiento.js`) y el frente sugerido es la suma de los frentes medidos. El motor evalúa el conjunto como una sola receptora: si no lindan, no cumple; si no comparten eje o tienen planos límite de UE distintos, queda indeterminado. El volumen pone el retiro de frente en cada lote y las separaciones laterales solo en los extremos. Ejemplo en Cabildo: 025-002-010 solo no tiene caso; con 011c suma 30,47 m y entra en A.1; con 009 también suma 41,15 m y queda afuera, porque A.2 no tiene plano límite en Cabildo.
- **L3. SupC estimada.** Hoy una SupC de "estimación propia" solo genera un aviso. Propuesta: que deje el resultado indeterminado.
- ~~**L4. Primera pantalla.**~~ Hecho el 11/12/2026 (etapa 5.1). Mientras falten declaraciones del usuario, el veredicto dice "Faltan N respuestas" y las lista primero, con un botón que lleva al campo (`preguntasMinimas`, en `flujo.js`). La regla no cambia: el estado sigue siendo indeterminado.
- **L5. APEV.** Resuelto el 11/12/2026 con la opción B: datos de apoyo, sin calcular la capacidad. El Título 6 define la capacidad por el área edificable (de la L.O. a la L.F.I., CUR 6.4) y el plano límite, pero el Código fija alturas y no cantidad de pisos, y en varias manzanas la L.F.I. la fija el Organismo Competente; pasar a m² exigiría inventar una altura de piso. El campo `fot_em_1` no se usa: el FOT solo rige en Áreas Especiales Individualizadas (definiciones del Título 1) y el dato no tiene definición publicada. La calculadora muestra la Unidad de Edificabilidad, su altura máxima (CUR 6.2) y el plano límite del parcelario, y sugiere la superficie medida para la condición de 600 m². La capacidad sigue siendo un dato declarado.
- ~~**L6. Dirección en lugar de SMP.**~~ Hecho el 15/11/2026, con el normalizador de USIG (ver `urbicota.md`).
- ~~**L7. Frente en Entorno Azopardo.**~~ Hecho el 20/12/2026. En un polígono vale el frente a cualquier calle, así que se mide como la suma de los lados que la parcela no comparte con otra de su manzana (`3_territorio/construccion/frente_poligono.py`, columnas `frente_geom_m` y `forma_frente` de `parcelas_cca.csv`). De las 93 parcelas, 39 tienen un solo frente y se miden sin ambigüedad: el frente va como sugerencia editable y entran al filtro de candidatas (10 con 2.000 m²; 29 quedan afuera por tener menos de 20 m). En las 7 pasantes y las 47 en esquina, con varias calles o manzana entera no se sugiere frente: el Código no dice qué frente cuenta ni cómo se aplican los casos A, B y C, que describen parcelas flanqueadas por dos edificios, y la calculadora y la traza lo dicen. Resultado que cambia: con el frente sugerido, las parcelas de un frente de menos de 20 m pasan de indeterminado a no cumple, salvo que el usuario cargue otro frente.
- **L8. Certificados.** El registro (etapa 8) no tiene interfaz ni persistencia.
- ~~**L9. Catalogados fuera del índice.**~~ Hecho el 15/11/2026. El índice suma todas las parcelas que el parcelario marca como catalogadas, en toda la Ciudad (`plano_10_1.py`). Una catalogada de Palermo ya se reconoce como tal. Un SMP que no figura en el índice da, para el régimen catalogado, el indicio de no catalogado (`catalogado_indicio`, indeterminado) en lugar de un faltante genérico, porque ahora el índice las trae todas. Sigue siendo indicio: manda el Catálogo vigente.
