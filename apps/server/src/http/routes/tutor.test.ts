import { leakFingerprints } from '@proginone/exercise-kit';
import {
  tutorStreamEventSchemas,
  tutorThreadSchema,
  type TutorStreamEventName,
} from '@proginone/shared';
import { describe, expect, it } from 'vitest';
import { WITHHELD_REPLY } from '@proginone/server-kit/tutor/tutor';
import { ANSWER_MARKERS, EX, FIXTURE_EXERCISES } from '../../test/content-fixture.ts';
import { count, practiceApp } from '../../test/practice-app.ts';

type Ctx = Awaited<ReturnType<typeof practiceApp>>;

interface SseEvent {
  event: TutorStreamEventName;
  data: Record<string, unknown>;
}

/** Parses a complete SSE body and validates every payload with the shared schemas. */
function parseSse(text: string): SseEvent[] {
  const events: SseEvent[] = [];
  for (const block of text.split('\n\n')) {
    const lines = block.split('\n').filter((l) => !l.startsWith(':') && l !== '');
    if (lines.length === 0) continue;
    const event = lines
      .find((l) => l.startsWith('event:'))
      ?.slice(6)
      .trim() as TutorStreamEventName;
    const data = lines
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n');
    const parsed = tutorStreamEventSchemas[event].parse(JSON.parse(data)) as Record<
      string,
      unknown
    >;
    events.push({ event, data: parsed });
  }
  return events;
}

async function thread(ctx: Ctx, scopeType = 'exercise', scopeId: string | null = EX.implement) {
  const res = await ctx.call('POST', '/tutor/threads', {
    scopeType,
    ...(scopeId ? { scopeId } : {}),
  });
  return tutorThreadSchema.parse(res.json);
}

async function ask(ctx: Ctx, threadId: string, body: Record<string, unknown> = {}) {
  const res = await ctx.call('POST', `/tutor/threads/${threadId}/messages`, {
    question: '왜 테스트가 실패해요?',
    ...body,
  });
  return {
    status: res.status,
    events: res.status === 200 ? parseSse(res.text) : [],
    json: res.json,
  };
}

const lastInput = (ctx: Ctx) => ctx.ai.provider.requests.at(-1)?.input ?? '';
const fingerprint = (id: string) => {
  const ex = FIXTURE_EXERCISES.find((e) => e.id === id);
  if (!ex) throw new Error(id);
  return leakFingerprints(ex.type, ex.spec);
};

// What the tutor may see of a JavaScript exercise and the leak check of its reference answer
// (D-010). Threads, streaming and AI failures are server-kit's (core app/routes/tutor.test.ts).
describe('POST /tutor/threads/:id/messages', () => {
  it('gives the AI answer keys only as far as the hint records allow (D-010)', async () => {
    const ctx = await practiceApp();
    const t = await thread(ctx);
    const keyFree = (input: string) => {
      for (const marker of ANSWER_MARKERS) expect(input).not.toContain(marker);
    };
    await ask(ctx, t.id);
    keyFree(lastInput(ctx));
    expect(lastInput(ctx)).toContain('state="solving" hint_level="0"');
    expect(lastInput(ctx)).not.toContain('힌트 1');

    for (let level = 1; level <= 3; level++) {
      expect((await ctx.call('POST', `/exercises/${EX.implement}/hints`, {})).status).toBe(200);
      await ask(ctx, t.id);
      keyFree(lastInput(ctx));
      expect(lastInput(ctx)).toContain(`hint_level="${level}"`);
      expect(lastInput(ctx)).toContain(`힌트 ${level}`);
    }

    expect((await ctx.call('POST', `/exercises/${EX.implement}/solution`, {})).status).toBe(200);
    await ask(ctx, t.id);
    expect(lastInput(ctx)).toContain('state="solution_viewed"');
    expect(lastInput(ctx)).toContain('SOLUTION-MARK');
    // Hidden checks never reach the AI, even after the solution.
    expect(lastInput(ctx)).not.toContain('QUIET!');
  });

  it('never sends option rationales or the correct key of a choice exercise', async () => {
    const ctx = await practiceApp();
    const t = await thread(ctx, 'exercise', EX.mcq);
    await ask(ctx, t.id);
    expect(lastInput(ctx)).not.toContain('RATIONALE-MARK');
    expect(lastInput(ctx)).not.toContain('"correct"');
  });

  it('replaces a reply that leaks the reference answer, without streaming the leak', async () => {
    const ctx = await practiceApp();
    const t = await thread(ctx);
    const [keyLine] = fingerprint(EX.implement);
    expect(keyLine).toBeTruthy();
    const leak = `이렇게 하면 돼요:\n\n    ${keyLine ?? ''}\n\n끝!`;
    ctx.ai.provider.enqueue({ deltas: [leak] }, { deltas: ['정답은 ', leak] });
    const { events } = await ask(ctx, t.id);
    const streamed = events
      .filter((e) => e.event === 'delta')
      .map((e) => String(e.data['text']))
      .join('');
    expect(streamed).not.toContain('toUpperCase');
    expect(events.at(-1)?.data).toMatchObject({ status: 'withheld', content: WITHHELD_REPLY });
    const stored = ctx.userDb.sqlite
      .prepare("SELECT status, content FROM tutor_messages WHERE role = 'tutor'")
      .get();
    expect(stored).toEqual({ status: 'withheld', content: WITHHELD_REPLY });
    const issues = ctx.userDb.sqlite
      .prepare('SELECT status, validation_issues_json FROM ai_calls')
      .get() as {
      status: string;
      validation_issues_json: string;
    };
    expect(issues.status).toBe('bad_output');
    expect(issues.validation_issues_json).toContain('answer_leak');
    expect(issues.validation_issues_json).not.toContain('toUpperCase');
  });
});

describe('POST /exercises/:id/ai-hint', () => {
  it('falls back to the authored hint when the AI hint leaks the answer', async () => {
    const ctx = await practiceApp();
    await ctx.call('POST', `/exercises/${EX.implement}/hints`, {});
    const [keyLine] = fingerprint(EX.implement);
    const leaking = JSON.stringify({
      level: 1,
      hintMarkdown: `힌트: ${keyLine ?? ''}`,
      focusLine: null,
      checkQuestion: null,
    });
    ctx.ai.provider.enqueue({ text: leaking }, { text: leaking });
    const res = await ctx.call('POST', `/exercises/${EX.implement}/ai-hint`, {});
    expect(res.json).toEqual({
      level: 1,
      hintMarkdown: '힌트 1',
      focusLine: null,
      checkQuestion: null,
      source: 'authored',
      fallbackCode: 'AI_BAD_OUTPUT',
    });
    expect(count(ctx, 'hint_events')).toBe(1);
    expect(ctx.userDb.sqlite.prepare('SELECT status FROM ai_calls').get()).toEqual({
      status: 'fallback',
    });
  });
});
