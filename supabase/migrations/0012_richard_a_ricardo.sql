update gastos set pagado_por = 'Ricardo' where pagado_por = 'Richard';

delete from pagadores where lower(nombre) = 'richard';
