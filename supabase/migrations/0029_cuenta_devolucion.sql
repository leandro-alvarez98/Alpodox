-- De qué caja salió la plata de cada devolución. Las ya cargadas pueden quedar vacías hasta completarlas.
alter table devoluciones add column cuenta text;

alter table devoluciones
  add constraint devoluciones_cuenta_caja
  check (cuenta is null or cuenta in ('Alpodox', 'ALP', 'Tienda Nube'));
