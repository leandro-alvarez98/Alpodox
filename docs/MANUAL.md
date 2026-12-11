# Manual de Alpodox (app)

Documento de producto: qué hace cada pantalla y para qué sirve. Actualizarlo cuando cambie una funcionalidad visible para el usuario.

## Acceso

La app pide una contraseña compartida. Es la misma para todos los que la usan, y la sesión queda abierta 30 días. **Salir**, en el menú, la cierra en ese dispositivo.

En el celular se instala como app: en el navegador, **Agregar a pantalla de inicio** (en iPhone, el botón Compartir). Queda con ícono propio y se abre sin la barra del navegador.

## Dónde viven los datos

Todo está en Supabase: la base y los archivos. La app corre en Vercel y en local apunta a los mismos datos, así que lo que se carga en un lugar se ve en el otro.

Las fotos de los productos son públicas (se ven en la app). Las etiquetas de envío no se suben: se recortan en la PC donde está la carpeta, porque el PDF trae datos del cliente.

## Dashboard

Lista productos con resumen de costos y ganancia de la publicación principal. Cada fila es un producto. El detalle muestra todas las publicaciones por cuenta.

- **Editar** en la grilla: cambia nombre, detalle y, si elegís un archivo, la foto del producto (no abre el detalle).
- **Eliminar**: baja lógica; deja de mostrarse pero no borra historial en la base.
- Si el producto es de **fabricación propia**, la columna proveedor muestra ese texto y al abrir la fila vas a la pantalla de costos de fabricación (no hay compras en proveedores).

## Detalle del producto

Vista de un producto comprado a proveedores: compras del producto y publicaciones en Mercado Libre (cuentas **Alpodox** y **ALP**).

- Al lado de la foto, **Cambiar foto** reemplaza la imagen. Si todavía no hay foto, el mismo botón la carga.
- Junto a las unidades totales se ve el **precio promedio**: lo invertido en mercadería dividido por las unidades compradas. No es el precio publicado.
- **Compras**: historial de compras con costos por unidad, lo más reciente arriba. Ese costo es solo el de la mercadería (precio del paquete dividido por las unidades). El envío del día no se prorratea acá. **+ Nueva compra** está en la cabecera de la grilla.
- **Publicaciones**: precio publicado, total recibido, ganancia y relación ganancia/costo. En medias, la publicación es un pack de 3 pares: la ganancia usa el costo de esos 3 pares, sin el flete. **+ Nueva publicación** está en la cabecera de cada cuenta.
- En esta pantalla no se elimina el producto: eso se hace desde el dashboard.
- Las grillas tienen altura fija; si hay muchas filas, el scroll es dentro de cada tabla.

## Fabricación propia del producto (`/producto/.../fabricacion`)

Vista de productos que fabrican (discos abrasivos y otros que marques como fabricación propia). No tiene compras ni proveedor. La foto se cambia con **Cambiar foto**, al lado de la imagen.

- **Costos del envase**: conceptos y montos que suman el costo de fabricación (como en el Excel: bolsas, etiqueta, potes, etc.). La tabla es **compartida** por todos los discos del mismo envase (100 o 30 unidades); al cambiar un costo se recalcula la ganancia de todas esas variantes.
- **Publicaciones**: mismas columnas que en el detalle de compra; el costo base sale de la receta del envase, no de compras.

## Crear producto

Alta de producto con foto y publicaciones.

- Por defecto: compras iniciales con proveedor en cada línea.
- Con **Fabricación propia**: sin compras; cargás grano, diámetro y envase (cantidad de discos). El detalle de costos se completa en la pantalla de fabricación.
- La foto se achica sola antes de subirla (lado más largo de 1600 px, en JPEG). El archivo no puede pasar de 4 MB.

## Proveedores

Listado de proveedores y acceso a las compras de cada uno. Los productos de fabricación propia **no** aparecen en estas grillas.

## Compras del proveedor (`/proveedor/...`)

Registro y consulta de lo comprado a **un proveedor**, agrupado **por fecha**.

- Cada bloque es un día de compra en ese proveedor. El día más reciente queda arriba.
- Junto a la fecha aparece **total gastado = $…**: costo de los paquetes de ese día más el **envío del día**, si se cargó.
- El envío se escribe una sola vez en el día (por ejemplo el flete de Halfsock). No se reparte entre productos y no cambia el costo por par ni la ganancia del detalle. Si queda en cero, el total es solo la mercadería (dedales, cintas y el resto).
- El **total invertido** del proveedor incluye esos envíos. El total invertido de un producto no: ahí sigue siendo solo mercadería.
- La grilla muestra el detalle de cada línea: producto, cantidades y costos de compra (y datos de pack de venta cuando existen).
- **Precio publicado**, **total recibido** y **ganancia** no van en esta pantalla; están en el **detalle del producto**.

## Gastos

Gastos del negocio fuera del detalle de cada producto. Lo más reciente queda arriba.

**Categoría** y **Pagado por** se eligen de un catálogo. Si falta una opción, se da de alta desde el mismo formulario. Un gasto nuevo propone **Alpodox** como quien paga. Las compras a proveedores no se cargan acá: viven en el producto y en Compras del proveedor.

Las compras de medias a Halfsock figuran acá como **un solo total por fecha** (categoría Medias: 12/08/2026 y 20/10/2026), solo la mercadería. El detalle por modelo, el costo por par y la ganancia del pack de 3 están en el producto y en Compras de Halfsock. Esos gastos no se borran al cargar los productos.

## Recortar etiquetas

Para imprimir solo la etiqueta de Mercado Libre. El PDF bajado trae dos páginas: la etiqueta en la primera y una segunda que no se imprime. El recorte achica la página al rectángulo de la etiqueta, sin pasarla a imagen, para que la impresora no la pixele.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Etiquetas`) y **Recortar etiquetas** procesa todos los PDF de una vez. De cada uno queda una sola página achicada y el archivo original se reemplaza. Los que ya son solo la etiqueta no se modifican. Si uno falla, el resto sigue.

En el sitio publicado no corre: esa computadora no tiene los PDF. La pantalla lo avisa y no intenta recortarlos.

## Corregir videos

Para subir a Mercado Libre un video bajado de WhatsApp. Esos archivos suelen quedar en 464×832 y Mercado Libre pide más de 480×854.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Videos Alpodox`) y **Corregir resolución** pasa a 720×1292 los mp4 que no superan 480×854. El archivo original se reemplaza. Los que ya sirven no se modifican.

En el sitio publicado no corre: esa computadora no tiene los videos ni ffmpeg. La pantalla lo avisa y no intenta corregirlos.