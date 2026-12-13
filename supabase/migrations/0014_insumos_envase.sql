-- Insumos de envase: no se venden. La compra reparte un costo por pote.

alter table productos drop constraint if exists productos_origen_check;
alter table productos add constraint productos_origen_check
  check (origen in ('compra', 'fabricacion', 'insumo'));

alter table compras add column if not exists presentacion_id text references presentaciones (id);
alter table compras add column if not exists reparto text;
alter table compras drop constraint if exists compras_reparto_check;
alter table compras add constraint compras_reparto_check
  check (reparto is null or reparto in ('unidad', 'prorrateo'));
alter table compras add column if not exists base_envase boolean not null default false;

insert into proveedores (id, nombre)
select gen_random_uuid()::text, 'Afilado'
where not exists (select 1 from proveedores where lower(nombre) = 'afilado');

insert into proveedores (id, nombre)
select gen_random_uuid()::text, 'Empaquetado'
where not exists (select 1 from proveedores where lower(nombre) = 'empaquetado');

insert into productos (id, nombre, detalle, origen)
select gen_random_uuid()::text, v.nombre, v.detalle, 'insumo'
from (
  values
    ('Afilado piezas', 'Herramental. Se reparte entre todos los potes comprados.'),
    ('Potes envasado', 'Potes del envase de 100 discos.'),
    ('Etiquetas envase 100', 'Una etiqueta por pote de 100 discos.'),
    ('Potes para disco de 30 unidades', 'Potes del envase de 30 discos.'),
    ('Etiquetas envase 30', 'Una etiqueta por pote de 30 discos.')
) as v(nombre, detalle)
where not exists (
  select 1 from productos p where lower(p.nombre) = lower(v.nombre) and not p.eliminado
);

-- Afilado: el total se prorratea. La cantidad 2 son las piezas, no los envases.
insert into compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, p.id, v.id, '2026-05-12', 2, 1, 45000, null, 'prorrateo', false
from productos p
join proveedores v on lower(v.nombre) = 'afilado'
where lower(p.nombre) = 'afilado piezas' and not p.eliminado
  and not exists (select 1 from compras c where c.producto_id = p.id);

insert into compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, p.id, v.id, '2026-05-12', 300, 1, 94700, pr.id, 'unidad', true
from productos p
join proveedores v on lower(v.nombre) = 'empaquetado'
join presentaciones pr on pr.cantidad_discos = 100
where lower(p.nombre) = 'potes envasado' and not p.eliminado
  and not exists (select 1 from compras c where c.producto_id = p.id);

insert into compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, p.id, v.id, '2026-05-12', 300, 1, 14000, pr.id, 'unidad', false
from productos p
join proveedores v on lower(v.nombre) = 'empaquetado'
join presentaciones pr on pr.cantidad_discos = 100
where lower(p.nombre) = 'etiquetas envase 100' and not p.eliminado
  and not exists (select 1 from compras c where c.producto_id = p.id);

insert into compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, p.id, v.id, '2026-08-11', 100, 1, 45500, pr.id, 'unidad', true
from productos p
join proveedores v on lower(v.nombre) = 'mercado libre'
join presentaciones pr on pr.cantidad_discos = 30
where lower(p.nombre) = 'potes para disco de 30 unidades' and not p.eliminado
  and not exists (select 1 from compras c where c.producto_id = p.id);

insert into compras (id, producto_id, proveedor_id, fecha, unidades_por_paquete, cantidad_paquetes, costo_por_paquete, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, p.id, v.id, '2026-08-18', 108, 1, 2000, pr.id, 'unidad', false
from productos p
join proveedores v on lower(v.nombre) = 'empaquetado'
join presentaciones pr on pr.cantidad_discos = 30
where lower(p.nombre) = 'etiquetas envase 30' and not p.eliminado
  and not exists (select 1 from compras c where c.producto_id = p.id);

-- Pote y etiqueta pasan a calcularse desde la compra. Las bolsas no son de este envase.
delete from costos_fabricacion
where lower(concepto) in ('etiqueta', 'potes de plastico', 'bolsas para envios');

insert into gastos (id, fecha, categoria, descripcion, cantidad, precio, pagado_por, total, proveedor_id)
select gen_random_uuid()::text, d.fecha, 'Productos', 'compra', 1, d.total, 'Alpodox', d.total, d.proveedor_id
from (
  select c.proveedor_id, c.fecha, sum(c.cantidad_paquetes * c.costo_por_paquete) as total
  from compras c
  join proveedores p on p.id = c.proveedor_id
  where lower(p.nombre) in ('afilado', 'empaquetado', 'mercado libre')
  group by c.proveedor_id, c.fecha
) d
where not exists (
  select 1 from gastos g where g.proveedor_id = d.proveedor_id and g.fecha = d.fecha
);

update gastos g
set descripcion = ranked.descripcion
from (
  select
    g2.id,
    row_number() over (partition by g2.proveedor_id order by g2.fecha, g2.id)::text
      || ' compra en ' || p.nombre as descripcion
  from gastos g2
  join proveedores p on p.id = g2.proveedor_id
  where lower(p.nombre) in ('afilado', 'empaquetado', 'mercado libre')
) ranked
where g.id = ranked.id
  and g.descripcion is distinct from ranked.descripcion;
