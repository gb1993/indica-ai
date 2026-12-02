-- One-time cleanup of the 20 recommendations verified in the supplied query
-- result: 7 by Nique (Dominique) and 13 by Raoni. Keep this exact ID list so
-- recommendations added after the review are not included in the cleanup.
do $$
declare
  target_group_id constant uuid := '6720a48b-c55e-4211-976a-9296d25601ac';
  author_ids constant uuid[] := array[
    '10ee9c62-83d3-4a15-a462-cc122072bc4e'::uuid, -- Nique
    '46625e2c-7ff8-4db3-9208-910b1a47ef2f'::uuid  -- Raoni
  ];
  removed_count integer;
begin
  -- Fresh installations and test databases do not contain this production group.
  if not exists (select 1 from public.groups where id = target_group_id) then
    return;
  end if;

  -- Keep the unrated check stable during this cleanup.
  -- These locks also prevent a concurrent first rating from being deleted.
  lock table public.contents, public.content_ratings in share row exclusive mode;

  delete from public.contents c
  where c.group_id = target_group_id
    and c.created_by = any(author_ids)
    and c.id in (
      'fe52e3f3-8e0b-42fa-8662-b85cd2189b7f', -- A Boca do Diabo
      '779403f6-920d-41e3-a887-ab23567776aa', -- Era Uma Vez em… Hollywood
      '57177347-75eb-412f-8b43-781af1ef197f', -- Fenômenos Paranormais
      '8e93e15e-e09d-4b8a-a876-621bc649852f', -- Fragmentado
      '62c72761-67a1-4e81-bf13-6d11041252e2', -- Fuja
      'e836bee8-e493-4627-a295-f24103a3221c', -- Quarentena
      '5e907519-5ec6-49c6-9ebd-b89105089823', -- Rua Cloverfield, 10
      'c714ef93-1a9c-4f0c-9e0c-5351959df28e', -- À Prova de Morte
      '2b76b26d-a3cf-461b-8d54-0b5bc6fbb49c', -- Cães de Aluguel
      'fe5787e7-4a8a-4a31-be1a-167acff82c5f', -- Com a Bola Toda
      'ceeeccc4-68ae-44f0-beb1-ee9f8fd988e1', -- Entre o Céu e o Inferno
      '3398fc3e-ba85-4bbd-8130-aff2d4cf6798', -- Gattaca: A Experiência Genética
      '554b5ab7-6403-41ae-98df-9ac5a3177440', -- Jackie Brown
      'fd00d939-1292-4101-86c8-4e565923dc7d', -- Monster: Desejo Assassino
      '3c5eebc6-93d0-43ff-b08d-8e2e8dff1e3a', -- O Nome do Jogo
      '0b584d77-e40b-4ab4-8518-25ad750a3958', -- O Profissional
      '82336877-e38c-49c8-97b3-64b41b110dc9', -- Os Piratas do Rock
      '32335f2a-546a-44a5-a790-d7d75db84963', -- Pulp Fiction: Tempo de Violência
      '695aec7a-3b2d-4577-a89b-b73bf8ec8a72', -- Sin City: A Cidade do Pecado
      '7503af23-d829-4bae-b9a1-dc7945449bf1'  -- Snatch: Porcos e Diamantes
    )
    and c.type = 'movie'
    and c.status = 'pending'
    and c.completed_at is null
    and c.completed_by is null
    and not exists (
      select 1 from public.content_ratings r where r.content_id = c.id
    );

  get diagnostics removed_count = row_count;
  raise notice 'Removed % reviewed pending, unrated movies by Nique and Raoni from group %.',
    removed_count, target_group_id;
end;
$$;
