-- Cada compra (un día de un proveedor) puede tener una sola fila de gasto.
alter table gastos add column proveedor_id text references proveedores (id);
create unique index gastos_compra_unica on gastos (proveedor_id, fecha) where proveedor_id is not null;

-- Mega Super no es un proveedor. El real es Mega Cuper.
delete from envios_compra
where proveedor_id in (select id from proveedores where lower(nombre) = 'mega super');
delete from proveedores
where lower(nombre) = 'mega super'
  and not exists (select 1 from compras c where c.proveedor_id = proveedores.id);

-- Donde el gasto era mayor y no había envío ni descuento, la diferencia es el envío del día.
insert into envios_compra (id, proveedor_id, fecha, costo, descuento)
select gen_random_uuid()::text, d.proveedor_id, d.fecha, g.total - d.mercaderia, 0
from (
  select p.id as proveedor_id, p.nombre, c.fecha,
         sum(c.cantidad_paquetes * c.costo_por_paquete) as mercaderia
  from compras c
  join proveedores p on p.id = c.proveedor_id
  where lower(p.nombre) in ('mercado libre', 'shein')
  group by p.id, p.nombre, c.fecha
) d
join gastos g on g.fecha = d.fecha and g.proveedor_id is null
  and (
    (lower(d.nombre) = 'mercado libre' and g.descripcion ilike '%compra en ml%')
    or (lower(d.nombre) = 'shein' and g.descripcion ilike '%shein%')
  )
where g.total > d.mercaderia
  and not exists (
    select 1 from envios_compra e
    where e.proveedor_id = d.proveedor_id and e.fecha = d.fecha and (e.costo <> 0 or e.descuento <> 0)
  );

-- Enlaza la fila y deja el total en mercadería − descuento + envío.
update gastos g
set proveedor_id = d.proveedor_id,
    cantidad = 1,
    precio = d.mercaderia - coalesce(e.descuento, 0) + coalesce(e.costo, 0),
    total = d.mercaderia - coalesce(e.descuento, 0) + coalesce(e.costo, 0)
from (
  select p.id as proveedor_id, p.nombre, c.fecha,
         sum(c.cantidad_paquetes * c.costo_por_paquete) as mercaderia
  from compras c
  join proveedores p on p.id = c.proveedor_id
  where lower(p.nombre) in ('aliexpress', 'mega cuper', 'mercado libre', 'shein', 'halfsock')
  group by p.id, p.nombre, c.fecha
) d
left join envios_compra e on e.proveedor_id = d.proveedor_id and e.fecha = d.fecha
where g.fecha = d.fecha
  and g.proveedor_id is null
  and (
    (lower(d.nombre) = 'halfsock' and g.categoria = 'Medias')
    or (lower(d.nombre) = 'aliexpress' and g.descripcion ilike '%aliexpress%')
    or (lower(d.nombre) = 'mega cuper' and g.descripcion ilike '%mega%')
    or (lower(d.nombre) = 'mercado libre' and g.descripcion ilike '%compra en ml%')
    or (lower(d.nombre) = 'shein' and g.descripcion ilike '%shein%')
  );
