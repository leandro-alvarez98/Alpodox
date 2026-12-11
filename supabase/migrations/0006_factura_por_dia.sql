alter table envios_compra add column factura_path text;

alter table compras drop column if exists factura_path;
