<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## MEDDOC
- MEDDOC is the Gestão de Documentos module ported from the MEDGES project; all UI text is pt-BR and follows the Pharmédice brand tokens in src/styles.css, because the workspace brandbook requires it.
- Sign-in is Google only (src/lib/google-sign-in.ts, Supabase Auth). The domain rule is enforced by the handle_new_user trigger and is_corporate() in every policy; the client check in use-auth.tsx is convenience only.
- App pages live under the pathless src/routes/_app layout, which guards auth client-side and maps each path to a permission module; data is read with the browser client under RLS, which is the real enforcement.
- Roles live in user_roles (7 app_role values, labels in ROLE_LABELS); feature permissions live in role_permissions and are checked by has_permission() in SQL and can() in src/lib/access.ts. Keep defaultAllowed() equal to the seed, because the UI falls back to it.
- The Diretor profile belongs to one account: director_email() in SQL and DIRECTOR_EMAIL in access.ts must stay equal.
- has_role/has_permission are bound to the session user; checks about another user go through internal SECURITY DEFINER helpers (is_director), so nobody can probe other accounts.
- Users are pre-registered in user_registrations through meddoc_save_user / meddoc_remove_user, so profile and role updates cannot partially succeed.
- Document module rules: src/lib/ged/AGENTS.md.
- The sidebar keeps the floating toggle on its right border and the footer with name, e-mail, Sair and __APP_VERSION__ (Brasília build time, defined in vite.config.ts), as the workspace guidelines require.

