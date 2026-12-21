# ProgInOne 문서 지도

ProgInOne의 모든 문서 목록과 읽는 순서입니다.
문서를 추가하거나 삭제하면 이 목록도 함께 갱신합니다.

## 처음 읽는 순서

1.  [PRD](/docs/product/prd.md): 무엇을, 왜 만드는가
1.  [결정 기록](/docs/decisions.md): 지금까지 합의한 결정
1.  [시스템 아키텍처 설계](/docs/design/system-architecture.md): 전체 구조와 하위 설계 문서의 뼈대
1.  [구현 로드맵](/docs/roadmap.md): 무엇을 어떤 순서로 만드는가
1.  관심 영역의 설계 문서

## 공통 문서

| 문서 | 설명 |
|---|---|
| [용어집](/docs/glossary.md) | 용어와 코드 식별자의 단일 정의 |
| [결정 기록](/docs/decisions.md) | 합의된 결정과 근거 (추가 전용) |
| [문서 작성 규칙](/docs/documentation-style.md) | Google 문서화 가이드 기반 작성 규칙 |
| [기여 가이드](/CONTRIBUTING.md) | 브랜치, 커밋, 리뷰, 완료 정의 |
| [변경 이력](/CHANGELOG.md) | 릴리스별 변경 사항 |
| [플랫폼 변경·기능 현황](https://github.com/ProgInOne/core/blob/develop/docs/platform-changes.md) | JS·Go·React Next 앱의 공통 기능 채택 상태와 core 릴리스별 앱 할 일(core 저장소 문서) |

## 가이드

| 문서 | 설명 |
|---|---|
| [시작하기](/docs/guides/getting-started.md) | 실행, 개발 모드, 설정, 데이터와 백업, 문제 해결 |
| [테스트 가이드](/docs/guides/testing.md) | 테스트 종류, 실행 방법, 작성 규칙, 시각 회귀 |
| [콘텐츠 작성 가이드](/docs/guides/content-authoring.md) | 디렉터리 구조, 파일 형식, MDX 컴포넌트, 검사·실행 검증·빌드, 검토 |
| [디버깅 가이드](/docs/guides/debugging.md) | 로그, 데이터 위치, AI·Codex 진단, 샌드박스·러너, DB·백업·마이그레이션, 자주 보는 오류 |
| [설치와 업그레이드](/docs/guides/install-and-upgrade.md) | 릴리스 번들 내려받기·체크섬 확인·설치, 첫 실행, 데이터 위치, 백업, 업그레이드, 되돌리기, 제거 |
| [릴리스 절차](/docs/guides/release.md) | 버전 체계, CHANGELOG, 릴리스 PR, 태그와 릴리스 워크플로, 로컬 대체 절차, 산출물 확인 |

## 제품 문서

| 문서 | 상태 |
|---|---|
| [PRD](/docs/product/prd.md) | 승인됨 |

## 설계 문서

| 문서 | 다루는 내용 | 상태 |
|---|---|---|
| [시스템 아키텍처](/docs/design/system-architecture.md) | 런타임 구성, 모노레포, API 규약, 보안 경계, 빌드·CI·릴리스 | 승인됨 |
| [데이터 모델](/docs/design/data-model.md) | content.db / user.db 스키마, 마이그레이션, 자동 백업 | 승인됨 |
| [학습 엔진](/docs/design/learning-engine.md) | 숙련도, FSRS 복습, 연습 세트 구성, 재학습, 오늘의 학습 | 승인됨 |
| [콘텐츠·문제 시스템](/docs/design/content-and-exercises.md) | 커리큘럼, 레슨 형식, 문제 유형, 템플릿, 제작·검증 파이프라인 | 승인됨 |
| [코드 실행 샌드박스](/docs/design/code-execution-sandbox.md) | 격리 실행, 위협 모델, 러너 프로토콜, 체크 실행 | 승인됨 |
| [AI 시스템](/docs/design/ai-system.md) | Codex 통합, AI 작업, 프롬프트, 장기 기억 | 승인됨 |
| [UI/UX](/docs/design/ui-ux.md) | 디자인 시스템, 화면 설계, 인터랙션, 접근성 | 승인됨 |

## 계획 문서

| 문서 | 상태 |
|---|---|
| [구현 로드맵](/docs/roadmap.md) | 승인됨 |

## 검토 기록

콘텐츠 AI 교차 검토([D-027](/docs/decisions.md))의 판단과 수정 내용, 요구사항 점검 기록입니다.

| 문서 | 대상 |
|---|---|
| [v0.1 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-v0.1-content-review.md) | 레슨 4개, 문제 56개 (`css.box.model`, `js-basics.start`, `js-basics.values.variables`) |
| [JS 기초 모듈 2·4 검토 (2026-11-15)](/docs/reviews/2026-11-15-m5-js-modules-2-4-review.md) | 레슨 6개, 문제 94개 (`js-basics.values`의 data-types·null-undefined·var-and-tdz, `js-basics.control`) |
| [JS 기초 모듈 3 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m5-js-module-3-review.md) | 레슨 6개, 문제 134개 (`js-basics.operators`) |
| [M5 HTML 핵심 검토 (2026-11-15)](/docs/reviews/2026-11-15-m5-html-core-review.md) | 레슨 7개, 문제 61개 (`html` 과정 전체) |
| [CSS 핵심 과정 검토 (2026-11-15)](/docs/reviews/2026-11-15-m5-css-core-review.md) | 레슨 8개, 문제 70개 (`css`의 basics·box.display·styling·layout) |
| [JS 기초 모듈 5 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m5-js-module-5-review.md) | 레슨 4개, 문제 70개 (`js-basics.loops`) |
| [JS 기초 모듈 6 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-js-module-6-review.md) | 레슨 6개, 문제 124개 (`js-basics.functions`) |
| [JS 기초 모듈 7과 단원 평가 4개 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-strings-and-assessments-review.md) | 레슨 2개, 문제 40개 (`js-basics.strings`), 평가 문항 50개 (`control-review`, `loops-review`, `html.semantics.review`, `css.layout.review`) |
| [M6 P0 요구사항 점검 (2026-11-15)](/docs/reviews/2026-11-15-m6-p0-audit.md) | PRD P0 요구사항·비기능 요구사항·MVP 완료 정의의 구현 상태, v0.3 베타 must-fix와 M7 작업 목록 |
| [JS 기초 모듈 8 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-js-module-8-review.md) | 레슨 5개, 문제 110개 (`js-basics.arrays`) |
| [JS 기초 모듈 9 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-js-module-9-review.md) | 레슨 5개, 문제 108개 (`js-basics.objects`) |
| [JS 기초 모듈 10 콘텐츠 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-js-module-10-review.md) | 레슨 3개, 문제 46개 (`js-basics.browser-intro`, 최종 프로젝트 포함) |
| [함수·배열·객체 단원 평가 검토 (2026-11-15)](/docs/reviews/2026-11-15-m6-assessments-6-8-9-review.md) | 평가 문항 72개 (`functions-review`, `arrays-review`, `objects-review`) |
| [M7 성능 점검 (2026-11-16)](/docs/reviews/2026-11-16-m7-performance.md) | NFR-01~03 측정(`pnpm perf`): 첫 화면, 화면 전환, 채점, 콘솔 첫 출력, 무한 루프 응답성, 첫 화면 번들 예산 |
| [M7 호환성 점검 (2026-11-16)](/docs/reviews/2026-11-16-m7-compatibility.md) | NFR-10: Firefox·WebKit의 샌드박스 정책·핵심 흐름, macOS에서 v0.3.0 릴리스 번들 설치·실행 |
| [M7 HTML/CSS 보충 문제 검토 (2026-11-16)](/docs/reviews/2026-11-16-m7-htmlcss-review.md) | 유형 구성비 경고 13곳을 없앤 HTML/CSS 문제 34개 |
| [M7 JS 단계적 풀이 예제 검토 (2026-11-16)](/docs/reviews/2026-11-16-m7-worked-examples-review.md) | JS 기초 모듈 2~5의 풀이 예제 48개 (`usage: worked_example`) |
| [M7 릴리스 준비 점검 (2026-11-16)](/docs/reviews/2026-11-16-m7-release-readiness.md) | MVP 완료 정의별 상태, 릴리스 전 확인 결과, 사람이 해야 하는 점검, 알려진 제약(`v1.0.0-rc.1`) |
| [D-081 HTML/CSS 개념 보충 문제 검토 (2026-11-17)](/docs/reviews/2026-11-17-d081-htmlcss-concept-items-review.md) | 작은 저난이도 개념 풀 6곳에 더한 HTML/CSS 문제 13개 |

## 예정 문서

구현이 시작되면 작성합니다. 아직 내용이 없으므로 파일을 만들지 않습니다.

| 문서 | 작성 시점 |
|---|---|
| 패키지별 `README.md` | 각 패키지 생성 시 |
