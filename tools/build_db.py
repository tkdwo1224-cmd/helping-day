#!/usr/bin/env python3
"""앱에서 내보낸 파일(data/exports/*.json)을 모아 분석용 DB(build/hanmadi.db)를 만들고 요약을 보여준다.
사용법: python3 tools/build_db.py [--with-simulated]
"""
import json, pathlib, sqlite3, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
TABLES = ["consent", "profile", "day_state", "suggestion", "response", "voc", "voc_event"]

def build(exports, target):
    target.parent.mkdir(exist_ok=True); target.unlink(missing_ok=True)
    db = sqlite3.connect(target); db.executescript((ROOT / "db/schema.sql").read_text(encoding="utf-8"))
    cat = json.loads((ROOT / "data/actions.json").read_text(encoding="utf-8"))
    db.executemany("INSERT INTO action VALUES (?,?,?,?,?,?,?,?)", [(a["id"], cat["version"], a["name"], a["kind"], a["load"], a["minutes"], a["outdoor"], a["social"]) for a in cat["actions"]])
    # 같은 사람이 여러 번 내보내면 기록이 겹친다. 고유 번호로 한 번만 넣는다.
    for f in sorted(exports, key=lambda f: json.loads(f.read_text(encoding="utf-8"))["exported_at"]):
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("format") != 1: sys.exit(f"{f.name}: 알 수 없는 형식입니다")
        db.execute("INSERT INTO app_user VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_export_at=excluded.last_export_at, app_version=excluded.app_version", (d["user_id"], d["exported_at"], d["app_version"]))
        for t in TABLES:
            cols = [c[1] for c in db.execute(f"PRAGMA table_info({t})")]
            for r in d["tables"].get(t, []):
                r = {**r, "user_id": d["user_id"]}
                v = [json.dumps(r[c], ensure_ascii=False) if isinstance(r[c], (list, dict)) else r[c] for c in cols]
                db.execute(f"INSERT OR IGNORE INTO {t} ({','.join(chr(34)+c+chr(34) for c in cols)}) VALUES ({','.join('?'*len(cols))})", v)
    db.commit(); return db

def summary(db, simulated=False):
    if simulated:
        sql = db.execute("SELECT sql FROM sqlite_master WHERE name='first_offer'").fetchone()[0].replace(" AND s.simulated = 0", "").replace("CREATE VIEW", "CREATE TEMP VIEW")
        db.execute(sql)
    n, days = db.execute("SELECT count(DISTINCT user_id), count(*) FROM first_offer").fetchone()
    print(f"사용자 {n}명, 제안한 날 {days}일" + (" (시험 기록 포함)" if simulated else ""))
    if not days: return print("아직 실제 기록이 없습니다.")
    for p, label in (("best", "맞춤"), ("random", "무작위")):
        # 무작위 비교는 두 방식이 모두 나올 수 있는 날(확률 1 미만)끼리만 한다
        c, a, d = db.execute("SELECT count(*), sum(accepted), sum(done) FROM first_offer WHERE policy=? AND propensity<1", (p,)).fetchone()
        print(f"{label}: {c}일" + (f", 할게 {a/c:.0%}, 했어요 {d/c:.0%}" if c else ""))
    print("표본이 작으면 차이는 우연일 수 있습니다.")

if __name__ == "__main__":
    files = list((ROOT / "data/exports").glob("*.json"))
    if not files: sys.exit("data/exports 폴더에 앱에서 내보낸 파일을 넣어주세요.")
    summary(build(files, ROOT / "build/hanmadi.db"), "--with-simulated" in sys.argv)
