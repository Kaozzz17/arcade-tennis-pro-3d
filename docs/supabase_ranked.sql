-- Arcade Tennis Pro 2D — Ranked online mínimo con Supabase
-- Ejecuta este script en SQL Editor. No contiene claves ni secretos.
-- Requiere Authentication > Providers > Anonymous Sign-Ins activado.

create table if not exists public.ranked_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default 'TENISTA',
  elo integer not null default 1000 check (elo between 0 and 6000),
  elo_pico integer not null default 1000,
  temporada text not null default '2027-T1',
  victorias integer not null default 0,
  derrotas integer not null default 0,
  racha integer not null default 0,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.ranked_matches (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  rival text not null,
  elo_rival integer not null check (elo_rival between 0 and 6000),
  gano boolean not null,
  delta_elo integer not null,
  marcador text not null default '',
  division text not null default 'Bronce',
  creado_en timestamptz not null default now()
);

alter table public.ranked_profiles enable row level security;
alter table public.ranked_matches enable row level security;

drop policy if exists "ranked_profiles_lectura" on public.ranked_profiles;
create policy "ranked_profiles_lectura"
  on public.ranked_profiles for select
  using (true);

drop policy if exists "ranked_matches_lectura" on public.ranked_matches;
create policy "ranked_matches_lectura"
  on public.ranked_matches for select
  using (auth.uid() = uid);

-- Las escrituras directas quedan prohibidas: solo las funciones security definer.
drop policy if exists "ranked_profiles_escritura" on public.ranked_profiles;
drop policy if exists "ranked_matches_escritura" on public.ranked_matches;

create or replace view public.ranked_leaderboard as
select
  row_number() over (order by elo desc, victorias desc, actualizado_en asc) as pos,
  id,
  nombre,
  elo,
  elo_pico,
  temporada,
  victorias,
  derrotas
from public.ranked_profiles;

create or replace function public.ranked_division(p_elo integer)
returns text
language sql
immutable
as $$
  select case
    when p_elo >= 2100 then 'Leyenda'
    when p_elo >= 1850 then 'Maestro'
    when p_elo >= 1600 then 'Diamante'
    when p_elo >= 1350 then 'Platino'
    when p_elo >= 1100 then 'Oro'
    when p_elo >= 850 then 'Plata'
    else 'Bronce'
  end;
$$;

create or replace function public.ranked_my_profile()
returns public.ranked_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  perfil public.ranked_profiles;
begin
  if auth.uid() is null then
    raise exception 'Se requiere sesión anónima';
  end if;
  insert into public.ranked_profiles (id, nombre)
  values (auth.uid(), 'TENISTA')
  on conflict (id) do nothing;
  select * into perfil from public.ranked_profiles where id = auth.uid();
  return perfil;
end;
$$;

create or replace function public.ranked_apply_result(
  p_nombre text,
  p_rival text,
  p_elo_rival integer,
  p_gano boolean,
  p_marcador text,
  p_temporada text default '2027-T1'
)
returns public.ranked_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  perfil public.ranked_profiles;
  k integer;
  esperado double precision;
  delta integer;
  nuevo_elo integer;
  partidas integer;
begin
  if auth.uid() is null then
    raise exception 'Se requiere sesión anónima';
  end if;
  if p_elo_rival < 0 or p_elo_rival > 6000 then
    raise exception 'ELO rival inválido';
  end if;
  if p_marcador is null or length(p_marcador) > 32 then
    raise exception 'Marcador inválido';
  end if;

  insert into public.ranked_profiles (id, nombre, temporada)
  values (auth.uid(), left(coalesce(nullif(p_nombre, ''), 'TENISTA'), 20), p_temporada)
  on conflict (id) do nothing;

  select * into perfil from public.ranked_profiles where id = auth.uid() for update;

  -- Reinicio suave de temporada.
  if perfil.temporada <> p_temporada then
    perfil.elo := greatest(0, round(1000 + (perfil.elo - 1000) * 0.5));
    perfil.racha := 0;
    perfil.temporada := p_temporada;
  end if;

  partidas := perfil.victorias + perfil.derrotas;
  k := case when partidas < 10 then 40 else 32 end;
  esperado := 1.0 / (1.0 + power(10.0, (p_elo_rival - perfil.elo) / 400.0));
  delta := round(k * ((case when p_gano then 1.0 else 0.0 end) - esperado));
  nuevo_elo := greatest(0, least(6000, perfil.elo + delta));
  delta := nuevo_elo - perfil.elo;

  update public.ranked_profiles set
    nombre = left(coalesce(nullif(p_nombre, ''), nombre), 20),
    elo = nuevo_elo,
    elo_pico = greatest(elo_pico, nuevo_elo),
    victorias = victorias + case when p_gano then 1 else 0 end,
    derrotas = derrotas + case when p_gano then 0 else 1 end,
    racha = case
      when p_gano then case when racha >= 0 then racha + 1 else 1 end
      else case when racha <= 0 then racha - 1 else -1 end
    end,
    actualizado_en = now()
  where id = auth.uid()
  returning * into perfil;

  insert into public.ranked_matches (uid, rival, elo_rival, gano, delta_elo, marcador, division)
  values (auth.uid(), left(p_rival, 40), p_elo_rival, p_gano, delta, left(p_marcador, 32), public.ranked_division(perfil.elo));

  return perfil;
end;
$$;

revoke all on function public.ranked_my_profile() from public;
revoke all on function public.ranked_apply_result(text, text, integer, boolean, text, text) from public;
grant execute on function public.ranked_my_profile() to authenticated;
grant execute on function public.ranked_apply_result(text, text, integer, boolean, text, text) to authenticated;

-- Nota honesta: estas funciones validan identidad y formato, pero el cliente
-- sigue diciendo si ganó. Para anti-trampas fuerte, mueve la validación del
-- resultado a una Edge Function que simule el partido con los inputs.
