-- MEDDOC — Gestão de Documentos: auditoria, regras de negócio e arquivos.
CREATE FUNCTION public.ged_audit_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n jsonb; did uuid; vid uuid; email text; BEGIN
  n:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF n ? 'document_id' THEN did:=nullif(n->>'document_id','')::uuid; END IF;
  IF TG_TABLE_NAME='ged_documents' THEN did:=(n->>'id')::uuid; END IF;
  IF n ? 'version_id' THEN vid:=nullif(n->>'version_id','')::uuid; END IF;
  IF TG_TABLE_NAME='ged_document_versions' THEN vid:=(n->>'id')::uuid; END IF;
  IF did IS NULL AND vid IS NOT NULL THEN did:=public.ged_version_document(vid); END IF;
  IF TG_TABLE_NAME='ged_workflow_steps' THEN SELECT w.document_id,w.version_id INTO did,vid FROM public.ged_workflows w WHERE w.id=(n->>'workflow_id')::uuid; END IF;
  SELECT p.email INTO email FROM public.profiles p WHERE p.id=auth.uid();
  INSERT INTO public.ged_audit_logs(user_id,user_email,document_id,version_id,action,details)
  VALUES(auth.uid(),email,did,vid,TG_TABLE_NAME||'.'||lower(TG_OP),jsonb_build_object('old',CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) END,'new',CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW) END));
  RETURN NULL; END $$;
CREATE FUNCTION public.ged_audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'O histórico de auditoria é imutável'; END $$;
CREATE TRIGGER ged_audit_no_update BEFORE UPDATE OR DELETE ON public.ged_audit_logs FOR EACH ROW EXECUTE FUNCTION public.ged_audit_immutable();
CREATE TRIGGER ged_audit_no_truncate BEFORE TRUNCATE ON public.ged_audit_logs FOR EACH STATEMENT EXECUTE FUNCTION public.ged_audit_immutable();
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['ged_templates','ged_categories','ged_category_attributes','ged_documents','ged_document_versions','ged_document_metadata','ged_workflows','ged_workflow_steps','ged_signatures','ged_groups','ged_group_members','ged_category_permissions','ged_shares','ged_retention','ged_ocr_jobs','ged_review_history','ged_settings','ged_report_schedules'] LOOP
  EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.ged_audit_trigger()',t||'_audit',t);
END LOOP; END $$;
CREATE FUNCTION public.ged_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at:=now(); IF TG_TABLE_NAME='ged_settings' THEN NEW.updated_by:=auth.uid(); END IF; RETURN NEW; END $$;
CREATE TRIGGER ged_documents_touch BEFORE UPDATE ON public.ged_documents FOR EACH ROW EXECUTE FUNCTION public.ged_touch();
CREATE TRIGGER ged_templates_touch BEFORE UPDATE ON public.ged_templates FOR EACH ROW EXECUTE FUNCTION public.ged_touch();
CREATE TRIGGER ged_settings_touch BEFORE UPDATE ON public.ged_settings FOR EACH ROW EXECUTE FUNCTION public.ged_touch();

CREATE FUNCTION public.ged_validate_category() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.parent_id=NEW.id THEN RAISE EXCEPTION 'A categoria não pode ser superior a si mesma'; END IF;
  IF NEW.parent_id IS NOT NULL AND EXISTS (WITH RECURSIVE tree AS (SELECT id,parent_id FROM public.ged_categories WHERE id=NEW.parent_id UNION ALL SELECT c.id,c.parent_id FROM public.ged_categories c JOIN tree t ON c.id=t.parent_id) SELECT 1 FROM tree WHERE id=NEW.id) THEN RAISE EXCEPTION 'A hierarquia de categorias não pode formar um ciclo'; END IF;
  RETURN NEW; END $$;
CREATE TRIGGER ged_categories_validate BEFORE INSERT OR UPDATE ON public.ged_categories FOR EACH ROW EXECUTE FUNCTION public.ged_validate_category();
CREATE FUNCTION public.ged_protect_category_delete() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF EXISTS(SELECT 1 FROM public.ged_documents WHERE category_id=OLD.id) THEN RAISE EXCEPTION 'Categoria utilizada por documentos: mova os vínculos antes de excluir'; END IF; RETURN OLD; END $$;
CREATE TRIGGER ged_categories_no_used_delete BEFORE DELETE ON public.ged_categories FOR EACH ROW EXECUTE FUNCTION public.ged_protect_category_delete();
REVOKE ALL ON FUNCTION public.ged_audit_trigger(),public.ged_audit_immutable(),public.ged_touch(),public.ged_validate_category(),public.ged_protect_category_delete() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.ged_validate_metadata(_category uuid,_metadata jsonb) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE a record; v text; BEGIN
  FOR a IN SELECT * FROM public.ged_category_attributes WHERE category_id=_category LOOP
    v:=_metadata->>(a.id::text);
    IF a.required AND nullif(btrim(coalesce(v,'')),'') IS NULL THEN RAISE EXCEPTION 'Metadado obrigatório ausente: %',a.name; END IF;
    IF v IS NOT NULL AND btrim(v)<>'' THEN
      IF a.type='numero' AND v !~ '^-?[0-9]+([,.][0-9]+)?$' THEN RAISE EXCEPTION 'Metadado numérico inválido: %',a.name; END IF;
      IF a.type='data' AND v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Data inválida no metadado: %',a.name; END IF;
      IF a.type='lista' AND jsonb_array_length(a.options)>0 AND NOT a.options ? v THEN RAISE EXCEPTION 'Opção inválida no metadado: %',a.name; END IF;
      IF a.validation_rule IS NOT NULL AND v !~* a.validation_rule THEN RAISE EXCEPTION 'Formato inválido no metadado: %',a.name; END IF;
    END IF;
  END LOOP;
END $$;

CREATE FUNCTION public.ged_create_document(_input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid:=gen_random_uuid(); vid uuid:=(_input->>'version_id')::uuid; cat uuid:=(_input->>'category_id')::uuid; title text:=btrim(_input->>'title');
  path text:=_input->>'file_path'; conf text:=_input->>'confidentiality'; review date:=nullif(_input->>'review_date','')::date; interval_days integer; retention integer; settings_retention integer;
BEGIN
  IF NOT public.ged_global('ged_criar') THEN RAISE EXCEPTION 'Sem permissão para cadastrar documentos' USING ERRCODE='42501'; END IF;
  IF title='' OR cat IS NULL OR vid IS NULL OR path IS NULL OR conf NOT IN ('publico','interno','confidencial','restrito') THEN RAISE EXCEPTION 'Preencha todos os campos obrigatórios'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ged_categories WHERE id=cat) THEN RAISE EXCEPTION 'Categoria inválida'; END IF;
  IF path NOT LIKE 'ged/'||vid::text||'/%' OR nullif(_input->>'file_name','') IS NULL THEN RAISE EXCEPTION 'Caminho de arquivo inválido'; END IF;
  PERFORM public.ged_validate_metadata(cat,coalesce(_input->'metadata','{}'));
  SELECT review_interval_days,c.retention_days INTO interval_days,retention FROM public.ged_categories c WHERE id=cat;
  SELECT retention_days INTO settings_retention FROM public.ged_settings ORDER BY updated_at DESC LIMIT 1;
  IF review IS NULL AND interval_days IS NOT NULL THEN review:=CURRENT_DATE+interval_days; END IF;
  INSERT INTO public.ged_documents(id,title,category_id,template_id,author_id,confidentiality,review_date)
  VALUES(did,title,cat,nullif(_input->>'template_id','')::uuid,auth.uid(),conf,review);
  INSERT INTO public.ged_document_versions(id,document_id,version_number,file_path,file_name,mime_type,size_bytes,author_id,reason)
  VALUES(vid,did,1,path,_input->>'file_name',_input->>'mime_type',nullif(_input->>'size_bytes','')::bigint,auth.uid(),'Cadastro inicial');
  INSERT INTO public.ged_document_metadata(document_id,attribute_id,value) SELECT did,a.id,coalesce(_input->'metadata'->>a.id::text,'') FROM public.ged_category_attributes a WHERE a.category_id=cat;
  INSERT INTO public.ged_ocr_jobs(version_id) VALUES(vid);
  IF coalesce((_input->>'notify_reviewers')::boolean,false) THEN
    INSERT INTO public.notifications(user_id,title,body)
    SELECT DISTINCT uid,'Novo documento para revisão',title FROM (
      SELECT p.user_id AS uid FROM public.ged_category_permissions p WHERE p.category_id=cat AND p.can_approve AND p.user_id IS NOT NULL
      UNION SELECT gm.user_id AS uid FROM public.ged_category_permissions p JOIN public.ged_group_members gm ON gm.group_id=p.group_id WHERE p.category_id=cat AND p.can_approve
    ) recipients WHERE uid<>auth.uid();
  END IF;
  RETURN did;
END $$;

CREATE FUNCTION public.ged_create_version(_input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid:=(_input->>'document_id')::uuid; vid uuid:=(_input->>'version_id')::uuid; n integer; path text:=_input->>'file_path'; BEGIN
  IF NOT public.ged_can_edit(did) THEN RAISE EXCEPTION 'Sem permissão para criar revisão' USING ERRCODE='42501'; END IF;
  IF vid IS NULL OR path NOT LIKE 'ged/'||vid::text||'/%' OR btrim(coalesce(_input->>'reason',''))='' THEN RAISE EXCEPTION 'Informe o arquivo e a justificativa da alteração'; END IF;
  SELECT coalesce(max(version_number),0)+1 INTO n FROM public.ged_document_versions WHERE document_id=did;
  INSERT INTO public.ged_document_versions(id,document_id,version_number,file_path,file_name,mime_type,size_bytes,author_id,reason)
  VALUES(vid,did,n,path,_input->>'file_name',_input->>'mime_type',nullif(_input->>'size_bytes','')::bigint,auth.uid(),_input->>'reason');
  UPDATE public.ged_documents SET status='em_revisao' WHERE id=did;
  INSERT INTO public.ged_ocr_jobs(version_id) VALUES(vid); RETURN vid;
END $$;

CREATE FUNCTION public.ged_finalize_upload(_version uuid,_sha256 text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; n integer; BEGIN
  SELECT document_id,version_number INTO did,n FROM public.ged_document_versions WHERE id=_version AND status='enviando';
  IF did IS NULL OR NOT public.ged_can_edit(did) THEN RAISE EXCEPTION 'Versão indisponível para finalização'; END IF;
  UPDATE public.ged_document_versions SET status='rascunho',file_sha256=_sha256 WHERE id=_version;
  UPDATE public.ged_documents SET status=CASE WHEN n=1 THEN 'rascunho' ELSE 'em_revisao' END WHERE id=did;
END $$;

CREATE FUNCTION public.ged_cancel_incomplete(_version uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; n integer; BEGIN
  SELECT document_id,version_number INTO did,n FROM public.ged_document_versions WHERE id=_version AND status='enviando';
  IF did IS NULL OR NOT public.ged_can_edit(did) THEN RAISE EXCEPTION 'Versão indisponível'; END IF;
  IF n=1 THEN DELETE FROM public.ged_documents WHERE id=did; ELSE DELETE FROM public.ged_document_versions WHERE id=_version;
    UPDATE public.ged_documents d SET status=CASE WHEN d.published_version_id IS NOT NULL THEN 'publicado' ELSE 'rascunho' END WHERE d.id=did; END IF;
END $$;

CREATE FUNCTION public.ged_start_workflow(_input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE wid uuid:=gen_random_uuid(); vid uuid:=(_input->>'version_id')::uuid; did uuid; item jsonb; ord integer:=0; BEGIN
  did:=public.ged_version_document(vid);
  IF did IS NULL OR NOT public.ged_can_edit(did) THEN RAISE EXCEPTION 'Sem permissão para iniciar a aprovação' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ged_document_versions WHERE id=vid AND status IN ('rascunho','reprovado')) THEN RAISE EXCEPTION 'Somente versões em rascunho ou reprovadas podem iniciar aprovação'; END IF;
  IF EXISTS(SELECT 1 FROM public.ged_workflows WHERE version_id=vid AND status='em_andamento') THEN RAISE EXCEPTION 'Esta versão já possui um fluxo em andamento'; END IF;
  IF jsonb_array_length(coalesce(_input->'steps','[]'))=0 OR jsonb_array_length(_input->'steps')>20 THEN RAISE EXCEPTION 'Cadastre de 1 a 20 etapas'; END IF;
  INSERT INTO public.ged_workflows(id,document_id,version_id,created_by,requires_signature) VALUES(wid,did,vid,auth.uid(),coalesce((_input->>'requires_signature')::boolean,false));
  FOR item IN SELECT * FROM jsonb_array_elements(_input->'steps') LOOP ord:=ord+1;
    IF nullif(item->>'responsible_id','') IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=(item->>'responsible_id')::uuid AND active) THEN RAISE EXCEPTION 'Toda etapa precisa de um responsável ativo'; END IF;
    INSERT INTO public.ged_workflow_steps(workflow_id,step_order,name,responsible_id,deadline,status)
    VALUES(wid,ord,coalesce(nullif(btrim(item->>'name'),''),'Aprovação '||ord),(item->>'responsible_id')::uuid,nullif(item->>'deadline','')::timestamptz,CASE WHEN ord=1 THEN 'pendente' ELSE 'aguardando' END);
  END LOOP;
  UPDATE public.ged_document_versions SET status='pendente_aprovacao' WHERE id=vid; UPDATE public.ged_documents SET status='pendente_aprovacao' WHERE id=did;
  INSERT INTO public.notifications(user_id,title,body) SELECT responsible_id,'Nova aprovação documental','Você possui uma pendência na versão '||(SELECT version_number FROM public.ged_document_versions WHERE id=vid)||' do documento '||(SELECT title FROM public.ged_documents WHERE id=did) FROM public.ged_workflow_steps WHERE workflow_id=wid AND step_order=1;
  RETURN wid;
END $$;

CREATE FUNCTION public.ged_publish_version(_version uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid; title text; author uuid; cat uuid; retention integer; settings_retention integer; BEGIN
  SELECT document_id INTO did FROM public.ged_document_versions WHERE id=_version;
  IF did IS NULL OR NOT EXISTS(SELECT 1 FROM public.ged_workflows WHERE version_id=_version AND status='aprovado') THEN RAISE EXCEPTION 'A publicação exige um fluxo totalmente aprovado'; END IF;
  IF EXISTS(SELECT 1 FROM public.ged_signatures WHERE version_id=_version AND status<>'assinado') THEN RAISE EXCEPTION 'Existem assinaturas pendentes'; END IF;
  UPDATE public.ged_document_versions SET is_published=false,status='substituida' WHERE document_id=did AND is_published;
  UPDATE public.ged_document_versions SET is_published=true,status='publicado',published_at=now() WHERE id=_version;
  UPDATE public.ged_documents d SET status='publicado',published_version_id=_version WHERE d.id=did RETURNING d.title,d.author_id,d.category_id INTO title,author,cat;
  SELECT retention_days INTO retention FROM public.ged_categories WHERE id=cat;
  SELECT retention_days INTO settings_retention FROM public.ged_settings ORDER BY updated_at DESC LIMIT 1;
  INSERT INTO public.ged_retention(document_id,retention_days,retention_start,retention_end) VALUES(did,coalesce(retention,settings_retention,1825),CURRENT_DATE,CURRENT_DATE+coalesce(retention,settings_retention,1825)) ON CONFLICT(document_id) DO NOTHING;
  INSERT INTO public.ged_review_history(document_id,version_id,reviewer_id,next_review_date,status,comments) SELECT id,_version,auth.uid(),review_date,'publicado','Versão publicada após aprovação' FROM public.ged_documents WHERE id=did;
  INSERT INTO public.notifications(user_id,title,body) VALUES(author,'Documento publicado','O documento '||title||' possui uma nova versão vigente.');
END $$;
REVOKE ALL ON FUNCTION public.ged_publish_version(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.ged_decide_step(_step uuid,_decision text,_comments text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s record; w record; did uuid; vid uuid; next_order integer; BEGIN
  SELECT * INTO s FROM public.ged_workflow_steps WHERE id=_step FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Etapa não encontrada'; END IF;
  SELECT * INTO w FROM public.ged_workflows WHERE id=s.workflow_id FOR UPDATE;
  did:=w.document_id; vid:=w.version_id;
  IF w.status<>'em_andamento' OR s.status<>'pendente' OR s.step_order<>w.current_step OR s.responsible_id<>auth.uid() OR NOT public.ged_global('ged_aprovar') THEN
    RAISE EXCEPTION 'Você não é o aprovador autorizado desta etapa' USING ERRCODE='42501'; END IF;
  IF _decision NOT IN ('aprovar','reprovar') THEN RAISE EXCEPTION 'Decisão inválida'; END IF;
  IF _decision='reprovar' AND btrim(coalesce(_comments,''))='' THEN RAISE EXCEPTION 'A reprovação exige justificativa'; END IF;
  UPDATE public.ged_workflow_steps SET status=CASE WHEN _decision='aprovar' THEN 'aprovado' ELSE 'reprovado' END,comments=_comments,decided_at=now(),decided_by=auth.uid() WHERE id=_step;
  IF _decision='reprovar' THEN
    UPDATE public.ged_workflows SET status='reprovado',completed_at=now() WHERE id=w.id;
    UPDATE public.ged_document_versions SET status='reprovado' WHERE id=vid; UPDATE public.ged_documents SET status='reprovado' WHERE id=did;
    INSERT INTO public.notifications(user_id,title,body) SELECT author_id,'Documento reprovado',coalesce(_comments,'') FROM public.ged_document_versions WHERE id=vid; RETURN;
  END IF;
  SELECT step_order INTO next_order FROM public.ged_workflow_steps WHERE workflow_id=w.id AND step_order>w.current_step ORDER BY step_order LIMIT 1;
  IF next_order IS NOT NULL THEN
    UPDATE public.ged_workflows SET current_step=next_order WHERE id=w.id; UPDATE public.ged_workflow_steps SET status='pendente' WHERE workflow_id=w.id AND step_order=next_order;
    INSERT INTO public.notifications(user_id,title,body) SELECT responsible_id,'Nova aprovação documental','Uma etapa aguarda sua decisão.' FROM public.ged_workflow_steps WHERE workflow_id=w.id AND step_order=next_order;
  ELSE
    UPDATE public.ged_workflows SET status='aprovado',completed_at=now() WHERE id=w.id;
    IF w.requires_signature THEN UPDATE public.ged_document_versions SET status='aguardando_assinatura' WHERE id=vid; UPDATE public.ged_documents SET status='aguardando_assinatura' WHERE id=did;
    ELSE PERFORM public.ged_publish_version(vid); END IF;
  END IF;
END $$;

CREATE FUNCTION public.ged_reassign_step(_step uuid,_responsible uuid,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.ged_is_admin() THEN RAISE EXCEPTION 'Somente a administração documental pode reatribuir etapas' USING ERRCODE='42501'; END IF;
  IF btrim(coalesce(_reason,''))='' THEN RAISE EXCEPTION 'Informe o motivo da reatribuição'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_responsible AND active) THEN RAISE EXCEPTION 'Responsável inválido ou inativo'; END IF;
  UPDATE public.ged_workflow_steps SET responsible_id=_responsible,comments=coalesce(comments,'')||' | Reatribuição: '||_reason WHERE id=_step AND status='pendente';
  IF NOT FOUND THEN RAISE EXCEPTION 'Etapa pendente não encontrada'; END IF;
  INSERT INTO public.notifications(user_id,title,body) VALUES(_responsible,'Etapa documental reatribuída','Uma etapa de aprovação foi atribuída a você. Motivo: '||_reason);
END $$;

CREATE FUNCTION public.ged_request_signatures(_version uuid,_signers uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid:=public.ged_version_document(_version); uid uuid; BEGIN
  IF did IS NULL OR NOT public.ged_can_edit(did) OR NOT EXISTS(SELECT 1 FROM public.ged_documents WHERE id=did AND status='aguardando_assinatura') THEN RAISE EXCEPTION 'A versão não está disponível para assinatura'; END IF;
  IF coalesce(array_length(_signers,1),0)=0 THEN RAISE EXCEPTION 'Selecione ao menos um signatário'; END IF;
  FOREACH uid IN ARRAY _signers LOOP
    IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=uid AND active) THEN RAISE EXCEPTION 'Signatário inválido ou inativo'; END IF;
    INSERT INTO public.ged_signatures(version_id,signer_id,signer_email,requested_by) SELECT _version,uid,email,auth.uid() FROM public.profiles WHERE id=uid ON CONFLICT(version_id,signer_id) DO NOTHING;
    INSERT INTO public.notifications(user_id,title,body) VALUES(uid,'Assinatura documental pendente','Você foi designado para assinar uma versão documental.');
  END LOOP;
END $$;

CREATE FUNCTION public.ged_sign(_version uuid,_signer_name text,_statement text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE did uuid:=public.ged_version_document(_version); sig record; filehash text; BEGIN
  IF NOT public.ged_global('ged_aprovar') OR NOT public.ged_can_read(did) THEN RAISE EXCEPTION 'Sem permissão para assinar' USING ERRCODE='42501'; END IF;
  SELECT * INTO sig FROM public.ged_signatures WHERE version_id=_version AND signer_id=auth.uid() AND status='pendente' FOR UPDATE;
  IF sig.id IS NULL THEN RAISE EXCEPTION 'Não há assinatura pendente para você nesta versão'; END IF;
  IF btrim(coalesce(_signer_name,''))='' OR btrim(coalesce(_statement,''))='' THEN RAISE EXCEPTION 'Confirme seu nome e a declaração de assinatura'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND full_name IS NOT NULL AND btrim(full_name)<>'' AND lower(btrim(full_name))<>lower(btrim(_signer_name))) THEN RAISE EXCEPTION 'Digite seu nome completo exatamente como no cadastro'; END IF;
  SELECT file_sha256 INTO filehash FROM public.ged_document_versions WHERE id=_version;
  UPDATE public.ged_signatures SET status='assinado',signed_at=now(),statement=_statement,signature_hash=encode(digest(_version::text||'|'||auth.uid()::text||'|'||coalesce(filehash,'')||'|'||clock_timestamp()::text,'sha256'),'hex') WHERE id=sig.id;
  IF NOT EXISTS(SELECT 1 FROM public.ged_signatures WHERE version_id=_version AND status<>'assinado') THEN PERFORM public.ged_publish_version(_version); END IF;
END $$;

CREATE FUNCTION public.ged_complete_ocr(_version uuid,_status text,_text text,_error text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE did uuid:=public.ged_version_document(_version); BEGIN
  IF did IS NULL OR NOT public.ged_can_edit(did) THEN RAISE EXCEPTION 'Sem permissão para atualizar o OCR' USING ERRCODE='42501'; END IF;
  IF _status NOT IN ('processando','concluido','falhou','nao_suportado') THEN RAISE EXCEPTION 'Status de OCR inválido'; END IF;
  UPDATE public.ged_ocr_jobs SET status=_status,error_message=_error,processed_at=CASE WHEN _status='processando' THEN NULL ELSE now() END WHERE version_id=_version;
  IF _status='concluido' THEN UPDATE public.ged_document_versions SET ocr_content=left(coalesce(_text,''),2000000) WHERE id=_version; END IF;
END $$;
CREATE FUNCTION public.ged_retry_ocr(_version uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_can_edit(public.ged_version_document(_version)) THEN RAISE EXCEPTION 'Sem permissão'; END IF; UPDATE public.ged_ocr_jobs SET status='pendente',error_message=NULL,processed_at=NULL WHERE version_id=_version; END $$;

CREATE FUNCTION public.ged_archive_document(_document uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_can_edit(_document) THEN RAISE EXCEPTION 'Sem permissão para arquivar'; END IF; UPDATE public.ged_documents SET status='arquivado',archived_at=now() WHERE id=_document AND status<>'descartado'; END $$;
CREATE FUNCTION public.ged_create_share(_input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE sid uuid:=gen_random_uuid(); did uuid:=(_input->>'document_id')::uuid; vid uuid; expires timestamptz:=(_input->>'expires_at')::timestamptz; pwd text:=_input->>'password'; BEGIN
  IF NOT public.ged_can_share(did) THEN RAISE EXCEPTION 'Sem permissão para compartilhar' USING ERRCODE='42501'; END IF;
  SELECT published_version_id INTO vid FROM public.ged_documents WHERE id=did;
  IF vid IS NULL THEN RAISE EXCEPTION 'Somente documentos publicados podem ser compartilhados'; END IF;
  IF expires<=now() OR expires>now()+interval '365 days' THEN RAISE EXCEPTION 'A validade deve estar entre agora e 365 dias'; END IF;
  IF nullif(_input->>'token_hash','') IS NULL OR length(_input->>'token_hash')<>64 THEN RAISE EXCEPTION 'Token inválido'; END IF;
  INSERT INTO public.ged_shares(id,document_id,version_id,token_hash,password_hash,expires_at,created_by,allow_download)
  VALUES(sid,did,vid,_input->>'token_hash',CASE WHEN coalesce(pwd,'')<>'' THEN crypt(pwd,gen_salt('bf')) END,expires,auth.uid(),coalesce((_input->>'allow_download')::boolean,true)); RETURN sid;
END $$;
CREATE FUNCTION public.ged_revoke_share(_share uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.is_corporate() THEN RAISE EXCEPTION 'Link não encontrado ou sem permissão'; END IF; UPDATE public.ged_shares SET revoked_at=now() WHERE id=_share AND revoked_at IS NULL AND (created_by=auth.uid() OR public.ged_is_admin()); IF NOT FOUND THEN RAISE EXCEPTION 'Link não encontrado ou sem permissão'; END IF; END $$;

CREATE FUNCTION public.ged_resolve_share(_token_hash text,_password text) RETURNS TABLE(document_title text,version_number integer,file_path text,file_name text,mime_type text,expires_at timestamptz,allow_download boolean,share_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE s record; BEGIN
  SELECT * INTO s FROM public.ged_shares sh WHERE sh.token_hash=_token_hash;
  IF s.id IS NOT NULL AND (SELECT count(*) FROM public.ged_share_access_logs l WHERE l.share_id=s.id AND l.access_result='negado' AND l.accessed_at>now()-interval '15 minutes')>=5 THEN
    INSERT INTO public.ged_share_access_logs(share_id,access_result) VALUES(s.id,'bloqueado'); RETURN; END IF;
  IF s.id IS NULL OR s.revoked_at IS NOT NULL OR s.expires_at<=now() OR (s.password_hash IS NOT NULL AND s.password_hash<>crypt(coalesce(_password,''),s.password_hash)) THEN
    IF s.id IS NOT NULL THEN INSERT INTO public.ged_share_access_logs(share_id,access_result) VALUES(s.id,'negado'); END IF;
    RETURN; END IF;
  INSERT INTO public.ged_share_access_logs(share_id,access_result) VALUES(s.id,'autorizado');
  RETURN QUERY SELECT d.title,v.version_number,v.file_path,v.file_name,v.mime_type,s.expires_at,s.allow_download,s.id FROM public.ged_documents d JOIN public.ged_document_versions v ON v.id=s.version_id WHERE d.id=s.document_id AND d.status='publicado' AND v.is_published;
END $$;
-- Os links públicos são resolvidos apenas pelo servidor da plataforma.
REVOKE ALL ON FUNCTION public.ged_resolve_share(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ged_resolve_share(text,text) TO service_role;

CREATE FUNCTION public.ged_set_legal_hold(_document uuid,_hold boolean,_notes text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_is_admin() THEN RAISE EXCEPTION 'Somente a administração documental pode alterar o bloqueio'; END IF; UPDATE public.ged_retention SET legal_hold=_hold,notes=_notes,disposal_status=CASE WHEN _hold THEN 'em_guarda' ELSE disposal_status END WHERE document_id=_document; END $$;
CREATE FUNCTION public.ged_request_disposal(_document uuid,_notes text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_is_admin() THEN RAISE EXCEPTION 'Sem permissão para avaliar descarte'; END IF;
  UPDATE public.ged_retention SET disposal_status='elegivel',notes=_notes WHERE document_id=_document AND NOT legal_hold AND retention_end<=CURRENT_DATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'O documento não está elegível: verifique retenção e bloqueio legal'; END IF;
END $$;
CREATE FUNCTION public.ged_approve_disposal(_document uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_is_admin() THEN RAISE EXCEPTION 'Sem permissão para aprovar descarte'; END IF; UPDATE public.ged_retention SET disposal_status='aprovado',approved_by=auth.uid() WHERE document_id=_document AND disposal_status='elegivel' AND NOT legal_hold AND retention_end<=CURRENT_DATE; IF NOT FOUND THEN RAISE EXCEPTION 'Descarte não elegível'; END IF; END $$;
CREATE FUNCTION public.ged_dispose_document(_document uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.ged_is_admin() THEN RAISE EXCEPTION 'Sem permissão para descartar'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.ged_retention WHERE document_id=_document AND disposal_status='aprovado' AND NOT legal_hold AND retention_end<=CURRENT_DATE) THEN RAISE EXCEPTION 'O descarte exige prazo encerrado, aprovação e ausência de bloqueio'; END IF;
  UPDATE public.ged_documents SET status='descartado' WHERE id=_document; UPDATE public.ged_retention SET disposal_status='descartado',disposal_date=now() WHERE document_id=_document;
  UPDATE public.ged_document_versions SET ocr_content=NULL WHERE document_id=_document;
  INSERT INTO public.ged_review_history(document_id,reviewer_id,status,comments) VALUES(_document,auth.uid(),'descartado','Descarte autorizado; evidências de auditoria preservadas.');
END $$;

-- Alertas diários e descarte automático (os arquivos são removidos pela tela de retenção, pela API de arquivos).
CREATE FUNCTION public.ged_emit_daily_alerts() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.notifications(user_id,title,body)
  SELECT d.author_id,CASE WHEN d.review_date<CURRENT_DATE THEN 'Documento vencido' ELSE 'Revisão documental próxima' END,'O documento '||d.title||' tem revisão em '||to_char(d.review_date,'DD/MM/YYYY')||'.'
  FROM public.ged_documents d JOIN public.ged_settings s ON s.notifications_enabled
  WHERE d.status='publicado' AND d.review_date<=CURRENT_DATE+s.review_alert_days
    AND NOT EXISTS(SELECT 1 FROM public.notifications n WHERE n.user_id=d.author_id AND n.body LIKE '%'||d.title||'%'||to_char(d.review_date,'DD/MM/YYYY')||'%' AND n.created_at>CURRENT_DATE);
  INSERT INTO public.notifications(user_id,title,body)
  SELECT st.responsible_id,'Aprovação documental com prazo próximo','A etapa '||st.name||' vence em '||to_char(st.deadline,'DD/MM/YYYY HH24:MI')||'.'
  FROM public.ged_workflow_steps st JOIN public.ged_workflows w ON w.id=st.workflow_id JOIN public.ged_documents d ON d.id=w.document_id CROSS JOIN public.ged_settings s
  WHERE s.notifications_enabled AND st.status='pendente' AND st.deadline<=now()+make_interval(days=>s.approval_alert_days)
    AND NOT EXISTS(SELECT 1 FROM public.notifications n WHERE n.user_id=st.responsible_id AND n.body LIKE '%'||st.name||'%' AND n.created_at>CURRENT_DATE);
  UPDATE public.ged_documents d SET status='descartado' FROM public.ged_retention r,public.ged_settings s
  WHERE d.id=r.document_id AND s.auto_disposal AND r.disposal_status='aprovado' AND NOT r.legal_hold AND r.retention_end<CURRENT_DATE;
  UPDATE public.ged_retention r SET disposal_status='descartado',disposal_date=now() FROM public.ged_settings s
  WHERE s.auto_disposal AND r.disposal_status='aprovado' AND NOT r.legal_hold AND r.retention_end<CURRENT_DATE;
END $$;
REVOKE ALL ON FUNCTION public.ged_emit_daily_alerts() FROM PUBLIC,anon,authenticated;

-- Relatórios agendados: documentos que o autor do agendamento pode ler (usado só pelo servidor).
CREATE FUNCTION public.ged_report_readable_documents(_uid uuid, _ids uuid[]) RETURNS TABLE(document_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT d.id FROM public.ged_documents d
 WHERE d.id = ANY(_ids) AND public.is_active_user(_uid)
  AND public.has_permission(_uid,'ged_relatorios') AND public.has_permission(_uid,'ged_ver')
  AND (public.has_permission(_uid,'ged_admin') OR d.author_id=_uid
   OR (public.ged_has_explicit_permission(d.category_id,_uid) AND public.ged_explicit_permission(d.category_id,_uid,'read'))
   OR EXISTS (SELECT 1 FROM public.ged_workflows w JOIN public.ged_workflow_steps s ON s.workflow_id=w.id WHERE w.document_id=d.id AND s.responsible_id=_uid)
   OR EXISTS (SELECT 1 FROM public.ged_document_versions v JOIN public.ged_signatures g ON g.version_id=v.id WHERE v.document_id=d.id AND g.signer_id=_uid)
   OR (NOT public.ged_has_explicit_permission(d.category_id,_uid) AND d.status='publicado' AND d.confidentiality IN ('publico','interno')));
$$;
REVOKE ALL ON FUNCTION public.ged_report_readable_documents(uuid,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ged_report_readable_documents(uuid,uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.ged_validate_metadata(uuid,jsonb),public.ged_create_document(jsonb),public.ged_create_version(jsonb),public.ged_finalize_upload(uuid,text),public.ged_cancel_incomplete(uuid),public.ged_start_workflow(jsonb),public.ged_decide_step(uuid,text,text),public.ged_reassign_step(uuid,uuid,text),public.ged_request_signatures(uuid,uuid[]),public.ged_sign(uuid,text,text),public.ged_complete_ocr(uuid,text,text,text),public.ged_retry_ocr(uuid),public.ged_archive_document(uuid),public.ged_create_share(jsonb),public.ged_revoke_share(uuid),public.ged_set_legal_hold(uuid,boolean,text),public.ged_request_disposal(uuid,text),public.ged_approve_disposal(uuid),public.ged_dispose_document(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ged_validate_metadata(uuid,jsonb),public.ged_create_document(jsonb),public.ged_create_version(jsonb),public.ged_finalize_upload(uuid,text),public.ged_cancel_incomplete(uuid),public.ged_start_workflow(jsonb),public.ged_decide_step(uuid,text,text),public.ged_reassign_step(uuid,uuid,text),public.ged_request_signatures(uuid,uuid[]),public.ged_sign(uuid,text,text),public.ged_complete_ocr(uuid,text,text,text),public.ged_retry_ocr(uuid),public.ged_archive_document(uuid),public.ged_create_share(jsonb),public.ged_revoke_share(uuid),public.ged_set_legal_hold(uuid,boolean,text),public.ged_request_disposal(uuid,text),public.ged_approve_disposal(uuid),public.ged_dispose_document(uuid) TO authenticated;

-- Arquivos no espaço privado ged-documents.
CREATE POLICY "ged files read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='ged-documents' AND public.ged_can_download(public.ged_version_document(public.ged_path_version(name))));
CREATE POLICY "ged files insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='ged-documents' AND EXISTS (SELECT 1 FROM public.ged_document_versions v WHERE v.id=public.ged_path_version(name) AND v.status='enviando' AND v.author_id=auth.uid() AND v.file_path=name AND public.ged_can_edit(v.document_id)));
CREATE POLICY "ged files delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='ged-documents' AND EXISTS (SELECT 1 FROM public.ged_document_versions v JOIN public.ged_documents d ON d.id=v.document_id WHERE v.id=public.ged_path_version(name) AND ((v.status='enviando' AND v.author_id=auth.uid() AND public.is_corporate()) OR (d.status='descartado' AND public.ged_is_admin()))));

INSERT INTO public.ged_settings(singleton) VALUES(true) ON CONFLICT(singleton) DO NOTHING;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
  PERFORM cron.schedule('meddoc-ged-daily-alerts','15 9 * * *',$job$SELECT public.ged_emit_daily_alerts()$job$);
ELSE RAISE NOTICE 'Sem pg_cron: alertas diários não serão agendados automaticamente.'; END IF; END $$;