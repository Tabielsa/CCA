# Motor CCA: mapa del proyecto

Estado al 13/11/2026. Parámetros versión `2026-11-13`, cotejados contra el texto primario.
Qué norma rige cada parámetro: el campo `_art` de cada entrada en `2_parametros/params.json`.
El detalle del cotejo está en `1_normativa/cotejo.md`.

## Secuencia de desarrollo

Se respeta estrictamente este orden. Una etapa cierra cuando cumple su criterio de cierre.

| Etapa | Contenido | Estado | Criterio de cierre / lo que falta |
|---|---|---|---|
| 1 | Auditoría documental y normativa | **Cerrada** | Cotejo contra BO y SIN (`1_normativa/`). Quedan como pendientes de fuente, sin bloquear: el texto completo de las Leyes 6.899, 6.920, 6.921, 6.922, 6.979 y 6.985 (hoy cotejadas por ficha del SIN) y el catálogo vigente |
| 2 | Reconstrucción matemática de emisores y receptores | **Cerrada** | Fórmulas, topes y casos en `params.json`. Las ambigüedades van como `interpretaciones` |
| 3 | Geometría de parcelas y Plano 10.1 | **Cerrada** como estimación | Plano 10.1 reconstruido y validado contra la lámina oficial. La pertenencia es estimación, con regla de borde |
| 4 | Motor matemático y validación | **Abierta** | Motor hecho. 19 casos calculados a mano (`motor/validacion/casos.json`) y 3 invariantes. Revisión independiente automatizada (`revision_independiente.md`): 16 correctos y 3 que dependen de interpretación. SUR-04 resuelto el 13/11/2026: un emisor no admisible no genera m²; la cifra va aparte, en `cca_si_fuera_admisible_m2`. **Falta:** la revisión de un profesional, **postergada** por decisión del 13/11/2026: no bloquea las etapas 5 y 6, pero ninguna salida para terceros se presenta como validada hasta que se haga |
| 5 | Calculadora | **Versión final de interfaz** (13/11/2026), sujeta al cierre de la 4. **5.1 Recorridos** (11/12/2026, rama `etapa-5-1-recorridos`): aviso único, inicio por recorrido y preguntas mínimas (L4) | `6_interfaz/calculadora`, con Vite y React, según la lámina del manual de marca: barra lateral, selector Emisor/Receptora, régimen de origen, ficha de parcela por SMP (dato oficial, estimado o indicio), resultado con desglose, aviso de estimación y detalle normativo, vista Método y fuentes, adaptable a celular. Pendiente: tildes en los textos que vienen de `params.json` |
| 6 | Visor 3D | **Primera versión** (13/11/2026), con la revisión de la etapa 4 postergada | Vista **Mapa** con el Plano 10.1 reconstruido sobre un mapa base con la paleta de marca (OpenFreeMap, sin rótulos) y las parcelas receptoras candidatas; al elegir una se evalúa en la calculadora. **Volumen 3D** en el resultado de la receptora: gris hasta el plano límite de la UE y oliva hasta el plano límite del eje, entre la edificación existente. Desde el 13/11/2026 dibuja los retiros que la norma fija con números: 6 m de la Línea Oficial en A.1 (CUR 10.1.4.1.1); separaciones laterales del art. 6.5.2.1.3 según la categoría de UE declarada (6 m en C.A., C.M., U.S.A.A. y U.S.A.M.; 4 m en U.S.A.B.); y en B, 3 m de la LDP del lindero Entre Medianeras por encima de su altura (CUR 10.1.4.1.2). Lo que no está documentado se lista como "No dibujado": fondo de la banda edificable, disposición Perímetro Libre / Semilibre en A.2 y Línea de Edificación promedio en C. Si los retiros no dejan superficie, lo informa y muestra el contorno sin retiros |
| 7 | Fachadas y contexto urbano | No iniciada | |
| 8 | Valuación y registro de mercado | **Adelantada en parte, congelada** | El registro por hechos, la conciliación preliminar y la valuación sin precio se hicieron antes, a pedido. No se desarrolla más hasta terminar la etapa 7. Sus tests siguen corriendo |

## Arquitectura: 8 capas

| # | Capa | Carpeta | Qué contiene |
|---|---|---|---|
| 1 | Base documental y normativa | `1_normativa/` | `normas.json` (publicación, URL, sha256 y alcance del cotejo), `fuentes/` (PDFs oficiales), `cotejo.md`, params previo al cotejo |
| 2 | Base de parámetros | `2_parametros/` | `params.json`: coeficientes, umbrales, plazos, interpretaciones y `determinacion_territorial`, todo con `_art`. `modelo.js`: validaciones y accesos |
| 3 | Base geográfica y parcelaria | `3_territorio/` | `territorio.json` (delimitaciones, referencias, umbral de borde), `plano_10_1.geojson`, `parcelas_cca.csv` (109.153 parcelas por SMP, con columna `bordes`), `indice.js`, `construccion/` (script reproducible, delimitaciones en nombres del callejero, informe de controles, imágenes de verificación) |
| 4 | Motor de reglas | `4_reglas/` | Admisibilidad, exclusiones, elegibilidad y casos. Devuelve estados |
| 5 | Motor matemático | `5_calculo/` | Funciones puras: CCA Sur, CCAPEC, topes, APEV, alturas de envolvente, plazos |
| 6 | Interfaz de consulta y cálculo | `6_interfaz/` | `calculadora/` (Vite y React; consume el motor y los datos de las capas sin copiarlos). `index_modelo.html`: prototipo previo, solo como referencia visual |
| 7 | Visualización territorial y 3D | `7_visualizacion/` | Módulos puros, sin React ni MapLibre: `estiloBase.js` (mapa base de marca), `capas.js` (capas del Plano 10.1, leyenda, encuadre), `volumen.js` (volumen esquemático de la receptora), `frente.js` (frente de la receptora entre sus linderos, a escala), `teselas.js` (parcelario completo para elegir la parcela en el mapa). La geometría liviana sale de `3_territorio/visor/`, que generan `construccion/exportar_visor.py` y `construccion/exportar_teselas.py` |
| 8 | Registro y valuación | `8_registro/` | `registro.schema.json` (hechos), `certificado.js`, `conciliacion.js`, `valuacion.js` |

`motor/` es la fachada. Orquesta las capas y define el contrato de salida (`traza.js`). En Node, `parcelario.js` completa los datos desde el índice y `node.js` carga params, territorio e índice desde disco.

**Dirección de dependencias**, verificada por `motor/test/arquitectura.test.js`:

```
2_parametros   3_territorio   5_calculo     (no importan nada)
      ↑             ↑             ↑
      └──── 4_reglas ─────────────┘
                ↑
   motor (fachada + traza + parcelario) ←→ 8_registro
                ↑
   6_interfaz, 7_visualizacion              (solo consumen)
```

## Principios

- **Validación previa obligatoria.** Antes de continuar se pide validación al responsable del proyecto cuando una decisión afecta cualquiera de estas cuatro cosas, aunque haya un criterio razonable por defecto:
  - las fórmulas (coeficientes, topes, bases de cálculo, orden de aplicación);
  - la interpretación normativa (nuevas `interpretaciones` o cambio de una `adoptada`);
  - la geometría (método de reconstrucción, umbral de borde, delimitaciones);
  - el resultado comercial (lo que ve un tercero: m², vigencia, transferibilidad, valuación).

  Mientras no haya validación, se presenta como propuesta y no se integra.
- **Sin coeficientes en el código.** Todo valor sale de `params.json`, con su `_art`.
- **Lo ambiguo se declara.** Va en `params.interpretaciones`: pregunta, opciones, `adoptada`, fundamento, artículo y `estado: no_confirmada`. La salida lista las interpretaciones que usó. Si el Organismo Competente aclara, se cambia `adoptada` y nada más.
- **El registro guarda hechos, no conclusiones.** Vigencia, estado y transferibilidad se calculan al leer.
- **Emisor no admisible, sin m².** `resultado_m2` es null; la cifra calculada va en `cca_si_fuera_admisible_m2`, solo como referencia (decisión SUR-04, 13/11/2026).
- **Receptora sin m².** El Código define una envolvente; la capacidad la fija la Factibilidad (Dec. 129/25 Anexo I art. 2 e).
- **La identidad de la parcela tiene fecha.** Encontrar un SMP o una dirección no prueba que la parcela exista así hoy: el parcelario CUR (`3_territorio/parcelario.json`, archivo del 13/05/2025, sin fecha de corte declarada) no tiene subdivisiones ni englobamientos posteriores. La fuente y la fecha se muestran junto a toda búsqueda y viajan en la traza.
- **La elegibilidad territorial es una estimación.** Que una parcela esté en un polígono o dé frente a un eje según el Plano 10.1 reconstruido es una estimación.
  - La determinan la Consulta de Capacidad Emisora (art. 2 c) y la Factibilidad (arts. 9 y 2 e).
  - Cada salida trae `elegibilidad_territorial`: `estimada`, `estimada_fuera`, `indeterminada_por_borde` o `declarada`, y dice quién determina, con artículo.
- **Regla de borde B (validada el 13/11/2026).** El resultado es `indeterminado`, y no se completa la pertenencia desde el índice, solo donde la reconstrucción adivina:
  - la parcela está atravesada por el borde (2 m);
  - la parcela está a 40 m o menos de un tramo sintético (unión entre calles que no se cruzan o puente sobre un corte del callejero);
  - la parcela está en la banda de primer frente dudoso (3 m);
  - la parcela está a 20 m o menos del extremo de un tramo de eje.

  Alcanza a 222 de 109.153 parcelas indexadas. Rige aunque el usuario declare la pertenencia. El ADPS sale del campo oficial y no tiene borde. Los parámetros están en `3_territorio/construccion/delimitaciones.json`, en `_regla_borde`.

  La primera versión marcaba 40 m alrededor de todo borde y dejaba 10.695 parcelas indeterminadas. Casi todas eran falsos positivos: un borde que sigue el eje de una calle real no genera duda sobre de qué lado está una parcela.
- **Datos oficiales y datos reconstruidos van separados.** El ADPS (campo `adps`), el plano límite de la UE, el distrito y la condición de catalogado vienen del parcelario oficial. Polígonos, ejes y frentistas son reconstrucción.
- **Inmuebles catalogados: prioridad de fuentes.** Para nivel de protección, superficie, tipología, uso actual, estado y particularidades (cúpula, remate, patologías), se usa este orden:
  1. **Catálogo de Inmuebles Protegidos** vigente (Anexo I del CUR con sus modificaciones: Leyes 6.920, 6.921, 6.922 y 6.985) y su ficha de catalogación.
  2. **Documentación de APH**: normativa y planos del Área de Protección Histórica, cuando el inmueble está en una.
  3. **Relevamientos disponibles**: el del cliente o del profesional, y la Constitución del Estado Parcelario para SupC (Dec. 129/25 Anexo I art. 8).

  El campo `catalogado` del parcelario CUR (al 31/12/2024) es solo un indicio: no reemplaza a ninguna de las tres fuentes. La salida informa de qué fuente salió cada dato. Si las fuentes se contradicen, el dato queda `indeterminado` hasta resolverlo, y no se elige uno.
- **Valuación sin precio de referencia.** Solo multiplica un supuesto de precio que declara el usuario. Ver "Valuación y mercado".

## Valuación y mercado

> **Aviso.** No existe una referencia pública de precio del m² de CCA que pueda presentarse como valor de mercado confirmado.

**Cómo impacta en el proyecto**

1. **No hay nada contra qué validar un precio.** La etapa 4 puede validar la aritmética de una valuación, pero nunca su resultado. Toda cifra de valor queda como estimación de forma permanente, no transitoria.
2. **Un número así no sale sin supuesto declarado.** `valuar` devuelve `precio_referencia_publica: null`. Solo calcula un valor si el usuario declara un precio supuesto. En ese caso lo rotula `estimacion_con_supuesto_del_usuario`, con la marca de que no es valor de mercado y con la fecha de notificación y el vencimiento a la vista, porque el certificado vence. El aviso viaja en cada salida (`AVISO_MERCADO`).
3. **Las referencias indirectas no son precio de CCA.**
   - La Tabla de Valores de Incidencia del Suelo es un pendiente.
   - El Derecho para el Desarrollo Urbano y el Hábitat Sustentable podría acotar lo que pagaría quien lo cancele con un C.C.C.A.D. (el parcelario trae `alicuota` e `inc_uva_21`). Pero el C.C.C.A.D. todavía no está reglamentado.

   Usar cualquiera de estas como base de un precio es una decisión de modelo que cambia el resultado comercial: requiere validación previa y se presenta como hipótesis.
4. **El registro de mercado no confirma precios.** Cuando la plataforma registre operaciones, el precio declarado se guarda como hecho, con fuente, fecha y partes. Una serie propia de operaciones puede volverse la primera referencia del mercado. Aun así se informa como referencia privada, con cantidad de operaciones, rango y fechas, nunca como "valor de mercado confirmado".
5. **Calculadora y visor (etapas 5 a 7) no muestran precios.** Muestran m², vigencia y elegibilidad. Si en el futuro se muestra una valuación, lleva el aviso al lado de la cifra, no en una nota al pie.
6. **Toda salida para terceros** (informe, ficha, exportación, texto que se manda con el enlace) lleva el aviso corto de `validacion.aviso`.

## Contrato de salida (todo cálculo)

`parcela`, `regimen`, `entradas`, `parametros` (con `_art`), `operaciones`, `intermedios`, `restricciones` (estado, detalle, `_art`), `resultado_m2`, `elegibilidad_territorial`, `normas`, `fecha_calculo`, `version_parametros` (params, territorio e índice parcelario con sha256), `interpretaciones`, `supuestos`, `faltantes`, `validacion` (`admisible_preliminar`, `indeterminado` o `no_admisible`, nunca "aprobado"; `aviso = { corto, largo }`, y `alcance`, igual al corto, que se conserva para no romper enlaces ni trazas ya descargadas).

**Aviso** (`motor/traza.js`, 11/12/2026). El corto va pegado a la cifra, en el panel del mapa, en el texto que se manda y en el aviso de cálculo recibido. El largo (`avisoLargo(M)`) va en el desglose y en Método: nombra el texto consolidado del CUR al 31/12/2024, el Decreto 129/25, la Resolución 98/SECGDU/26, la versión de parámetros, la fecha del parcelario y que la pertenencia al Plano 10.1 es una reconstrucción. Las fechas de las normas están escritas en el texto; un test comprueba que `_meta.normas` siga diciendo lo mismo, para que no se desactualicen sin aviso.

## Funciones del motor

| Función | Resultado |
|---|---|
| `calcularEmisorSur` | CCA en m² |
| `calcularEmisorCatalogado` | CCAPEC en m² |
| `calcularEmisorApev` | CCA en m². Pide la capacidad Entre Medianeras de la UE |
| `evaluarReceptora` | Elegibilidad y envolvente: casos, plano límite efectivo, altura sobre la UE |
| `evaluarCertificado` | Estado administrativo, vigencia con reglas aplicadas, titular, transferibilidad (etapa 8, congelada) |
| `conciliar`, `valuar` | Etapa 8, congeladas |

Calculadora: `npm --prefix 6_interfaz/calculadora install` y después `npm --prefix 6_interfaz/calculadora run dev` (http://localhost:5174).

Verificación completa: `node verificar.mjs` (corre todos los tests y sale con error si alguno falla).

Correr: `npm test` (71 casos: motor, validación manual, invariantes, bordes y arquitectura) y `node motor/demo.js [sur|cat|apev|rec|cert|conc|val]`.

Reconstruir la geometría: `python -I 3_territorio/construccion/plano_10_1.py --datos <carpeta>`. Pide el callejero y el parcelario CUR de BA Data (URLs en `delimitaciones.json`) y los paquetes de `requirements.txt`.

## Contrato de la interfaz (capa 6, etapa 5)

- Solo llama a `motor/index.js`. No calcula nada por su cuenta.
- En el navegador carga el modelo con `fetch` de `params.json`, `territorio.json` y `parcelas_cca.csv`, más `prepararModelo` y `conIndice`.
- `opciones(M)` alimenta los selects sin reescribir nombres.
- La salida muestra siempre:
  - el resultado con su unidad;
  - las operaciones con su artículo;
  - las restricciones;
  - la elegibilidad territorial como estimación y quién la determina;
  - las interpretaciones adoptadas;
  - los supuestos y los faltantes;
  - el aviso corto de `validacion.aviso` junto a la cifra, y el largo en el desglose.
- `6_interfaz/index_modelo.html` queda solo como referencia visual. Tiene un espejo propio de parámetros, una fórmula de m² receptores sin respaldo, y le faltan APEV, el art. 6, el caso B y el registro.

## Contrato de la visualización (capa 7, etapas 6 y 7)

- **Visor 3D:** MapLibre sobre `3_territorio/plano_10_1.geojson`. Las capas se distinguen por la propiedad `capa`. La envolvente sale de `evaluarReceptora`: plano límite de la UE y `plano_limite_efectivo_m` por caso. Muestra volumen, no m². En pantalla tiene que leerse "Plano 10.1 reconstruido, no oficial" y verse las franjas de borde.
- **Fachadas:** de Street View solo se guarda el `pano_id`, y la vista se renderiza en vivo con atribución. No se captura, no se compone ni se analiza. Mapillary es CC-BY-SA.
- No importa reglas ni cálculo.

## Flujo de la calculadora (tanda del 15/11/2026)

- **Box único de resultado:** cifra, veredicto y una línea de procedencia. Lo que falla (no cumple o indeterminado) queda siempre a la vista; lo que pasa se resume; el desglose completo va plegado.
- **Traspaso emisor a receptora:** la última cifra de CCA de cualquier vía emisora (Sur, Catalogado o APEV) llega a la receptora como sugerencia, marcada como cálculo anterior. Un emisor no admisible no traspasa nada. Sin emisor calculado, la receptora muestra un estado vacío para cargar la cifra a mano.
- **Conciliación sin mapa** (`conciliarEjes`, en `8_registro`, a pedido explícito aunque la etapa 8 estaba congelada): filtra los ejes con tres respuestas. "No cabe" solo por razones documentadas: ningún caso admite el frente, el caso es N/A en el eje, o el plano límite de la UE ya alcanza el del eje. Lo demás queda "indeterminado", porque la capacidad en m² la fija la Factibilidad. "Cabe" no se afirma.
- **Valores inferidos como sugerencia editable:** polígono, eje, frentista, plano límite de la UE, Microcentro, catalogado, zona excluida, uso por tipología y cifra traspasada. Se muestran con otro estilo y con su procedencia (dato oficial, estimación, indicio o cálculo anterior). "Usar" los confirma; editarlos los reemplaza.
- **Candidatas** (L1, 15/11/2026; página propia desde el 24/12/2026): para la receptora sin parcela elegida, `destinosPorEje` lista por eje las parcelas del índice con frente medido suficiente para algún caso habilitado y con envolvente por encima de la UE. Todas quedan indeterminadas: los linderos definen el caso y la Factibilidad fija la capacidad. Para cada eje se informa cuántas quedan afuera y por qué (frente fuera de rango, sin medir, sin envolvente). Elegir una carga su SMP y el frente medido como sugerencia editable.
- **Englobamiento** (L2, 15/11/2026): varias parcelas se evalúan como una sola receptora. La contigüidad se verifica con la geometría (capa 3), el frente es la suma de los frentes medidos (como sugerencia editable) y el eje tiene que ser común. Que el conjunto se pueda unificar es un supuesto del usuario y la salida lo declara así.
- **Faltantes que antes daban error** (frente de la receptora, SupC del catalogado, polígono sin declarar) ahora dan `indeterminado`.

## Recorridos (etapa 5.1, 11/12/2026)

La primera pantalla, cuando no se abre un enlace, es el **Inicio** (`Inicio.jsx`, diseño B): a la izquierda, un esquema de la Ciudad en celdas de 170 m; a la derecha, tres planos llenos (Generar, Recibir, Consultar) que iluminan su parte del esquema y, al tocarlos, muestran sus opciones. Con un enlace (`#p=…`) se salta el inicio y abre el cálculo (`vistaInicial`): los emisores en la calculadora, la receptora en su página. Cada puerta lleva a una vista, un lado y un régimen (`destinoDePuerta`, en `flujo.js`).

| Recorrido | Puerta | Abre | Escenario de prueba (`escenarios.test.js`) |
|---|---|---|---|
| Emisor Sur | "Generar CCA", obra nueva en el Sur | Calculadora, emisor ADP Sur | 016-003-020 (Barracas): indeterminado, 3 preguntas mínimas |
| Emisor catalogado | "Generar CCA", edificio catalogado (o espacio verde, para APEV) | Calculadora, emisor catalogado | 002-012-025, todo el edificio: 546 m² |
| Comprador | "Recibir CCA": "Tengo una parcela" o "Busco una parcela" | Página Recibir, o página Candidatas | 025-002-010: solo, sin caso; con 011c (30,47 m) o con 009 (27,46 m), A.1; con 009 y 011c (41,15 m), sin caso |
| Consulta | "Consultar", con buscador de SMP o dirección | Mapa, con la parcela elegida si se escribió algo | |

**Esquema del Inicio.** Lo genera `6_interfaz/calculadora/generar-esquema.mjs` en `predev` y `prebuild` (`src/esquema.gen.json`, unos 120 KB, no se versiona) con los mismos datos del mapa: teselas del parcelario CUR, `parcelas_cca.csv` y `plano_10_1.geojson`. Cada parcela entra por su centroide aproximado y toma la categoría del visor (`categoriaParcela`). En cada celda manda la categoría del Plano 10.1 más específica (receptora, emisor, espacio verde, ADP Sur) aunque haya una sola parcela; los catalogados, dispersos por toda la Ciudad, solo tiñen la celda si son la mayoría. Es un dibujo de orientación, no una lectura parcela por parcela: lo dice el pie, junto a la atribución. El pie del Inicio muestra el aviso corto entero y "Más" despliega el largo.

**Preguntas mínimas** (L4, `preguntasMinimas`). Mientras queden restricciones indeterminadas solo porque el usuario no declaró algo, el veredicto dice "Faltan N respuestas" ("Falta 1 respuesta") y las lista primero, con un botón que lleva al campo. Son: obra nueva y agotar capacidad, el trámite, el 60/30/40, las fachadas activas, la intervención total y, desde el 24/12/2026, los linderos de la receptora. Las indeterminadas por otra causa (borde del Plano, catálogo, faltantes de norma) y las situaciones poco frecuentes van aparte. El motor no cambia: el estado sigue siendo `indeterminado` y la traza es la misma (los casos de `casos.json` dan igual cifra y estado que antes).

**Atribución.** El parcelario es de Buenos Aires Data (GCBA), bajo CC BY 2.5 AR: figura en Método y en el pie del mapa y del volumen, junto a la de OpenStreetMap.

## Flujo de la calculadora por pasos (etapa 5.2, 20/12/2026)

La lógica vive en `flujo.js`, con tests en `motor/test/flujo.test.js`; los componentes solo dibujan. El motor, los parámetros y las reglas no cambiaron: los casos de `casos.json` dan la misma cifra y el mismo estado.

- **Capítulos** (`capitulos(via)`, `Capitulos.jsx`): cada régimen emisor se completa de a un capítulo por pantalla, con una banda numerada arriba (oliva completo, terracota falta) y Anterior/Siguiente.
  - Sur: Parcela, Localización, Superficies sobre rasante, El proyecto, Situaciones poco frecuentes.
  - Catalogado: Parcela, Inmueble, Intervención, Situaciones poco frecuentes.
  - APEV: Parcela, Condiciones.
  - Receptora: desde el 24/12/2026 es una sola página (ver abajo). Sus cinco capítulos quedan en `flujo.js` como grupos de campos: dicen qué campo resuelve cada restricción y a dónde llevan los enlaces guardados con `c=`.
  - `estadoCapitulo` sale de lo cargado y de las restricciones de la traza; `capituloDeRestriccion` dice dónde se resuelve cada una.
- **Situaciones poco frecuentes:** primero "¿Aplica alguna de estas?", con "Ninguna de estas" como respuesta principal; si aplica, las opciones de a una.
- **Enlace:** guarda el capítulo abierto (`&c=`). El pedido de datos abre en el primer capítulo en falta. En pantallas angostas el resultado es el último capítulo.
- **Cabecera:** ficha corta con tres datos según el régimen (`camposFicha`) y el resto plegado; silueta de la parcela con el eje, que lleva al mapa; régimen de origen en tres planos.
- **Resultado:** cifra, veredicto con contador y aviso corto. En el box el aviso muestra dos oraciones ("Cálculo orientativo de gabinete. Requiere verificación contra la norma vigente.") y "Más" despliega el resto en el lugar (`partirAviso`); el texto completo no cambia en el motor ni en lo que se copia. Debajo: "Pasar este cálculo" en una fila de tres acciones y pestañas No cumple, Falta definir y Tope aplicado (`pestanasResultado`), cada punto con "Resolver", que abre su capítulo. La procedencia pasa al desglose.
- **Página Candidatas** (`Candidatas.jsx`): a la izquierda, los ejes sobre el esquema de la Ciudad y un bloque por candidata; a la derecha, el eje en planta con todas las frentistas y, de cada candidata, una línea a su alzado, todos a la misma escala (`alzados`: ancho por el frente, altura de la UE y lo que podría sumar; sin dato de la UE, contorno punteado y "s/d"). El total cuenta parcelas distintas (44): tres están en dos tramos, y cada eje conserva su número. En el Entorno Azopardo entran solo las parcelas de un solo frente (L7); esquinas y pasantes se avisan aparte (`notaSinMedir`). "Evaluar" abre Recibir con la parcela cargada. Las cifras salen de `destinosPorEje` en vivo; las formas, de `3_territorio/visor/candidatas.json`, que genera `3_territorio/construccion/exportar_candidatas.py` desde `parcelas_cca.csv`, `receptoras.geojson` y `plano_10_1.geojson` (en metros, rotadas para que el eje quede horizontal). Es un derivado de dibujo: no agrega ni cambia datos.
- **Página Recibir** (`Recibir.jsx`): los datos del parcelario van en verde y se corrigen en el lugar (vaciar el campo vuelve al parcelario); los linderos, con un dibujo por contexto del 10.1.4.1; "Nada de esto" declara en No las cuatro exclusiones, y sin tocar quedan sin declarar. A la derecha, el frente a escala (`7_visualizacion/frente.js`) y el veredicto en una frase (`veredictoReceptora`), siempre con el aviso de gabinete; "Ver detalle" abre el resultado completo. Mientras faltan los linderos, el plano límite punteado es el mayor de los tres contextos según el motor. De los linderos solo se conoce el tipo: su altura es esquemática, salvo la del Entre Medianeras del caso B cuando se declara. Tests en `motor/test/recibir.test.js`.
- **Panel del mapa:** una sola leyenda (`leyendaUnica`) que sigue a las capas prendidas; ficha con franja de color (SMP, barrio, lectura del Plano) y eje, polígono, plano límite y frente; alertas en una línea con el texto completo al tocarlas; identidad del parcelario y aviso corto una sola vez, al pie; acción sugerida como botón y los otros regímenes en un menú. Las capas se dibujan con relleno plano y un solo grosor de borde (`simplificarCapa`), y los nombres de ejes y polígonos van como rótulos en HTML a zoom bajo.

### Correcciones de las pruebas de producto (20/12/2026)

Siete hallazgos de los ocho recorridos en producción. Las cifras y los estados de `casos.json` no cambian.

1. **Cambiar de parcela** (`conOtraParcela`): si el SMP es otro, se descartan el englobe, el frente, la superficie y lo tomado del registro de la anterior (eje, polígono, plano límite, catalogado), aunque se hubieran confirmado. Desde el 25/12/2026 también las otras tres exclusiones de la receptora (aloja un emisor, emite y recibe, convenio urbanístico): la parcela nueva las pregunta de nuevo. El mismo SMP escrito de otra forma no borra nada.
2. **"Ubicar en una receptora"**: en un resultado emisor con cifra, la fila "Pasar este cálculo" lleva a la receptora con la cifra como cálculo anterior.
3. **Cifra sin caso**: dice "Falta el frente" si no hay frente y "Caso a definir" si el caso es indeterminado; "Sin caso" queda para cuando ninguno cumple.
4. **Textos del motor**: con tildes y coma decimal (`nf` en `4_reglas/comun.js`). Solo cambian los textos que se muestran, no los ids ni los valores que se comparan. La huella de `params.json` cambia: los enlaces anteriores avisan que los parámetros son otros.
5. **Nombres de ejes y polígonos** con tilde para mostrar (`nombreVisible`): los ids de los datos siguen sin tildes.
6. **Leyenda del mapa** cerrada al abrir en pantallas angostas.
7. **Parcelario**: la parcela buscada se dibuja antes de volar, las teselas de alrededor se bajan durante el vuelo y un aviso "Cargando el parcelario…" queda mientras haya teselas en camino.

## Reglas de veredicto (24/12/2026)

Validadas por el responsable del proyecto. No cambian fórmulas, coeficientes, geometría ni `params.json`. Tests en `motor/test/veredicto.test.js`.

- **Linderos de la receptora** (CUR 10.1.4.1): definen el caso y los declara el usuario; no se suponen. Sin `contexto`, la restricción `linderos` y `caso_admisible` quedan `indeterminado`, no hay plano límite y la cifra dice "Faltan los linderos". "Contexto no tipificado" queda para un contexto declarado que la norma no contempla. Son de cada parcela: cambiar el SMP (`conOtraParcela`) o el englobe (`conEnglobe`) los borra, junto con el lado y la altura del lindero Entre Medianeras y el lindero catalogado. Cambiar el SMP borra además el consolidado más alto de la manzana (CUR 10.1.4.1.2), que en el caso B topea el plano límite.
- **Exclusiones del Emisor Sur** (CUR 10.1.3.1, párrafo 3): si el distrito del parcelario oficial indica una exclusión (AE 26, EE o UF) y el usuario declara que no aplica ninguna, la restricción `zona_vs_parcelario` deja el resultado `indeterminado` con los dos datos a la vista. Lo declarado no se borra, igual que en `poligono_vs_plano`. Sin declarar, se toma del parcelario y da no admisible. Vale también en borde dudoso, porque el distrito es dato oficial. Alcanza a 1.454 de las 10.756 parcelas en polígonos emisores.

### Hallazgos de las pruebas del 24/12/2026

Tests en `motor/test/hallazgos.test.js`.

- **Cautelar ampliado** (CUR 10.1.3.2, párrafo 7): con ampliación declarada, decide si se demuelen los volúmenes agregados. Sin esa respuesta, `cautelar_ampliado` queda `indeterminado`; antes daba no admisible. El formulario pregunta por la demolición solo si la ampliación está en "Sí".
- **Altura sobre la UE** (CUR 10.1.4): con un caso habilitado, `altura_sobre_ue` da `no_cumple` si el plano límite de la UE alcanza o supera el del caso, porque no queda envolvente para CCA (el criterio de `conciliarEjes`). En el caso B se usa el plano límite ya topeado por la manzana. Si falta el plano límite de la UE, es informativa. Si el declarado difiere del parcelario, `ue_vs_parcelario` informa los dos valores sin cambiar el veredicto. La pantalla no muestra alturas negativas ni dibuja volumen cuando no queda envolvente.
- **Superficie proyectada y edificable** (CUR 10.1.3.1; Res. 98/26 art. 1): en Emisor Sur, si se cargó la superficie edificable y la proyectada (que no incluye balcones) es mayor, `proyectada_vs_edificable` queda `indeterminado` con los dos valores. Sin tolerancia. Si la edificable no está cargada, la restricción no aparece.
- **Emisión previa del catalogado** (CUR 10.1.3.2, párrafo 4): el campo entrega AAAA-MM-DD. Si llega algo que no es una fecha real (un enlace viejo), `recupera_condicion` queda `indeterminado` y pide la fecha (`esFecha`, en `5_calculo/fechas.js`).
- **Catalogado sin SupC** (CUR 10.1.3.2.2): el motor sigue evaluando coeficientes y condiciones y devuelve `resultado_m2: null`. El resultado y "Pedir los datos que faltan" (`lineasPedido`) listan todo desde el principio, y un incumplimiento declarado se muestra aunque falte la SupC.
- **APEV, quién ejecuta el espacio verde** (CUR 10.13): sin respuesta, la cifra sigue siendo la base y el veredicto no cambia. La restricción informativa `ejecucion_espacio_verde` y `cca_si_ejecuta_espacio_verde_m2` dicen cuánto daría si lo ejecuta el solicitante; lo calcula el motor con el factor de `params.json` y se muestra junto a la cifra.
- **Superficies que no son válidas** (Emisor Sur): los campos no aceptan negativos. Si llega uno por enlace, `superficies_invalidas` nombra la superficie por su etiqueta, no hay cifra y lo demás se sigue evaluando.
- **Textos:** `nombreVisible` pone la tilde al mostrar las listas de `params.json` y `territorio.json` (contextos, tipologías, intervenciones). Los valores que se comparan o viajan en enlaces no cambian, y `params.json` tampoco.

## Escenarios de usuario

Prueba del 15/11/2026, antes del despliegue: `motor/validacion/escenarios_usuario.md`. Incluye seis perfiles, los entornos, lo corregido y las limitaciones L1 a L8, que quedan como propuestas a validar.

Prueba contra Urbicota (15/11/2026): `motor/validacion/urbicota.md`. Explica cómo se complementan (ellos llegan hasta el plano límite; nosotros, lo que va por encima con CCA) y qué buenas prácticas se adoptaron: elegir la parcela en el mapa, búsqueda por SMP, teclado, recientes y enlace por parcela. Agrega L9 (catalogados fuera del índice).

## Interpretaciones vigentes (todas `no_confirmada`)

| Id | Adoptada | Artículo |
|---|---|---|
| `transitorio_obra_de_referencia` | obra emisora | Dec. 129/25 Anexo I art. 2 d) |
| `transitorio_hito_inicio` | aprobación de la Declaración de Inicio de Obra | Dec. 129/25 Anexo I art. 5 |
| `transitorio_y_prorroga` | no se suma | Dec. 129/25 Anexo I art. 2 d) |
| `base_porcentajes_sur` | evaluar con todas las bases | CUR 10.1.3.1; Res. 98/26 |
| `efecto_exceso_comunes` | mostrar ambas lecturas | CUR 10.1.3.1 |
| `envergadura_superficie` | superficie declarada | Dec. 129/25 Anexo I art. 2 c) y e) |
| `transferencia_con_receptora_informada` | restringida a la receptora | Dec. 129/25 Anexo I art. 2 d) |
| `vencido_con_receptora_sin_registro` | indeterminado | Dec. 129/25 Anexo I art. 2 d) |

## Pendientes

1. **Etapa 4:** revisión profesional de `motor/validacion/casos.json`.
2. **Catálogo vigente.** Cambió por las Leyes 6.920, 6.921, 6.922 y 6.985.
3. **Capacidad Entre Medianeras por Unidad de Edificabilidad** (Título 6), insumo de APEV. El parcelario trae `fot_em_1`, pero calcular la capacidad es Título 6, que no está extraído.
4. **Reglamentación del C.C.C.A.D.**
5. **Tabla de Valores de Incidencia del Suelo** (etapa 8).
6. ~~Validación del frente~~. Hecha el 13/11/2026. El índice trae `frente_geom_m`, medido sobre el parcelario para 1.341 parcelas (46 no medibles por su forma). Si el frente declarado difiere más de 1 m, el motor avisa y dice si cambiaría el caso, pero no modifica el cálculo. Si con el frente medido cambia el caso, el resultado queda `indeterminado` (decisión del 13/11/2026); si no cambia, es solo un aviso.
7. **Fondo de la banda edificable** (L.F.I. / L.I.B., Título 6), para completar el volumen.
8. **Capa oficial del Plano 10.1**, si el GCBA la publica, para reemplazar la reconstrucción.
