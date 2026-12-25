# Manual de Alpodox (app)

Documento de producto: qué hace cada pantalla y para qué sirve. Actualizarlo cuando cambie una funcionalidad visible para el usuario.

## Acceso

La página es la app. Sin contraseña se ve el ingreso, con la marca de Alpodox de fondo (productos y servicios podológicos). La vidriera de productos está en Tienda Nube. **Entrar** pide la contraseña compartida, la misma para todos los que usan el sistema, y la sesión queda abierta 30 días. Con la sesión abierta, el menú lleva a Productos, proveedores, gastos, Tienda Nube, Mercado Libre, Stock, Verificar y el resto. `/` y `/catalogo` abren Productos si ya hay sesión. El ícono de puerta, al final del menú, abre **Cerrar sesión** y la cierra en ese dispositivo.

El modo nocturno baja el brillo de fondos, tablas y formularios para leer mucho rato en el celular o en la PC. Si no elegiste nada, sigue el modo oscuro del sistema. El ícono de luna o sol, al lado de la cuenta, abre **Seguir el sistema**, **Claro** y **Nocturno**. La elección queda en ese dispositivo. En el ingreso no hay barra: igual se aplica lo que quedó guardado o el sistema.

En el celular se instala como app: en el navegador, **Agregar a pantalla de inicio** (en iPhone, el botón Compartir). Queda con ícono propio y se abre sin la barra del navegador. En esa pantalla no aparecen **Recortar etiquetas** ni **Corregir videos**: esas dos se usan en la computadora.

## Dónde viven los datos

Todo está en Supabase: la base y los archivos. La app corre en Vercel y en local apunta a los mismos datos, así que lo que se carga en un lugar se ve en el otro.

Las fotos de los productos son públicas (se ven en la app). Las etiquetas de envío no se suben: se recortan en la PC donde está la carpeta, porque el PDF trae datos del cliente.

## Productos (`/productos`)

Lista productos con resumen de costos y ganancia de la publicación principal. El título y la ganancia de esa publicación se leen de Mercado Libre: la ganancia usa el Recibís del aviso, lo que queda después de comisión y envío a cargo nuestro. Si no se puede leer el aviso, el título y la ganancia dicen que falta leer y no muestran el valor viejo. Si a la publicación principal le faltan las unidades de venta, la ganancia dice **faltan las unidades de venta para calcular**. Arriba se ve cuántas publicaciones hay en la cuenta **Alpodox**, cuántas en **ALP** y el total. Cada fila es un producto. La grilla entra en el ancho de la pantalla: si el nombre o la publicación son largos, el texto sigue en la línea de abajo. En el celular la tabla se reemplaza por tarjetas con la foto y el nombre. Debajo del título de la publicación van, en una fila a lo ancho de la tarjeta y separados, el costo por unidad (celeste), el costo del pack de venta (dorado) y la ganancia (verde, amarillo o rojo). Editar y eliminar quedan arriba a la derecha. Si no hay publicación, el pack y la ganancia quedan en blanco. Las tarjetas quedan debajo de los filtros. La lista muestra **20 productos** por página, con **Anterior** y **Siguiente**. **Buscar** y **Limpiar filtros** piden de nuevo esa lista, desde la primera página, y encuentran productos de cualquier página. Los números de arriba siguen siendo de todo el catálogo. Al bajar en la computadora se van el título y los números de arriba; los filtros y **Crear producto** quedan a la vista. El detalle muestra todas las publicaciones por cuenta.

- **Crear producto** abre un cuadro en esta misma pantalla. Un click afuera no lo cierra: hay que usar **Cerrar** o guardar.
- El lápiz en la grilla cambia nombre, detalle y, si elegís un archivo, la foto del producto (no abre el detalle).
- El tacho borra el producto de la base si no tiene compras (también sus publicaciones y la foto). Si ya tiene compras, hace baja lógica: deja de mostrarse y el historial queda.
- Si el producto es de **fabricación propia**, la columna proveedor muestra ese texto y al abrir la fila vas a la pantalla de costos de fabricación (no hay compras en proveedores).

## Estadísticas (`/estadisticas`)

Para ver, en un período, cuánto quedó de las ventas de Alpodox, ALP y Tienda Nube. El Recibís de cada aviso queda en el detalle del producto.

- El período puede ser este mes, el mes anterior o un rango de fechas. La cuenta puede ser las tres, Alpodox, ALP o Tienda Nube. **Recargar** vuelve a leer ese período.
- Arriba: vendido, comisión, envío a cargo nuestro, publicidad y otros cargos de la plataforma, costo de la mercadería vendida, gastos del negocio del mismo período y lo que queda. Los gastos no vuelven a contar la mercadería. Si Mercado Libre ya leyó publicidad y otros cargos, esas filas cargadas a mano tampoco se restan de nuevo.
- El costo de mercadería usa el mismo costo por unidad del detalle del producto, por las unidades vendidas.
- Debajo hay una fila por cuenta con esos mismos números, sin los gastos del negocio. Después, la lista de ventas: fecha, cuenta, producto, vendido, comisión, envío y neto.
- Si una cuenta no está conectada, o falta un permiso, esa cuenta lo dice y queda sin número. En ese caso **Queda** queda en blanco.
- En Tienda Nube la comisión del medio de pago no se puede leer: esa plata sigue en Gastos. El producto se cruza por el número de publicación o por el vínculo de la tienda. Si no está cargado, la venta igual suma y queda marcada.

## Detalle del producto

Vista de un producto comprado a proveedores: compras del producto y todas sus publicaciones. Un producto puede tener varias publicaciones en tres canales: Mercado Libre cuenta **Alpodox**, Mercado Libre cuenta **ALP**, y Tienda Nube.

El stock se sigue en dos pasos. Primero se carga la compra de una fecha y un proveedor: si el producto es nuevo se crea, y si ya existe se suma la compra, junto con gastos y facturas. Después Alpodox lee el stock real de cada publicación y de cada canal. No se vuelve a cargar ese stock a mano en esta pantalla.

- Al lado de la foto, **Cambiar foto** reemplaza la imagen. Si todavía no hay foto, el mismo botón la carga. En el celular ese botón no aparece: se ve la foto al lado del título y el detalle justo debajo. **Volver** queda a la derecha del título.
- Junto a las unidades totales se ve el **costo del paquete**: cuánto cuesta el pack que se vende (costo de la mercadería por las unidades de ese pack). Es el mismo criterio que la columna de Productos: el pack más chico de Alpodox, o el más chico de todas las publicaciones si no hay ninguna en Alpodox. No incluye envío ni descuento, y no es el precio publicado. Si todavía no hay publicación, el indicador queda vacío.
- **Total de paquetes comprados** dice cuántos de esos packs se pueden armar con las unidades compradas (unidades totales divididas por el mismo pack). Es el histórico de la compra, no el stock actual. Si todavía no hay publicación, el indicador queda vacío.
- **Stock total unificado** suma el stock de las publicaciones **Activa** de ese producto en Alpodox y ALP, y el de la ficha de Tienda Nube si está publicada. Una publicación pausada o inactiva no entra: su stock ya no se puede vender. La fila de esa publicación sigue mostrando su stock. Si una cuenta tiene dos avisos activos, los dos entran. Cada publicación tiene unidades propias. Mientras Mercado Libre no se pueda leer, el indicador dice que falta leer Mercado Libre y no toma esas cuentas como cero.
- **Total vendido** suma los packs vendidos de ese producto en Alpodox, ALP y Tienda Nube, en la misma unidad que el stock. En Mercado Libre es el número de packs que informa el aviso. En Tienda Nube sale de los pedidos pagos de esa ficha, sin volver a contar los pedidos que ya vinieron de Mercado Libre. Si un canal no se puede leer, el total dice que falta leer y no toma esas ventas como cero.
- **Compras**: historial de compras con costos por unidad, lo más reciente arriba. Ese costo es solo el de la mercadería (precio del paquete dividido por las unidades). El envío y el descuento del día no se prorratean acá. **+ Compra** está en la barra de arriba de la grilla. En la computadora, si las columnas no entran en el ancho, la grilla se recorre de costado y el texto no se parte letra por letra. En el celular cada compra es una tarjeta en dos columnas: a la izquierda fecha (en celeste), proveedor (en dorado) y cantidades; a la derecha los costos, con el costo total en verde. Editar y eliminar quedan arriba a la derecha. En el celular, **+ Compra** y editar abren el cuadro sin el calendario: la fecha se cambia tocándola.
- **Publicaciones**: una sola sección con tres pestañas, **Alpodox**, **ALP** y **Tienda Nube**. En Alpodox y ALP se ven título, estado, precio publicado, stock, vendido, total recibido, ganancia y relación ganancia/costo. **Vendido** son los packs vendidos de esa publicación, igual que el stock. El estado dice si la publicación está **Activa**, **Pausada** o **Inactiva**. Un clic en el título abre esa publicación de Mercado Libre en otra pestaña. Si la fila tiene número, esos datos se leen del aviso de Mercado Libre. El total recibido es el **Recibís** de la publicación: el precio menos la comisión y el envío a cargo nuestro. No es el neto de un pedido ya vendido. Si la cuenta no está conectada, falta el número o no se puede leer el aviso, esos datos dicen que falta leer y no muestran el valor viejo. Al cargar o editar una publicación se piden la cuenta y el número. Las unidades por paquete de venta se pueden dejar vacías y completarlas después: si faltan, el pack se ve vacío y la ganancia dice **faltan las unidades de venta para calcular**. En Tienda Nube se ven el título, el pack, el precio, el stock y lo vendido. El stock se lee de la ficha. Lo vendido sale de los pedidos pagos de esa ficha. Si en el canal cambia el precio o el stock, al volver a abrir el producto se ve el valor nuevo. Tienda Nube no muestra total recibido ni ganancia: eso sale del pedido pagado y todavía no se lee. Si todavía no está publicado, lo dice. En la computadora se ve una pestaña a la vez. En el celular las publicaciones no están en la página: **Ver publicaciones**, arriba de **+ Compra**, abre un cuadro con esas mismas pestañas. En Tienda Nube, la tarjeta muestra el título, el pack, el precio, el stock y lo vendido. En Alpodox y ALP, la tarjeta muestra el título arriba, en una o dos líneas, y también lo vendido. Un clic en el título abre esa publicación. El estado va junto al número. El pack va en celeste. La ganancia/costo va en verde si es positiva, en amarillo si es cero y en rojo si es negativa. Al tocar el número se copia. Editar y eliminar quedan arriba a la derecha. **+ Publicación** carga en la cuenta de Mercado Libre que está abierta. En medias, la publicación es un pack de 3 pares: la ganancia usa el costo de esos 3 pares, sin el flete.
- En esta pantalla no se elimina el producto: eso se hace desde Productos.
- En el celular la página muestra las compras en tarjetas y las publicaciones se abren desde **Ver publicaciones**, arriba de **+ Compra**, sin bajar hasta el final ni recorrer una grilla de costado. Los indicadores y **Volver** ocupan menos lugar.
- Las grillas entran en el ancho de la pantalla: si el título es largo, sigue en la línea de abajo. En una ventana más chica (menos de 1200 px) la página se recorre hacia abajo y, en compras, se ven las unidades por paquete; el costo total no se muestra. Si las columnas no entran, la grilla se recorre de costado. Si hay muchas filas, el scroll es dentro de cada tabla. En la PC, la fila bajo el cursor se marca para seguir la lectura. En todas las pantallas con grilla, los nombres de columna van sobre una cabecera verde de la marca, con las esquinas superiores redondeadas.

## Fabricación propia del producto (`/producto/.../fabricacion`)

Vista de productos que fabrican (discos abrasivos y otros que marques como fabricación propia). No tiene compras ni proveedor. La foto se cambia con **Cambiar foto**, al lado de la imagen. En el celular ese botón no aparece: se ve la foto al lado del título y el detalle debajo.

- **Costo de su fabricación**: el indicador del encabezado. Es lo que cuesta armar **un** pote de ese envase, el mismo número que usa la ganancia de las publicaciones. Al lado está **Stock total unificado**, la suma del stock de las publicaciones activas y de la ficha de Tienda Nube si está publicada, y **Total vendido**, la suma de los packs vendidos de todas las publicaciones, también las pausadas. Potes, etiquetas y afilado salen de los **gastos de fabricación**. En un pote o una etiqueta, el costo es el total pagado dividido por la cantidad. El afilado se reparte entre todos los potes comprados, el mismo importe en cada envase, y baja si después se compran más potes. Las bolsas no entran. Lo que ya esté cargado a mano (por ejemplo la lija) se suma igual. El costo es **compartido** por todos los productos de ese envase.
- **Gastos de fabricación**: la lista de esas compras (fecha, concepto, cantidad, total y costo por unidad). No se pide el proveedor. En la computadora es una grilla. En el celular cada gasto es una tarjeta en dos columnas, con la fecha en celeste, la factura abajo y editar o eliminar arriba a la derecha. **Ver publicaciones** queda arriba de **Agregar gasto**. En el celular, el cuadro del gasto se abre sin el calendario: la fecha se cambia tocándola. En cada fila, **Adjuntar** guarda la factura de ese gasto (PDF o foto, hasta 4 MB). Si ya hay una, subir otra la reemplaza. **Ver** la abre y **Quitar** la saca. Al adjuntarla bien aparece **Adjuntada correctamente.** Si no se puede, aparece **No se pudo adjuntar.** Esas facturas también se consultan en **Facturas**, como fabricación personal cuando el gasto no tiene vendedor. El concepto se elige de un catálogo. **Afilado** se reparte entre todos los potes y no pide envase. **Etiquetas** y **Envase** piden si son de 30 o de 100. La cantidad de **Envase** es la base del afilado. Cada fila está enlazada a Gastos, categoría **Insumos**. La descripción del afilado es solo **Afilado**. En el resto suma el envase: **Etiquetas 30 unidades**, **Envase 100 unidades**. Un gasto nuevo crea esa fila; editarlo o borrarlo actualiza la misma fila, sin duplicar.
- **Publicaciones**: mismas columnas y las mismas tres pestañas que en el detalle de compra, **Alpodox**, **ALP** y **Tienda Nube**, una a la vez y a ancho completo. Título, estado, precio, stock, vendido y Recibís se leen del aviso de Mercado Libre. El estado dice si la publicación está **Activa**, **Pausada** o **Inactiva**. Un clic en el título abre esa publicación en otra pestaña. Al cargar o editar una publicación se piden la cuenta y el número. Las unidades por paquete se pueden dejar vacías y completarlas después. Si faltan, la ganancia dice **faltan las unidades de venta para calcular**. En Tienda Nube se lee la ficha de la tienda. En el celular no están en la página: **Ver publicaciones**, arriba de **Agregar gasto**, abre un cuadro con las tres pestañas. En Tienda Nube, la tarjeta muestra el título, el pack, el precio, el stock y lo vendido. En Mercado Libre, la tarjeta muestra el título arriba, el pack en celeste, lo vendido, la ganancia/costo en verde, amarillo o rojo, y el número se copia al tocarlo. El estado va junto al número. Un clic en el título abre esa publicación. El costo base sale de la receta del envase.

## Crear producto

Alta de producto desde Productos, en un cuadro que no se cierra con un click afuera. El proveedor se elige de los que ya existen; uno nuevo se carga en Proveedores. La publicación no es obligatoria: se puede comprar y cargar la cuenta y el número después, en el detalle del producto. El pack también se puede dejar para después. Título, precio publicado y Recibís se leen de Mercado Libre. En el cuadro de alta, **Publicaciones** arranca cerrado; un clic lo abre y otro lo cierra. Si la fila queda en blanco, no se guarda. La foto se puede dejar vacía y completarla después. El formulario va en dos columnas (producto y detalle, foto y fabricación propia). En una compra, fecha y proveedor van juntos, y unidades, cantidad y costo en tres columnas. Las publicaciones quedan en dos columnas: cuenta, número y unidades por paquete. El pack no es obligatorio.

- Por defecto: compras iniciales con proveedor en cada línea.
- Con **Fabricación propia**: sin compras; cargás grano, diámetro y envase (cantidad de discos). El detalle de costos se completa en la pantalla de fabricación.
- Si hay foto, se achica sola antes de subirla (lado más largo de 1600 px, en JPEG). El archivo no puede pasar de 4 MB.
- **Cargar en Tienda Nube** crea la ficha en la tienda al guardar, si hay publicación de Mercado Libre, se puede leer el precio del aviso y hay foto. Si falta alguno, el producto igual queda en Alpodox y aparece marcado en Tienda Nube para cargarlo después. **Cargar en Mercado Libre** se ve, pero no se puede marcar: falta dejar operativa la aplicación, conectar las cuentas y armar el aviso con los datos que Mercado Libre pide.

## Proveedores

Listado de proveedores y acceso a las compras de cada uno. Los productos de fabricación propia **no** aparecen en estas grillas. Un gasto de fabricación (pote, etiqueta, afilado) sí puede figurar en el día de compra del proveedor: es plata pagada, no un producto a vender, y no abre una ficha de producto. No entra en Productos ni en la mercadería invertida.

- **Compras** es la cantidad de veces que se compró: una por fecha, no la cantidad de productos de ese día.
- **Total invertido** suma la mercadería de esas fechas, resta el descuento del día y suma el envío.
- El listado son tarjetas: nombre, cantidad de compras y total invertido. Al abrir una vas a las compras de ese proveedor.
- El ícono de ojo de cada tarjeta abre el contacto: mail, teléfono, WhatsApp, monto mínimo, si acepta tarjeta, cuánto tarda en preparar y llegar el envío, y de qué zona es. Si todavía no hay datos, el cuadro deja cargarlos. Si ya hay, **Editar** los cambia. Al tocar el mail, el teléfono o el WhatsApp se copian solos.
- El alta, el cambio de nombre y ocultar un proveedor están en **Parametrías**. Ocultar no borra el historial: las compras ya cargadas siguen mostrando el nombre. Si se vuelve a crear con el mismo nombre, vuelve a aparecer.

## Compras del proveedor (`/proveedor/...`)

Registro de lo comprado a **un proveedor**, agrupado **por fecha**.

- **+ Compra**, a la derecha del título, pide solo la fecha. Al guardar se abre el detalle de ese día, exista o no. En el celular el cuadro se abre sin el calendario: la fecha se elige tocándola.
- Cada tarjeta es un día de compra. Muestra la fecha y el total gastado de ese día (costo de los paquetes, menos el descuento, más el envío). El día más reciente queda primero.
- **Editar** cambia la fecha de todo el día (productos, envío, descuento y factura) y pide confirmación. En el celular ese cuadro también se abre sin el calendario. Si esa fecha ya tiene una compra de este proveedor, no se mezcla.
- **Eliminar** pide confirmación y quita el día entero: productos, envío, descuento, factura y la fila de Gastos. Un producto puede quedar sin compras; después se borra desde Productos.
- Al abrir la tarjeta se ve solo esa fecha: envío, descuento, factura, carrito y el detalle de los productos. En la computadora es una grilla. En el celular cada producto es una tarjeta: el nombre y el detalle van arriba, y abajo la fecha en celeste, las unidades y los paquetes. A la derecha de los costos va la foto del producto. El costo total y el costo por unidad van en verde. No se muestran las unidades totales ni los datos del pack de venta. La lista de productos se recorre hacia abajo para verlos todos. En el celular, editar una línea abre el cuadro sin el calendario: la fecha se cambia tocándola.

## Detalle de una compra (`/proveedor/.../compra/...`)

- El **total gastado** es el costo de los paquetes de ese día, menos el **descuento del día**, más el **envío del día**.
- El envío y el descuento se escriben una sola vez en el día (por ejemplo el flete de Halfsock o el descuento de Mega Cuper por superar el mínimo). No se reparten entre productos y no cambian el costo por par ni la ganancia del detalle. Si los dos quedan en cero, el total es solo la mercadería.
- El **total invertido** del proveedor incluye esos envíos y resta esos descuentos. El total invertido de un producto no: ahí sigue siendo solo mercadería, al precio de lista.
- **+ Producto**, arriba de la grilla, agrega un producto que ya existe: unidades por paquete, cantidad de paquetes y costo por paquete. La fecha es la del día, no se vuelve a cargar. Los que ya se le compraron a este proveedor aparecen primero. Al elegir uno se ve su foto y las unidades por paquete se completan con la última compra. Si el día todavía no tiene productos, la grilla queda vacía hasta el primero.
- Un gasto de fabricación que cae en ese día se lista en la misma grilla, sin link a un producto. El alta de esos gastos está en el detalle de fabricación. El afilado, los potes y las etiquetas no son una compra a un vendedor: son gastos de fabricación. Los potes de 30 se pagaron en Mercado Libre, pero no quedan como una compra de ese proveedor.
- La grilla muestra el detalle de cada línea: producto, cantidades y costos de compra (y datos de pack de venta cuando existen). La columna **Total de paquetes comprados** es cuántos packs de venta se pueden armar con lo comprado. No es el stock actual. En la computadora, al pasar el cursor por **Producto** o **Detalle** se ve la foto del producto, sin agrandar la fila. Un clic en cualquier parte de la fila (salvo editar o eliminar) abre el detalle de ese producto. Un gasto de fabricación no abre ficha. Al editar una línea, el proveedor se elige de los que ya existen; uno nuevo se carga en Parametrías.
- Cada compra del día guarda **una sola factura** (PDF o foto, hasta 4 MB), junto al envío y al descuento. No es por producto: el comprobante cubre todas las líneas de esa fecha. **Adjuntar** la sube; si ya hay una, subir otra la reemplaza. Al adjuntarla bien aparece **Adjuntada correctamente.** Si no se puede, aparece **No se pudo adjuntar.** **Ver** la abre y **Quitar** la saca.
- En esa misma compra, **Carrito** guarda una foto del carrito, aparte de la factura. Solo imagen. Si ya hay una, otra la reemplaza. **Ver carrito** la abre y **Quitar carrito** la saca. Esa foto también se consulta en **Facturas**. En el celular esos botones van junto al envío, el descuento y la factura.
- **Precio publicado**, **total recibido** y **ganancia** no van en esta pantalla; están en el **detalle del producto**.

## Facturas (`/facturas`)

Para adjuntar el comprobante de cada gasto sin mezclar los del mismo día. Comprar etiquetas, comprar en Temu y afilar pueden caer en la misma fecha y son gastos distintos: cada uno tiene su factura. Una compra de productos sigue siendo una sola por proveedor y fecha (por ejemplo un día de Temu). Cada gasto de fabricación es su propia fila, tenga o no archivo. El origen de esos insumos es **Fabricación propia**. En el desplegable, esa opción es la de los insumos; los demás orígenes son proveedores que tienen compras.

Cada fila muestra la fecha, el origen, el detalle, **A nombre de** y **Total**. **A nombre de** dice a quién está hecha la factura. Empieza vacío y se elige de Pagado por; Entre los 3, Alpodox y ALP no aparecen. Se puede volver a dejar en blanco. En una compra de productos, el total es el del día: la mercadería, menos el descuento, más el envío. En un gasto de fabricación, el total es el costo de ese gasto (por ejemplo **Etiquetas 100 unidades: 300, por $14.000**). **Adjuntar** sube el PDF o la foto de esa fila. La foto del celular se achica sola al subirla; el PDF tiene que pesar menos de 4 MB. Si ya hay una, la reemplaza y no toca las otras del mismo día. Al adjuntarla bien aparece **Adjuntada correctamente.** Si no se puede, aparece **No se pudo adjuntar.** **Ver** abre el archivo y **Quitar** lo saca. En una compra a un proveedor, **Carrito** guarda una foto del carrito, aparte de la factura. **Ver carrito** la abre y **Quitar carrito** la saca. En el celular cada fila es una tarjeta: el detalle va arriba, la fecha en celeste, y **Adjuntar**, **Carrito** y **A nombre de** se ven como botones.

## Gastos

Gastos del negocio fuera del detalle de cada producto. **+ Gasto** está a la derecha del título, en la computadora y en el celular. Lo más reciente queda arriba. La columna **Precio unidad** es el precio de una unidad; el total de la fila es cantidad por ese precio. En el celular cada gasto es una tarjeta: a la izquierda fecha en celeste, categoría y pagado por; a la derecha cantidad, precio unidad, total en verde y **A devolver** en amarillo. Si esa fila ya se cubrió, **A devolver** dice **Ya pagado**. La descripción encabeza la tarjeta, en una o dos líneas, como el título de una publicación. La lista se recorre hacia abajo, igual que Productos. Editar y eliminar quedan arriba a la derecha. **Buscar** y **Limpiar filtros** van en la misma fila. En el alta, cantidad y precio unidad van juntos. En el celular, **+ Gasto** y editar abren el cuadro sin el calendario: la fecha se cambia tocándola.

Arriba se ven **Total gastado**, **Reinversión (Alpodox)** (lo pagado por Alpodox) y **Reinversión (ALP)** (lo pagado por ALP). **Reinversión (ALP)** y **Pendiente de devolver** solo aparecen en el escritorio. **A devolver (Leandro)** y **A devolver (Cecilia)** se ven en la computadora y en el celular: es lo que falta devolverle a cada uno, con la misma regla que la columna A devolver.

Lo cargado antes del **10/12/2026** fue inversión: no entra en lo que hay que devolver, aunque **Pagado por** sea una persona. Desde esa fecha, Alpodox y ALP siguen siendo las cajas del negocio y un gasto pagado por ellas no se devuelve. Si **Pagado por** es una persona, esa plata se adelantó (de su bolsillo o con la tarjeta) y hay que devolvérsela desde las ganancias. En la computadora, **Pendiente de devolver** suma lo que falta. La columna **A devolver** es lo que falta de esa fila; en el celular también se ve, en amarillo. Si ya no falta nada, dice **Ya pagado**. Un clic en la fila abre las devoluciones de ese gasto. En el celular cada devolución es una tarjeta: fecha en celeste, monto en verde y la nota abajo. El detalle del gasto queda debajo del título Devoluciones. Se agregan o se editan, y no se borran. En el celular el cuadro se abre sin el calendario: la fecha se cambia tocándola. Para corregir un monto se edita la fila; puede quedar en cero. La suma no puede pasar el total del gasto, y el pendiente baja con cada monto. Si una compra o un insumo bajaran el total por debajo de lo ya devuelto, el guardado no deja hacerlo.

## Devoluciones

El menú del celular y la barra de la PC abren **Devoluciones**. Cada tarjeta es una persona y el número es lo que falta. Al abrirla el título dice de quién son, por ejemplo **Devoluciones Cecilia**. **Pendiente** muestra sus gastos: primero los que todavía tienen saldo, y después los ya cubiertos, marcados **Ya pagado**. Al tocar un gasto se anotan o se consultan las devoluciones de ese gasto. **Historial** lista solo las devoluciones de esa persona, de la más reciente a la más vieja: fecha, gasto, monto y nota. Un clic en una fila abre ese gasto. En la computadora se usa la misma pantalla.

**Categoría** y **Pagado por** se eligen de un catálogo. Si falta una opción, se da de alta en **Parametrías**. Un gasto nuevo propone **Alpodox** como quien paga.

Arriba de la grilla, y no dentro de cada fila, se aclara que las compras actualizan el monto solas. Una compra a un proveedor (todos los productos de una misma fecha) suma **una sola fila** acá. El total es la mercadería, menos el descuento del día, más el envío. Al cambiar esas compras, el monto de la fila se actualiza solo. La descripción de esa fila es siempre «N compra en {proveedor}», con N según la fecha. Si entra, se mueve o se quita un día, las compras de ese proveedor se reescriben solas. Quién pagó se puede editar; la fila no se borra desde Gastos: se va cuando se quita la compra. El resto de los gastos (impuestos, insumos, publicidad) se carga uno a uno. Los de fabricación van en categoría **Insumos**. El afilado se describe solo como **Afilado**. Etiquetas y envases dicen además para qué presentación son, por ejemplo **Etiquetas 30 unidades**. Salen de la pantalla de fabricación: la misma fila se crea y se actualiza junto con ese gasto. No se borra desde Gastos: se va al quitar el insumo en el detalle de fabricación.

Los vástagos de Temu ya están en el catálogo. Un día de compra en Temu genera una fila en Gastos, igual que el resto de los proveedores: el monto sigue a la mercadería, el envío y el descuento de ese día. Las de Halfsock quedan en categoría Medias e incluyen el envío del día. El detalle por modelo sigue en el producto y en Compras del proveedor.

## Tienda Nube (`/tiendanube`)

Tablero de la tienda. Sirve para ver qué productos de Alpodox ya están publicados y cuáles faltan, y para cargarlos. El stock de cada ficha se lee acá y también en Stock.

Si la conexión está hecha, muestra el nombre de la tienda. **Publicados** lista cada producto vinculado, con el título, el pack, el precio y el stock leídos de la ficha. Si en Tienda Nube cambia el precio o el stock, acá se ve el valor nuevo. **Pendientes** lista los que todavía no están vinculados y el motivo: sin publicación de Mercado Libre, no se pudo leer el precio del aviso, falta el pack, sin foto, o todavía no cargado. **Cargar en Tienda Nube** publica de a uno los que ya tienen esos datos. Cada producto queda con una sola ficha. El título y el precio iniciales se leen de la publicación principal de Mercado Libre, la misma que usa Productos. El pack inicial es el de esa publicación. El stock arranca en 0 hasta que se cargue en la ficha. Una venta en la tienda descuenta ese stock. Los dedales de silicona x10, que ya estaban en la tienda, se vinculan solos y no se vuelven a crear.

Si todavía no se autorizó la app, lo dice. La autorización se hace desde el administrador de Tienda Nube; el permiso queda guardado en el servidor y no se ve en esta pantalla.

Los pedidos ya se pueden leer. Para el envío a cargo de la tienda hace falta la lectura de despachos. Si ese permiso no está, la pantalla lo dice y pide sumarlo en la app y volver a autorizar la tienda. La comisión del medio de pago no la puede leer esta app.

## Mercado Libre (`/mercadolibre`)

Para confirmar que Alpodox ya puede leer las cuentas **Alpodox** y **ALP**. El stock de cada aviso se lee acá y en Stock. El stock se carga en la publicación. Si la aplicación de Mercado Libre todavía no fue autorizada, o falta el secreto en el servidor, lo dice y no deja conectar. Cuando está operativa, cada cuenta tiene **Conectar** o **Reconectar**: hay que entrar con el usuario administrador de esa cuenta, no con un colaborador. El permiso queda guardado en el servidor y no se ve en esta pantalla. Si una cuenta ya está conectada, se leen sus publicaciones con el stock real, se indica si el aviso es Full o de stock propio, y se marca si ese número ya está cargado en Alpodox. En el detalle del producto, el título, el precio, el stock y el Recibís de cada aviso también se leen de Mercado Libre. Esta pantalla no crea avisos nuevos.

Para el resultado de las ventas hacen falta, en solo lectura, **Ventas y envíos**, **Facturación** y **Publicidad**. Si falta alguno, cada cuenta lo dice. El permiso nuevo no entra en una conexión vieja: después de sumarlo en la aplicación de Mercado Libre, hay que reconectar Alpodox y ALP.

## Stock (`/stock`)

Para ver el stock actual de cada producto, leído de sus publicaciones. No se carga ni se pisa el stock desde acá: se carga a mano en cada publicación, y una venta descuenta esa publicación. Al abrir la pantalla, y con **Recargar**, Alpodox vuelve a leer Alpodox, ALP y Tienda Nube.

Cada fila es un producto. **Alpodox** suma el stock de todas las publicaciones de esa cuenta. **ALP** hace lo mismo con ALP. **Tienda Nube** muestra el stock de la ficha vinculada. **Stock total unificado** suma todas esas lecturas. Si una cuenta tiene dos avisos, los dos entran. El número es el de la publicación, no unidades sueltas.

Mientras Mercado Libre no se pueda leer, Alpodox y ALP dicen que falta conectar, y el total dice que falta leer Mercado Libre. Esas cuentas no se toman como cero. Si el producto no tiene publicación en un canal, esa columna queda vacía. Un clic en la fila abre el detalle del producto. En el celular cada producto es una tarjeta con esos mismos datos.

**Nombre**, **Buscar** y **Limpiar filtros** acotan la lista por el nombre del producto, sin volver a leer el stock. **Recargar** mantiene el filtro y lee de nuevo las publicaciones.

## Verificar (`/verificar`)

Para revisar, cuando haga falta, si lo comprado cierra con lo que queda más lo vendido. Entran solo los productos comprados a proveedores. Los de fabricación propia no: no tienen compras.

Cada producto compara los **paquetes comprados** con el **stock** más lo **vendido**, en packs. **Comprado** es el mismo número que **Total de paquetes comprados** del detalle: las unidades compradas divididas por el pack de la publicación principal, la de pack más chico de Alpodox, o la más chica de todas si no hay ninguna en Alpodox. El **stock** es el mismo que el stock total unificado: suma las publicaciones **Activa** y la ficha de Tienda Nube si está publicada. Una publicación pausada o inactiva no entra en el stock. Lo **vendido** es el mismo total vendido del detalle: packs de todas las publicaciones, también las pausadas o inactivas y las fichas no publicadas. No se pasa nada a unidades sueltas.

La **diferencia** es stock + vendido − comprado. Si es positiva, hay de más: hay más cantidad de la que entró y el stock está mal cargado. Si es negativa, hay de menos: falta stock o falta una compra. Arriba se ve cuántos no coinciden, cuántos tienen de más y cuántos tienen de menos. La lista muestra solo los que no cierran. Si falta el pack, la fila dice **faltan las unidades de venta para calcular**. Si Mercado Libre o Tienda Nube no se pueden leer, dice que falta leer y no toma ese canal como cero.

Al abrir la pantalla, y con **Recargar**, Alpodox vuelve a leer compras, stock y ventas. Un clic en la fila abre el detalle del producto. **Nombre**, **Buscar** y **Limpiar filtros** acotan la lista. En el celular cada producto es una tarjeta con esos mismos datos.

## Parametrías

Para mantener las listas que el resto de las pantallas solo elige: categorías de gasto, quién paga, proveedores, presentaciones de fabricación (nombre y cantidad de discos) y conceptos de fabricación. En un concepto se elige si se reparte entre todos los potes, si aplica a un envase o si es el envase. Renombrarlo reescribe la descripción de los gastos ya cargados. No se borra uno que ya está en uso.

**+ Nuevo** da de alta. **Editar** cambia el nombre; en una categoría o en quién paga, los gastos que lo tenían pasan al nombre nuevo. **Eliminar** no deja borrar un ítem que ya está en uso. **Alpodox** no se renombra ni se borra: un gasto nuevo lo propone y la reinversión suma por ese nombre. Ocultar un proveedor no borra sus compras.

## Navegación en el celular

En el celular la barra de arriba muestra la marca **Alpodox**, el ícono de apariencia y la cuenta. Tocás Alpodox y se abre un menú desde la izquierda con todas las pantallas, incluida **Devoluciones**. En el escritorio **Devoluciones** también está en la barra, después de **Gastos**. Tocás un destino, el fondo o de nuevo la marca y se cierra. En el escritorio los enlaces siguen en la barra. El modo nocturno se cambia con el mismo ícono, en el celular y en la PC.

## Recortar etiquetas

Para imprimir solo la etiqueta de Mercado Libre. El PDF bajado trae dos páginas: la etiqueta en la primera y una segunda que no se imprime. El recorte achica la página al rectángulo de la etiqueta, sin pasarla a imagen, para que la impresora no la pixele.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Etiquetas`) y **Recortar etiquetas** procesa todos los PDF de una vez. De cada uno queda una sola página achicada y el archivo original se reemplaza. Los que ya son solo la etiqueta no se modifican. Si uno falla, el resto sigue.

En el sitio publicado no corre: esa computadora no tiene los PDF. La pantalla lo avisa y no intenta recortarlos.

## Corregir videos

Para subir a Mercado Libre un video bajado de WhatsApp. Esos archivos suelen quedar en 464×832 y Mercado Libre pide más de 480×854.

En esta PC escribís la carpeta o la elegís con **Elegir carpeta** (por defecto `E:\ALPODOX\Videos Alpodox`) y **Corregir resolución** pasa a 720×1292 los mp4 que no superan 480×854. El archivo original se reemplaza. Los que ya sirven no se modifican.

En el sitio publicado no corre: esa computadora no tiene los videos ni ffmpeg. La pantalla lo avisa y no intenta corregirlos.