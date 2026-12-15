type Kind = "ged_version";

/**
 * E-mail notice for a document assignment. MEDDOC has no sending domain yet, so this is a
 * no-op: in-app notifications are still created by the database functions.
 */
export function sendAssignmentEmail(_kind: Kind, _id: string | null | undefined) {
  return;
}
