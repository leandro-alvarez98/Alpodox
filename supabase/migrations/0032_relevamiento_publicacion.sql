-- Marca de revisión de una publicación a los 30 o a los 45 días. No guarda visitas ni ventas.
create table relevamiento_publicacion (
  id text primary key,
  publicacion_id text not null references publicaciones(id) on delete cascade,
  hito integer not null,
  revisado_en date not null,
  nota text not null default '',
  constraint relevamiento_hito check (hito in (30, 45)),
  constraint relevamiento_publicacion_hito unique (publicacion_id, hito)
);

create index relevamiento_publicacion_publicacion on relevamiento_publicacion (publicacion_id);

alter table relevamiento_publicacion enable row level security;
