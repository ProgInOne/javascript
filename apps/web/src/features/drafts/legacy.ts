import { codeDraftFilesSchema } from '@proginone/shared';
import { LOCAL_DRAFT_PREFIX, type DraftSnapshot } from '@proginone/web-kit/drafts';
import { z } from 'zod';

// This app's v0.3 browser drafts (D-063). They live under web-kit's `LOCAL_DRAFT_PREFIX`, so
// `clearAllLocalDrafts` removes them too (D-101: the old format is this app's to read).

/**
 * A v0.3 browser draft (a raw `{ files }` answer under `set:item` or `project:<lessonId>`),
 * read once so an update does not lose work in progress. It counts as the oldest draft.
 */
export function loadLegacyDraft(
  key: string,
  practiceSetItemId: string | null,
): DraftSnapshot | null {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT_PREFIX + key);
    if (raw === null) return null;
    const parsed = z.object({ files: codeDraftFilesSchema }).safeParse(JSON.parse(raw));
    return parsed.success ? { files: parsed.data.files, updatedAt: 0, practiceSetItemId } : null;
  } catch {
    return null;
  }
}

export function clearLegacyDraft(key: string): void {
  try {
    localStorage.removeItem(LOCAL_DRAFT_PREFIX + key);
  } catch {
    // ignore
  }
}
