# Revisión independiente de los casos de validación CCA

- **Fecha:** 13/11/2026
- **Archivo revisado:** `motor/validacion/casos.json` (19 casos)
- **Método:** cada caso se recalculó a mano desde el texto normativo primario, sin leer el código del motor (`motor/` salvo `casos.json`), ni `4_reglas/`, `5_calculo/` u `8_registro/`, y sin correr el motor ni los tests. El texto se extrajo con `pdftotext -enc UTF-8 -layout` (y `-raw` para recuperar líneas cortadas del Caso B). De `2_parametros/params.json` se leyó solo la sección `interpretaciones`, para identificar qué criterio adoptó el proyecto donde la norma es ambigua. Las fechas se calcularon mes a mes, fecha a fecha; si el día no existe en el mes de destino, se toma el último día de ese mes.
- **Fuentes usadas (`1_normativa/fuentes/`):**
  - `CUR_cuerpo_principal_tc_2024-12-31.pdf`: Código Urbanístico, t.c. Arts. 10.1.3, 10.1.3.1, 10.1.3.2 (y cuadro 10.1.3.2.2), 10.1.4, 10.1.4.1.1 a 10.1.4.1.3, 10.1.4.2 (cuadro de Plano Límite) y 10.13.
  - `FeErratas_6776_BO7049_2025-01-30.pdf`: cuadro corregido del indicador de protección (10.1.3.2.2). Es el único cuadro que se usó. Sus valores coinciden con los del t.c.
  - `Dec_129-25_AnexoI_IF-2025-13242240.pdf`: Anexo I del Dec. 129/25, arts. 2 d), 5, 6 y 10.
  - `Res_98-SECGDU-26_BO7372_2026-05-22.pdf`: superficies computables del emisor Sur, art. 1.
- **Aclaración:** esta es una revisión automatizada, hecha por un agente de IA. **No reemplaza la revisión de un profesional matriculado** ni la interpretación del Organismo Competente.

## Tabla de resultados

Convención observada en los casos: `intervencion` 0, 1 y 2 corresponden a las columnas 1), 2) y 3) del cuadro de 10.1.3.2.2 (índice desde cero).

| id | veredicto | cuenta propia | cita textual (artículo) |
|---|---|---|---|
| SUR-01 | CORRECTO | Balcones excluidos (Res. 98/26). Vivienda + comunes: (2900 + 400) x 1,0 = 3300. Amenities: 300 x 0,4 = 120. (3300 + 120) x 1,1 = **3762**. Control: otros usos 300/3600 = 8,3 % <= 40 %; comunes 400/3600 = 11,1 % <= 30 %. | "En caso de que el Proyecto Emisor se localice dentro del Polígono Constitución, la C.C.A. generada se multiplica por un factor de uno punto uno (1.1)" (CUR 10.1.3.1) |
| SUR-02 | CORRECTO | (1000 + 200) x 1,0 = **1200**. Sin factor, porque La Boca no es Constitución. Comunes 200/1200 = 16,7 % <= 30 %. | "a) Edificio destinado a vivienda colectiva genera el cien por ciento (100%) de los metros cuadrados de la superficie proyectada" (CUR 10.1.3.1) |
| SUR-03 | CORRECTO | 3500 x 1,0 + 1000 x 0,4 = **3900**. Otros usos 1000/4500 = 22,2 % <= 40 % (cumple). Vivienda >= 66,7 % (cumple el 60 %). | "b2) los demás usos computan por el cuarenta por ciento (40%) de los metros generados" (CUR 10.1.3.1) |
| SUR-04 | **DISCREPANCIA** | Otros usos 50 % > 40 % y vivienda 50 % < 60 %, sobre cualquier base. El proyecto no encuadra en el inc. b) ni cumple el mínimo de vivienda, así que **no es Proyecto Emisor y la CCA es 0**. El 1400 es una cuenta teórica que la norma no habilita. | "destinen un mínimo del sesenta por ciento (60%) de su superficie edificable a usos de vivienda colectiva" (CUR 10.1.3.1) |
| CAT-01 | CORRECTO | Cautelar residencial, col. 1) = 0,2; Singular = 0,9; sin particularidad = 0,7. 1000 x 0,2 x 0,9 x 0,7 = **126** <= SupC. | "CAUTELAR Residencial 0.2 0.5 0.7" (Fe de Erratas, 10.1.3.2.2); "No: 0.7" (CUR 10.1.3.2) |
| CAT-02 | CORRECTO | Estructural no residencial, col. 2) = 0,5; Conjunto = 1,1; Par = 1. 2000 x 0,5 x 1,1 x 1 = **1100** <= SupC. | "ESTRUCTURAL No residencial 0.2 0.5 0.7" (Fe de Erratas, 10.1.3.2.2); "Conjunto: 1.1" (CUR 10.1.3.2) |
| CAT-03 | CORRECTO | Integral residencial, col. 3) = 0,9; APH = 1,3; Par = 1. 1800 x 0,9 x 1,3 = 2106 > SupC, se topea en **1800**. Parcela de 900 m², sin tope del 10 %. | "CCAPEC: C.C.A. por Proyectos Emisores Catalogados. Debe ser siempre menor o igual a la SupC." (CUR 10.1.3.2) |
| CAT-04 | CORRECTO | 1000 x 0,9 x 1,3 = 1170, se topea en SupC = 1000. Como la parcela tiene 6000 m² (> 5000), el tope es 10 % x 6000 = 600. min(1170; 1000; 600) = **600**. | "En caso de parcelas mayores a cinco mil metros cuadrados (5.000 m2) de superficie, la C.C.A generada no puede superar el diez por ciento (10 %)" (CUR 10.1.3.2) |
| CAT-05 | CORRECTO | En Microcentro no rige el tope SupC. 1800 x 0,9 x 1,3 = **2106**. Parcela de 900 m², sin tope del 10 %. | "localizados en el Polígono Microcentro indicado en el artículo 10.13 [...] se puede superar la superficie del Proyecto Emisor" (CUR 10.1.3.2) |
| APEV-01 | CORRECTO | Boedo es polígono APEV; la parcela de 700 m² supera el mínimo de 600 m². CCA = capacidad EM = **3000**. El 3000 es dato de entrada y no surge del texto. | "La C.C.A. generada equivale a la capacidad constructiva de la parcela del Proyecto Emisor para la tipología Entre Medianeras" (CUR 10.13) |
| APEV-02 | CORRECTO | 3000 x 1,2 = **3600**. | "la C.C.A. generada por el Proyecto Emisor se multiplicará por un factor de uno punto dos (1.2)" (CUR 10.13) |
| REC-01 | CORRECTO | Frente de 28 m entre dos EM: 25 <= 28 < 34, Caso A.1. Av. Acoyte, columna A1 = 60 m. 60 - 31,2 = **28,8 m**. El 31,2 de la UE es dato de entrada. | "Av. Acoyte (entre Av. Diaz Vélez y Aranguren) 68 m. 60 m." (CUR 10.1.4.2, columnas A2/B/C y A1) |
| REC-02 | CORRECTO | Frente de 40 m >= 34 entre dos EM: Caso A.2. Entorno Azopardo, columna A2/B/C = **68 m**. | "A.2. Parcelas de frente mayor o igual a treinta y cuatro metros (34.00 m) flanqueadas por dos (2) edificios" (CUR 10.1.4.1.1) |
| REC-03 | CORRECTO | Frente de 30 m entre dos EM: Caso A.1. Av. Rivadavia 2, columna A1 = **50 m**. | "Av. Rivadavia 2 (entre Albariño y Au. Perito Moreno) N/A 50 m." (CUR 10.1.4.2) |
| REC-04 | CORRECTO | Frente de 22 m >= 20, con EM de un lado y PL/PSL del otro: Caso B. Av. Cabildo, columna A2/B/C = N/A, **no admisible**. | "Av. Cabildo (parcelas vereda par [...]) N/A 60 m." (CUR 10.1.4.2) |
| REC-05 | CORRECTO | 24,99 < 25, no llega a A.1; A.2 exige >= 34; B y C no aplican porque ambos linderos son EM. Sin caso: **no admisible**. | "A.1. Parcelas de frente mayor o igual a veinticinco metros (25.00 m) y menor a treinta y cuatro metros" (CUR 10.1.4.1.1) |
| CERT-01 | DEPENDE DE INTERPRETACIÓN | Obra emisora iniciada en 2024, fuera de 2025-2026: 12 meses. 31/03/2026 + 12 = 31/03/2027. Prórroga pedida el 01/03/2027, antes del vencimiento: + 6 = 31/09/2027, día inexistente, queda **30/09/2027**. | "doce (12) meses desde la notificación de la resolución, prorrogables por una sola vez por otros seis (6) meses" (Dec. 129/25 Anexo I art. 2 d) |
| CERT-02 | DEPENDE DE INTERPRETACIÓN | 28/02/2026 + 60 meses = **28/02/2031**. | "El Certificado de Capacidad Constructiva Adicional - APEV tendrá una vigencia de cinco (5) años." (Dec. 129/25 Anexo I art. 10) |
| CERT-03 | DEPENDE DE INTERPRETACIÓN | Obra emisora con Declaración de Inicio de Obra del 10/01/2026: 24 meses. 31/08/2026 + 24 = **31/08/2028**. | "Para las obras iniciadas durante los años 2025 y 2026, el plazo de vigencia será de veinticuatro (24) meses." (Dec. 129/25 Anexo I art. 2 d) |

## Discrepancias y observaciones

### Discrepancia: SUR-04

- **Qué dice el caso:** `resultado_m2: 1400` con `max_otros_usos_40: "no_cumple"`.
- **Qué dice la norma:** el CUR 10.1.3.1 define como Proyectos Emisores los edificios que "destinen un mínimo del sesenta por ciento (60%) de su superficie edificable a usos de vivienda colectiva". El cómputo de "otros usos" al 40 % está previsto solo en el inc. b), para el edificio "que destine hasta un cuarenta por ciento (40%) a otros usos". Con 1000 m² de vivienda y 1000 m² de otros usos, la vivienda es el 50 % (< 60 %) y los otros usos el 50 % (> 40 %), sobre cualquier base de medición. El proyecto no es emisor y no genera CCA. Asignarle 1400 m² no tiene base en el texto.
- **Además:** el caso no evalúa la restricción `min_vivienda_60`, que en este ejemplo tampoco se cumple.
- **Propuesta:** cambiar el esperado a `resultado_m2: 0` (o `null`) con `validacion: "no_admisible"` y las dos restricciones en `no_cumple` (`max_otros_usos_40` y `min_vivienda_60`). Si se quiere conservar el 1400 como dato informativo, que figure en un campo aparte (por ejemplo, `computo_teorico_m2`) y no como resultado.

### Casos que dependen de interpretación

1. **CERT-01: obra de referencia del régimen transitorio** (`transitorio_obra_de_referencia`, adoptada: "emisora"). El art. 2 d) habla de "obras iniciadas durante los años 2025 y 2026" sin decir de qué obra se trata. Es razonable referirlo a la emisora, porque el párrafo regula la vigencia del certificado del Proyecto Emisor; pero si se tomara la receptora, o cualquiera de las dos, el resultado podría ser de 24 meses. La aritmética de la prórroga es correcta: 31/03/2027 + 6 meses cae en un 31/09 inexistente y pasa al 30/09/2027. La prórroga se pidió el 01/03/2027, antes del vencimiento, como exige el texto.
   - **Observación de coherencia del escenario:** el Anexo I art. 6 exige, para ser emisor ADPS, "no haber obtenido la aprobación de la Declaración de Inicio de Obra [...] de manera previa a la solicitud de la Consulta de Capacidad Emisora ADPS o del Certificado". Esos trámites no existían antes del Dec. 129/25 (marzo de 2025), y el régimen se creó con la Ley 6776 (26/12/2024). Por eso, una obra emisora ADPS con declaración de inicio del 02/05/2024 difícilmente sea admisible como emisora. La fecha calculada está bien, pero conviene cambiar el escenario, por ejemplo con un emisor catalogado, que no tiene la restricción del art. 6, o aclarar que el caso prueba solo el cálculo de plazos.
2. **CERT-02: inicio del cómputo de los 5 años APEV.** El art. 10 fija "cinco (5) años" pero no dice desde cuándo se cuentan. El caso los cuenta desde la notificación, por analogía con el art. 2 d) ("desde la notificación de la resolución"). Es razonable, pero no es texto literal: otra lectura posible es contar desde la emisión del certificado, que según el art. 11 es posterior a la escritura. El resultado de 28/02/2031 es correcto con la interpretación adoptada. Tampoco aplica la prórroga ni el régimen 2025-2026, que el texto solo prevé para el certificado del art. 2 d).
3. **CERT-03:** depende de dos interpretaciones.
   - **Obra de referencia** (emisora, como en CERT-01).
   - **Hito que fecha el inicio** (`transitorio_hito_inicio`, adoptada: Declaración de Inicio de Obra). El art. 5 define el inicio de obra "en la Transferencia de Capacidad Constructiva de Parcela a Parcela", no para el art. 2 d). Usarlo por analogía es razonable, porque es la única definición del Anexo I.

   También es interpretación que los 24 meses se cuenten desde la notificación, reemplazando a los 12. Es la lectura más natural. La cuenta del 31/08/2026 + 24 meses = 31/08/2028 es correcta.
   - **Sin probar:** ningún caso ejercita la interpretación `transitorio_y_prorroga` (adoptada: no sumar los 6 meses a los 24). Sugiero agregar un caso.

### Observaciones menores (no cambian veredictos)

- **Índice de intervención:** los casos CAT usan `intervencion` 0, 1 y 2 para las columnas 1), 2) y 3) del cuadro. Es coherente en los cinco casos (CAT-02 confirma que 1 vale 0,5 en Estructural no residencial, que es la columna 2). Igual conviene documentarlo en `_meta`, porque un corrimiento de índice cambiaría todos los resultados.
- **Cuadro del indicador de protección:** los valores del t.c. 31/12/2024 coinciden con los del cuadro de la Fe de Erratas (BO 7049). La revisión se hizo contra este último.
- **Datos de entrada que no salen del texto:** el 3000 m² de capacidad EM de APEV-01 y APEV-02 y el plano límite de UE de 31,2 m de REC-01 dependen de la Unidad de Edificabilidad (Título 6), que no forma parte de las fuentes revisadas. Se aceptan como datos.
- **REC-05:** el texto no dice expresamente que una parcela que no encuadra en ningún caso sea "no admisible". Lo dice de manera implícita: "se deben desarrollar con las siguientes tipologías". La conclusión es razonable.
- **SUR-01 a SUR-03:** la base de los porcentajes (60/30/40) es ambigua (`base_porcentajes_sur`). En estos tres casos se cumplen con cualquier base, así que el veredicto no cambia.
- **SUR-01:** 3420 x 1,1 en coma flotante puede dar 3762,0000000000005. Si los tests comparan por igualdad estricta, conviene redondear o usar una tolerancia.

## Resumen

| Veredicto | Cantidad | Casos |
|---|---|---|
| CORRECTO | 16 | SUR-01, SUR-02, SUR-03, CAT-01 a CAT-05, APEV-01, APEV-02, REC-01 a REC-05 |
| DISCREPANCIA | 1 | SUR-04 |
| DEPENDE DE INTERPRETACIÓN | 3 | CERT-01, CERT-02, CERT-03 |
| NO VERIFICABLE | 0 | — |
| **Total** | **20** | |

En los 19 casos, la aritmética y todos los coeficientes, topes, umbrales y plazos coinciden con el texto. La única objeción de fondo es SUR-04: según la norma, el proyecto no es emisor, así que no debería devolver 1400 m² como resultado.
