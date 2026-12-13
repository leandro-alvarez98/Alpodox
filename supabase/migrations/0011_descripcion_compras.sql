-- Cada gasto que sale de una compra dice «N compra en {proveedor}», con N según la fecha.
update gastos g
set descripcion = ranked.descripcion
from (
  select
    g2.id,
    row_number() over (partition by g2.proveedor_id order by g2.fecha, g2.id)::text
      || ' compra en ' || p.nombre as descripcion
  from gastos g2
  join proveedores p on p.id = g2.proveedor_id
  where g2.proveedor_id is not null
) ranked
where g.id = ranked.id
  and g.descripcion is distinct from ranked.descripcion;
