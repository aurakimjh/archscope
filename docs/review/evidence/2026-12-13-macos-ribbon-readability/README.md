# macOS compact ribbon readability

On 2026-12-13 the visible macOS arm64 WebView used a 900×768-point window
request, a measured 899×767-point window and 125% WebView zoom. The backing
scale was 2× and the WebView viewport was 720 CSS pixels wide. The test used a
dedicated profile and the dark theme. The [native geometry receipt](native.json)
records the measured window and viewport.

The five View ribbons were inspected through native window screenshots and
accessibility readback. The visible ribbon labels showed complete characters
without clipped text or missing glyphs on these screens.

| Language | Visible View group labels |
| --- | --- |
| English | Ribbon, Language, Theme, Settings |
| Korean | 리본, 언어, 테마, 설정 |
| Japanese | リボン, 言語, テーマ, 設定 |
| Simplified Chinese | 功能区, 语言, 主题, 设置 |
| Taiwan Traditional Chinese | 功能區, 語言, 佈景主題, 設定 |

The language selector rendered all five language names. The Japanese profiler
file-prompt text below the ribbon displayed an ellipsis beside its Help control.
The compact Traditional Chinese Analysis ribbon showed all five group labels.
Its last group, 瀏覽器, opened inside the window and showed 瀏覽器 CPU and
Lighthouse 稽核 in full.

Native keyboard verification in Traditional Chinese started in File. Back
returned focus to 檔案. Right Arrow moved to 常用 and then 分析, and Home
returned focus to 檔案. The native screenshot showed the visible outline on
常用. Tab reached the overflow selector, display options and group summaries.
Return opened JVM, and Option+Tab reached the GC 日誌 command inside the
expanded group. Ordinary Tab moved on to the next summary on this Mac.

The product source at the start of this check was `622ab1b122766ce888a5c58c6ab19670b46115d0`.
The audit binary SHA-256 was `768061481573ea98c3a171a313e7238b40f801baa25f53c2251546d82cd80256`.
This scoped check covers native rendering and the observed input paths.
Independent language review, IME composition and Windows acceptance remain open.
