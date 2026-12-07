# ArchScope 네이티브 앱

네이티브 앱은 이제 통합 Go 엔진 모듈 안에 있습니다.

`apps/engine-native/cmd/archscope-app`

기존 네이티브 POC 모듈은 `apps/engine-native/internal/profiler`와 Wails 앱
command tree로 통합되었습니다.

ArchScope는 macOS, Windows, Linux에서 실행하는 **Wails 3.1.0 네이티브
데스크톱 앱**입니다. 저장소 루트에서 macOS/Linux는 `scripts/dev-desktop.sh`,
Windows는 `scripts/dev-desktop.ps1`로 개발을 시작합니다. 이 명령은 Wails
네이티브 창을 열며 Vite는 개발용 자산만 제공합니다. 프런트엔드 URL을
브라우저에서 열어도 제품 UI는 초기화되지 않습니다.

서버/Docker 호스팅, 브라우저 미리보기, Electron 셸, 모바일 빌드는 지원하지
않습니다. 서버/모바일 빌드 태그는 컴파일 단계에서 차단합니다. Docker 교차
컴파일 도구는 네이티브 데스크톱 산출물을 만드는 용도로 유지합니다.
WebKit, WebView2, WebKitGTK는 네이티브 렌더링에 필요한 구성 요소입니다.

패키징 전에 루트에서 `node scripts/verify-desktop-only.mjs --check-server-build`를
실행하세요. SDK 빌드 자산 갱신은 임시 프로젝트에서 검토한 뒤 데스크톱 플랫폼
파일에 반영합니다. 기존 프로젝트에 전체 템플릿을 다시 생성하지 마세요.
`archive/`의 과거 Python/브라우저 소스는 참고용이며 제품에 포함하지 않습니다.

## 빌드

저장소 기준 후보는 제한된 평가를 위한 [v0.4.0-rc.2](releases/v0.4.0-rc.2.md)입니다.
배포 아키텍처, 설치, 서명, 남은 수용 범위는 릴리스 안내를 기준으로 확인하세요.
로컬 빌드 대상과 실제 배포 대상은 다를 수 있습니다.

개발 전에 다음 의존 구성 요소를 준비하세요.

- [`go.mod`](../../apps/engine-native/go.mod)에 고정된 Go
  (`go 1.26.3`, 권장 도구 체인 `go1.26.10`), Node.js 22, npm.
- PATH의 Wails CLI **3.1.0**과 Task. Task는 플랫폼 패키지 관리자로 설치하며,
  macOS에서는 `brew install go-task`를 사용할 수 있습니다.
- 플랫폼 개발 도구와 렌더링 구성 요소: macOS WebKit, Windows WebView2,
  Linux GTK4/WebKitGTK 6. 자세한 조건은
  [플랫폼 패키징](../../apps/engine-native/cmd/archscope-app/PACKAGING.md)을 참고하세요.

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

저장소 루트에서 개발 실행:

```bash
# macOS / Linux
bash scripts/dev-desktop.sh
```

Windows PowerShell에서는 `./scripts/dev-desktop.ps1`을 사용합니다. 스크립트는
프런트엔드 의존성이 없으면 설치한 뒤 앱 디렉터리에서 `task dev`를 실행합니다.

프로덕션 프런트엔드 빌드와 Go 검증은 저장소 루트에서 시작합니다.

```bash
cd apps/engine-native
(cd cmd/archscope-app/frontend && npm ci && npm run build)
go test ./...
go build ./cmd/archscope-engine ./cmd/archscope-app
```

Windows에서는 직접 `go test` 대신 x86 필수 임시 SDK 패치를 적용하는
[공통 Windows 테스트 러너](../../apps/engine-native/README.md#build-and-test)를 사용하세요.
설치 패키지 실행에는 개발 도구 체인이 필요하지 않습니다.

호스트 플랫폼용 패키징은 저장소 루트에서 시작합니다.

```bash
cd apps/engine-native/cmd/archscope-app
task package
```

## 기능

프로그램은 요청 로그, 함수 실행 기록, GC 로그, 스레드 덤프, 서비스 호출 기록,
브라우저와 HTTP 자료를 분석합니다. 그래프나 표에서 관심 있는 부분을 선택해 더 자세히
살펴보고, Analysis Workspace에 결과를 모아 조사 건을 저장하거나 이전 결과와 비교합니다.
Export Center에서는 보고서를 만들고, 나머지 작업 도구에서는 차트, 사건 발생 순서,
서비스 연결과 보고할 근거를 정리합니다.

서버 자원, DB, AI 요청과 GPU 실행 기록도 문서에 명시된 파일 형식과 버전에서 지원합니다.
Windows HTTP 수집은 사용자가 명시적으로 실행해야 하며, 본문 수집은 기본으로 꺼져 있고
보안 사전 검사에 따릅니다. 오프라인 세션에서는 HTTP 수집, Request Builder와 Ollama를 차단합니다.

리본 메뉴를 숨기고 다시 열 수 있으며 밝게, 어둡게, 시스템 테마를 제공합니다.
화면 언어는 영어, 한국어, 일본어, 중국어 간체와 번체를 선택할 수 있습니다.

- [쉬운 솔루션 소개](SOLUTION_OVERVIEW.md): 사용 예시와 용어 설명
- [사용자 매뉴얼](USER_GUIDE.md): 화면별 상세 사용법
- [입력 지원표](IMPORTER_SUPPORT_MATRIX.md): 지원 파일과 버전
- [리본과 언어](DESKTOP_RIBBON_AND_LANGUAGES.md): 메뉴 조작과 언어 설정

## CLI

통합 엔진 CLI:

```bash
cd apps/engine-native
go run ./cmd/archscope-engine profiler analyze-collapsed \
  --in ../../examples/profiler/sample-wall.collapsed \
  --out result.json
```

최근 evidence workflow 예시:

```bash
go run ./cmd/archscope-engine trace import \
  --in ../../examples/traces/sample-otlp-traces.jsonl \
  --format auto \
  --out trace.json

go run ./cmd/archscope-engine stitch analyze \
  --in ../../examples/stitching/access-result.json \
  --in ../../examples/stitching/trace-result.json \
  --in ../../examples/stitching/database-result.json \
  --time-window-seconds 60 \
  --out stitched.json

go run ./cmd/archscope-engine api-contract analyze \
  --openapi ../../examples/api-contract/openapi-orders.json \
  --access-result ../../examples/api-contract/access-result.json \
  --asyncapi ../../examples/api-contract/asyncapi-orders.json \
  --broker-result ../../examples/api-contract/broker-result.json \
  --out contract.json

go run ./cmd/archscope-engine architecture-docs draft \
  --in contract.json --in stitched.json \
  --out architecture-docs.json
```

현재 CLI surface는 `go run ./cmd/archscope-engine --help`와
[Importer Support Matrix](./IMPORTER_SUPPORT_MATRIX.md)를 기준으로 확인합니다.

## CI

`.github/workflows/engine-native.yml`은 이제 통합된 `apps/engine-native`
모듈과 Wails frontend build를 검증합니다.
