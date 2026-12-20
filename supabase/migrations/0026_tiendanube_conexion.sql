-- Permiso de la tienda Alpodox en Tienda Nube. El token no sale del servidor.
create table tiendanube_conexion (
  id text primary key default 'alpodox',
  store_id text not null,
  access_token text not null,
  scope text not null default '',
  conectado_en timestamptz not null default now()
);

alter table tiendanube_conexion enable row level security;
