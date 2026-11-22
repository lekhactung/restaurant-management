-- Only for the disposable PostgreSQL instance used by CI, never a hosted project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
