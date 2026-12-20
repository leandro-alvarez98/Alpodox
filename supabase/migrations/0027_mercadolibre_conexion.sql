-- Conexión de las cuentas Alpodox y ALP con Mercado Libre. Los tokens no salen del servidor.
create table mercadolibre_conexion (
  cuenta text primary key check (cuenta in ('Alpodox', 'ALP')),
  user_id text not null unique,
  nickname text not null default '',
  access_token text not null,
  refresh_token text not null,
  token_vence_en timestamptz not null,
  scope text not null default '',
  conectado_en timestamptz not null default now()
);

create table mercadolibre_oauth (
  state text primary key,
  cuenta text not null check (cuenta in ('Alpodox', 'ALP')),
  code_verifier text not null,
  creado_en timestamptz not null default now()
);

create table mercadolibre_aviso (
  id text primary key,
  topic text not null default '',
  resource text not null default '',
  user_id text not null default '',
  recibido_en timestamptz not null default now()
);

alter table mercadolibre_conexion enable row level security;
alter table mercadolibre_oauth enable row level security;
alter table mercadolibre_aviso enable row level security;
