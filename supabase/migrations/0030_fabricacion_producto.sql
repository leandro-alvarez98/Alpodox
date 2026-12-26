-- Gastos de un producto de fabricación que no es disco. El soporte de paraguas deja de figurar como disco.

alter table gastos_fabricacion
  add column producto_id text references productos (id) on delete cascade;

create index gastos_fabricacion_producto on gastos_fabricacion (producto_id);

alter table gastos_fabricacion
  add constraint gastos_fabricacion_destino
  check (
    producto_id is null
    or (presentacion_id is null and reparto = 'unidad' and base_envase = false)
  );

delete from discos
where producto_id in (
  select id from productos
  where origen = 'fabricacion'
    and nombre = 'Soporte Paraguas'
    and detalle = 'Sillas Ruedas'
);
