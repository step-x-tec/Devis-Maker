-- =====================================================================
--  Tests de la migration 0020 : photo unique du chantier (project_images)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/project_image.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-0000000000c1'
\set mia   '00000000-0000-0000-0000-0000000000c2'
\set q1  'a1111111-1111-4111-8111-111111111111'
\set p1  'b1111111-1111-4111-8111-111111111111'
\set png 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
\set jpg 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q=='

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test'), (:'mia', 'mia@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'enterprise' where id in (:'ta', :'tb');
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer'), (:'ta', :'mia', 'member');

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q1', :'ta', 'Villa', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000);
update public.quotes set status = 'accepted' where id = :'q1';
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p1', :'ta', :'q1', 'Villa', :'alice');

-- ---------------------------------------------------------------------
-- 1. Une seule image par chantier ; écriture et lecture selon le rôle
-- ---------------------------------------------------------------------
insert into public.project_images (project_id, tenant_id, image, created_by) values (:'p1', :'ta', :'png', :'alice');
select test.ok((select count(*) = 1 from public.project_images where project_id = :'p1'), 'propriétaire : pose la photo du chantier');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, %L, %L)$$, :'p1', :'ta', :'jpg', :'alice'),
                   'une seconde image pour le même chantier est refusée', 'project_images_pkey');
select test.affects(format($$update public.project_images set image = %L where project_id = %L$$, :'jpg', :'p1'), 1, 'remplacer la photo (mise à jour)');
select test.ok((select image like 'data:image/jpeg;%' from public.project_images where project_id = :'p1'), 'la photo a bien été remplacée');
reset role;

select test.login(:'mia');
select test.ok((select count(*) = 1 from public.project_images where project_id = :'p1'), 'membre : voit la photo');
select test.affects(format($$update public.project_images set image = %L where project_id = %L$$, :'png', :'p1'), 1, 'membre : remplace la photo');
select test.throws(format($$update public.project_images set tenant_id = %L where project_id = %L$$, :'tb', :'p1'), 'tenant_id non modifiable', 'permission denied');
select test.throws(format($$update public.project_images set project_id = %L where project_id = %L$$, :'q1', :'p1'), 'project_id non modifiable', 'permission denied');
select test.throws(format($$update public.project_images set created_by = %L where project_id = %L$$, :'mia', :'p1'), 'created_by non modifiable', 'permission denied');
reset role;

select test.login(:'vic');
select test.ok((select count(*) = 1 from public.project_images where project_id = :'p1'), 'lecteur : voit la photo');
select test.affects(format($$update public.project_images set image = %L where project_id = %L$$, :'jpg', :'p1'), 0, 'lecteur : ne remplace pas la photo');
select test.affects(format($$delete from public.project_images where project_id = %L$$, :'p1'), 0, 'lecteur : ne supprime pas la photo');
reset role;

select test.login(:'bob');
select test.ok((select count(*) = 0 from public.project_images), 'autre entreprise : ne voit pas la photo');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, %L, %L)$$, :'p1', :'ta', :'png', :'bob'),
                   'autre entreprise : n''écrit pas chez autrui', 'row-level security');
select test.affects(format($$update public.project_images set image = %L where project_id = %L$$, :'jpg', :'p1'), 0, 'autre entreprise : ne modifie pas la photo');
reset role;

-- ---------------------------------------------------------------------
-- 2. Contenu : PNG/JPEG/WebP seulement, jamais de SVG, taille bornée, signature d'auteur
-- ---------------------------------------------------------------------
select test.login(:'alice');
delete from public.project_images where project_id = :'p1';
reset role;
select test.login(:'bob');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, %L, %L)$$, :'p1', :'tb', :'png', :'bob'),
                   'autre entreprise : ne rattache pas une photo à un chantier d''autrui', 'foreign key');
reset role;
select test.login(:'alice');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', %L)$$, :'p1', :'ta', :'alice'),
                   'SVG refusé', 'project_images_image_check');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, 'https://exemple.test/a.png', %L)$$, :'p1', :'ta', :'alice'),
                   'adresse externe refusée', 'project_images_image_check');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, 'data:image/png;base64,AAAA" onerror="x', %L)$$, :'p1', :'ta', :'alice'),
                   'caractères hors base64 refusés', 'project_images_image_check');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, 'data:image/png;base64,' || repeat('A', 300000), %L)$$, :'p1', :'ta', :'alice'),
                   'image trop lourde refusée (> 300 000 caractères)', 'project_images_image_check');
select test.ok((select count(*) = 0 from public.project_images), 'aucune image invalide n''a été enregistrée');
select test.throws(format($$insert into public.project_images (project_id, tenant_id, image, created_by) values (%L, %L, %L, %L)$$, :'p1', :'ta', :'png', :'bob'),
                   'on ne signe pas une photo au nom d''un autre', 'row-level security');
reset role;

-- ---------------------------------------------------------------------
-- 3. Suppressions : tracée si directe, silencieuse en cascade
-- ---------------------------------------------------------------------
select test.login(:'mia');
insert into public.project_images (project_id, tenant_id, image, created_by) values (:'p1', :'ta', :'png', :'mia');
select test.affects(format($$delete from public.project_images where project_id = %L$$, :'p1'), 1, 'membre : retire la photo');
reset role;
-- deux retraits directs jusqu'ici (propriétaire en section 2, membre ici) : deux traces
select test.ok((select count(*) = 2 from public.audit_log where action = 'project_images.delete' and entity_id = :'p1'), 'les retraits directs sont tracés (identifiants seulement)');

select test.login(:'alice');
insert into public.project_images (project_id, tenant_id, image, created_by) values (:'p1', :'ta', :'png', :'alice');
reset role;
delete from public.projects where id = :'p1';
select test.ok(not exists (select 1 from public.project_images where project_id = :'p1'), 'supprimer le chantier supprime sa photo');
select test.ok((select count(*) = 2 from public.audit_log where action = 'project_images.delete' and entity_id = :'p1'), 'la cascade ne fait pas de bruit d''audit (toujours 2 traces)');

\echo === TESTS 0020 : PASSÉS ===
rollback;
