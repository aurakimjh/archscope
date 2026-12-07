# ArchScope 아키텍처: 기록 파일이 분석과 보고서가 되는 과정

[English](../en/ARCHITECTURE.md) | [쉬운 솔루션 소개](SOLUTION_OVERVIEW.md) | [사용자 매뉴얼](USER_GUIDE.md)

ArchScope는 **사용자의 컴퓨터에서 파일을 읽고, 분석하고, 조사 내용을 저장하는
데스크톱 프로그램**입니다. 화면과 분석 기능은 하나의 제품 안에 있으며, 같은 Go
엔진을 명령줄 도구에서도 사용합니다. 이 문서는 사용자에게 제품의 작동 방식을
설명할 수 있도록 전체 그림부터 저장 구조까지 차례로 보여 줍니다.

도표의 화살표는 요청이나 데이터가 이동하는 방향입니다. 데이터 경계 그림의 AI 관련
점선은 선택적 연결이고, 저장 순서도의 점선은 응답을 뜻합니다. 원본 파일의 내용이 자동으로
모든 화면과 외부 기능에 전달되는 것은 아닙니다. 각 그림 아래에서 실제 동작 조건을 확인하세요.

## 1. 전체 구성 한눈에 보기

![로컬 파일을 Go 엔진으로 분석하고 화면, 저장한 조사 건과 보고서로 활용하는 전체 구성](diagrams/architecture/01-overview.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 01-overview -->
```mermaid
flowchart LR
  subgraph PC["사용자의 컴퓨터"]
    F["수집한 기록 파일"] --> E["Go 분석 엔진"]
    U["데스크톱 화면"] -->|분석 요청| E
    C["명령줄 도구 CLI"] -->|파일과 옵션| E
    E --> R["분석 결과"]
    R -->|그래프와 표| U
    R --> S["저장한 조사 건"]
    R --> X["보고서와 내보내기 파일"]
  end
```

</details>

사용자는 데스크톱 화면에서 파일과 분석 옵션을 고릅니다. Go 엔진이 파일을 읽고
결과를 만들면 화면은 이를 그래프와 표로 보여 줍니다. 관련 결과를 케이스로 저장하거나
보고서로 내보내는 작업은 사용자가 선택해서 실행합니다.

명령줄 도구인 CLI는 화면 조작 대신 명령어로 파일과 옵션을 전달합니다. 자동화에서도
공유 엔진 코드를 사용할 수 있지만, 제공하는 명령과 화면 기능이 모두 일대일로 같다는
뜻은 아닙니다.

**사용자에게 이렇게 설명할 수 있습니다:** “기록 파일을 넣으면 내 컴퓨터의 분석 엔진이
내용을 정리해 줍니다. 화면에서 살펴본 결과는 조사 건으로 저장하거나 보고서로 만들 수 있습니다.”

| 구성 | 쉬운 설명 | 사용자가 접하는 것 |
| --- | --- | --- |
| 입력 파일 | 서버와 프로그램에서 이미 수집한 기록입니다. | 로그, 프로파일, 덤프, 트레이스, 자원 사용량 파일 |
| 데스크톱 화면 | 어떤 파일을 어떻게 분석할지 고르고 결과를 살펴보는 곳입니다. | 분석 화면, 차트, 검색, 설정 |
| Go 분석 엔진 | 파일을 읽고 수치를 계산하며 기록된 현상을 정리합니다. | 분석 완료 상태, 진단 안내, 결과 |
| 케이스 저장 | 관련 자료와 결과를 하나의 조사 건으로 보관합니다. | 저장한 조사 목록, 다시 열기, 비교 기준 |
| 내보내기 | 결과를 다른 사람에게 전달할 파일로 만듭니다. | HTML 보고서, CSV, JSON, PowerPoint 등 지원 출력 |

## 2. 화면과 분석 엔진은 어떻게 연결되나요?

![React 화면이 Wails 연결 통로와 Go 서비스 함수를 거쳐 분석, 저장, 보고서와 HTTP 기능을 호출하는 구조](diagrams/architecture/02-components.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 02-components -->
```mermaid
flowchart TB
  U["화면과 사용자 조작<br/>React / TypeScript"] --> B["화면과 Go를 연결하는 통로<br/>Wails bridge"]
  B --> S["Go 서비스 함수<br/>ProfilerService / EngineService / CaptureService"]
  S --> A["파일 읽기와 분석<br/>파서 / 분석기 / 프로파일러"]
  S --> Q["결과 조회와 조사 저장<br/>analysis / cases"]
  S --> X["보고서 만들기<br/>exporters / visuals"]
  S --> H["선택적 HTTP 작업<br/>capture / session / requestbuilder"]
```

</details>

화면은 React와 TypeScript로 만들고, Wails가 운영체제의 WebView 안에서 실행합니다.
WebView는 앱 안에 들어 있는 화면 표시 구성 요소입니다. 사용자가 분석 버튼을 누르면
Wails의 연결 통로를 통해 Go 서비스 함수가 호출되고, 결과나 진행 상태가 화면으로 돌아옵니다.

여기서 **서비스**는 같은 앱 안에서 호출하는 Go 함수 묶음입니다. 서비스마다 별도 서버를
설치하는 구조가 아닙니다. Wails는 창, 메뉴, 파일 선택과 Go 호출을 연결하고, 분석 계산은
Go 엔진이 맡습니다.

| 구역 | 맡는 일 | 맡기지 않는 일 |
| --- | --- | --- |
| 화면 | 파일과 옵션 선택, 결과 표시, 검색과 조작 | 원본 로그 해석과 핵심 분석 계산 |
| Wails 연결과 Go 서비스 | 화면 요청을 엔진에 전달하고 진행, 완료, 취소와 오류를 연결 | 모든 분석 규칙을 화면마다 중복 구현 |
| 파서와 분석기 | 파일 읽기, 측정 의미 보존, 집계와 진단 | 화면 배치와 보고서 꾸미기 |
| 결과 조회와 케이스 저장 | 필요한 결과 페이지 조회, 저장한 조사 관리, 비교 조건 확인 | 원본에 없는 측정값 추정 |
| 내보내기 | 분석 결과를 표, 그림, 보고서 형식으로 변환 | 보고서를 만들기 위해 원본을 다시 파싱 |
| HTTP 기능 | 지원되는 수집 세션, 요청 보내기와 통신 기록 처리 | 모든 프로그램의 트래픽을 무조건 수집 |

길게 걸리는 작업에는 작업 ID와 상태를 사용합니다. 일부 경로는 완료 이벤트를 받고,
카탈로그 가져오기 경로는 작업 상태를 조회합니다. 결과를 기다리는 방식은 기능에 따라
다르며, 취소 후에는 최신 작업의 상태를 확인해야 합니다.

## 3. 파일 하나가 그래프와 보고서가 되는 과정

![파일 형식 확인, 파싱, 정규화와 분석 후 AnalysisResult를 화면, 케이스 저장과 내보내기에 사용하는 처리 과정](diagrams/architecture/03-analysis-flow.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 03-analysis-flow -->
```mermaid
flowchart TB
  F["원본 파일"] --> D["형식과 옵션 확인"]
  D --> P["파일 읽기<br/>Parser"]
  P --> N["계산할 수 있는 기록<br/>정규화 모델"]
  N --> A["집계와 진단<br/>Analyzer"]
  A --> R["공통 결과 구조<br/>AnalysisResult"]
  R --> V["화면용 조회<br/>그래프와 표"]
  R --> S["케이스 저장"]
  R --> X["보고서 변환<br/>Exporter"]
  X --> O["HTML / CSV / JSON / PPTX"]
```

</details>

예를 들어 요청 로그를 분석하면 다음 순서로 처리합니다.

1. **입력 확인:** 파일 형식, 사용자가 고른 옵션과 처리 한도를 확인합니다. 자동 판별이
   모호하면 지원되는 형식을 사용자가 선택해야 할 수 있습니다.
2. **파일 읽기:** 파서가 각 줄이나 사건을 읽습니다. 읽지 못한 내용은 진단 안내에 남깁니다.
3. **기록 정리:** 계산할 수 있는 구조로 바꾸면서 단위, 시간, 원본 참조와 누락 상태를 보존합니다.
4. **계산과 진단:** 분석기가 요청 수, 응답 시간, 오류 현황 같은 결과를 만듭니다.
5. **결과 활용:** 화면이 결과를 조회해 그래프와 표를 그리고, 사용자가 저장이나 내보내기를 선택합니다.

이 그림은 책임을 나눈 개념 흐름입니다. 카탈로그 기반 가져오기는 중간 기록과 명시적인
정규화 단계를 사용합니다. 기존 전용 분석기와 프로파일러에는 내부에서 읽기와 계산을
연결하는 경로도 있어, 모든 입력이 같은 임시 파일이나 같은 함수를 거치지는 않습니다.

### 분석 결과의 공통 형식

여러 종류의 입력을 화면과 보고서에서 함께 사용하기 위해 **AnalysisResult**라는
공통 결과 구조를 사용합니다. “무엇을 분석했는지, 어떤 숫자와 표가 나왔는지,
어떤 한계가 있었는지”를 한 결과에 담는 약속입니다.

| 항목 | 쉬운 설명 | 예시 |
| --- | --- | --- |
| `type` | 결과의 종류 | 액세스 로그, GC, 트레이스 분석 |
| `source_files` | 어떤 파일에서 나온 결과인지 | 사용자가 선택한 입력 경로 |
| `created_at` | 분석 결과를 만든 시각 | 원본의 수집 시각과 구분 |
| `summary` | 먼저 볼 핵심 숫자 | 요청 수, 총 샘플 수 |
| `series` | 그래프에 사용할 값 | 시간별 요청 수, 분포 |
| `tables` | 자세히 읽을 표 | URL별 통계, 사건 목록 |
| `charts` | 차트를 표시하기 위한 정보 | 차트 종류와 표현 설정 |
| `metadata` | 해석할 때 필요한 조건 | 파서 진단, 단위, 버전, 수집 범위 |

공통 형식이라고 해서 모든 결과에서 모든 기능을 사용할 수 있는 것은 아닙니다.
결과 종류와 버전에 맞는 조회 기능이 있어야 표, 상세 보기와 비교를 제공합니다.
모르는 값은 0으로 바꾸지 않고 누락이나 사용 불가 상태로 다룹니다.

기본 결과는 `internal/models.AnalysisResult`, 기존 프로파일러의 상세 타입은
`internal/profiler.AnalysisResult`에 있습니다. 프로파일러의 일부 CLI는 전용 결과를
직접 저장하며, 공통 작업 공간에 연결하는 경로는 필요한 형태로 변환합니다.
정밀한 수치와 원본별 확장 정보의 규칙은 [데이터 모델](DATA_MODEL.md)에 있습니다.

**사용자에게 이렇게 설명할 수 있습니다:** “파일을 읽는 역할과 계산하는 역할을 나눕니다.
계산한 결과를 공통 형식으로 만들기 때문에 같은 자료를 화면, 저장, 보고서에서 활용할 수 있습니다.”

## 4. 화면에 보이는 결과와 저장한 조사 건은 어떻게 다른가요?

![사용자가 저장을 실행하면 결과 JSON과 참조를 로컬 케이스에 보관하고 다시 열 때 저장 결과를 복구하는 순서](diagrams/architecture/04-case-lifecycle.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 04-case-lifecycle -->
```mermaid
sequenceDiagram
  actor U as 사용자
  participant W as 작업 공간 화면
  participant G as Go 서비스
  participant S as 로컬 케이스 저장소
  U->>W: 조사 내용을 저장
  W->>G: 결과와 저장 요청 전달
  G->>S: 결과 JSON과 관련 참조 저장
  S-->>G: 조사 ID와 저장 버전
  G-->>W: 저장 완료 안내
  U->>W: 저장한 조사 다시 열기
  W->>G: 조사와 결과 ID 전달
  G->>S: 저장한 결과 JSON 읽기
  S-->>G: 당시 저장한 결과
  G-->>W: 화면에 표시할 결과와 조회 참조
  Note over W,S: 원본 재분석은 사용자가 별도로 실행
```

</details>

작업 공간은 현재 살펴보는 결과를 모으는 곳입니다. **케이스**는 다음에 다시 열기 위해
저장한 조사 건입니다. 결과가 화면에 표시된 것과 케이스 저장이 완료된 것은 별개입니다.

케이스에는 분석 당시의 결과 JSON과 관련 원본, 수집 조건, 비교 기준 등의 참조를
보관할 수 있습니다. 원본은 외부 파일을 참조하거나 관리하는 복사본으로 저장할 수 있으며,
선택한 방식에 따라 다시 열 때 원본을 사용할 수 있는지가 달라집니다.

| 보관 대상 | 목적 | 알아둘 점 |
| --- | --- | --- |
| 작업 공간 목록 | 현재 결과 선택과 화면 조작 | 화면의 목록만으로 장기 저장을 보장하지 않음 |
| 분석 결과 캐시 | 반복 조회와 화면 표시를 돕기 위한 결과 보관 | 보존 정책과 사용 중인 참조에 따라 정리될 수 있음 |
| 저장한 케이스 | 조사 내용과 결과를 나중에 재현 | 명시적인 저장 완료 확인 필요 |
| 원본 참조 또는 복사본 | 출처 확인과 재분석 | 외부 원본이 옮겨지거나 바뀌면 가용 상태가 달라짐 |
| 내보낸 보고서 | 공유와 발표 | 원본 분석과 별도의 파일이며 자동 갱신되지 않음 |

저장 결과를 다시 열 때는 저장한 JSON을 읽습니다. 원본을 최신 분석기로 다시 계산하려면
사용자가 재분석을 실행해야 합니다. 변경 전후 비교도 단위, 측정 방식, 대상과 수집 조건이
맞는지 확인한 뒤 수행합니다. 해시는 저장한 내용이 바뀌었는지 확인하는 데 사용합니다.

기본 상태 저장 위치는 운영체제의 사용자 설정 경로 아래 `ArchScope/diagnostics`입니다.
그 안의 `case-store`는 케이스를, `evidence-cache`는 분석 결과 조회를 위한 캐시를 맡습니다.
검증이나 격리 실행에서는 절대 경로의 `ARCHSCOPE_STATE_ROOT`로 별도 위치를 지정할 수 있습니다.

**사용자에게 이렇게 설명할 수 있습니다:** “작업 공간은 펼쳐 놓은 자료이고, 케이스는 저장한
조사 파일입니다. 다시 열면 저장 당시 결과를 보고, 새로 계산하려면 재분석을 실행합니다.”

## 5. 어떤 데이터가 외부로 나가나요?

![기본 파일 분석은 컴퓨터 안에서 처리하며 선택적 Ollama 연결과 HTTP 통신은 별도 경로를 사용하는 데이터 경계](diagrams/architecture/05-data-boundaries.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 05-data-boundaries -->
```mermaid
flowchart TB
  subgraph PC["사용자의 컴퓨터"]
    subgraph BASIC["기본 파일 분석"]
      F["로컬 파일"] --> E["분석 엔진"] --> R["결과와 보고서"]
    end
    subgraph OPTIONAL["명시적으로 사용하는 별도 기능"]
      A["AI 해석 지원 모듈"]
      B["HTTP 요청 보내기<br/>Request Builder"]
      C["Windows HTTP 프록시 수집"]
    end
    L["로컬 Ollama<br/>기본 비활성"]
    R -. 선택한 근거와 마스킹 .-> A
    A -. localhost 연결 .-> L
  end
  T["사용자가 지정하거나<br/>수집 중인 요청의 대상 서버"]
  B -->|요청 전송| T
  C -->|지원 프록시 요청 전달| T
```

</details>

기본 파일 분석, 케이스 저장과 보고서 생성은 사용자의 컴퓨터에서 수행합니다.
이 작업을 위해 파일을 외부 분석 서버로 올리지 않습니다. 연결 기능은 별도로 구분합니다.

| 경로 | 데이터가 향하는 곳 | 실행 조건 |
| --- | --- | --- |
| 기본 파일 분석과 저장 | 로컬 엔진과 사용자 저장 경로 | 지원 입력과 처리 한도 안에서 실행 |
| AI 해석 지원 모듈 | 같은 컴퓨터의 localhost Ollama | 기본 비활성, 선택 근거 마스킹과 응답의 근거 참조 검증 |
| Request Builder | 사용자가 지정한 HTTP 대상 | 사용자가 요청 전송 실행 |
| Windows HTTP 수집 | 지원 프록시 경로에서 요청이 향하는 서버 | 명시적 세션 시작, 수집 조건과 보안 검사 적용 |

AI 실행 클라이언트, 민감한 값 가리기, 근거 검증 코드는 `internal/aiinterpretation`에
있습니다. 데스크톱의 `EvaluateAiInterpretation`은 AI 결과를 검증하는 진입점입니다.
도표의 AI 연결은 이 지원 모듈의 경계를 나타내며, 모든 분석 화면이 자동으로 AI 생성을
실행한다는 뜻은 아닙니다. 기본 분석은 AI를 사용하지 않아도 동작합니다.

**오프라인 세션 모드**는 HTTP 수집, Request Builder, Ollama와 자동화 제어를 차단합니다.
JFR은 미리 변환한 JSON을 사용합니다. 이 정책은 앱이 관리하는 기능의 차단이며,
운영체제나 WebView까지 포함한 실제 외부 통신 여부는 별도의 실행 관측으로 확인합니다.
설치 전에 필요한 렌더링 구성 요소와 도구를 준비하는 방법은 [오프라인 안내](OFFLINE_PACKS.md)에 있습니다.

## 6. 설치 파일에는 무엇이 들어 있나요?

![공유 Go 코드를 데스크톱 앱과 CLI로 빌드하고 플랫폼별 WebView로 화면을 표시하는 배포 구조](diagrams/architecture/06-distribution.svg)

<details>
<summary>도표 원본 보기 (Mermaid)</summary>

<!-- architecture-diagram: 06-distribution -->
```mermaid
flowchart TB
  G["공유하는 Go 엔진 코드"] --> D["데스크톱 앱 빌드<br/>archscope-app"]
  G --> C["명령줄 도구 빌드<br/>archscope-engine"]
  F["React 화면 빌드<br/>로컬 화면 자산"] --> D
  D --> M["macOS 앱<br/>시스템 WebKit"]
  D --> W["Windows 앱<br/>WebView2"]
  D --> L["Linux 앱<br/>GTK4 / WebKitGTK"]
  C --> S["터미널과 자동화<br/>파일 분석과 내보내기"]
```

</details>

화면 빌드 결과는 프로덕션 데스크톱 실행 파일에 포함됩니다. Wails가 운영체제의
WebView와 창, 메뉴, 파일 선택 기능을 연결합니다. WebView는 화면을 표시하고,
분석 계산은 함께 실행되는 Go 코드가 수행합니다.

| 실행 형태 | 사용하는 방법 | 필요한 구성 |
| --- | --- | --- |
| 데스크톱 앱 | 창을 열어 분석하고 결과 조작 | 해당 운영체제의 WebView와 네이티브 구성 요소 |
| Go CLI | 터미널이나 자동화에서 명령 실행 | 해당 OS와 아키텍처의 실행 파일, 명령별 필요한 입력과 도구 |
| 개발 실행 | Wails 창에 개발용 화면 자산 연결 | Go, Node.js, Wails CLI, Task와 플랫폼 개발 도구 |

브라우저에서 개발용 Vite 주소만 열면 제품의 Go 연결이 초기화되지 않습니다.
기존 Python/FastAPI, 독립 브라우저 앱, Electron과 서버 호스팅 경로는 과거 구현으로
분리되어 있습니다. Docker 교차 빌드는 네이티브 설치 파일을 만드는 개발 도구입니다.

현재 RC2 배포 대상은 macOS Apple Silicon arm64, Windows x64, Linux x64입니다.
도표는 플랫폼별 구조를 보여 주며 모든 CPU 아키텍처의 설치 파일 배포를 뜻하지 않습니다.
설치 조건과 실제 검증 범위는 [릴리스 안내](releases/v0.4.0-rc.2.md)를 기준으로 확인하세요.

## 7. 개발자가 실제 코드와 대조할 때

| 역할 | 대표 코드 경로 |
| --- | --- |
| 앱 시작과 서비스 등록 | [`main.go`](../../apps/engine-native/cmd/archscope-app/main.go) |
| 화면과 Go 호출 연결 | [`frontend/src/bridge`](../../apps/engine-native/cmd/archscope-app/frontend/src/bridge) |
| 화면의 작업 공간 상태 | [`analysisWorkspace.ts`](../../apps/engine-native/cmd/archscope-app/frontend/src/state/analysisWorkspace.ts) |
| 범용 가져오기와 작업 상태 | [`internal/analysis`](../../apps/engine-native/internal/analysis), [`internal/ingestion`](../../apps/engine-native/internal/ingestion) |
| 입력 파싱과 분석 | [`internal/parsers`](../../apps/engine-native/internal/parsers), [`internal/analyzers`](../../apps/engine-native/internal/analyzers) |
| 전용 프로파일러 | [`internal/profiler`](../../apps/engine-native/internal/profiler) |
| 공통 결과와 조회 규칙 | [`internal/models`](../../apps/engine-native/internal/models), [`internal/resultcontract`](../../apps/engine-native/internal/resultcontract) |
| 저장과 다시 열기 연결 | [`caseservice.go`](../../apps/engine-native/cmd/archscope-app/caseservice.go), [`internal/cases`](../../apps/engine-native/internal/cases) |
| 보고서와 시각 자료 | [`internal/exporters`](../../apps/engine-native/internal/exporters), [`internal/visuals`](../../apps/engine-native/internal/visuals) |
| HTTP 작업 | [`internal/capture`](../../apps/engine-native/internal/capture) |
| AI 지원과 검증 | [`internal/aiinterpretation`](../../apps/engine-native/internal/aiinterpretation) |
| 오프라인 기능 차단 | [`internal/netpolicy`](../../apps/engine-native/internal/netpolicy), [`internal/distribution`](../../apps/engine-native/internal/distribution) |
| 책임 경계 검사 | [`boundaries_test.go`](../../apps/engine-native/internal/architecture/boundaries_test.go) |

파서, 분석기, 내보내기와 화면의 책임은 분리합니다. 새 정규화 모델과 분석기는
원본 읽기나 화면 코드에 의존하지 않도록 경계를 검사하며, 기존 호환 예외는 코드에
명시되어 있습니다. 지원 포맷이 늘어날 때는 결과 구조와 해당 결과의 조회 규칙도 함께 확인합니다.

소스는 `apps/engine-native/`, 현재 문서는 `docs/en`과 `docs/ko`에서 관리합니다.
과거 Python 엔진과 웹 화면은 `archive/`에 참조용으로 남아 있습니다.
빌드와 테스트 명령은 [네이티브 앱 가이드](NATIVE_APP.md)를 참고하세요.

### 도표 수정과 재생성

도표는 이 문서의 접힌 Mermaid 원본에서 관리하고, 표시에는 SVG 파일을 사용합니다.
SVG는 문서에서 바로 보거나 별도 파일로 열어 설명 자료로 사용할 수 있습니다.
Mermaid CLI 11.12.0과 실행 가능한 Chromium 환경을 준비한 후 저장소 루트에서 실행합니다.

```bash
MERMAID_CLI=/path/to/mmdc node scripts/render-architecture-diagrams.mjs
```

브라우저 경로를 지정해야 하면 `MERMAID_PUPPETEER_CONFIG`에 Puppeteer 설정 JSON 경로를
전달합니다. 제품의 Go와 npm 의존성에는 이 문서 생성 도구를 추가하지 않습니다.

## 이어서 읽기

- [쉬운 솔루션 소개](SOLUTION_OVERVIEW.md): 주요 기능과 실제 사용 예시
- [사용자 매뉴얼](USER_GUIDE.md): 화면에서 따라 하는 절차
- [입력 지원표](IMPORTER_SUPPORT_MATRIX.md): 도구와 파일 형식별 지원 범위
- [데이터 모델](DATA_MODEL.md): 결과 구조와 정확한 수치, 버전, 비교 규칙
- [파서 설계](PARSER_DESIGN.md): 가져오기와 처리 한도, 진단과 취소
- [케이스와 증거 조회](CASE_EVIDENCE_QUERIES.md): 저장 결과 검색과 비교 기준
- [작업표](../../work_status.md): 구현, 독립 리뷰와 실제 환경 검증의 진행 상태
