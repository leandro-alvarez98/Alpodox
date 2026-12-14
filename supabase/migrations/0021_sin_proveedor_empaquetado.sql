-- Empaquetado no es un proveedor. Los potes comprados en Mercado Libre
-- son un gasto de fabricación, no una compra de ese vendedor.

update gastos_fabricacion
set proveedor_id = null
where proveedor_id in (
  select id from proveedores where lower(nombre) in ('empaquetado', 'mercado libre')
);

delete from gastos g
using proveedores p
where g.proveedor_id = p.id
  and lower(p.nombre) = 'mercado libre'
  and not exists (
    select 1 from compras c where c.proveedor_id = p.id and c.fecha = g.fecha
  )
  and not exists (
    select 1 from gastos_fabricacion gf where gf.gasto_id = g.id
  );

delete from envios_compra e
using proveedores p
where e.proveedor_id = p.id
  and lower(p.nombre) = 'mercado libre'
  and not exists (
    select 1 from compras c where c.proveedor_id = p.id and c.fecha = e.fecha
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
  where lower(p.nombre) = 'mercado libre'
) ranked
where g.id = ranked.id
  and g.descripcion is distinct from ranked.descripcion;

delete from gastos
where proveedor_id in (select id from proveedores where lower(nombre) = 'empaquetado');

delete from envios_compra
where proveedor_id in (select id from proveedores where lower(nombre) = 'empaquetado');

delete from proveedores where lower(nombre) = 'empaquetado';
