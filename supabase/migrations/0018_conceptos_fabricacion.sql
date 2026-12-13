-- El concepto define si el gasto se prorratea o pide envase. El checkbox del pote deja de hacer falta.

create table conceptos_fabricacion (
  id text primary key,
  nombre text not null unique,
  modo text not null check (modo in ('prorrateo', 'envase', 'pote'))
);

alter table conceptos_fabricacion enable row level security;

insert into conceptos_fabricacion (id, nombre, modo) values
  ('concepto-afilado', 'Afilado', 'prorrateo'),
  ('concepto-etiquetas', 'Etiquetas', 'envase'),
  ('concepto-envase', 'Envase', 'pote');

alter table gastos_fabricacion add column concepto_id text references conceptos_fabricacion (id);

update gastos_fabricacion
set concepto_id = 'concepto-afilado', concepto = 'Afilado', reparto = 'prorrateo', presentacion_id = null, base_envase = false
where concepto ilike 'afilado%';

update gastos_fabricacion
set concepto_id = 'concepto-etiquetas', concepto = 'Etiquetas', reparto = 'unidad', base_envase = false
where concepto ilike 'etiqueta%';

update gastos_fabricacion
set concepto_id = 'concepto-envase', concepto = 'Envase', reparto = 'unidad', base_envase = true
where concepto ilike 'pote%';

update gastos g
set descripcion = case
  when c.modo = 'prorrateo' then c.nombre
  else c.nombre || ' ' || pr.cantidad_discos::int || ' unidades'
end
from gastos_fabricacion gf
join conceptos_fabricacion c on c.id = gf.concepto_id
left join presentaciones pr on pr.id = gf.presentacion_id
where g.id = gf.gasto_id;
