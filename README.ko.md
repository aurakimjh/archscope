# ArchScope

**로컬 증거 분석부터 장애·성능 조사와 보고서 작성까지 이어지는 데스크톱 도구입니다.**

[English](README.en.md) · [저장소 홈](README.md)

ArchScope는 개발자, 운영자, 애플리케이션 아키텍트, TA, DBA를 위한 네이티브
분석 작업 공간입니다. 로컬에서 수집한 로그·프로파일·덤프·트레이스·메트릭과
시스템/GPU 증거를 차트, 드릴다운, 저장된 케이스, 보고서로 연결합니다.

비용이 큰 호출 경로와 반복되는 스레드 스택을 확인하고, GC 일시 정지와 요청
지연을 함께 조사하며, 비교 조건이 맞는 개선 전후 결과를 대조할 수 있습니다.
아키텍처·성능 검토에 필요한 근거를 정리하는 용도로도 사용합니다.
활용 사례와 범위는 [솔루션 소개](docs/ko/SOLUTION_OVERVIEW.md)를 참고하세요.

## 시작하기

저장소 기준 현재 후보는 제한된 평가를 위한 **v0.4.0-rc.2**입니다.
[릴리스 안내](docs/ko/releases/v0.4.0-rc.2.md)와
[다운로드](https://github.com/aurakimjh/archscope/releases/tag/v0.4.0-rc.2)를 확인하세요.
기존 RC2 릴리스에 JVM 입력과 GC 툴팁 수정이 반영되었으므로 버전 문자열만으로
최초 배포본과 갱신본을 구분할 수 없습니다.

| RC2 패키지 | 필요한 플랫폼 런타임 |
| --- | --- |
| macOS Apple Silicon arm64, macOS 12 이상 | 시스템 WebKit |
| Windows x64 | WebView2. 기본 설치 프로그램은 없을 경우 설치를 시도할 수 있음 |
| Linux x64 | GTK4, WebKitGTK 6 |

체크섬·서명·설치 조건과 남은 검증 범위는 릴리스 안내에 정리되어 있습니다.
Windows x86 테스트 수행이 x86 설치 프로그램 배포를 의미하지는 않습니다.

첫 분석은 **Access log**에서
[`examples/access-logs/sample-nginx-access.log`](examples/access-logs/sample-nginx-access.log)를
선택하고 nginx 형식으로 실행하세요. 파서 진단을 먼저 확인한 뒤 지연 시간·상태
차트를 읽습니다. **Analysis Workspace**에서 결과를 찾고 **Export Center**에서
HTML 또는 JSON으로 저장하세요. 다음 절차는 [사용자 매뉴얼](docs/ko/USER_GUIDE.md)에 있습니다.

## 주요 기능

| 영역 | 분석과 작업 흐름 |
| --- | --- |
| 로그·요청 | Access/edge/server 로그, 예외, OpenTelemetry 로그, 트레이스, DB 느린 쿼리·실행 계획, 브로커, 플랫폼·클라우드 증거 |
| 프로파일·런타임 | CPU/wall/lock 프로파일과 플레임그래프·드릴다운, async-profiler/Arthas HTML, pprof·py-spy·Speedscope 등 문서화된 입력, GC/JFR/native memory, 다중 런타임 및 반복 Java 스레드 덤프 |
| 브라우저·HTTP | Chrome Performance/V8 CPU, Lighthouse JSON, HAR 및 지원 세션 파일, Windows 선택적 명시적 프록시 HTTP/1.x 캡처·검사·세션 비교·Request Builder |
| 시스템·AI 증거 | 메트릭 이력, 지원 perf·제한된 BPF 출력, 런타임·DB·소켓, 벤치마크·크래시, LLM·서빙 증거, CPU/GPU 실행 구간 |
| 조사 작업 공간 | 케이스 저장·재열기, 증거 검색, 검증된 baseline 연결과 호환 비교, Incident Timeline, SLO/Golden Signals, Service Flow, Evidence Board |
| 보고서 | JSON·CSV·HTML·PowerPoint, 보고서 차이 비교, 차트·이미지, evidence pack·report-pack ZIP, 증거 기반 아키텍처 문서 초안 |
| 데스크톱 | 숨김·복원 가능한 리본, 밝게·어둡게·시스템 테마, 최근 파일, 영어·한국어·일본어·중국어 간체·번체 UI |

정확한 포맷·버전·측정 의미·한도는 [입력 지원 매트릭스](docs/ko/IMPORTER_SUPPORT_MATRIX.md)를
기준으로 확인하세요. 일반 시스템/GPU 분석은 이미 수집한 증거를 가져오는 방식입니다.
실제 CUDA/NCCL 검증과 vLLM 전용 별칭은 별도 조건이 남아 있으며, 샘플만으로
해당 수집기 지원을 확정하지 않습니다. Java 힙 덤프(`.hprof`) 분석 엔진은 제공하지 않습니다.

## 로컬 데이터와 선택적 연결

입력 파싱·분석·케이스 저장·보고서 생성은 로컬에서 실행합니다. 선택적 AI 해석은
기본으로 꺼져 있으며 localhost Ollama만 허용하고, 마스킹과 증거 참조 검증을
적용합니다. Windows 캡처와 Request Builder는 명시적으로 실행하는 기능이며,
Request Builder는 선택한 대상에 요청을 보냅니다.
[오프라인 세션 모드](docs/ko/OFFLINE_PACKS.md)에서는 캡처·Request Builder·Ollama·자동화
제어를 차단합니다. 필요한 런타임과 도구는 오프라인 환경에 들어가기 전에 준비하세요.

케이스와 내보내기 파일에는 민감한 증거가 남을 수 있습니다. 로컬 실행 자체가
익명화를 보장하지 않으므로 공유 전에 내용을 확인하세요.

## 개발 실행

현재 구현은 `apps/engine-native/`의 Go 엔진·Cobra CLI와 Wails 3.1.0 데스크톱 앱,
React/TypeScript 프런트엔드입니다. Go 요구 버전은
[go.mod](apps/engine-native/go.mod)에 고정되어 있고 CI는 Node.js 22를 사용합니다.
Wails CLI 3.1.0·Task와 [플랫폼 개발 환경](docs/ko/NATIVE_APP.md)을 준비한 후 저장소
루트에서 실행하세요.

```bash
bash scripts/dev-desktop.sh
```

Windows PowerShell에서는 `./scripts/dev-desktop.ps1`을 사용합니다.
이 진입점은 Wails 네이티브 창을 엽니다. Vite는 개발용 자산을 제공하며 브라우저에서
Vite 주소만 열면 제품 UI가 초기화되지 않습니다.

빌드·테스트·Windows x86 테스트 조건은 [엔진 README](apps/engine-native/README.md),
CLI·패키징은 [네이티브 앱 가이드](docs/ko/NATIVE_APP.md)를 참고하세요.
`archive/`의 과거 Python/FastAPI/브라우저 소스는 참조용입니다.

## 문서와 검증 상태

- [솔루션 소개](docs/ko/SOLUTION_OVERVIEW.md)
- [사용자 매뉴얼](docs/ko/USER_GUIDE.md) — 화면별 절차와 상황별 조사
- [문서 인덱스](docs/ko/README.md) — 기능 가이드와 설계 문서
- [아키텍처](docs/ko/ARCHITECTURE.md) · [데이터 모델](docs/ko/DATA_MODEL.md)
- [변경 이력](CHANGELOG.md) · [실행 상태](work_status.md)

RC2는 릴리스 안내와 작업표에 기록된 Windows 원본 도구 동등성·본문·메모리,
네이티브 UI·IME·DPI·언어 검토, CUDA/NCCL, 자연 메모리 압력 증거의 남은 수용
조건을 유지합니다. 구현 완료와 로컬 테스트 통과만으로 이 조건을 종결하지 않습니다.

[MIT 라이선스](LICENSE)
