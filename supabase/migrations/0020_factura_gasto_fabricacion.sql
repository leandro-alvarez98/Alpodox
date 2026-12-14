-- Una factura por gasto de fabricación. Las de proveedor siguen en el día de compra.

alter table gastos_fabricacion add column factura_path text;
