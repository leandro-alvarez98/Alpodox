-- Afilado no es un proveedor. Los gastos de fabricación siguen, sin vendedor.

update gastos_fabricacion
set proveedor_id = null
where proveedor_id in (select id from proveedores where lower(nombre) = 'afilado');

delete from proveedores where lower(nombre) = 'afilado';
