# 삭제 후보 (확인 후 일괄 삭제)

자율 작업 중에는 삭제를 보류했습니다. 아래는 모두 다시 만들 수 있거나 필요 없는 항목입니다.
일어나서 확인한 뒤 PowerShell에서 한 줄씩 실행하세요.

| 경로 | 크기(대략) | 이유 | 삭제 명령 |
|---|---|---|---|
| `C:\Users\82102\AppData\Local\CrashDumps` | 138MB | 프로그램 충돌 덤프(진단용) | `Remove-Item -Recurse -Force C:\Users\82102\AppData\Local\CrashDumps\*` |
| `C:\Users\82102\AppData\Local\electron\Cache` | 104MB | Electron 다운로드 캐시(재다운로드됨) | `Remove-Item -Recurse -Force C:\Users\82102\AppData\Local\electron\Cache` |
| `C:\Users\82102\AppData\Local\Temp\codex-install-*` | 135MB | 3일 전 설치 임시 파일 | `Remove-Item -Recurse -Force C:\Users\82102\AppData\Local\Temp\codex-install-*` |
| `C:\Users\82102\tripquest-web-deploy\dist-old-*` | 각 8MB | 이전 웹 배포본(최신 dist만 필요) | `Remove-Item -Recurse -Force C:\Users\82102\tripquest-web-deploy\dist-old-*` |
| `C:\Users\82102\travel` (원본) | 약 70MB(의존성 제외) | D:\Projects\travel로 이전 완료·해시 검증됨. 충분히 써 본 뒤 삭제 | `Remove-Item -Recurse -Force C:\Users\82102\travel` |

확인이 필요한 항목(제가 판단하지 않음):
- `C:\Users\82102\.cache\anny` 1.9GB — 어떤 프로그램의 캐시인지 확인 후 결정하세요.
- 휴지통(`C:\$RECYCLE.BIN`) — 개인 파일이 있을 수 있어 비우지 않았습니다.

UI 리디자인(2026-12-24 밤) 작업 중 생긴 항목 — 결과를 확인한 뒤 지워도 됩니다:

| 경로 | 이유 | 삭제 명령 |
|---|---|---|
| `D:\Projects\travel-redesign\work` | 중간 캡처(iter0–iter3). 최종본은 `after\`에 복사됨 | `Remove-Item -Recurse -Force D:\Projects\travel-redesign\work` |
| `D:\Projects\travel-redesign\proto\lib` | 프로토타입용 MapLibre 사본(node_modules에서 복사) | 프로토타입을 더 보지 않을 때 `Remove-Item -Recurse -Force D:\Projects\travel-redesign\proto\lib` |
