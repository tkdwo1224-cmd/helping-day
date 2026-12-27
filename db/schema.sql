-- 앱 안의 표와 분석용 표가 함께 따르는 구조. 기록은 고치지 않고 쌓는다.
-- 성향(잘 맞는 때, 종류)은 저장하지 않는다. response에서 다시 계산한다(src/engine.js의 replay).
PRAGMA foreign_keys = ON;
CREATE TABLE app_user (user_id TEXT PRIMARY KEY, last_export_at TEXT NOT NULL, app_version TEXT NOT NULL);
CREATE TABLE action (id TEXT NOT NULL, catalog_version INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('move','rest','care','step','sleep')),
  load INTEGER NOT NULL CHECK (load BETWEEN 1 AND 3), minutes INTEGER NOT NULL, outdoor INTEGER NOT NULL, social INTEGER NOT NULL, PRIMARY KEY (id, catalog_version));
CREATE TABLE consent (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, item TEXT NOT NULL, version TEXT NOT NULL, granted INTEGER NOT NULL,
  created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
CREATE TABLE profile (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, wake TEXT NOT NULL, start TEXT NOT NULL, "end" TEXT NOT NULL, sleep REAL NOT NULL,
  answers TEXT NOT NULL, created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
CREATE TABLE day_state (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, day TEXT NOT NULL, sleep TEXT NOT NULL CHECK (sleep IN ('ok','short','very_short')),
  early INTEGER NOT NULL, created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
-- day: 그 사람이 일어난 때를 기준으로 한 하루. candidates: 고르지 않은 후보까지 [행동, 때, 점수]
CREATE TABLE suggestion (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, day TEXT NOT NULL, attempt INTEGER NOT NULL, action_id TEXT NOT NULL, catalog_version INTEGER NOT NULL,
  slot TEXT NOT NULL, slot_rel REAL NOT NULL, policy TEXT NOT NULL CHECK (policy IN ('best','random')), propensity REAL NOT NULL CHECK (propensity > 0 AND propensity <= 1),
  score REAL NOT NULL, candidates TEXT NOT NULL, reason TEXT NOT NULL, engine_version TEXT NOT NULL, created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL,
  FOREIGN KEY (action_id, catalog_version) REFERENCES action (id, catalog_version));
CREATE TABLE response (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, suggestion_id TEXT NOT NULL REFERENCES suggestion,
  type TEXT NOT NULL CHECK (type IN ('accept','refuse','expire','done','not_done')), has_note INTEGER NOT NULL, created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
-- 불편함. 해결 여부는 voc_event의 마지막 solved/reopened로 정한다. 쓴 글은 내보내지 않는다.
CREATE TABLE voc (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, kind TEXT NOT NULL CHECK (kind IN ('plain','mismatch','pointless','same','hard','broken','etc')),
  has_text INTEGER NOT NULL, screen TEXT NOT NULL, day TEXT NOT NULL, suggestion_id TEXT, context TEXT, created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
CREATE TABLE voc_event (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_user, voc_id TEXT NOT NULL REFERENCES voc, type TEXT NOT NULL CHECK (type IN ('sent','solved','reopened')),
  created_at TEXT NOT NULL, simulated INTEGER NOT NULL, app_version TEXT NOT NULL);
CREATE INDEX response_by_suggestion ON response (suggestion_id);
-- 하루 첫 제안만 비교한다. 답이 없는 날도 분모에 들어간다. 시험 도구로 만든 기록은 뺀다.
CREATE VIEW first_offer AS SELECT s.user_id, s.day, s.policy, s.propensity, s.action_id, s.slot,
  EXISTS (SELECT 1 FROM response r WHERE r.suggestion_id = s.id AND r.type = 'accept') AS accepted,
  EXISTS (SELECT 1 FROM response r WHERE r.suggestion_id = s.id AND r.type = 'done') AS done
  FROM suggestion s WHERE s.attempt = 1 AND s.simulated = 0;
