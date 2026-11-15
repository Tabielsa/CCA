# Prueba contra Urbicota

Recorrido del 15/11/2026 de urbicota.com.ar: inicio, mapa e informe de lote (Av. Cabildo 1996, SMP 039-096-001). El objetivo era ver cómo se complementa con el Motor CCA y qué buenas prácticas conviene adoptar. No se copió su marca ni su contenido.

## Cómo se complementan

| | Urbicota | Motor CCA |
|---|---|---|
| Qué responde | Lo que permite la norma **hasta el plano límite** de la UE: envolvente de Ciudad 3D, metros por piso, líneas L.O., L.F.I. y L.I.B., usos, afectaciones, plusvalía (DDUHS) | Lo que pasa **por encima** del plano límite con CCA: m² que genera un emisor, envolvente adicional de una receptora, conciliación entre los dos |
| CCA | Lo dice su informe: la receptora y el emisor "se avisan en «Norma», no se suman", porque no calculan la CCA ni tienen precio del m² | Es el objeto de la herramienta, con traza normativa en cada línea |
| Englobamiento | "Cada informe es de una parcela" (ofrece "Sumar un lote lindero") | Evalúa el conjunto como una sola receptora (L2) |
| Fuentes | Ciudad 3D, Catastro, USIG y BCRA consultados en vivo desde su servidor | Parcelario CUR, texto del Código y BO en archivos propios, con huella sha256 |

**Vínculo directo:** el certificado de CCA puede usarse para pagar los Derechos de Delineación y Construcción (DDUHS) (CUR 10.1.2.2). El cálculo de plusvalía de Urbicota y nuestra cifra de CCA miden lo mismo con dos monedas distintas. Un enlace entre las dos herramientas sería natural, pero queda para decidir (no se agregó).

## Buenas prácticas adoptadas

| Práctica de Urbicota | En el Motor CCA |
|---|---|
| Elegir el lote en el mapa, con el parcelario completo | Parcelario CUR completo (318.127 parcelas) en 573 teselas livianas que se bajan al acercarse (zoom 15). Cada parcela se colorea según el Plano 10.1 reconstruido, leyendo el mismo índice que usa el motor |
| Panel lateral con los datos del lote al tocarlo | Panel con barrio, lectura del Plano, eje o polígono, plano límite, frente medido y distrito. Ofrece la acción sugerida (receptora, ADP Sur, APEV, catalogado) y permite evaluarla con otro régimen |
| Búsqueda por SMP | Busca el SMP como se escriba (se normaliza), encuadra la parcela y la elige. Si no existe en el parcelario, lo dice |
| Selección con teclado | Flechas para mover, Enter para elegir la parcela del centro, Esc para soltarla |
| Capas que se prenden y apagan | Plano 10.1 reconstruido y parcelario completo |
| Lotes recientes guardados en el navegador | Últimas 8 parcelas, en el mapa y en la calculadora |
| Enlace por lote (`/lote/SMP`) | `#p=SMP&v=régimen`: abre la calculadora en esa parcela y régimen. "Ver en el mapa" desde la ficha |

## No adoptado, o pendiente de validación

- ~~**Búsqueda por dirección.**~~ Validada y hecha el 15/11/2026 (L6). El normalizador de USIG devuelve solo un punto; la parcela se identifica con el parcelario propio, ya sea la que contiene el punto o la más cercana a 30 m o menos, porque USIG geocodifica sobre la calle. La distancia se muestra. Las esquinas avisan que se tomó una de las parcelas. Av. Cabildo 1996 da 039-096-001, igual que Urbicota.
- **Datos en vivo de Ciudad 3D y Catastro.** Rompería la reproducibilidad de la traza, porque la versión del dato no quedaría fijada. Se mantiene el parcelario descargado, con su fecha a la vista.
- **Precio de mercado y "negocio".** No corresponde: ningún precio se informa como valor de mercado.

## Fecha del parcelario

Una búsqueda por SMP o por dirección es una afirmación de identidad: quien encuentra la parcela asume que existe así. La procedencia está en `3_territorio/parcelario.json`, como fuente única:
- La fuente **no declara fecha de corte**: el shapefile no tiene campo de fecha y su metadato está vacío.
- Los archivos del zip son del 13/05/2025, se publicaron el 14/05/2025 y se descargaron el 13/11/2026.
- Antes se citaba "t.c. 31/12/2024", pero esa es la fecha del texto del Código, no la del parcelario. Se corrigió.

La fecha aparece en cuatro lugares:
- En la traza (`version_parametros.parcelas`), junto con un supuesto de identidad y la mención "parcela posterior al parcelario" cuando el SMP no figura.
- En la ficha y en el panel del mapa.
- Junto al buscador.
- En "Método y fuentes".

## Hallazgo

El parcelario marca 9.881 parcelas catalogadas en toda la Ciudad. El índice CCA (`parcelas_cca.csv`) solo incluye las que caen dentro de algún polígono, eje o franja del Plano 10.1. Un catalogado de, por ejemplo, Palermo puede emitir CCA (CUR 10.1.3.2), pero la calculadora no encuentra su indicio de catalogado. El mapa sí lo muestra, porque las teselas traen la marca del parcelario. **L9, validada y hecha el 15/11/2026:** el índice suma todas las catalogadas del parcelario (ver `escenarios_usuario.md`).
