import '@testing-library/jest-dom/vitest';

// The language kit loads the exercise renderers and editor lazily (app/language-parts.tsx). Load
// that package before the tests, so the first exercise or example of a test does not wait on its
// cold transform (longer than findBy's 1 s on a cold CI run). Only the package: the app modules
// that import the runner must load after each test file's `vi.mock` of it.
await import('@proginone/exercise-kit-ui');
