-- MEDDOC — base de usuários, perfis e permissões (regras do MEDGES) + tabelas da Gestão de Documentos.
CREATE TYPE public.app_role AS ENUM ('admin','gestao','alta_direcao','colaborador','analista','gerente','adm_ti');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL, full_name text, avatar_url text, area text,
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX profiles_email_idx ON public.profiles (lower(email));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX user_roles_exclusive_director ON public.user_roles(role) WHERE role='alta_direcao';

CREATE TABLE public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL, module text NOT NULL,
  allowed boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, module)
);
GRANT SELECT, UPDATE ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE, full_name text NOT NULL,
  cargo text NOT NULL DEFAULT '', setor text NOT NULL DEFAULT '',
  role public.app_role NOT NULL DEFAULT 'colaborador',
  active boolean NOT NULL DEFAULT true, revoked boolean NOT NULL DEFAULT false,
  linked_user_id uuid, updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_registrations TO authenticated;
GRANT ALL ON public.user_registrations TO service_role;
ALTER TABLE public.user_registrations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL, title text NOT NULL, body text,
  read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC);
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL, record_id uuid, user_id uuid, user_email text,
  action text NOT NULL, changes jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON public.audit_log(created_at DESC);
CREATE INDEX audit_log_user_idx ON public.audit_log(user_id);
GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Conta única do perfil Diretor (um só lugar para alterar).
CREATE FUNCTION public.director_email() RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT 'fabiola@pharmedice.com.br'::text $$;

CREATE FUNCTION public.is_active_user(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.id
  WHERE p.id=_uid AND p.active AND lower(split_part(p.email,'@',2))='pharmedice.com.br'
    AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = lower(p.email));
$$;
CREATE FUNCTION public.is_corporate() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT lower(split_part(coalesce(auth.jwt()->>'email',''),'@',2)) = 'pharmedice.com.br' AND public.is_active_user(auth.uid())
$$;
-- Consulta de perfil vinculada à sessão: ninguém sonda o perfil de outra pessoa.
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (auth.uid() IS NULL OR _user_id = auth.uid()) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
-- Uso interno das regras (não exposto aos usuários).
CREATE FUNCTION public.is_director(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role='alta_direcao')
$$;
CREATE FUNCTION public.has_permission(_uid uuid, _module text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (auth.uid() IS NULL OR _uid = auth.uid()) AND public.is_active_user(_uid) AND (
  (_module IN ('usuarios','acessos') AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role IN ('admin','alta_direcao')))
  OR EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.role_permissions rp ON rp.role=ur.role
    WHERE ur.user_id=_uid AND rp.module=_module AND rp.allowed));
$$;
CREATE FUNCTION public.access_can_manage_user(_target uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_corporate() AND public.has_permission(auth.uid(),'usuarios')
 AND (public.is_director(auth.uid()) OR NOT public.is_director(_target));
$$;
CREATE FUNCTION public.access_can_edit_role(_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_corporate() AND public.has_permission(auth.uid(),'acessos')
 AND (public.has_role(auth.uid(),'alta_direcao') OR
   (_role<>'alta_direcao' AND (public.has_role(auth.uid(),'admin') OR NOT public.has_role(auth.uid(),_role))));
$$;
CREATE FUNCTION public.access_control_rule_version() RETURNS integer LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT CASE WHEN public.is_corporate() THEN 2 ELSE 0 END;
$$;
REVOKE ALL ON FUNCTION public.director_email(), public.is_active_user(uuid), public.is_corporate(), public.has_role(uuid,public.app_role), public.is_director(uuid), public.has_permission(uuid,text), public.access_can_manage_user(uuid), public.access_can_edit_role(public.app_role), public.access_control_rule_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.director_email(), public.is_active_user(uuid), public.is_corporate(), public.has_role(uuid,public.app_role), public.has_permission(uuid,text), public.access_can_manage_user(uuid), public.access_can_edit_role(public.app_role), public.access_control_rule_version() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_director(uuid) TO service_role;

-- Políticas de acesso
CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated USING (public.is_corporate());
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() AND public.is_corporate()) WITH CHECK (id = auth.uid() AND public.is_corporate());
CREATE POLICY "profiles admin update" ON public.profiles FOR UPDATE TO authenticated USING (public.access_can_manage_user(id)) WITH CHECK (public.access_can_manage_user(id));
CREATE POLICY "roles read own or admin" ON public.user_roles FOR SELECT TO authenticated USING (public.is_corporate() AND (user_id = auth.uid() OR public.has_permission(auth.uid(),'usuarios')));
CREATE POLICY "roles admin insert" ON public.user_roles FOR INSERT TO authenticated
 WITH CHECK (user_id<>auth.uid() AND public.access_can_manage_user(user_id)
   AND (role<>'alta_direcao' OR public.has_role(auth.uid(),'alta_direcao'))
   AND (role<>'admin' OR public.has_role(auth.uid(),'alta_direcao') OR public.has_role(auth.uid(),'admin')));
CREATE POLICY "roles admin delete" ON public.user_roles FOR DELETE TO authenticated USING (user_id<>auth.uid() AND public.access_can_manage_user(user_id));
CREATE POLICY "perm read" ON public.role_permissions FOR SELECT TO authenticated USING (public.is_corporate());
CREATE POLICY "perm update" ON public.role_permissions FOR UPDATE TO authenticated
 USING (public.access_can_edit_role(role))
 WITH CHECK (public.access_can_edit_role(role) AND (public.has_role(auth.uid(),'alta_direcao') OR NOT public.has_role(auth.uid(),role)));
CREATE POLICY "registrations read" ON public.user_registrations FOR SELECT TO authenticated USING ((SELECT public.is_corporate()) AND public.has_permission((SELECT auth.uid()),'usuarios'));
CREATE POLICY "notif own read" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_corporate());
CREATE POLICY "notif own update" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.is_corporate()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "notif own delete" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid() AND public.is_corporate());
CREATE POLICY "audit read" ON public.audit_log FOR SELECT TO authenticated USING (public.is_corporate() AND public.has_permission(auth.uid(),'acessos'));

-- Trilha de auditoria
CREATE FUNCTION public.audit_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE diff jsonb := '{}'::jsonb; k text; o jsonb; n jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN o := to_jsonb(old); n := NULL; ELSE n := to_jsonb(new); o := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(old) ELSE NULL END; END IF;
  IF TG_OP = 'UPDATE' THEN
    FOR k IN SELECT jsonb_object_keys(n) LOOP
      IF k NOT IN ('updated_at') AND (o->k) IS DISTINCT FROM (n->k) THEN
        diff := diff || jsonb_build_object(k, jsonb_build_object('de', o->k, 'para', n->k));
      END IF;
    END LOOP;
    IF diff = '{}'::jsonb THEN RETURN new; END IF;
  ELSIF TG_OP = 'INSERT' THEN diff := n; ELSE diff := o; END IF;
  INSERT INTO public.audit_log(table_name, record_id, user_id, user_email, action, changes)
  VALUES (TG_TABLE_NAME, coalesce(n->>'id', o->>'id')::uuid, auth.uid(), auth.jwt()->>'email', TG_OP, diff);
  RETURN coalesce(new, old);
END; $$;
CREATE FUNCTION public.record_platform_activity(p_action text, p_module text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_corporate() THEN RETURN; END IF;
  IF p_action NOT IN ('acesso_modulo','entrada','saida') THEN RAISE EXCEPTION 'Ação inválida'; END IF;
  IF p_module NOT IN ('plataforma','documentos','administracao') THEN RAISE EXCEPTION 'Módulo inválido'; END IF;
  INSERT INTO public.audit_log(table_name, record_id, user_id, user_email, action, changes)
  VALUES (p_module, NULL, auth.uid(), auth.jwt()->>'email', p_action, '{}'::jsonb);
END; $$;
REVOKE ALL ON FUNCTION public.audit_trigger(), public.record_platform_activity(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_platform_activity(text,text) TO authenticated;

-- Travas de hierarquia: valem também para gravações diretas, não só pela tela.
CREATE FUNCTION public.guard_profile_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RETURN new; END IF;
 IF new.id IS DISTINCT FROM old.id THEN RAISE EXCEPTION 'Não é permitido alterar a identificação do usuário' USING ERRCODE='42501'; END IF;
 IF public.is_director(old.id) AND NOT public.is_director(auth.uid()) THEN
  RAISE EXCEPTION 'Somente o Diretor pode controlar usuários com o perfil Diretor' USING ERRCODE='42501';
 END IF;
 IF NOT public.has_permission(auth.uid(),'usuarios') AND (new.active, new.area, new.email) IS DISTINCT FROM (old.active, old.area, old.email) THEN
  RAISE EXCEPTION 'Somente administradores alteram situação e setor do usuário' USING ERRCODE='42501';
 END IF;
 IF new.id = auth.uid() AND NOT new.active THEN RAISE EXCEPTION 'Você não pode inativar o próprio usuário' USING ERRCODE='42501'; END IF;
 RETURN new;
END; $$;
CREATE TRIGGER guard_profile_update BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_update();

CREATE FUNCTION public.guard_user_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target uuid; actor uuid:=auth.uid();
BEGIN
 IF TG_OP<>'DELETE' AND new.role='alta_direcao' AND NOT EXISTS (
   SELECT 1 FROM auth.users u WHERE u.id=new.user_id AND lower(u.email)=public.director_email()
     AND (u.email_confirmed_at IS NOT NULL OR (coalesce(u.raw_app_meta_data->>'provider','')='google'
       AND lower(coalesce(u.raw_user_meta_data->>'email_verified',''))='true'))) THEN
  RAISE EXCEPTION 'O perfil Diretor é exclusivo de %', public.director_email() USING ERRCODE='42501';
 END IF;
 -- Sem usuário na sessão: criação de conta e operações administrativas do banco.
 IF actor IS NULL THEN
  IF TG_OP='DELETE' THEN RETURN old; END IF;
  RETURN new;
 END IF;
 IF TG_OP='DELETE' THEN target:=old.user_id; ELSE target:=new.user_id; END IF;
 IF TG_OP='UPDATE' AND new.user_id IS DISTINCT FROM old.user_id THEN
  RAISE EXCEPTION 'Não é permitido transferir o perfil para outro usuário' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.profiles WHERE id=target FOR UPDATE;
 IF target=actor OR NOT public.access_can_manage_user(target) THEN
  RAISE EXCEPTION 'Sem permissão para alterar o perfil deste usuário' USING ERRCODE='42501';
 END IF;
 IF TG_OP<>'DELETE' AND new.role='alta_direcao' AND NOT public.is_director(actor) THEN
  RAISE EXCEPTION 'Somente o Diretor pode atribuir o perfil Diretor' USING ERRCODE='42501';
 END IF;
 IF TG_OP<>'DELETE' AND new.role='admin' AND NOT (public.is_director(actor) OR public.has_role(actor,'admin')) THEN
  RAISE EXCEPTION 'Somente Diretor ou ADM Plataforma podem atribuir este perfil' USING ERRCODE='42501';
 END IF;
 IF TG_OP='DELETE' THEN RETURN old; END IF;
 RETURN new;
END; $$;
CREATE TRIGGER guard_user_role BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.guard_user_role();

CREATE FUNCTION public.validate_role_permission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF (new.role,new.module) IS DISTINCT FROM (old.role,old.module) THEN
  RAISE EXCEPTION 'Não é permitido alterar o perfil ou o módulo' USING ERRCODE='42501';
 END IF;
 IF auth.uid() IS NOT NULL AND new.allowed IS DISTINCT FROM old.allowed AND NOT public.access_can_edit_role(new.role) THEN
  RAISE EXCEPTION 'Sem permissão para alterar os acessos deste perfil' USING ERRCODE='42501';
 END IF;
 IF new.role IN ('admin','alta_direcao') AND new.module IN ('usuarios','acessos') AND NOT new.allowed THEN
  RAISE EXCEPTION 'O controle de usuários e acessos do Diretor e ADM Plataforma é fixo' USING ERRCODE='42501';
 END IF;
 -- Ninguém amplia os acessos do próprio perfil (exceto o Diretor).
 IF auth.uid() IS NOT NULL AND new.allowed AND NOT old.allowed AND NOT public.has_role(auth.uid(),'alta_direcao') THEN
  IF public.has_role(auth.uid(),new.role) THEN
   RAISE EXCEPTION 'Não é permitido ampliar os acessos do próprio perfil' USING ERRCODE='42501';
  END IF;
  IF new.module IN ('usuarios','acessos') AND NOT public.has_role(auth.uid(),'admin') THEN
   RAISE EXCEPTION 'Somente Diretor ou ADM Plataforma concedem controle de usuários e acessos' USING ERRCODE='42501';
  END IF;
 END IF;
 new.updated_at:=now();
 RETURN new;
END; $$;
CREATE TRIGGER role_permissions_validate BEFORE UPDATE ON public.role_permissions FOR EACH ROW EXECUTE FUNCTION public.validate_role_permission();
CREATE TRIGGER role_permissions_audit AFTER UPDATE ON public.role_permissions FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
CREATE TRIGGER user_roles_audit AFTER INSERT OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();
CREATE TRIGGER profiles_audit AFTER UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

CREATE FUNCTION public.registration_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END; $$;
CREATE TRIGGER registration_touch BEFORE UPDATE ON public.user_registrations FOR EACH ROW EXECUTE FUNCTION public.registration_touch();
REVOKE ALL ON FUNCTION public.guard_profile_update(), public.guard_user_role(), public.validate_role_permission(), public.registration_touch() FROM PUBLIC, anon, authenticated;

-- Edição de usuário em uma única transação.
CREATE FUNCTION public.admin_update_user(_id uuid,_full_name text,_area text,_active boolean,_role public.app_role) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=_id FOR UPDATE;
 IF NOT public.access_can_manage_user(_id) OR (_role='alta_direcao' AND NOT public.has_role(auth.uid(),'alta_direcao')) THEN
  RAISE EXCEPTION 'Sem permissão para editar este usuário ou atribuir o perfil Diretor' USING ERRCODE='42501';
 END IF;
 IF _id=auth.uid() AND (NOT _active OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_id AND role=_role)) THEN
  RAISE EXCEPTION 'Você não pode inativar ou alterar o próprio perfil' USING ERRCODE='42501';
 END IF;
 UPDATE public.profiles SET full_name=nullif(btrim(_full_name),''),area=nullif(btrim(_area),''),active=_active WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 IF _id<>auth.uid() THEN
  INSERT INTO public.user_roles(user_id,role) VALUES (_id,_role) ON CONFLICT(user_id,role) DO NOTHING;
  DELETE FROM public.user_roles WHERE user_id=_id AND role<>_role;
 END IF;
END; $$;

CREATE FUNCTION public.meddoc_save_user(_email text,_full_name text,_role public.app_role,_active boolean,_user_id uuid DEFAULT NULL,_registration_id uuid DEFAULT NULL,_cargo text DEFAULT '',_setor text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e text:=lower(btrim(_email)); target uuid; reg public.user_registrations; result uuid; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR NOT public.is_corporate() OR NOT public.has_permission(actor,'usuarios') THEN RAISE EXCEPTION 'Acesso não autorizado' USING ERRCODE='42501'; END IF;
 IF e IS NULL OR e !~ '^[^@[:space:]]+@pharmedice[.]com[.]br$' THEN RAISE EXCEPTION 'Use um e-mail @pharmedice.com.br'; END IF;
 IF _full_name IS NULL OR length(btrim(_full_name))=0 OR length(btrim(_full_name))>120 OR _active IS NULL OR _role IS NULL THEN RAISE EXCEPTION 'Informe nome, perfil e situação válidos'; END IF;
 IF _cargo IS NULL OR length(btrim(_cargo))>200 THEN RAISE EXCEPTION 'Informe um cargo com até 200 caracteres'; END IF;
 IF _setor IS NULL OR length(btrim(_setor))>120 THEN RAISE EXCEPTION 'Informe um setor com até 120 caracteres'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(e,0));
 IF _registration_id IS NOT NULL THEN
  SELECT * INTO reg FROM public.user_registrations WHERE id=_registration_id FOR UPDATE;
  IF NOT FOUND OR reg.email<>e THEN RAISE EXCEPTION 'Cadastro não encontrado ou login alterado'; END IF;
 END IF;
 SELECT id INTO target FROM public.profiles WHERE lower(email)=e FOR UPDATE;
 IF _user_id IS NOT NULL AND target IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Usuário não encontrado ou login alterado'; END IF;
 IF target IS NOT NULL THEN
  IF public.is_director(target) AND NOT public.is_director(actor) THEN RAISE EXCEPTION 'Somente a Diretora controla este usuário' USING ERRCODE='42501'; END IF;
  IF public.is_director(target) AND (_role<>'alta_direcao' OR NOT _active OR e<>public.director_email()) THEN RAISE EXCEPTION 'O acesso da Diretora é protegido' USING ERRCODE='42501'; END IF;
 END IF;
 IF _role='alta_direcao' AND (target IS NULL OR e<>public.director_email() OR NOT public.is_director(target) OR NOT public.is_director(actor)) THEN RAISE EXCEPTION 'Não é permitido atribuir Diretor' USING ERRCODE='42501'; END IF;
 IF _role='admin' AND NOT (public.is_director(actor) OR public.has_role(actor,'admin')) THEN RAISE EXCEPTION 'Somente Diretor ou ADM Plataforma podem atribuir este perfil' USING ERRCODE='42501'; END IF;
 IF target IS NOT NULL THEN PERFORM public.admin_update_user(target,btrim(_full_name),btrim(_setor),_active,_role); END IF;
 INSERT INTO public.user_registrations(email,full_name,cargo,setor,role,active,revoked,linked_user_id,updated_by)
 VALUES(e,btrim(_full_name),btrim(_cargo),btrim(_setor),_role,_active,false,target,actor)
 ON CONFLICT(email) DO UPDATE SET full_name=excluded.full_name,cargo=excluded.cargo,setor=excluded.setor,role=excluded.role,active=excluded.active,revoked=false,linked_user_id=excluded.linked_user_id,updated_by=excluded.updated_by RETURNING id INTO result;
 RETURN result;
END; $$;

CREATE FUNCTION public.meddoc_remove_user(_email text,_user_id uuid DEFAULT NULL,_registration_id uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e text:=lower(btrim(_email)); target public.profiles; reg public.user_registrations; selected_role public.app_role; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR NOT public.is_corporate() OR NOT public.has_permission(actor,'usuarios') THEN RAISE EXCEPTION 'Acesso não autorizado' USING ERRCODE='42501'; END IF;
 IF e IS NULL OR e !~ '^[^@[:space:]]+@pharmedice[.]com[.]br$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(e,0));
 SELECT * INTO target FROM public.profiles WHERE lower(email)=e FOR UPDATE;
 IF _user_id IS NOT NULL AND target.id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 SELECT * INTO reg FROM public.user_registrations WHERE email=e FOR UPDATE;
 IF _registration_id IS NOT NULL AND reg.id IS DISTINCT FROM _registration_id THEN RAISE EXCEPTION 'Cadastro não encontrado'; END IF;
 IF target.id IS NULL AND reg.id IS NULL THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 IF e=public.director_email() OR target.id=actor OR (target.id IS NOT NULL AND public.is_director(target.id)) THEN RAISE EXCEPTION 'Não é permitido excluir este acesso' USING ERRCODE='42501'; END IF;
 IF target.id IS NOT NULL THEN
  SELECT role INTO selected_role FROM public.user_roles WHERE user_id=target.id ORDER BY CASE WHEN role='admin' THEN 0 ELSE 1 END LIMIT 1;
  IF selected_role='admin' AND NOT (public.is_director(actor) OR public.has_role(actor,'admin')) THEN RAISE EXCEPTION 'Acesso não autorizado' USING ERRCODE='42501'; END IF;
  UPDATE public.profiles SET active=false WHERE id=target.id;
 END IF;
 INSERT INTO public.user_registrations(email,full_name,role,active,revoked,linked_user_id,updated_by)
 VALUES(e,coalesce(target.full_name,reg.full_name,e),coalesce(selected_role,reg.role,'colaborador'),false,true,target.id,actor)
 ON CONFLICT(email) DO UPDATE SET active=false,revoked=true,updated_by=excluded.updated_by;
END; $$;
REVOKE ALL ON FUNCTION public.admin_update_user(uuid,text,text,boolean,public.app_role), public.meddoc_save_user(text,text,public.app_role,boolean,uuid,uuid,text,text), public.meddoc_remove_user(text,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid,text,text,boolean,public.app_role), public.meddoc_save_user(text,text,public.app_role,boolean,uuid,uuid,text,text), public.meddoc_remove_user(text,uuid,uuid) TO authenticated, service_role;

-- Criação de conta: só e-mail corporativo verificado; perfil vem do pré-cadastro.
CREATE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE registration public.user_registrations; chosen public.app_role;
BEGIN
 IF lower(split_part(coalesce(new.email,''),'@',2))<>'pharmedice.com.br' THEN RAISE EXCEPTION 'Acesso permitido somente para e-mails @pharmedice.com.br'; END IF;
 IF new.email_confirmed_at IS NULL AND NOT (
      coalesce(new.raw_app_meta_data->>'provider','')='google'
      AND lower(coalesce(new.raw_user_meta_data->>'email_verified',''))='true'
    ) THEN
  RAISE EXCEPTION 'E-mail corporativo não confirmado';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(lower(new.email),0));
 SELECT * INTO registration FROM public.user_registrations WHERE email=lower(new.email) FOR UPDATE;
 IF registration.revoked THEN RAISE EXCEPTION 'Acesso excluído. Procure a administração da plataforma'; END IF;
 IF lower(new.email)=public.director_email() AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role='alta_direcao') THEN
  chosen:='alta_direcao';
 ELSE
  IF registration.role='alta_direcao' THEN RAISE EXCEPTION 'Não é permitido atribuir Diretor'; END IF;
  chosen:=coalesce(registration.role,'colaborador');
 END IF;
 INSERT INTO public.profiles(id,email,full_name,avatar_url,area,active)
 VALUES(new.id,new.email,coalesce(registration.full_name,new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'),new.raw_user_meta_data->>'avatar_url',nullif(registration.setor,''),coalesce(registration.active,true));
 INSERT INTO public.user_roles(user_id,role) VALUES(new.id,chosen);
 IF registration.id IS NOT NULL THEN UPDATE public.user_registrations SET linked_user_id=new.id WHERE id=registration.id; END IF;
 RETURN new;
END; $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Matriz de acessos por perfil (padrão do MEDGES para os módulos do MEDDOC).
INSERT INTO public.role_permissions(role, module, allowed)
SELECT r.role, m.module,
  CASE
    WHEN r.role::text IN ('admin','alta_direcao') THEN true
    WHEN m.module IN ('usuarios','acessos','ged_admin') THEN false
    WHEN m.module IN ('ged_ver','ged_aprovar') THEN true
    ELSE r.role::text IN ('gestao','gerente','analista') END
FROM unnest(enum_range(NULL::public.app_role)) AS r(role)
CROSS JOIN unnest(ARRAY['usuarios','acessos','ged_ver','ged_criar','ged_aprovar','ged_relatorios','ged_admin']) AS m(module);

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- ===== Gestão de Documentos (GED) — tabelas =====
CREATE TABLE public.ged_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE CHECK (btrim(name)<>''), description text,
  content text NOT NULL DEFAULT '', variables jsonb NOT NULL DEFAULT '[]', active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ged_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK (btrim(name)<>''), description text,
  parent_id uuid REFERENCES public.ged_categories(id) ON DELETE RESTRICT,
  template_id uuid REFERENCES public.ged_templates(id) ON DELETE SET NULL,
  retention_days integer CHECK (retention_days IS NULL OR retention_days >= 0),
  review_interval_days integer CHECK (review_interval_days IS NULL OR review_interval_days > 0),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(parent_id, name)
);
CREATE TABLE public.ged_category_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid NOT NULL REFERENCES public.ged_categories(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name)<>''), type text NOT NULL CHECK (type IN ('texto','numero','data','lista','booleano')),
  required boolean NOT NULL DEFAULT false, validation_rule text, options jsonb NOT NULL DEFAULT '[]', position integer NOT NULL DEFAULT 0,
  UNIQUE(category_id, name)
);
CREATE TABLE public.ged_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL CHECK (btrim(title)<>''),
  category_id uuid NOT NULL REFERENCES public.ged_categories(id) ON DELETE RESTRICT,
  template_id uuid REFERENCES public.ged_templates(id) ON DELETE SET NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','em_revisao','pendente_aprovacao','reprovado','aguardando_assinatura','publicado','arquivado','descartado')),
  confidentiality text NOT NULL CHECK (confidentiality IN ('publico','interno','confidencial','restrito')),
  review_date date, published_version_id uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), archived_at timestamptz
);
CREATE TABLE public.ged_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number > 0), file_path text NOT NULL UNIQUE, file_name text NOT NULL,
  mime_type text, size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  status text NOT NULL DEFAULT 'enviando' CHECK (status IN ('enviando','rascunho','pendente_aprovacao','reprovado','aguardando_assinatura','publicado','substituida')),
  is_published boolean NOT NULL DEFAULT false, reason text, author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ocr_content text, file_sha256 text, created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz,
  UNIQUE(document_id, version_number)
);
ALTER TABLE public.ged_documents ADD CONSTRAINT ged_documents_published_version_fk FOREIGN KEY (published_version_id) REFERENCES public.ged_document_versions(id) ON DELETE SET NULL;
CREATE TABLE public.ged_document_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES public.ged_category_attributes(id) ON DELETE RESTRICT,
  value text NOT NULL DEFAULT '', UNIQUE(document_id, attribute_id)
);
CREATE TABLE public.ged_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.ged_document_versions(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT, current_step integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('em_andamento','aprovado','reprovado','cancelado')),
  requires_signature boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE TABLE public.ged_workflow_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workflow_id uuid NOT NULL REFERENCES public.ged_workflows(id) ON DELETE CASCADE,
  step_order integer NOT NULL CHECK (step_order > 0), name text NOT NULL, responsible_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  deadline timestamptz, status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','pendente','aprovado','reprovado')),
  comments text, decided_at timestamptz, decided_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT, UNIQUE(workflow_id, step_order)
);
CREATE TABLE public.ged_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version_id uuid NOT NULL REFERENCES public.ged_document_versions(id) ON DELETE CASCADE,
  signer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT, signer_email text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','assinado','recusado')),
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT, requested_at timestamptz NOT NULL DEFAULT now(),
  signed_at timestamptz, signature_hash text, statement text, UNIQUE(version_id, signer_id)
);
CREATE TABLE public.ged_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE CHECK (btrim(name)<>''), description text, department text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ged_group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.ged_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(group_id,user_id)
);
CREATE TABLE public.ged_category_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid NOT NULL REFERENCES public.ged_categories(id) ON DELETE CASCADE,
  group_id uuid REFERENCES public.ged_groups(id) ON DELETE CASCADE, user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  can_read boolean NOT NULL DEFAULT true, can_edit boolean NOT NULL DEFAULT false, can_approve boolean NOT NULL DEFAULT false,
  can_download boolean NOT NULL DEFAULT true, can_share boolean NOT NULL DEFAULT false, can_admin boolean NOT NULL DEFAULT false, can_dispose boolean NOT NULL DEFAULT false,
  CHECK ((group_id IS NULL) <> (user_id IS NULL))
);
CREATE UNIQUE INDEX ged_permission_user_unique ON public.ged_category_permissions(category_id,user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX ged_permission_group_unique ON public.ged_category_permissions(category_id,group_id) WHERE group_id IS NOT NULL;
CREATE TABLE public.ged_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.ged_document_versions(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE CHECK (length(token_hash)=64),
  password_hash text, expires_at timestamptz NOT NULL, created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz, allow_download boolean NOT NULL DEFAULT true
);
CREATE TABLE public.ged_share_access_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, share_id uuid REFERENCES public.ged_shares(id) ON DELETE CASCADE,
  accessed_at timestamptz NOT NULL DEFAULT now(), access_result text NOT NULL, access_origin text
);
CREATE TABLE public.ged_retention (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL UNIQUE REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  retention_days integer NOT NULL CHECK (retention_days >= 0), retention_start date NOT NULL DEFAULT CURRENT_DATE,
  retention_end date NOT NULL, disposal_status text NOT NULL DEFAULT 'em_guarda' CHECK (disposal_status IN ('em_guarda','elegivel','aprovado','descartado')),
  legal_hold boolean NOT NULL DEFAULT false, approved_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT, disposal_date timestamptz, notes text
);
CREATE TABLE public.ged_ocr_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version_id uuid NOT NULL UNIQUE REFERENCES public.ged_document_versions(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','processando','concluido','falhou','nao_suportado')),
  error_message text, processed_at timestamptz
);
CREATE TABLE public.ged_review_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES public.ged_documents(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.ged_document_versions(id) ON DELETE SET NULL, reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_date timestamptz NOT NULL DEFAULT now(), next_review_date date, status text NOT NULL, comments text
);
CREATE TABLE public.ged_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  notifications_enabled boolean NOT NULL DEFAULT true, review_alert_days integer NOT NULL DEFAULT 30 CHECK (review_alert_days BETWEEN 1 AND 365),
  approval_alert_days integer NOT NULL DEFAULT 2 CHECK (approval_alert_days BETWEEN 1 AND 90), retention_days integer NOT NULL DEFAULT 1825 CHECK (retention_days >= 0),
  auto_disposal boolean NOT NULL DEFAULT false, watermark_enabled boolean NOT NULL DEFAULT true,
  watermark_text text NOT NULL DEFAULT 'CÓPIA NÃO CONTROLADA — DOCUMENTO PENDENTE', signature_provider text NOT NULL DEFAULT 'interno',
  storage_provider text NOT NULL DEFAULT 'MEDDOC', ocr_enabled boolean NOT NULL DEFAULT true, max_upload_mb integer NOT NULL DEFAULT 50 CHECK (max_upload_mb BETWEEN 1 AND 512),
  allowed_extensions jsonb NOT NULL DEFAULT '["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","png","jpg","jpeg"]',
  integrations jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE TABLE public.ged_report_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report_type text NOT NULL CHECK (report_type IN ('acervo','aprovacoes','auditoria','conformidade')),
  frequency text NOT NULL CHECK (frequency IN ('diario','semanal','mensal')), format text NOT NULL DEFAULT 'csv' CHECK (format IN ('csv','xlsx','pdf')), recipients jsonb NOT NULL DEFAULT '[]', filters jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true, created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), last_sent_at timestamptz
);
CREATE TABLE public.ged_audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid, user_email text, document_id uuid, version_id uuid,
  action text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ged_documents_category_idx ON public.ged_documents(category_id);
CREATE INDEX ged_documents_author_idx ON public.ged_documents(author_id);
CREATE INDEX ged_documents_status_idx ON public.ged_documents(status);
CREATE INDEX ged_documents_review_idx ON public.ged_documents(review_date);
CREATE INDEX ged_versions_document_idx ON public.ged_document_versions(document_id,version_number DESC);
CREATE INDEX ged_versions_ocr_idx ON public.ged_document_versions USING gin(to_tsvector('portuguese',coalesce(ocr_content,'')));
CREATE INDEX ged_workflow_steps_responsible_idx ON public.ged_workflow_steps(responsible_id,status);
CREATE INDEX ged_signatures_signer_idx ON public.ged_signatures(signer_id,status);
CREATE INDEX ged_audit_document_idx ON public.ged_audit_logs(document_id,created_at DESC);
CREATE INDEX ged_retention_end_idx ON public.ged_retention(retention_end,disposal_status);
CREATE INDEX ged_categories_parent_idx ON public.ged_categories(parent_id);
CREATE INDEX ged_workflows_document_idx ON public.ged_workflows(document_id);
CREATE INDEX ged_workflows_version_idx ON public.ged_workflows(version_id);
CREATE INDEX ged_shares_document_idx ON public.ged_shares(document_id);
CREATE INDEX ged_share_logs_share_idx ON public.ged_share_access_logs(share_id,accessed_at DESC);
CREATE INDEX ged_group_members_user_idx ON public.ged_group_members(user_id);
CREATE INDEX ged_metadata_attribute_idx ON public.ged_document_metadata(attribute_id);
CREATE INDEX ged_review_history_document_idx ON public.ged_review_history(document_id);

GRANT SELECT ON public.ged_templates, public.ged_categories, public.ged_category_attributes, public.ged_documents, public.ged_document_versions,
  public.ged_document_metadata, public.ged_workflows, public.ged_workflow_steps, public.ged_signatures, public.ged_groups,
  public.ged_group_members, public.ged_category_permissions, public.ged_shares, public.ged_share_access_logs, public.ged_retention,
  public.ged_ocr_jobs, public.ged_review_history, public.ged_settings, public.ged_report_schedules, public.ged_audit_logs TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.ged_templates, public.ged_categories, public.ged_category_attributes, public.ged_groups,
  public.ged_group_members, public.ged_category_permissions, public.ged_report_schedules TO authenticated;
GRANT INSERT, UPDATE ON public.ged_settings TO authenticated;
GRANT UPDATE ON public.ged_retention TO authenticated;
GRANT ALL ON public.ged_templates, public.ged_categories, public.ged_category_attributes, public.ged_documents, public.ged_document_versions,
  public.ged_document_metadata, public.ged_workflows, public.ged_workflow_steps, public.ged_signatures, public.ged_groups,
  public.ged_group_members, public.ged_category_permissions, public.ged_shares, public.ged_share_access_logs, public.ged_retention,
  public.ged_ocr_jobs, public.ged_review_history, public.ged_settings, public.ged_report_schedules, public.ged_audit_logs TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

CREATE FUNCTION public.ged_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.is_corporate() AND public.has_permission(auth.uid(),'ged_admin')
$$;
CREATE FUNCTION public.ged_global(_module text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.is_corporate() AND public.has_permission(auth.uid(),_module)
$$;
CREATE FUNCTION public.ged_explicit_permission(_category uuid,_uid uuid,_action text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce(
    (SELECT CASE _action WHEN 'read' THEN p.can_read WHEN 'edit' THEN p.can_edit WHEN 'approve' THEN p.can_approve WHEN 'download' THEN p.can_download WHEN 'share' THEN p.can_share WHEN 'admin' THEN p.can_admin WHEN 'dispose' THEN p.can_dispose ELSE false END FROM public.ged_category_permissions p WHERE p.category_id=_category AND p.user_id=_uid),
    (SELECT bool_or(CASE _action WHEN 'read' THEN p.can_read WHEN 'edit' THEN p.can_edit WHEN 'approve' THEN p.can_approve WHEN 'download' THEN p.can_download WHEN 'share' THEN p.can_share WHEN 'admin' THEN p.can_admin WHEN 'dispose' THEN p.can_dispose ELSE false END) FROM public.ged_category_permissions p WHERE p.category_id=_category AND p.group_id IN (SELECT group_id FROM public.ged_group_members WHERE user_id=_uid)),false)
$$;
CREATE FUNCTION public.ged_has_explicit_permission(_category uuid,_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(SELECT 1 FROM public.ged_category_permissions p WHERE p.category_id=_category AND (p.user_id=_uid OR p.group_id IN (SELECT group_id FROM public.ged_group_members WHERE user_id=_uid)))
$$;
CREATE FUNCTION public.ged_can_read(_document uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.ged_global('ged_ver') AND EXISTS (SELECT 1 FROM public.ged_documents d WHERE d.id=_document AND (
    public.ged_is_admin() OR d.author_id=auth.uid() OR (public.ged_has_explicit_permission(d.category_id,auth.uid()) AND public.ged_explicit_permission(d.category_id,auth.uid(),'read'))
    OR EXISTS (SELECT 1 FROM public.ged_workflows w JOIN public.ged_workflow_steps s ON s.workflow_id=w.id WHERE w.document_id=d.id AND s.responsible_id=auth.uid())
    OR EXISTS (SELECT 1 FROM public.ged_document_versions v JOIN public.ged_signatures g ON g.version_id=v.id WHERE v.document_id=d.id AND g.signer_id=auth.uid())
    OR (NOT public.ged_has_explicit_permission(d.category_id,auth.uid()) AND d.status='publicado' AND d.confidentiality IN ('publico','interno'))))
$$;
CREATE FUNCTION public.ged_can_edit(_document uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.ged_is_admin() OR (public.ged_global('ged_criar') AND EXISTS (SELECT 1 FROM public.ged_documents d WHERE d.id=_document AND d.status<>'descartado'
    AND (d.author_id=auth.uid() OR public.ged_explicit_permission(d.category_id,auth.uid(),'edit'))))
$$;
CREATE FUNCTION public.ged_can_download(_document uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.ged_can_read(_document) AND EXISTS (SELECT 1 FROM public.ged_documents d WHERE d.id=_document AND (public.ged_is_admin() OR d.author_id=auth.uid()
    OR public.ged_explicit_permission(d.category_id,auth.uid(),'download')
    OR EXISTS(SELECT 1 FROM public.ged_workflows w JOIN public.ged_workflow_steps s ON s.workflow_id=w.id WHERE w.document_id=d.id AND s.responsible_id=auth.uid())
    OR EXISTS(SELECT 1 FROM public.ged_document_versions v JOIN public.ged_signatures g ON g.version_id=v.id WHERE v.document_id=d.id AND g.signer_id=auth.uid())
    OR (NOT public.ged_has_explicit_permission(d.category_id,auth.uid()) AND d.confidentiality IN ('publico','interno'))))
$$;
CREATE FUNCTION public.ged_can_share(_document uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.ged_is_admin() OR (public.ged_global('ged_ver') AND EXISTS (SELECT 1 FROM public.ged_documents d WHERE d.id=_document AND d.status='publicado'
    AND (d.author_id=auth.uid() OR public.ged_explicit_permission(d.category_id,auth.uid(),'share'))))
$$;
CREATE FUNCTION public.ged_version_document(_version uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT document_id FROM public.ged_document_versions WHERE id=_version
$$;
CREATE FUNCTION public.ged_path_version(_name text) RETURNS uuid LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN IF split_part(_name,'/',1)<>'ged' THEN RETURN NULL; END IF; RETURN split_part(_name,'/',2)::uuid; EXCEPTION WHEN others THEN RETURN NULL; END
$$;
REVOKE ALL ON FUNCTION public.ged_is_admin(),public.ged_global(text),public.ged_explicit_permission(uuid,uuid,text),public.ged_has_explicit_permission(uuid,uuid),public.ged_can_read(uuid),public.ged_can_edit(uuid),public.ged_can_download(uuid),public.ged_can_share(uuid),public.ged_version_document(uuid),public.ged_path_version(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ged_is_admin(),public.ged_global(text),public.ged_explicit_permission(uuid,uuid,text),public.ged_has_explicit_permission(uuid,uuid),public.ged_can_read(uuid),public.ged_can_edit(uuid),public.ged_can_download(uuid),public.ged_can_share(uuid),public.ged_version_document(uuid),public.ged_path_version(text) TO authenticated, service_role;

DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['ged_templates','ged_categories','ged_category_attributes','ged_documents','ged_document_versions','ged_document_metadata','ged_workflows','ged_workflow_steps','ged_signatures','ged_groups','ged_group_members','ged_category_permissions','ged_shares','ged_share_access_logs','ged_retention','ged_ocr_jobs','ged_review_history','ged_settings','ged_report_schedules','ged_audit_logs'] LOOP EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t); END LOOP; END $$;

CREATE POLICY "ged categories read" ON public.ged_categories FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged categories admin" ON public.ged_categories FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged attributes read" ON public.ged_category_attributes FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged attributes admin" ON public.ged_category_attributes FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged templates read" ON public.ged_templates FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged templates admin" ON public.ged_templates FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged documents read" ON public.ged_documents FOR SELECT TO authenticated USING (public.ged_can_read(id));
CREATE POLICY "ged versions read" ON public.ged_document_versions FOR SELECT TO authenticated USING (public.ged_can_read(document_id));
CREATE POLICY "ged metadata read" ON public.ged_document_metadata FOR SELECT TO authenticated USING (public.ged_can_read(document_id));
CREATE POLICY "ged workflows read" ON public.ged_workflows FOR SELECT TO authenticated USING (public.ged_can_read(document_id));
CREATE POLICY "ged steps read" ON public.ged_workflow_steps FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.ged_workflows w WHERE w.id=workflow_id AND public.ged_can_read(w.document_id)));
CREATE POLICY "ged signatures read" ON public.ged_signatures FOR SELECT TO authenticated USING (public.ged_can_read(public.ged_version_document(version_id)));
CREATE POLICY "ged retention read" ON public.ged_retention FOR SELECT TO authenticated USING (public.ged_can_read(document_id));
CREATE POLICY "ged retention admin" ON public.ged_retention FOR UPDATE TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged ocr read" ON public.ged_ocr_jobs FOR SELECT TO authenticated USING (public.ged_can_read(public.ged_version_document(version_id)));
CREATE POLICY "ged reviews read" ON public.ged_review_history FOR SELECT TO authenticated USING (public.ged_can_read(document_id));
CREATE POLICY "ged groups read" ON public.ged_groups FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged groups admin" ON public.ged_groups FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged members read" ON public.ged_group_members FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged members admin" ON public.ged_group_members FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged permissions read" ON public.ged_category_permissions FOR SELECT TO authenticated USING (public.ged_is_admin());
CREATE POLICY "ged permissions admin" ON public.ged_category_permissions FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged shares read" ON public.ged_shares FOR SELECT TO authenticated USING (public.is_corporate() AND (created_by=auth.uid() OR public.ged_is_admin()));
CREATE POLICY "ged share logs read" ON public.ged_share_access_logs FOR SELECT TO authenticated USING (public.ged_is_admin() OR (public.is_corporate() AND EXISTS (SELECT 1 FROM public.ged_shares s WHERE s.id=share_id AND s.created_by=auth.uid())));
CREATE POLICY "ged settings read" ON public.ged_settings FOR SELECT TO authenticated USING (public.ged_global('ged_ver'));
CREATE POLICY "ged settings admin" ON public.ged_settings FOR ALL TO authenticated USING (public.ged_is_admin()) WITH CHECK (public.ged_is_admin());
CREATE POLICY "ged schedules read" ON public.ged_report_schedules FOR SELECT TO authenticated USING (public.is_corporate() AND (created_by=auth.uid() OR public.ged_is_admin()));
CREATE POLICY "ged schedules write" ON public.ged_report_schedules FOR ALL TO authenticated USING (public.is_corporate() AND (created_by=auth.uid() OR public.ged_is_admin())) WITH CHECK ((created_by=auth.uid() OR public.ged_is_admin()) AND public.ged_global('ged_relatorios'));
CREATE POLICY "ged audit read" ON public.ged_audit_logs FOR SELECT TO authenticated USING (public.ged_is_admin() OR (public.ged_global('ged_relatorios') AND (document_id IS NULL OR public.ged_can_read(document_id))));