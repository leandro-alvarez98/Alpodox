-- Esquema inicial de Alpodox (migrado desde SQLite).
-- La columna "orden" conserva el orden de carga que en SQLite daba el rowid.

create table proveedores (
  id text primary key,
  nombre text not null
);
create unique index proveedores_nombre_unico on proveedores (lower(nombre));

create table presentaciones (
  id text primary key,
  nombre text not null,
  cantidad_discos integer not null
);
create unique index presentaciones_nombre_unico on presentaciones (lower(nombre));

create table productos (
  id text primary key,
  nombre text not null,
  detalle text not null default '',
  imagen text,
  origen text not null default 'compra' check (origen in ('compra', 'fabricacion')),
  eliminado boolean not null default false
);

create table discos (
  producto_id text primary key references productos (id) on delete cascade,
  grano integer not null,
  diametro_mm numeric not null,
  presentacion_id text not null references presentaciones (id)
);

create table costos_fabricacion (
  id text primary key,
  presentacion_id text not null references presentaciones (id) on delete cascade,
  concepto text not null,
  costo numeric not null default 0,
  orden bigint generated always as identity
);

create table compras (
  id text primary key,
  producto_id text not null references productos (id),
  proveedor_id text not null references proveedores (id),
  fecha date not null,
  unidades_por_paquete numeric not null,
  cantidad_paquetes numeric not null,
  costo_por_paquete numeric not null,
  orden bigint generated always as identity
);
create index compras_producto on compras (producto_id);
create index compras_proveedor on compras (proveedor_id, fecha);

create table publicaciones (
  id text primary key,
  producto_id text not null references productos (id),
  cuenta text not null default 'Alpodox' check (cuenta in ('Alpodox', 'ALP')),
  numero_publicacion text unique,
  titulo text not null,
  unidades_por_paquete_venta numeric not null,
  precio_publicado numeric not null,
  total_recibido numeric not null,
  orden bigint generated always as identity
);
create index publicaciones_producto on publicaciones (producto_id);

create table gastos (
  id text primary key,
  fecha date not null,
  categoria text not null,
  descripcion text not null,
  cantidad numeric,
  precio numeric,
  pagado_por text,
  total numeric,
  orden bigint generated always as identity
);

create table envios_compra (
  id text primary key,
  proveedor_id text not null references proveedores (id),
  fecha date not null,
  costo numeric not null,
  unique (proveedor_id, fecha)
);

-- Sin políticas: la API pública (clave publishable/anon) no ve nada.
-- El servidor usa la conexión directa a Postgres, que no pasa por RLS.
alter table proveedores enable row level security;
alter table presentaciones enable row level security;
alter table productos enable row level security;
alter table discos enable row level security;
alter table costos_fabricacion enable row level security;
alter table compras enable row level security;
alter table publicaciones enable row level security;
alter table gastos enable row level security;
alter table envios_compra enable row level security;

insert into storage.buckets (id, name, public)
values ('imagenes', 'imagenes', true), ('etiquetas', 'etiquetas', false)
on conflict (id) do nothing;
