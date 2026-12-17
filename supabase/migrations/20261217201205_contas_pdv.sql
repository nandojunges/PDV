begin;
lock table public.pdv_eventos, pdv_privado.relatorios, pdv_privado.maquinas in share row exclusive mode;
create table pdv_privado.contas (
 id uuid primary key default gen_random_uuid(), email text unique not null check(email=lower(trim(email))),
 nome text not null default '', administrador boolean not null default false, senha text,
 ativacao text, ativacao_ate timestamptz
);
create table pdv_privado.sessoes (
 hash text primary key, conta uuid not null references pdv_privado.contas, expira timestamptz not null
);
create index sessoes_validade on pdv_privado.sessoes(expira);
create table pdv_privado.tentativas (
 chave text primary key, quantidade integer not null, ate timestamptz not null
);
insert into pdv_privado.contas(email,nome,administrador) values('ferjunges@outlook.com','Fernando',true);
-- Reserve historical owners as well. Never assign someone else's authenticated history to a new signup.
insert into pdv_privado.contas(email)
 select distinct lower(trim(u.email)) from public.pdv_eventos e join auth.users u on u.id=e.criador
 where u.email is not null on conflict(email) do nothing;
alter table public.pdv_eventos add column conta_id uuid references pdv_privado.contas,
 add column revisao integer not null default 0;
update public.pdv_eventos e set conta_id=c.id from pdv_privado.contas c
 where c.email=case when e.criador is null then 'ferjunges@outlook.com'
 else (select lower(trim(email)) from auth.users where id=e.criador) end;
alter table public.pdv_eventos alter column conta_id set not null;
update public.pdv_eventos e set produtos=r.resumo->'produtos',revisao=(r.resumo->>'rev')::integer
 from pdv_privado.relatorios r where r.evento=e.id and r.hash='catalogo-v2' and jsonb_typeof(r.resumo->'produtos')='array';
drop index public.pdv_eventos_importados;
create unique index pdv_nomes_por_conta on public.pdv_eventos(conta_id,nome,data_evento);
alter table pdv_privado.maquinas add column conta_id uuid references pdv_privado.contas;
-- Old hardware used one shared administrator. Preserve its terminal hashes and report history.
update pdv_privado.maquinas set conta_id=(select id from pdv_privado.contas where administrador);
alter table pdv_privado.maquinas alter column conta_id set not null;

revoke all on function public.pdv_publicar(text,date,text,jsonb), public.pdv_retirar(uuid), public.pdv_catalogo(uuid,text)
 from public,anon,authenticated;
revoke select(id,nome,data_evento,publicado) on public.pdv_eventos from public,anon,authenticated;
drop policy vitrine on public.pdv_eventos;
revoke execute on all functions in schema pdv_privado from pdv_hub,public,anon,authenticated;
revoke all on all tables in schema pdv_privado from public,anon,authenticated;

create function pdv_privado.conta_atual() returns uuid language sql stable security invoker set search_path='' as $$
 select nullif(current_setting('pdv.conta',true),'')::uuid
$$;
revoke all on function pdv_privado.conta_atual() from public;
grant execute on function pdv_privado.conta_atual() to pdv_hub;
drop policy pdv_servidor_leitura on public.pdv_eventos;
drop policy pdv_servidor_insercao on public.pdv_eventos;
drop policy pdv_servidor_edicao on public.pdv_eventos;
create policy eventos_da_conta on public.pdv_eventos for all to pdv_hub
 using(conta_id=pdv_privado.conta_atual()) with check(conta_id=pdv_privado.conta_atual());
grant insert(conta_id),update(produtos,revisao) on public.pdv_eventos to pdv_hub;
drop policy somente_servidor on pdv_privado.maquinas;
create policy maquinas_da_conta on pdv_privado.maquinas for all to pdv_hub
 using(conta_id=pdv_privado.conta_atual()) with check(conta_id=pdv_privado.conta_atual());
drop policy somente_servidor on pdv_privado.relatorios;
create policy relatorios_da_conta on pdv_privado.relatorios for all to pdv_hub
 using(exists(select 1 from public.pdv_eventos e where e.id=evento))
 with check(exists(select 1 from public.pdv_eventos e where e.id=evento)
 and exists(select 1 from pdv_privado.maquinas m where m.hash=relatorios.hash));
drop policy somente_servidor on pdv_privado.vinculos;
create policy vinculos_da_conta on pdv_privado.vinculos for all to pdv_hub
 using(exists(select 1 from public.pdv_eventos e where e.id=evento))
 with check(exists(select 1 from public.pdv_eventos e where e.id=evento)
 and exists(select 1 from pdv_privado.maquinas m where m.hash=vinculos.hash));

grant select,insert(email,nome,senha),update(nome,senha,ativacao,ativacao_ate) on pdv_privado.contas to pdv_hub;
grant select,insert,update,delete on pdv_privado.sessoes,pdv_privado.tentativas to pdv_hub;

-- Executed only from the owner's SQL console during initial provisioning.
create function pdv_privado.primeiro_acesso(p_email text) returns text language plpgsql security invoker set search_path='' as $$
declare token text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 update pdv_privado.contas set ativacao=encode(extensions.digest(token,'sha256'),'hex'),ativacao_ate=now()+interval '24 hours'
 where email=lower(trim(p_email)) and senha is null;
 if not found then raise exception 'Conta indisponível para primeiro acesso'; end if;
 return 'https://copa-saturno-pdv.rifelatch.chatgpt.site/#ativar='||token;
end; $$;
revoke all on function pdv_privado.primeiro_acesso(text) from public,anon,authenticated,pdv_hub;
alter table pdv_privado.contas enable row level security;
create policy acesso_do_backend on pdv_privado.contas for all to pdv_hub using (true) with check (true);
alter table pdv_privado.sessoes enable row level security;
create policy acesso_do_backend on pdv_privado.sessoes for all to pdv_hub using (true) with check (true);
alter table pdv_privado.tentativas enable row level security;
create policy acesso_do_backend on pdv_privado.tentativas for all to pdv_hub using (true) with check (true);
commit;
