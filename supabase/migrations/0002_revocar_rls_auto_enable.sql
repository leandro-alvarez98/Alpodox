-- Función que trae el proyecto de Supabase; no debe poder llamarse desde la API pública.
revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
