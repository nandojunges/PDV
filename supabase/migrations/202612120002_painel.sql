begin;
create role pdv_hub login nosuperuser nocreatedb nocreaterole noinherit;
create schema if not exists pdv_privado;
revoke all on schema pdv_privado from public, anon, authenticated;
alter table public.pdv_eventos alter column criador drop not null;
create unique index pdv_eventos_importados on public.pdv_eventos (nome,data_evento) where criador is null;
create table pdv_privado.convites (codigo text primary key default encode(extensions.gen_random_bytes(6),'hex'), expira timestamptz not null default now()+interval '15 minutes');
create table pdv_privado.maquinas (hash text primary key, geral boolean not null default false);
create table pdv_privado.vinculos (hash text not null references pdv_privado.maquinas, evento uuid not null references public.pdv_eventos, primary key(hash,evento));
create table pdv_privado.relatorios (
  evento uuid not null references public.pdv_eventos, hash text not null references pdv_privado.maquinas,
  versao bigint not null, nome text not null, resumo jsonb not null, visto timestamptz not null default now(), primary key(evento,hash)
);
revoke all on all tables in schema pdv_privado from public,anon,authenticated;

create function pdv_privado.pdv_admin(p_acao text,p_dados jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare novo_evento uuid; resultado jsonb; produtos jsonb := p_dados->'produtos';
begin
  case p_acao
  when 'eventos' then
    select coalesce(jsonb_agg(to_jsonb(linha) order by linha.data_evento desc, linha.nome),'[]') into resultado from (
      select e.id,e.nome,e.data_evento,e.publicado,
        count(r.evento) as maquinas,
        count(*) filter(where r.resumo->>'estado'='aberto' and r.visto > now()-interval '65 seconds') as online,
        coalesce(sum((r.resumo->>'bruto')::bigint - (r.resumo->>'reembolso')::bigint),0) as liquido
      from public.pdv_eventos e left join pdv_privado.relatorios r on r.evento=e.id group by e.id
    ) linha;
  when 'relatorio' then
    select coalesce(jsonb_agg(jsonb_build_object('nome',r.nome,'resumo',r.resumo,'visto',r.visto,
       'online',r.resumo->>'estado'='aberto' and r.visto>now()-interval '65 seconds') order by r.nome),'[]')
      into resultado from pdv_privado.relatorios r where r.evento=(p_dados->>'id')::uuid;
  when 'vincular' then
    delete from pdv_privado.convites where expira<=now();
    insert into pdv_privado.convites default values returning to_jsonb(codigo) into resultado;
  when 'publicar' then
    if coalesce(p_dados->>'pin','') !~ '^[0-9]{8}$' or jsonb_typeof(produtos) is distinct from 'array' then raise exception 'Confira os produtos e a senha'; end if;
    if jsonb_array_length(produtos) not between 1 and 250 or exists(select from jsonb_array_elements(produtos) p where coalesce(length(trim(p->>'nome')),0) not between 1 and 100 or coalesce((p->>'preco')::numeric,0)<=0) then raise exception 'Confira os produtos e preços'; end if;
    insert into public.pdv_eventos(nome,data_evento,publicado,produtos,pin_hash) values(trim(p_dados->>'nome'),(p_dados->>'data')::date,true,produtos,extensions.crypt(p_dados->>'pin',extensions.gen_salt('bf'))) returning id into novo_evento;
    resultado := to_jsonb(novo_evento);
  when 'arquivar' then
    update public.pdv_eventos set publicado=false where id=(p_dados->>'id')::uuid;
    resultado := 'true';
  else raise exception 'Ação desconhecida';
  end case;
  return resultado;
end; $$;

create function pdv_privado.pdv_vincular(p_token text,p_codigo text default null,p_evento uuid default null,p_pin text default null) returns boolean
language plpgsql security invoker set search_path='' as $$
declare h text := encode(extensions.digest(p_token,'sha256'),'hex');
begin
  if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then return false; end if;
  if p_codigo is not null then
    delete from pdv_privado.convites where codigo=lower(trim(p_codigo)) and expira>now();
    if not found then return exists(select 1 from pdv_privado.maquinas where hash=h and geral); end if;
    insert into pdv_privado.maquinas values(h,true) on conflict(hash) do update set geral=true;
  else
    if not exists(select from public.pdv_eventos where id=p_evento and publicado and p_pin ~ '^[0-9]{8}$' and extensions.crypt(p_pin,pin_hash)=pin_hash) then return false; end if;
    insert into pdv_privado.maquinas values(h,false) on conflict do nothing;
    insert into pdv_privado.vinculos values(h,p_evento) on conflict do nothing;
  end if;
  return true;
end; $$;

create function pdv_privado.pdv_sincronizar(p_token text,p_evento uuid,p_nome text,p_data date,p_maquina text,p_versao bigint,p_resumo jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare h text := encode(extensions.digest(p_token,'sha256'),'hex'); geral boolean; dest uuid := p_evento;
begin
  select m.geral into geral from pdv_privado.maquinas m where hash=h;
  if not found or (not geral and not exists(select from pdv_privado.vinculos where hash=h and evento=dest)) then raise exception using errcode='42501',message='Maquininha sem vínculo'; end if;
  if coalesce(p_resumo->>'estado','') not in ('aberto','fechado') or jsonb_typeof(p_resumo->'itens') is distinct from 'array' or p_versao < 1 or octet_length(p_resumo::text)>512000 then raise exception 'Relatório inválido'; end if;
  if coalesce(p_resumo->>'bruto','') !~ '^[0-9]{1,14}$' or coalesce(p_resumo->>'reembolso','') !~ '^[0-9]{1,14}$' then raise exception 'Totais inválidos'; end if;
  if dest is null then
    insert into public.pdv_eventos(nome,data_evento,publicado,produtos,pin_hash) values(trim(p_nome),p_data,false,'[]','')
    on conflict(nome,data_evento) where criador is null do update set nome=excluded.nome returning id into dest;
  end if;
  insert into pdv_privado.relatorios as r(evento,hash,versao,nome,resumo) values(dest,h,p_versao,left(p_maquina,48),p_resumo)
  on conflict(evento,hash) do update set versao=excluded.versao,nome=excluded.nome,resumo=excluded.resumo,visto=now()
  where excluded.versao >= r.versao and not(r.resumo->>'estado'='fechado' and excluded.resumo->>'estado'='aberto');
  return dest;
end; $$;
revoke all on all functions in schema pdv_privado from public,anon,authenticated;
grant usage on schema pdv_privado, public, extensions to pdv_hub;
grant execute on all functions in schema pdv_privado to pdv_hub;
grant select,insert,update on pdv_privado.maquinas,pdv_privado.relatorios,pdv_privado.vinculos to pdv_hub;
grant select,insert,delete on pdv_privado.convites to pdv_hub;
grant select, insert (nome,data_evento,publicado,produtos,pin_hash), update (nome,publicado) on public.pdv_eventos to pdv_hub;
create policy pdv_servidor_leitura on public.pdv_eventos for select to pdv_hub using (true);
create policy pdv_servidor_insercao on public.pdv_eventos for insert to pdv_hub with check (criador is null);
create policy pdv_servidor_edicao on public.pdv_eventos for update to pdv_hub using (true) with check (true);
alter table pdv_privado.convites enable row level security;
create policy somente_servidor on pdv_privado.convites for all to pdv_hub using(true) with check(true);
alter table pdv_privado.maquinas enable row level security;
create policy somente_servidor on pdv_privado.maquinas for all to pdv_hub using(true) with check(true);
alter table pdv_privado.vinculos enable row level security;
create policy somente_servidor on pdv_privado.vinculos for all to pdv_hub using(true) with check(true);
alter table pdv_privado.relatorios enable row level security;
create policy somente_servidor on pdv_privado.relatorios for all to pdv_hub using(true) with check(true);
commit;
