-- El número de cada compra de Temu sigue el orden de la fecha.
update gastos g
set descripcion = v.descripcion
from proveedores p
join (
  values
    ('2026-05-13', '1 compra en Temu'),
    ('2026-06-02', '2 compra en Temu'),
    ('2026-06-10', '3 compra en Temu'),
    ('2026-07-28', '4 compra en Temu'),
    ('2026-09-28', '5 compra en Temu'),
    ('2026-09-30', '6 compra en Temu'),
    ('2026-10-02', '7 compra en Temu'),
    ('2026-10-08', '8 compra en Temu'),
    ('2026-10-21', '9 compra en Temu'),
    ('2026-10-26', '10 compra en Temu')
) as v(fecha, descripcion) on true
where p.id = g.proveedor_id
  and lower(p.nombre) = 'temu'
  and g.fecha = v.fecha::date;
