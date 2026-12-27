# 오늘의 한마디 (안드로이드 데모)

지금 생활에서 가장 부담 없는 한 걸음을 하루 한 번 제안하는 앱입니다.

> 이 저장소는 **비공개(Private)** 로 쓰세요. 저장소 Settings > General 맨 아래 Danger Zone > Change visibility에서 바꿉니다.

## 휴대폰에 설치하기
1. [GitHub Desktop](https://desktop.github.com)을 설치하고 `tkdwo1224-cmd` 계정으로 로그인합니다.
2. File > Add local repository에서 이 폴더를 고릅니다. 올릴 주소는 이미 연결되어 있습니다.
3. 위쪽의 Publish branch(또는 Push origin)를 누릅니다.
4. [Actions](https://github.com/tkdwo1224-cmd/helping-day/actions)에서 초록색 체크가 뜰 때까지 기다립니다.
5. 휴대폰 브라우저로 [Releases](https://github.com/tkdwo1224-cmd/helping-day/releases)에 들어가 `hanmadi-demo.apk`를 받습니다. 비공개 저장소라면 GitHub 로그인이 필요합니다.
6. 파일을 열고, 이 출처의 앱 설치를 허용한 뒤 설치합니다.

## 폴더
| 위치 | 내용 |
|---|---|
| `data/actions.json` | 행동 목록 30개. 고치면 `version`을 1 올립니다 |
| `db/schema.sql` | DB 구조. 앱과 분석이 함께 따릅니다 |
| `src/engine.js` | 제안을 고르는 규칙 |
| `src/db.js` | 휴대폰 안의 DB |
| `src/app.js`, `src/app.css` | 화면 |
| `tools/build_db.py` | 내보낸 기록을 모아 분석용 DB를 만듭니다 |
| `test/` | 자동 검사. 하나라도 틀리면 앱이 만들어지지 않습니다 |

## 불편함 처리
앱의 **불편함** 탭에서 남기고, 모아서 [GitHub Issues](https://github.com/tkdwo1224-cmd/helping-day/issues?q=label%3Avoc)로 보냅니다. 고친 버전을 설치한 뒤 앱에서 "해결됐어요"를 누르고, 이슈의 체크박스도 표시합니다.

## 기록 분석
앱에서 기록을 내보내 `data/exports`에 넣고 실행합니다.

    python3 tools/build_db.py

## 고쳐서 확인하기
Node 24가 필요합니다. `npm ci`, `npm test`, `npm run build -- --preview`를 차례로 실행하면 브라우저로 열 수 있는 `preview.html`이 생깁니다.

## 정식 테스트 전에 바꿀 것
- `android/app/demo.keystore`는 데모용 공개 키입니다. 스토어에는 새 키로 올립니다.
- 다른 사람의 기록을 받기 시작하면 git이 아니라 삭제할 수 있는 서버 DB(PostgreSQL)로 옮깁니다.
