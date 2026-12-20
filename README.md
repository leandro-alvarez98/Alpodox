# Alpodox

Alpodox vende productos de podología y de cuidado de pies.

## Dónde vende

El canal de ventas es Mercado Libre. Hay dos cuentas:

- **Alpodox**, la cuenta principal.
- **ALP**, la cuenta secundaria.

En Instagram se publica el trabajo real: sesiones de podología grabadas con la podóloga. Esas publicaciones también sirven para mostrar los productos. El contenido de Instagram cubre tres tipos de piezas: cuidado de pies, promoción de productos y datos curiosos.

## Quién hace qué

La hermana es la podóloga. Con ese conocimiento busca productos y define los precios.

El hermano y quien lleva la gestión se encargan de las publicaciones, los envíos, el marketing y la administración del negocio. Quien lleva la gestión también mantiene el Excel y trabaja como analista programador.

## Cómo consiguen la mercadería

Compran productos en distintas páginas y proveedores, y también fabrican. El primer producto propio son los discos abrasivos, que tienen en todos los gramajes. Lo que se vende es sobre todo el grano 120 y, en menor medida, el grano 150.

## Cómo operan hoy

Las publicaciones de Mercado Libre se arman seguido, en las dos cuentas. Cada publicación lleva imágenes y videos.

Las etiquetas de envío se descargan de Mercado Libre. Con Alpodox abierto en la PC, Recortar etiquetas deja solo la primera página, del tamaño de la etiqueta, y reemplaza el PDF.

El control del negocio está en un Excel manual. Ahí se anotan las compras a cada proveedor, los gastos y el cálculo de costos y beneficios. Ese cálculo incluye costos que Mercado Libre no contempla, para ver la rentabilidad real de cada producto.

## Manual de la app

Qué hace cada pantalla y para qué sirve: [docs/MANUAL.md](docs/MANUAL.md). Actualizarlo cuando cambien funcionalidades visibles.

## Cómo correrla en local

Los datos viven en Supabase, también en local. Copiá `.env.example` a `.env` y completá los valores (la URL de la base, la clave secreta de Supabase, la contraseña de la app, el secreto de sesión, el id y el secreto de la app de Tienda Nube, y el id y el secreto de la app de Mercado Libre).

```bash
npm install
npm run dev
```

Abre el front en `http://localhost:5173` y la API en el puerto 3001.

`npm run build` arma el front en `dist/`. `npm run migrar:supabase` copia la base SQLite de `data/alpodox.db` a Supabase (ya se corrió; queda por si hay que repetir la carga desde cero).
