# ArchScope 문서

[English](../en/README.md) | [저장소 홈](../../README.ko.md)

처음이라면 [쉬운 솔루션 소개](SOLUTION_OVERVIEW.md)에서 어떤 문제에 사용할 수 있는지
확인하세요. 실제 화면에서 따라 하려면 [사용자 매뉴얼](USER_GUIDE.md)을 읽으면 됩니다.
개발 환경을 준비하는 방법과 프로그램 내부 설계는 아래에서 따로 찾을 수 있습니다.

현재 배포 후보는 [v0.4.0-rc.2](releases/v0.4.0-rc.2.md)입니다. 설치 조건과 아직 검증 중인
내용은 릴리스 안내에 있습니다. 문서에 설계가 설명되어 있어도 모든 기능의 개발과
검증이 끝났다는 뜻은 아니므로, 진행 상태는 [작업표](../../work_status.md)에서 확인하세요.

## 시작하기

- [쉬운 솔루션 소개: 사용 예시와 용어 설명](SOLUTION_OVERVIEW.md)
- [사용자 매뉴얼: 화면에서 따라 하는 분석과 저장 절차](USER_GUIDE.md)
- [개발 실행 가이드: 준비할 도구와 빌드 방법](NATIVE_APP.md)
- [입력 지원표: 어떤 도구의 어떤 파일을 읽을 수 있는지 확인](IMPORTER_SUPPORT_MATRIX.md)
- [입력 안내: 파일 준비와 JFR 변환 방법](INPUT_ASSISTANCE.md)
- [데스크톱 리본과 5개 UI 언어](DESKTOP_RIBBON_AND_LANGUAGES.md)
- [기능별 화면 배치](DESKTOP_CONTENT_LAYOUT.md)

## 조사할 내용에 맞는 가이드

- [프로파일 원본 읽기: 측정값을 해석하고 비교하는 조건](PROFILE_SOURCE_IMPORT.md)
- [여러 언어의 스레드 덤프: 작업이 무엇을 기다리는지 조사](MULTI_LANGUAGE_THREADS.md)
- [브라우저와 Node.js의 JavaScript 실행 기록 분석](CHROME_DEVTOOLS_CPUPROFILE.md)
- [HTTP 요청과 응답: 파일 분석, Windows 수집과 보안 조건](SYSTEM_HTTP_CAPTURE.md)
- [저장한 조사 건 검색과 비교 기준 선택](CASE_EVIDENCE_QUERIES.md)
- [자원 사용량 같은 숫자의 시간별 변화와 구간 비교](METRIC_HISTORY.md)
- [운영체제 실행과 대기 기록 분석: 지원 perf, BPF 파일](SYSTEM_EVIDENCE.md)
- [언어별 프로그램 실행 상태 기록](RUNTIME_EVIDENCE.md)
- [특정 시점의 서버, DB와 네트워크 연결 상태](SYSTEM_DB_SNAPSHOTS.md)
- [성능 시험과 비정상 종료 기록 분석](EXECUTION_EVIDENCE.md)
- [LLM 요청 처리 과정과 기록된 시간 확인](LLM_TRACE_EVIDENCE.md)
- [GPU와 AI 서비스의 처리 기록: 지원하는 입력과 한계](INFERENCE_EVIDENCE.md)
- [CPU와 GPU 작업의 실행 구간 확인](GPU_EXECUTION_EVIDENCE.md)
- [Apple Silicon의 자원과 실행 기록](APPLE_SILICON_EVIDENCE.md)
- [보고서에 넣을 이미지와 표 만들기](VISUAL_ARTIFACTS.md)
- [외부 연결 없이 사용하기와 오프라인 데이터 팩](OFFLINE_PACKS.md)

## 개발자를 위한 내부 구성과 설계

- [아키텍처: 프로그램 내부 구성과 역할](ARCHITECTURE.md)
- [데이터 모델: 분석 결과의 저장 구조와 공통 규칙](DATA_MODEL.md)
- [파일 읽기와 입력 처리 설계](PARSER_DESIGN.md)
- [차트 설계](CHART_DESIGN.md)
- [Chart Studio 설계](CHART_STUDIO_DESIGN.md)
- [런타임 스택 분류](RUNTIME_CLASSIFICATION.md)
- [백분위수 정책](PERCENTILE_POLICIES.md)
- [보고서 내보내기 설계](REPORT_EXPORT_DESIGN.md)
- [고급 진단 설계](ADVANCED_DIAGNOSTICS.md)
- [선택적 로컬 AI 해석](AI_INTERPRETATION.md)
- [장애와 성능 분석 개선 설계: 실제 진행 상태는 작업표 참조](LOCAL_DIAGNOSTICS_EVOLUTION_DESIGN.md)
- [독립 재검증 요청 — 리뷰 판정 문서가 아님](LOCAL_DIAGNOSTICS_REVALIDATION.md)
- [OTLP Profiles 결정 노트](OTLP_PROFILES_DECISION.md)
- [성능 측정](PERFORMANCE.md)
- [로드맵](ROADMAP.md)
- [Demo-site 데이터 흐름](DEMO_SITE_DATA.md)

## 과거 참고 문서

- [Electron/FastAPI 브리지 PoC — 과거 아키텍처](BRIDGE_POC_UX_FLOW.md)
- [패키징 계획 — 과거 문서. 현재 패키징은 네이티브 앱 가이드 참조](PACKAGING_PLAN.md)
