# Cotejo de params.json contra texto primario

Fecha: 13/11/2026. Copias de las fuentes en `fuentes/`.

## Fuentes cotejadas

| Fuente | Origen | Cómo se cotejó |
|---|---|---|
| Ley 6.776, art. 94 (Título 10.1), art. 95 (Plano 10.1), art. 97 (10.13) | BO 7026, 26/12/2024, PDF oficial | Texto completo |
| Fe de erratas 6776/LCBA/24 | BO 7049, 30/01/2025, PDF oficial | Texto completo |
| CUR, cuerpo principal, t.c. al 31/12/2024 (SECDU) | buenosaires.gob.ar, PDF oficial | Texto completo del 10.1, comparado con la Ley 6.776 y la fe de erratas: **coinciden** |
| Decreto 129/25 y Anexo I (IF-2025-13242240-GCABA-SSGU) | BO 7089, 28/03/2025, PDF oficial | Texto completo. Mismo archivo, byte a byte, que la copia del Colegio de Escribanos |
| Res. 98/SECGDU/26 | BO 7372, 22/05/2026, PDF oficial | Texto completo |
| Ley 6.899 | Ficha SIN (norma 834120) | **Solo la ficha** (resumen por artículo), no el PDF |
| Modificatorias de la Ley 6.099 de 2025 y 2026 | Ficha SIN de la Ley 6.099 (norma 446782) y ficha de la Ley 6.776 (770271) | **Solo los listados de relaciones** del SIN |

## 1. Confirmado

Para cada parámetro: la cita exacta que pasa a `params.json`.

| Parámetro | Cita exacta |
|---|---|
| IndProt, los 18 valores | CUR 10.1.3.2.2. Cuadro de la fe de erratas (BO 7049). Igual en el t.c. 31/12/2024 |
| Ubi 0,9 / 1,1 / 1,3. Par 1,0 / 0,7 | CUR 10.1.3.2.2 |
| CCAPEC = SupC × IndProt × Ubi × Par, y CCAPEC ≤ SupC | CUR 10.1.3.2.2 ("Debe ser siempre menor o igual a la SupC") |
| Excepción Microcentro, tope 10 % en parcelas > 5.000 m², 5 años, 10 años, Cautelar ampliado | CUR 10.1.3.2, párrafos 3 a 7 |
| SupC = la declarada en la Constitución del Estado Parcelario | Dec. 129/25 Anexo I art. 8 |
| Coeficiente de vivienda colectiva 1,0 | CUR 10.1.3.1 incisos a) y b1) |
| Coeficiente de otros usos 0,4 | CUR 10.1.3.1 inciso b2) |
| Factor 1,1 para el Polígono Constitución | CUR 10.1.3.1, último párrafo |
| Obra nueva, agotar capacidad, 60 %, 30 %, fachadas activas | CUR 10.1.3.1, párrafo 2 |
| Seis polígonos emisores, delimitados por calles | CUR 10.1.3.1.1 |
| Buckets de superficie computable | Res. 98/26 art. 1 (amenities al 40 % "de acuerdo al inc. b2) del Art. 10.1.3.1") |
| Casos A.1 y A.2 | CUR 10.1.4.1.1 |
| Caso B | CUR 10.1.4.1.2 |
| Caso C | CUR 10.1.4.1.3 |
| Tabla de plano límite, las 8 filas, más las calles que siguen el plano límite de su contexto | CUR 10.1.4.2 |
| Sin basamento | CUR 10.1.4.1 |
| Evaluación del emisor y de la receptora: 12 meses | Dec. 129/25 Anexo I art. 2 a) y b) |
| Plazos AVO3: 18 meses, 3 años, 5 años | Dec. 129/25 Anexo I art. 2 c) |
| Certificado: 12 meses, prórroga única de 6, 24 meses para obras iniciadas en 2025 y 2026, reglas de transferencia | Dec. 129/25 Anexo I art. 2 d) |
| Factibilidad: plazos según tipo de obra, no alcanza para iniciar obra | Dec. 129/25 Anexo I art. 2 e) |
| Certificado parcela a parcela | Dec. 129/25 Anexo I art. 2 f) |
| Inicio de obra | Dec. 129/25 Anexo I art. 5 |
| Certificado APEV: 5 años | Dec. 129/25 Anexo I art. 10 |

**Retracto el punto 6 de §5 de index.md:** el rótulo "Art 10.1.3.1 inc b2" del prototipo es correcto. Lo cita la propia Res. 98/26.

## 2. Discrepancias. Corregir params.json

| # | params dice | La norma dice | Fuente | Efecto en el motor |
|---|---|---|---|---|
| D1 | Comunes "topeados al 30 % del área de vivienda" | "sin superar un treinta por ciento (30%) de espacios comunes". No dice "del área de vivienda". La oración habla de "su superficie edificable" | CUR 10.1.3.1 | Quitar "del área de vivienda". El denominador sigue abierto, pero la base candidata del texto es la superficie edificable |
| D2 | 60 % del "área edificable" | 60 % "de su superficie edificable" | CUR 10.1.3.1 | Cambio de término. La Res. 98 usa "área edificable" para delimitar dónde se mide la superficie proyectada, que es otra cosa |
| D3 | Emisor Sur solo dentro de los polígonos | También "manzanas de parcela única dentro del Área de Desarrollo Prioritario Sur" (art. 7.2.13.1) | CUR 10.1 y 10.1.3.1 | Falta un supuesto de localización |
| D4 | Exclusión "Pasajes alcanzados" | "pasajes regulados por el artículo 4.1.20 AE26 – Pasajes de la Ciudad del Anexo II". Falta además: "Urbanizaciones Determinadas que sean asimilables" a la U.S.A.B.0 | CUR 10.1.3.1 | Completar la lista de exclusiones |
| D5 | Ley 6.899: "su art. 6 modifica la Plancheta 11 y agrega un Plano U" | Según la ficha del SIN, el art. 6 ordena asentar la protección en la documentación catastral. La ley declara Unidad de Protección Especial Ambiental Nivel 1 a la Escuela Técnica Raggio (S029 M111) y su campo de deportes (S029 M110B), y agrega un 2 EE1 al Anexo II. **No toca el Título 10.1, ni planchetas, ni el Anexo III.** Publicada en el BO el 15/01/2026 | Ficha SIN 834120 | Riesgo 3 resuelto. Corregir la descripción en `_meta` |
| D6 | Recupera la condición de emisor "diez años después del permiso de obra" | 10 años "desde la emisión del Aviso de Obra o Permiso de Ejecución de Obra Civil", "siempre y cuando sean actualizadas las condiciones de emisión". La restricción de ampliar 5 años corre desde la misma fecha | CUR 10.1.3.2 | Precisar el hito y agregar la condición |
| D7 | Pendiente "10.1.4.2: definición del plano límite" | El 10.1.4.2 **es** la tabla. No hay otra definición | CUR 10.1.4.2 | Quitar de pendientes. La resta frente al plano límite de la UE deja de ser indicativa |
| D8 | Tramos de "Córdoba 1/2", "Rivadavia 1/2", etc. "sin definir" | La tabla los define por calles: Cabildo (vereda par de Gral. Paz a García del Río, ambas veredas de García del Río a José Hernández); Córdoba 1 (Jorge Newbery a Juan B. Justo, salvo U20); Córdoba 2 (Juan B. Justo a Scalabrini Ortiz); Rivadavia 1 (Gral. Paz a Albariño); Rivadavia 2 (Albariño a Au. Perito Moreno); Acoyte (Díaz Vélez a Aranguren); Alberdi (Gral. Paz a Escalada); Entorno Azopardo (ejes Belgrano, Huergo, San Juan y Paseo Colón) | CUR 10.1.4.2 | Cargar los tramos. Sirven para geocodificar sin el Plano 10.1 |
| D9 | Riesgo 2: "Juan B. Justo, posible eje faltante" | Juan B. Justo solo aparece como límite de tramo de Córdoba 1 y 2. No es eje receptor en el 10.1.4.2 | CUR 10.1.4.2 | Riesgo resuelto |

## 3. Reglas que params no tiene. Agregar

**Generales (CUR 10.1)**
- G1. Las parcelas con Convenio Urbanístico aprobado por la Legislatura no pueden ser emisoras ni receptoras.
- G2. Si la CCA generada excede el volumen que se puede recibir, los m² excedentes "no resultan ejecutables ni acumulables para ser utilizados a futuro". Esto es clave para la conciliación: el sobrante de un cruce se pierde.
- G3. La CCA puede aprovecharla una receptora **o** los "regímenes promocionales" del Derecho para el Desarrollo Urbano y el Hábitat Sustentable. Por el 10.1.2.2, quien adquiere un C.C.C.A.D. lo usa para pagar ese derecho. **Es una segunda fuente de demanda**, relevante para la valuación.

**Emisor Sur (Dec. 129/25 Anexo I art. 6)**
- S1. Hay que tener Registro en Etapa Proyecto o Permiso de Ejecución de Obra Civil para Obra Nueva.
- S2. **No** tiene que tener aprobada la Declaración de Inicio de Obra antes de pedir la Consulta ADPS o el Certificado. Es una condición dura de admisibilidad.
- S3. La Consulta ADPS exige el Registro en Etapa Proyecto aprobado (art. 2 c).

**Catalogados**
- C1. La intervención tiene que alcanzar al bien en su totalidad (Dec. 129/25 art. 7).
- C2. Uso: se toma el **uso actual, no el original**, con una lista cerrada de tipologías residenciales (unifamiliares y multifamiliares) y no residenciales (culto, escuela, cine-teatro, hospital, industria, ferrocarril, usina, mercado, garaje) (Dec. 129/25 art. 8). Esto resuelve en parte el faltante del uso mixto.
- C3. El Polígono Microcentro está delimitado por calles: Perón, San Martín, Defensa, Chile, Tacuarí y Suipacha (CUR 10.13).

**Receptoras**
- R1. Caso B: "En el caso que este Plano Límite supere el Plano Límite del edificio consolidado más alto de la manzana, el volumen debe alcanzar como máximo el Plano Límite de la edificación consolidada" (CUR 10.1.4.1.2). Es un tope que params no tiene.
- R2. A.1 es frente ≥ 25 y < 34 m; A.2 es ≥ 34 m (CUR 10.1.4.1.1). **El borde de 34 m no es ambiguo: cae en A.2.**
- R3. En parcelas linderas a bienes catalogados hay que consultar al Organismo Competente. Los linderos con protección Integral, Estructural, o Cautelar con grado máximo de intervención 3, se consideran consolidados (CUR 10.1.4).
- R4. Los m² de CCA son los que superan el plano límite de la UE o AEI, "para ser colocados en la volumetría admisible según la tipología correspondiente" (CUR 10.1.4).
- R5. Diferencia de redacción: el Código dice receptoras "frentistas a los ejes **y** en los polígonos"; el Dec. 129/25 art. 9 dice "**y/o**" y exige además la Factibilidad aprobada.

**Certificado y registro (Dec. 129/25 Anexo I art. 2 d)**
- K1. Durante la vigencia hay que informar la Parcela Receptora. **Una vez informada, no se puede cambiar.**
- K2. **Vencido sin receptora informada, el certificado no se pierde**: hay que iniciar el trámite del C.C.C.A.D. "conforme surja de la reglamentación". El motor hoy lo da como `vencido`; tiene que pasar a `vencido_sin_receptora`, con el C.C.C.A.D. pendiente.
- K3. Pierde validez si archivan el trámite de Registro en Etapa Proyecto o de Permiso de la receptora por incumplir plazos, o si la receptora desiste y no termina la obra.
- K4. No se pueden hacer nuevas solicitudes sobre la misma parcela mientras esté vigente la evaluación, la consulta, el certificado o la factibilidad (art. 2 a a e).
- K5. Informa la transferencia el propietario del emisor "y, en lo sucesivo, por el transferente".
- K6. El certificado se puede aplicar a futuras solicitudes de transferencia parcela a parcela mientras no haya modificaciones sustanciales.
- K7. Hitos parcela a parcela (CUR 10.1.2.1): el inicio de obra de la receptora exige el inicio del emisor. La losa sobre planta baja de la receptora exige el emisor catalogado terminado. El fin de obra de la receptora exige el conforme a obra y el final del emisor.

**APEV (CUR 10.13 y Dec. 129/25 arts. 10 y 11). Ya no es FALTA**
- A1. CCA generada = "capacidad constructiva de la parcela del Proyecto Emisor para la tipología Entre Medianeras según la Unidad de Edificabilidad". Se multiplica por 1,2 si el solicitante ejecuta el espacio verde.
- A2. Parcelas emisoras de 600 m² como mínimo, dentro de los polígonos APEV (Microcentro, Balvanera, Almagro, Boedo, Santa Rita, Montserrat/San Cristóbal, y otros que el texto lista).
- A3. Para calcularla hace falta la capacidad constructiva Entre Medianeras de la UE, que sale del Título 6 del CUR. Es un insumo nuevo, que no está extraído.

**Vivienda Promocional (CUR 10.1.5)**: no fija coeficientes. La certificación se regula entre el IVC y el Organismo Competente, y el IVC tiene derecho de preferencia de compra por 30 días. No entra en la calculadora.

## 4. Lo que no cambia desde el 31/12/2024

Según los listados de relaciones del SIN, las modificatorias del CUR posteriores al t.c. son las Leyes 6.899, 6.920, 6.921 y 6.922 (2025) y 6.979 y 6.985 (2026). **Ninguna toca el Título 10.1, el Plano 10.1 ni el 10.13.** En cambio, las Leyes 6.920, 6.921, 6.922 y 6.985 modifican el **Anexo I, Catálogo de Inmuebles Protegidos**: catalogan y descatalogan inmuebles (la 6.985 descataloga Av. Belgrano 1772). Eso cambia qué parcelas pueden emitir como catalogadas y cuáles quedan excluidas como receptoras. El motor tiene que leer el catálogo vigente, no el del t.c.

Límite de este punto: está verificado contra las fichas del SIN, no contra el texto de cada ley.

## 5. Sigue sin resolverse

- La base de los porcentajes del 60 % y el 30 % (D1 y D2). El texto no la fija y la Res. 98/26 no la aclara.
- El efecto de superar el 30 % de comunes.
- La superficie que define la envergadura de la obra (hasta 1.000 m² y hasta 5.000 m²).
- A qué obra se refiere "obras iniciadas durante los años 2025 y 2026".
- Si la prórroga se suma a los 24 meses del régimen transitorio.
- La geometría del Plano 10.1. Mitigada: los polígonos y los tramos están descriptos por calles.
- La reglamentación del C.C.C.A.D., todavía no dictada según el Anexo I.
