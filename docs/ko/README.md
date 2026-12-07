# ArchScope 문서

[English](../en/README.md) · [저장소 홈](../../README.ko.md)

[솔루션 소개](SOLUTION_OVERVIEW.md)에서 사용 대상과 활용 흐름을 확인하고,
[사용자 매뉴얼](USER_GUIDE.md)에 따라 첫 분석을 진행하세요. 현재 제품은
Go/Wails 네이티브 데스크톱 앱과 Go CLI입니다.

저장소 기준 후보: [v0.4.0-rc.2 — 릴리스 범위와 남은 검증](releases/v0.4.0-rc.2.md).
기능 가이드는 지원 입력과 한도를 명시합니다. 설계 문서는 계약·제안을 설명하며,
구현·리뷰·실행 환경 수용 상태는 [작업표](../../work_status.md)에서 구분합니다.

## 시작하기

- [솔루션 소개 — 사용 대상·활용 사례·조사 흐름·범위](SOLUTION_OVERVIEW.md)
- [사용자 매뉴얼 — 분석 화면 12개·작업 공간·후속 도구 7개·설정](USER_GUIDE.md)
- [네이티브 앱 — 플랫폼 준비·개발 실행·테스트·패키징·CLI](NATIVE_APP.md)
- [입력 지원 매트릭스 — 포맷·수집기 버전·한도·검증 범위](IMPORTER_SUPPORT_MATRIX.md)
- [입력 안내 — 입력 검사·수동 수집·로컬 JFR 변환](INPUT_ASSISTANCE.md)
- [데스크톱 리본과 5개 UI 언어](DESKTOP_RIBBON_AND_LANGUAGES.md)
- [기능별 화면 배치](DESKTOP_CONTENT_LAYOUT.md)

## 증거별 분석·조사 가이드

- [원본 프로파일 — 측정 의미·선택·호환 비교](PROFILE_SOURCE_IMPORT.md)
- [다중 런타임 스레드 덤프](MULTI_LANGUAGE_THREADS.md)
- [Chrome/V8 CPU 프로파일 분석](CHROME_DEVTOOLS_CPUPROFILE.md)
- [HTTP 캡처 — Windows 수집·세션 분석·보안 조건](SYSTEM_HTTP_CAPTURE.md)
- [케이스 검색·증거 조회·baseline 연결](CASE_EVIDENCE_QUERIES.md)
- [메트릭 이력과 구간 비교](METRIC_HISTORY.md)
- [파일 기반 perf·제한된 BPF 증거](SYSTEM_EVIDENCE.md)
- [런타임 증거](RUNTIME_EVIDENCE.md)
- [시스템·DB·소켓 스냅샷](SYSTEM_DB_SNAPSHOTS.md)
- [벤치마크·크래시·실행 비교 증거](EXECUTION_EVIDENCE.md)
- [LLM 트레이스 증거](LLM_TRACE_EVIDENCE.md)
- [GPU·추론 서빙 증거 — 검증된 경로와 남은 조건](INFERENCE_EVIDENCE.md)
- [CPU/GPU 실행 구간과 검증 한계](GPU_EXECUTION_EVIDENCE.md)
- [Apple Silicon 증거](APPLE_SILICON_EVIDENCE.md)
- [보고서용 이미지·표](VISUAL_ARTIFACTS.md)
- [오프라인 세션·데이터 팩·배포](OFFLINE_PACKS.md)

## 엔지니어링·설계 문서

- [아키텍처 — 엔진·UI·구성 요소 책임](ARCHITECTURE.md)
- [데이터 모델 — 공통 AnalysisResult와 증거별 계약](DATA_MODEL.md)
- [파서·입력 처리 설계](PARSER_DESIGN.md)
- [차트 설계](CHART_DESIGN.md)
- [Chart Studio 설계](CHART_STUDIO_DESIGN.md)
- [런타임 스택 분류](RUNTIME_CLASSIFICATION.md)
- [백분위수 정책](PERCENTILE_POLICIES.md)
- [보고서 내보내기 설계](REPORT_EXPORT_DESIGN.md)
- [고급 진단 설계](ADVANCED_DIAGNOSTICS.md)
- [선택적 로컬 AI 해석](AI_INTERPRETATION.md)
- [로컬 장애·성능 분석 개선 설계 — 구현 상태는 작업표에서 별도 관리](LOCAL_DIAGNOSTICS_EVOLUTION_DESIGN.md)
- [독립 재검증 요청 — 리뷰 판정 문서가 아님](LOCAL_DIAGNOSTICS_REVALIDATION.md)
- [OTLP Profiles 결정 노트](OTLP_PROFILES_DECISION.md)
- [성능 측정](PERFORMANCE.md)
- [로드맵](ROADMAP.md)
- [Demo-site 데이터 흐름](DEMO_SITE_DATA.md)

## 과거 참고 문서

- [Electron/FastAPI 브리지 PoC — 과거 아키텍처](BRIDGE_POC_UX_FLOW.md)
- [패키징 계획 — 과거 문서. 현재 패키징은 네이티브 앱 가이드 참조](PACKAGING_PLAN.md)
