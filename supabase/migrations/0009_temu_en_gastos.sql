-- Ceci pasa a Cecilia en el catálogo y en los gastos ya anotados.
insert into pagadores (id, nombre)
select gen_random_uuid()::text, 'Cecilia'
where not exists (select 1 from pagadores where lower(nombre) = 'cecilia');

update gastos set pagado_por = 'Cecilia' where pagado_por = 'Ceci';

delete from pagadores where lower(nombre) = 'ceci';

-- 28/07: 355 pesos más de descuento para igualar el gasto histórico (320.416).
update envios_compra e
set descuento = 8316
from proveedores p
where p.id = e.proveedor_id
  and lower(p.nombre) = 'temu'
  and e.fecha = '2026-07-28';

-- 02/10: 3 pesos menos de envío para igualar el gasto histórico (540.253).
update envios_compra e
set costo = 79139
from proveedores p
where p.id = e.proveedor_id
  and lower(p.nombre) = 'temu'
  and e.fecha = '2026-10-02';

-- 08/10: el gasto histórico incluía un producto de uso personal. Queda la compra cargada.
update gastos g
set cantidad = 1, precio = 608529, total = 608529
from proveedores p
where lower(p.nombre) = 'temu'
  and g.proveedor_id is null
  and g.fecha = '2026-10-08'
  and lower(g.descripcion) like '%temu%';

-- Cada día de Temu queda atado a su fila de Gastos.
update gastos g
set proveedor_id = p.id
from proveedores p
where lower(p.nombre) = 'temu'
  and g.proveedor_id is null
  and lower(g.descripcion) like '%temu%'
  and exists (
    select 1 from compras c
    where c.proveedor_id = p.id and c.fecha = g.fecha
  );
