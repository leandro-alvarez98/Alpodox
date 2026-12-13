-- Compras para fabricar. No son productos del catálogo.

create table gastos_fabricacion (
  id text primary key,
  proveedor_id text not null references proveedores (id),
  fecha date not null,
  concepto text not null,
  cantidad numeric not null,
  costo_total numeric not null,
  presentacion_id text references presentaciones (id),
  reparto text not null check (reparto in ('unidad', 'prorrateo')),
  base_envase boolean not null default false,
  orden bigint generated always as identity
);
create index gastos_fabricacion_proveedor on gastos_fabricacion (proveedor_id, fecha);
create index gastos_fabricacion_envase on gastos_fabricacion (presentacion_id);

alter table gastos_fabricacion enable row level security;

insert into gastos_fabricacion (id, proveedor_id, fecha, concepto, cantidad, costo_total, presentacion_id, reparto, base_envase)
select c.id, c.proveedor_id, c.fecha, p.nombre,
       c.unidades_por_paquete * c.cantidad_paquetes,
       c.cantidad_paquetes * c.costo_por_paquete,
       c.presentacion_id, c.reparto, c.base_envase
from compras c
join productos p on p.id = c.producto_id
where p.origen = 'insumo' and c.reparto is not null;

delete from compras
where producto_id in (select id from productos where origen = 'insumo');

delete from productos where origen = 'insumo';

alter table productos drop constraint if exists productos_origen_check;
alter table productos add constraint productos_origen_check
  check (origen in ('compra', 'fabricacion'));
