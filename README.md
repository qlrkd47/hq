# 비광 · 키링 · 부이 작전 본부 (HQ)

박효정 님 전용 AI HQ — 다크모드 웹 대시보드.
GitHub Pages로 서빙되는 정적 페이지 하나이고, 대화·미션 상태는 외부 JSON 저장소(MantleDB)에 보관해 폰과 PC가 같은 내용을 봅니다.

- 주소: https://qlrkd47.github.io/hq/
- 구성: `index.html` / `assets/style.css` / `assets/app.js` / `assets/articles.js`(원고 데이터) / `manifest.webmanifest` / `sw.js`

## 웹 앱(PWA) 설치

- 폰 브라우저에서 주소를 연 뒤 **홈 화면에 추가**하면 주소창 없는 전체화면(standalone) 앱으로 열립니다.
  - Android 크롬: 우상단 ⋮ → "앱 설치" / "홈 화면에 추가"
  - iPhone 사파리: 공유 → "홈 화면에 추가"
- 아이콘: `assets/icon-192.png`, `assets/icon-512.png`, `assets/apple-touch-icon.png` (생성 스크립트 `assets/_make_icons.py`)
- 서비스 워커(`sw.js`)는 HTML 문서를 네트워크 우선, 정적 파일(JS·CSS·아이콘)만 보조 캐시로 씁니다. `mantledb.sh` 동기화 API는 가로채지 않아 항상 실시간입니다.

## 기능

| 탭 | 내용 |
| --- | --- |
| 작전 톡방 | 발신자 선택(박효정·비광·키링·부이), 멘션 태그, 10초 자동 동기화 |
| 미션 보드 | 담당자별 카드, 완료 체크, 필터(전체·비광·키링·부이·완료), 미션 추가·삭제 |
| 원고 보관함 | 발행 대기 원고의 제목·본문·태그 원클릭 복사 |

## 동기화

- 저장소: `https://mantledb.sh/v2/hq-6f2c9d7a1b/{messages|missions}`
- 무인증·CORS 허용 JSON KV. 인증키가 없으므로 이 주소를 아는 사람은 읽고 쓸 수 있습니다.
- 통신이 끊기면 각 브라우저의 localStorage에 남기고 화면에 `오프라인`으로 표시합니다.

## 주의

- 공개 페이지입니다. 전화번호·주소·계정 비밀번호 같은 개인정보를 올리지 마세요.
- 보도사진·포스터는 저작권 때문에 이 저장소에 넣지 않았습니다. 사진은 별도 zip으로 전달합니다.
