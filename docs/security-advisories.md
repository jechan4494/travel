# 남아 있는 의존성 보안 권고 (2026-12-23 확인)

`npm audit` 결과: High 2건, Moderate 2건. 이 4건은 모두 아래 하나의 경로에서 나옵니다.
`scripts/audit-dependencies.mjs`는 High 이상이 있으면 실패하도록 그대로 두었습니다.
CI에서는 이 검사를 별도 job(`dependency-audit`)으로 분리했습니다. 그래서 다른 검사는 계속 실행되고, 이 job만 빨간색으로 남습니다.

## 의존성 경로
```
tripquest
└─ react-native-svg@15.16.0          (직접 의존성, Expo SDK 58 권장 버전 ~15.16.0)
   └─ css-select@5.2.2               (react-native-svg가 ^5.1.0으로 고정)
      ├─ domutils@3.2.2              ← High
      └─ css-what@6.x                ← Moderate
```

## 공식 권고와 대조한 결과
| 패키지 | 권고 | 심각도 | 영향 버전 | 고쳐진 버전 |
|---|---|---|---|---|
| domutils | GHSA-42h4-gpjh-8xhf: 깊거나 넓은 문서에서 `removeSubsets()` CPU 과다 사용 | High | 1.3.0 – 4.0.2 | 4.1.0+ |
| domutils | GHSA-67qx-9g9r-35qr: 중첩 feed 항목에서 `getFeed()` 미디어 객체 폭증 | High | 2.8.0 – 4.0.2 | 4.1.0+ |
| domutils | GHSA-qx47-vpjg-465w, GHSA-f3vc-4w2g-4762, GHSA-5pwf-qwq7-cwxj, GHSA-pvqx-4ghw-x6gp: 깊은 중첩 문서의 2차 시간·스택 오버플로 | Moderate | ~4.0.2 | 4.1.0+ |
| css-select | 위 domutils를 쓰기 때문에 High로 집계 | High | ≤6.0.0 | 7.x |
| css-what | GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff: 선택자 구분자 재출력, 깊은 중첩 선택자 스택 오버플로 | Moderate | <8.1.0 | 8.1.0+ |

모두 **공격자가 만든 HTML/XML/CSS를 이 라이브러리로 파싱할 때** 생기는 서비스 거부(DoS) 또는 CSS 주입 문제입니다.

## 이 프로젝트에서 호출되는지
- 이 라이브러리들은 `react-native-svg/css` 진입점(`lib/module/css/css.js`의 `SvgCss`, `SvgCssUri`, `WithLocalSvg`)에서만 import됩니다.
- 앱 코드(`app/`, `src/`)에는 `react-native-svg/css` import가 없습니다(`grep` 확인).
- 운영 웹 빌드(`expo export --platform web`) 번들을 검사한 결과는 다음과 같습니다.
  - `css-select`, `css-what`, `removeSubsets`, `getFeed` 문자열이 0건입니다.
  - `SvgCss`는 "`react-native-svg/css`에서 import하세요"라는 오류만 던지는 스텁입니다.
- 앱은 외부에서 받은 SVG나 HTML을 이 경로로 파싱하지 않습니다.
- 결론: **설치는 되어 있지만 실행 중 도달하는 경로가 없습니다.** 실제 위험은 낮습니다.

## 호환 가능한 수정 버전이 있는지
- domutils 3.x에는 수정판이 없습니다. 4.1.0부터 고쳐졌습니다.
- domutils 4.x는 ESM 전용(`"type": "module"`)이고 domhandler 6이 필요합니다. CommonJS인 css-select 5에 `overrides`로 넣으면 `require()`가 깨질 수 있습니다.
- 수정된 css-select 7.0.0은 domutils ^4.0.2와 css-what ^8을 쓰지만, react-native-svg 최신판(15.16.2)도 아직 `css-select ^5.1.0`을 요구합니다.
- `npm audit fix --force`가 제안하는 것은 `react-native-svg@10.0.0`으로 내려가는 **강제 다운그레이드**입니다. Expo SDK 58과 맞지 않아 적용하지 않았습니다.
- 결론: 지금 적용할 수 있는 호환 수정판은 없습니다.

## 업데이트 추적 방법
1. CI `dependency-audit` job이 push와 PR마다 실행됩니다. 권고가 풀리면 자동으로 초록색이 됩니다.
2. 확인할 곳:
   - react-native-svg 릴리스: https://github.com/software-mansion/react-native-svg/releases
   - `npm view react-native-svg dependencies.css-select`가 `^7` 이상이 되는지
3. Expo SDK를 올릴 때 `npx expo install react-native-svg` 다음 `node scripts/audit-dependencies.mjs`를 실행하세요.
4. 앱에서 `react-native-svg/css`(`SvgCss`, `SvgCssUri`)를 쓰기 시작하면 위험도가 올라갑니다. 그 전에 이 문서를 다시 검토하세요.
