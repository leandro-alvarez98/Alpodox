create table categorias_gasto (
  id text primary key,
  nombre text not null
);
create unique index categorias_gasto_nombre_unico on categorias_gasto (lower(nombre));

create table pagadores (
  id text primary key,
  nombre text not null
);
create unique index pagadores_nombre_unico on pagadores (lower(nombre));

insert into categorias_gasto (id, nombre)
select gen_random_uuid()::text, min(categoria)
from (
  select trim(categoria) as categoria
  from gastos
  where trim(categoria) <> ''
) categorias
group by lower(categoria);

insert into pagadores (id, nombre)
select gen_random_uuid()::text, min(nombre)
from (
  select trim(pagado_por) as nombre
  from gastos
  where trim(coalesce(pagado_por, '')) <> ''
  union all
  select 'Ceci'
  union all
  select 'Ricardo'
  union all
  select 'Leandro'
  union all
  select 'Alpodox'
) pagadores_seed
group by lower(nombre);
