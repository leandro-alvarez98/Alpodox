-- Stock vendible en unidades. Un producto, un pozo para las cuentas y Tienda Nube.
create table inventario (
  producto_id text primary key references productos (id),
  unidades numeric not null default 0,
  actualizado_en timestamptz not null default now()
);

create table inventario_movimiento (
  id text primary key,
  producto_id text not null references productos (id),
  tipo text not null check (tipo in ('conteo', 'venta', 'cancelacion', 'full')),
  unidades numeric not null,
  canal text not null default '',
  referencia text not null default '',
  creado_en timestamptz not null default now()
);
create index inventario_movimiento_producto on inventario_movimiento (producto_id, creado_en desc);

create table inventario_pedido (
  canal text not null,
  pedido_id text not null,
  estado text not null,
  primary key (canal, pedido_id)
);

create table tiendanube_vinculo (
  producto_id text primary key references productos (id),
  product_id text not null,
  variant_id text not null,
  unidades_por_pack numeric not null default 1,
  unique (product_id, variant_id)
);

alter table inventario enable row level security;
alter table inventario_movimiento enable row level security;
alter table inventario_pedido enable row level security;
alter table tiendanube_vinculo enable row level security;
