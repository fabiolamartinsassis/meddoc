import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/PageHeader";
import { DocumentForm } from "@/components/ged/DocumentForm";
import { headMeta } from "@/components/ged/Common";

export const Route = createFileRoute("/_app/documentos/novo")({ head: () => headMeta("Novo Documento", "Cadastro individual ou em lote com metadados, OCR e versionamento."), component: NewDocumentPage });
function NewDocumentPage() { return <div><PageHeader title="Novo documento" subtitle="Cadastre um arquivo ou vários de uma vez. Cada um receberá sua própria versão e identificador." /><DocumentForm /></div>; }
