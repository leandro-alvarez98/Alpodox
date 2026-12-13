-- Las filas «N compra en {proveedor}» duplicaban gastos que ya están en Insumos.

delete from gastos
where proveedor_id is not null
  and descripcion in (
    '1 compra en Afilado',
    '1 compra en Empaquetado',
    '2 compra en Empaquetado',
    '1 compra en Mercado Libre'
  )
  and not exists (
    select 1 from compras c
    where c.proveedor_id = gastos.proveedor_id and c.fecha = gastos.fecha
  );

update gastos g
set descripcion = '1 compra en Mercado Libre'
from proveedores p
where g.proveedor_id = p.id
  and p.nombre = 'Mercado Libre'
  and g.descripcion = '2 compra en Mercado Libre';

insert into gastos_fabricacion (id, proveedor_id, fecha, concepto, cantidad, costo_total, presentacion_id, reparto, base_envase)
select gen_random_uuid()::text, v.id, '2026-11-29',
       'Afilado de macho y hembra. Las 2 caras de las 3 piezas',
       1, 150000, null, 'prorrateo', false
from proveedores v
where lower(v.nombre) = 'afilado'
  and not exists (
    select 1 from gastos_fabricacion g
    where g.proveedor_id = v.id
      and g.fecha = '2026-11-29'
      and g.concepto = 'Afilado de macho y hembra. Las 2 caras de las 3 piezas'
  );
