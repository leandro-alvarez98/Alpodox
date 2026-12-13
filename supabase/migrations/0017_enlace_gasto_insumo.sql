-- Cada gasto de fabricación apunta a su fila de Insumos. No se duplica.

alter table gastos_fabricacion add column gasto_id text unique references gastos (id);
alter table gastos_fabricacion alter column proveedor_id drop not null;

update gastos_fabricacion gf
set gasto_id = g.id
from gastos g
where g.categoria = 'Insumos'
  and g.fecha = gf.fecha
  and g.cantidad = gf.cantidad
  and g.total = gf.costo_total
  and gf.gasto_id is null
  and (
    g.descripcion = gf.concepto
    or (g.descripcion = 'Etiquetas' and gf.concepto like 'Etiquetas envase %')
  );

update gastos g
set descripcion = gf.concepto
from gastos_fabricacion gf
where gf.gasto_id = g.id
  and g.descripcion is distinct from gf.concepto;
