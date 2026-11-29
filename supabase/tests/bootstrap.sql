-- Only for the disposable PostgreSQL instance used by CI, never a hosted project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- Minimal Storage metadata for bucket migrations in the disposable Postgres-only CI instance.
create schema storage;
create table storage.buckets (
  id text primary key, name text not null unique, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
