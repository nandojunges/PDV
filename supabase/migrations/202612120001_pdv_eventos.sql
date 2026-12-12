begin;
create extension if not exists pgcrypto with schema extensions;

create table public.pdv_eventos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 100),
  data_evento date not null,
  publicado boolean not null default true,
  produtos jsonb not null,
  pin_hash text not null,
  criador uuid not null references auth.users(id)
);
alter table public.pdv_eventos enable row level security;
revoke all on public.pdv_eventos from public, anon, authenticated;
grant select (id,nome,data_evento,publicado) on public.pdv_eventos to anon, authenticated;
create policy vitrine on public.pdv_eventos for select to anon, authenticated using (publicado);

create function public.pdv_publicar(p_nome text,p_data date,p_pin text,p_produtos jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare evento uuid;
begin
  if not exists (
    select 1 from auth.users where id=auth.uid() and
    (invited_at is not null or raw_app_meta_data->>'pdv_diretoria'='true')
  ) then raise exception 'Acesso da diretoria necessário'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{8}$' or jsonb_typeof(p_produtos) is distinct from 'array'
    then raise exception 'Confira a senha e os produtos'; end if;
  if jsonb_array_length(p_produtos) not between 1 and 250 or exists (
    select 1 from jsonb_array_elements(p_produtos) p
    where coalesce(length(trim(p->>'nome')),0) not between 1 and 100 or coalesce((p->>'preco')::numeric,0) <= 0
  ) then raise exception 'Confira os produtos e preços'; end if;
  insert into public.pdv_eventos(nome,data_evento,pin_hash,produtos,criador)
    values(trim(p_nome),p_data,extensions.crypt(p_pin,extensions.gen_salt('bf')),p_produtos,auth.uid())
    returning id into evento;
  return evento;
end; $$;

create function public.pdv_retirar(p_id uuid) returns void language sql security definer set search_path='' as $$
  update public.pdv_eventos set publicado=false where id=p_id and criador=auth.uid()
$$;

create function public.pdv_catalogo(p_id uuid,p_pin text) returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('nome',nome,'produtos',produtos)
  from public.pdv_eventos where id=p_id and publicado and p_pin ~ '^[0-9]{8}$' and pin_hash=extensions.crypt(p_pin,pin_hash)
$$;

revoke all on function public.pdv_publicar(text,date,text,jsonb), public.pdv_retirar(uuid), public.pdv_catalogo(uuid,text) from public,anon,authenticated;
grant execute on function public.pdv_publicar(text,date,text,jsonb),public.pdv_retirar(uuid) to authenticated;
grant execute on function public.pdv_catalogo(uuid,text) to anon,authenticated;
commit;
