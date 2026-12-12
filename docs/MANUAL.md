# Manual de Alpodox (app)

Documento de producto: qué hace cada pantalla y para qué sirve. Actualizarlo cuando cambie una funcionalidad visible para el usuario.

## Acceso

La app pide una contraseña compartida. Es la misma para todos los que la usan, y la sesión queda abierta 30 días. El ícono de puerta, al final del menú, abre **Cerrar sesión** y la cierra en ese dispositivo.

En el celular se instala como app: en el navegador, **Agregar a pantalla de inicio** (en iPhone, el botón Compartir). Queda con ícono propio y se abre sin la barra del navegador. En esa pantalla no aparecen **Recortar etiquetas** ni **Corregir videos**: esas dos se usan en la computadora.

## Dónde viven los datos

Todo está en Supabase: la base y los archivos. La app corre en Vercel y en local apunta a los mismos datos, así que lo que se carga en un lugar se ve en el otro.

Las fotos de los productos son públicas (se ven en la app). Las etiquetas de envío no se suben: se recortan en la PC donde está la carpeta, porque el PDF trae datos del cliente.

## Dashboard

Lista productos con resumen de costos y ganancia de la publicación principal. Arriba se ve cuántas publicaciones hay en la cuenta **Alpodox**, cuántas en **ALP** y el total. Cada fila es un producto. La grilla entra en el ancho de la pantalla: si el nombre o la publicación son largos, el texto sigue en la línea de abajo. En el celular la tabla se reemplaza por tarjetas con la foto y el nombre. Al bajar la lista se van el título y los números de arriba; los filtros y **Crear producto** quedan a la vista. El detalle muestra todas las publicaciones por cuenta.

- **Crear producto** abre un cuadro en esta misma pantalla. Un click afuera no lo cierra: hay que usar **Cerrar** o guardar.
- El lápiz en la grilla cambia nombre, detalle y, si elegís un archivo, la foto del producto (no abre el detalle).
- El tacho hace baja lógica: deja de mostrarse pero no borra historial en la base.
- Si el producto es de **fabricación propia**, la columna proveedor muestra ese texto y al abrir la fila vas a la pantalla de costos de fabricación (no hay compras en proveedores).

## Detalle del producto

Vista de un producto comprado a proveedores: compras del producto y publicaciones en Mercado Libre (cuentas **Alpodox** y **ALP**).

- Al lado de la foto, **Cambiar foto** reemplaza la imagen. Si todavía no hay foto, el mismo botón la carga.
- Junto a las unidades totales se ve el **precio promedio**: lo invertido en mercadería dividido por las unidades compradas. No es el precio publicado.
- **Compras**: historial de compras con costos por unidad, lo más reciente arriba. Ese costo es solo el de la mercadería (precio del paquete dividido por las unidades). El envío y el descuento del día no se prorratean acá. **+ Nueva compra** está en la barra de arriba de la grilla. Si las columnas no entran en el ancho, la grilla se recorre de costado y el texto no se parte letra por letra.
- **Publicaciones**: precio publicado, total recibido, ganancia y relación ganancia/costo. Se ven de a una cuenta, con las pestañas **Alpodox** y **ALP**, para que la grilla use todo el ancho (en el celular y en pantallas angostas). En medias, la publicación es un pack de 3 pares: la ganancia usa el costo de esos 3 pares, sin el flete. **+ Nueva publicación** carga en la cuenta que está abierta.
- En esta pantalla no se elimina el producto: eso se hace desde el dashboard.
- En el celular la página se baja para llegar a las publicaciones. Los indicadores y **Volver** ocupan menos lugar.
- Las grillas entran en el ancho de la pantalla: si el título es largo, sigue en la línea de abajo. En una ventana más chica (menos de 1200 px) la página se recorre hacia abajo y, en compras, no se muestran unidades por paquete ni costo total. Si hay muchas filas, el scroll es dentro de cada tabla.

## Fabricación propia del producto (`/producto/.../fabricacion`)

Vista de productos que fabrican (discos abrasivos y otros que marques como fabricación propia). No tiene compras ni proveedor. La foto se cambia con **Cambiar foto**, al lado de la imagen.

- **Costos del envase**: conceptos y montos que suman el costo de fabricación (como en el Excel: bolsas, etiqueta, potes, etc.). La tabla es **compartida** por todos los discos del mismo envase (100 o 30 unidades); al cambiar un costo se recalcula la ganancia de todas esas variantes.
- **Publicaciones**: mismas columnas que en el detalle de compra, también con pestañas **Alpodox** y **ALP** (una cuenta a la vez, a ancho completo). En una ventana más chica la página se recorre hacia abajo, igual que en el detalle. El costo base sale de la receta del envase, no de compras.

## Crear producto

Alta de producto desde el dashboard, en un cuadro que no se cierra con un click afuera. El proveedor se elige de los que ya existen; uno nuevo se carga en Proveedores. La foto y el título de cada publicación se pueden dejar vacíos y completarlos después. El formulario va en dos columnas (producto y detalle, foto y fabricación propia). En una compra, fecha y proveedor van juntos, y unidades, cantidad y costo en tres columnas. Las publicaciones quedan en dos columnas.

- Por defecto: compras iniciales con proveedor en cada línea.
- Con **Fabricación propia**: sin compras; cargás grano, diámetro y envase (cantidad de discos). El detalle de costos se completa en la pantalla de fabricación.
- Si hay foto, se achica sola antes de subirla (lado más largo de 1600 px, en JPEG). El archivo no puede pasar de 4 MB.

## Proveedores

Listado de proveedores y acceso a las compras de cada uno. Los productos de fabricación propia **no** aparecen en estas grillas.

- **Compras** es la cantidad de veces que se compró: una por fecha, no la cantidad de productos de ese día.
- **Total invertido** suma la mercadería de esas fechas, resta el descuento del día y suma el envío.
- El listado son tarjetas: nombre, cantidad de compras y total invertido. Al abrir una vas a las compras de ese proveedor.
- **+ Proveedor**, a la derecha del título, abre un cuadro para escribir el nombre.
- El tacho pide confirmación y oculta al proveedor. No borra el historial: las compras ya cargadas siguen mostrando el nombre. Si lo volvés a crear con el mismo nombre, vuelve a aparecer.

## Compras del proveedor (`/proveedor/...`)

Registro de lo comprado a **un proveedor**, agrupado **por fecha**.

- Cada tarjeta es un día de compra. Muestra la fecha y el total gastado de ese día (costo de los paquetes, menos el descuento, más el envío). El día más reciente queda primero.
- Al abrir la tarjeta se ve solo esa fecha: envío, descuento, factura y una grilla que se recorre dentro de la pantalla.

## Detalle de una compra (`/proveedor/.../compra/...`)

- El **total gastado** es el costo de los paquetes de ese día, menos el **descuento del día**, más el **envío del día**.
- El envío y el descuento se escriben una sola vez en el día (por ejemplo el flete de Halfsock o el descuento de Mega Cuper por superar el mínimo). No se reparten entre productos y no cambian el costo por par ni la ganancia del detalle. Si los dos quedan en cero, el total es solo la mercadería.
- El **total invertido** del proveedor incluye esos envíos y resta esos descuentos. El total invertido de un producto no: ahí sigue siendo solo mercadería, al precio de lista.
- La grilla muestra el detalle de cada línea: producto, cantidades y costos de compra (y datos de pack de venta cuando existen).
- Cada compra del día guarda **una sola factura** (PDF o foto, hasta 4 MB), junto al envío y al descuento. No es por producto: el comprobante cubre todas las líneas de esa fecha. **Adjuntar** la sube; si ya hay una, subir otra la reemplaza. **Ver** la abre y **Quitar** la saca.
- **Precio publicado**, **total recibido** y **ganancia** no van en esta pantalla; están en el **detalle del producto**.

## Gastos

Gastos del negocio fuera del detalle de cada producto. **+ Nuevo gasto** está a la derecha del título. Lo más reciente queda arriba.

Arriba se ven **Total gastado** y **Reinversión (Alpodox)**: lo pagado por Alpodox. **Proveedor** y **Categoría** van juntos en una fila. El buscador mira la descripción y filtra al escribir. En el celular se oculta el texto bajo el título para que se vea la grilla.

**Categoría** y **Pagado por** se eligen de un catálogo. Si falta una opción, se da de alta desde el mismo formulario. Un gasto nuevo propone **Alpodox** como quien paga.

Arriba de la grilla, y no dentro de cada fila, se aclara que las compras actualizan el monto solas. Una compra a un proveedor (todos los productos de una misma fecha) suma **una sola fila** acá. El total es la mercadería, menos el descuento del día, más el envío. Al cambiar esas compras, el monto de la fila se actualiza solo. La descripción y quién pagó se pueden editar; la fila no se borra desde Gastos: se va cuando se quita la compra. El resto de los gastos (impuestos, envases, publicidad) sigue uno a uno.

Los vástagos de Temu ya están en el catálogo. Un día de compra en Temu no genera fila en Gastos: el gasto de Temu, si se anota, se carga a mano. Las de Halfsock quedan en categoría Medias e incluyen el envío del día. El detalle por modelo sigue en el producto y en Compras del proveedor.

## Recortar etiquetas

Para imprimir solo la etiqueta de Mercado Libre. El PDF bajado trae dos páginas: la etiqueta en la primera y una segunda que no se imprime. El recorte achica la página al rectángulo de la etiqueta, sin pasarla a imagen, para que la impresora no la pixele.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Etiquetas`) y **Recortar etiquetas** procesa todos los PDF de una vez. De cada uno queda una sola página achicada y el archivo original se reemplaza. Los que ya son solo la etiqueta no se modifican. Si uno falla, el resto sigue.

En el sitio publicado no corre: esa computadora no tiene los PDF. La pantalla lo avisa y no intenta recortarlos.

## Corregir videos

Para subir a Mercado Libre un video bajado de WhatsApp. Esos archivos suelen quedar en 464×832 y Mercado Libre pide más de 480×854.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Videos Alpodox`) y **Corregir resolución** pasa a 720×1292 los mp4 que no superan 480×854. El archivo original se reemplaza. Los que ya sirven no se modifican.

En el sitio publicado no corre: esa computadora no tiene los videos ni ffmpeg. La pantalla lo avisa y no intenta corregirlos.