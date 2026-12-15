create table devoluciones (
  id text primary key,
  gasto_id text not null references gastos (id) on delete cascade,
  fecha date not null,
  monto numeric not null,
  nota text not null default '',
  orden bigint generated always as identity
);

create index devoluciones_gasto on devoluciones (gasto_id);

alter table devoluciones enable row level security;
