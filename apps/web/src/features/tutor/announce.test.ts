import { describe, expect, it } from 'vitest';
import { completeParagraphsEnd, speakable } from './announce.ts';

describe('announcements', () => {
  it('finds complete paragraphs outside code fences', () => {
    expect(completeParagraphsEnd('첫 문단')).toBe(0);
    expect(completeParagraphsEnd('첫 문단\n\n둘')).toBe('첫 문단\n\n'.length);
    expect(completeParagraphsEnd('```js\na\n\nb')).toBe(0);
  });
  it('reads markdown as plain sentences', () => {
    expect(speakable('**굵게** `3 * 2`와 [링크](https://a.b)\n\n```js\ncode\n```')).toBe(
      '굵게 3 * 2와 링크 (코드 예시)',
    );
  });
});
