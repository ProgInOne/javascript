import { describe, expect, it } from 'vitest';
import { codeFilesOfAnswer } from './code-files.ts';

describe('codeFilesOfAnswer', () => {
  it('returns the editor files of a code answer', () => {
    expect(codeFilesOfAnswer({ files: [{ path: 'main.js', content: 'console.log(1);' }] })).toEqual(
      [{ path: 'main.js', content: 'console.log(1);' }],
    );
  });

  it('returns null for answer shapes without a file list', () => {
    expect(codeFilesOfAnswer(null)).toBeNull();
    expect(codeFilesOfAnswer({})).toBeNull();
    expect(codeFilesOfAnswer({ files: 'main.js' })).toBeNull();
  });

  it('skips entries that are not a path and content pair', () => {
    expect(
      codeFilesOfAnswer({ files: [null, { path: 'a' }, { path: 'b.js', content: 'b' }] }),
    ).toEqual([{ path: 'b.js', content: 'b' }]);
  });
});
