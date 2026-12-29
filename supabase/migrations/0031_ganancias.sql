-- Retiros de ganancia de Cecilia, Ricardo y Leandro. Se editan y no se borran.
create table ganancias (
  id text primary key,
  fecha date not null,
  persona text not null,
  monto numeric not null,
  cuenta text not null,
  nota text not null default '',
  orden bigint generated always as identity,
  constraint ganancias_persona_socio
    check (persona in ('Cecilia', 'Ricardo', 'Leandro')),
  constraint ganancias_cuenta_caja
    check (cuenta in ('Alpodox', 'ALP', 'Tienda Nube')),
  constraint ganancias_monto_positivo
    check (monto > 0)
);

create index ganancias_fecha on ganancias (fecha desc, orden desc);

alter table ganancias enable row level security;
