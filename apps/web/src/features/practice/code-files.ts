import type { CodeDraftFile } from '@proginone/shared';

/**
 * Editor files of a code answer (`{ files }`, D-063), or null for other answer shapes. The
 * language kit's `draftFiles` (drafts and progress) and the tutor's `currentCode`
 * (web-kit `tutorCodeFiles`) both start from this shape.
 */
export function codeFilesOfAnswer(answer: unknown): CodeDraftFile[] | null {
  if (!answer || typeof answer !== 'object' || !('files' in answer)) return null;
  const files = answer.files;
  if (!Array.isArray(files)) return null;
  return files.flatMap((f: unknown) => {
    if (!f || typeof f !== 'object') return [];
    const { path, content } = f as { path?: unknown; content?: unknown };
    return typeof path === 'string' && typeof content === 'string' ? [{ path, content }] : [];
  });
}
