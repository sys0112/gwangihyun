-- 1) 인자 사전
CREATE TABLE analysis_arg (
  arg_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  arg_nm       TEXT NOT NULL UNIQUE,                      -- 인자명
  unit         TEXT,                                     -- 예: 'm/일'
  description  TEXT
);

CREATE TABLE analysis_value (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,        -- uid
  period  TEXT NOT NULL
          CHECK (length(period) = 4 AND period GLOB '[0-9][0-9][0-9][0-9]'),  -- 분석기간
  sup_cd  TEXT NOT NULL CHECK (sup_cd IN ('SUP001','SUP002','SUP003')),        -- 수요처
  arg_id  INTEGER NOT NULL REFERENCES analysis_arg(arg_id),                    -- 인자 ID
  sgg_cd  TEXT NOT NULL REFERENCES sgg(bjcd),                                   -- 시군구 코드
  val     REAL NOT NULL                                                         -- 값
);

-- (period, sup_cd, arg_id, sgg_cd) 조합 유일 보장
CREATE UNIQUE INDEX ux_analysis_value
  ON analysis_value(period, sup_cd, arg_id, sgg_cd);

-- 자주 조회하는 패턴이면 보조 인덱스(선택)
CREATE INDEX ix_analysis_value_sgg
  ON analysis_value(sgg_cd, period, sup_cd);
CREATE INDEX ix_analysis_value_arg
  ON analysis_value(arg_id, period, sup_cd);

/* 1) 결과 실행(헤더) */
CREATE TABLE result_run (
  run_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  period        TEXT NOT NULL
                CHECK (length(period)=4 AND period GLOB '[0-9][0-9][0-9][0-9]'),
  sup_cd        TEXT NOT NULL CHECK (sup_cd IN ('SUP001','SUP002','SUP003')),
  sgg_cd        TEXT NOT NULL REFERENCES sgg(bjcd),
  transform     TEXT NOT NULL CHECK (transform IN ('Z-score','Rescaling')),
  weight_scheme TEXT NOT NULL CHECK (weight_scheme IN ('equal','custom')),
  wt_method     TEXT,                /* 세부 알고리즘명 등 */
  arg_dt    DATETIME NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_result_run_lookup
  ON result_run(period, sup_cd, sgg_cd, transform, arg_dt);

/* 2) 실행별 인자 가중치(동일/사용자정의 모두 여기에 “그때의 확정값”으로 저장) */
CREATE TABLE result_weight (
  run_id  INTEGER NOT NULL REFERENCES result_run(run_id) ,
  arg_id  INTEGER NOT NULL REFERENCES analysis_arg(arg_id),
  weight  REAL    NOT NULL,
  PRIMARY KEY (run_id, arg_id)
);
CREATE INDEX ix_result_weight_run ON result_weight(run_id);



/* 4) 실행의 대안 목록 */
CREATE TABLE result_alt (
  run_id    INTEGER NOT NULL REFERENCES result_run(run_id),
  alt_idx   INTEGER NOT NULL CHECK (alt_idx >= 0),  /* 0,1,2,... */
  alt_label TEXT,
  alt_score REAL,  /* 대안 총점(선택: 미리 적재하거나 VIEW로 계산해도 됨) */
  PRIMARY KEY (run_id, alt_idx)
);

/* 5) 상세값: 대안 × 인자별 결과 */
CREATE TABLE result_detail (
  run_id   INTEGER NOT NULL,
  alt_idx  INTEGER NOT NULL,
  arg_id   INTEGER NOT NULL REFERENCES analysis_arg(arg_id) ,
  norm_val REAL,  /* 표준화/스케일링 후 값 */
  pct_val  REAL,  /* 퍼센트 표현 필요 시 */
  wt_val   REAL,  /* 가중 기여값 = weight * norm_val 등 */
  PRIMARY KEY (run_id, alt_idx, arg_id),
  FOREIGN KEY (run_id, alt_idx)
    REFERENCES result_alt(run_id, alt_idx)
);
CREATE INDEX ix_result_detail_alt ON result_detail(run_id, alt_idx);
CREATE INDEX ix_result_detail_arg ON result_detail(arg_id);

CREATE TABLE sgg (
  id      INTEGER PRIMARY KEY,
  bjcd    TEXT NOT NULL CHECK(length(bjcd)=10),  -- 법정동코드 (시군구)
  name    TEXT NOT NULL,                         -- 시군구명
  divi    TEXT,                                  -- 분류코드(HJD007)
  scls    TEXT,                                  -- 축척 코드
  fmta    TEXT,                                  -- 메타 일련코드
  UNIQUE (bjcd)
);
CREATE INDEX ix_sgg_bjcd ON sgg(bjcd);
CREATE INDEX ix_sgg_name ON sgg(name);

CREATE TABLE basin_code (
  id     INTEGER PRIMARY KEY,                  -- 자동증가 PK (rowid)
  dtype  TEXT NOT NULL CHECK (dtype IN ('B','M','S')),
  code   CHAR(6) NOT NULL,
  name   TEXT NOT NULL,

  -- 계층을 쓸 거면 parent_id로 (선택)
  parent_id INTEGER REFERENCES basin_code(id)
             ON UPDATE CASCADE ON DELETE SET NULL,

  -- 도메인 고유성은 여전히 보장
  CONSTRAINT uq_basin_dtype_code UNIQUE (dtype, code)
);
-- 조회 최적화(선택)
CREATE INDEX ix_basin_dtype_code ON basin_code(dtype, code);
CREATE INDEX ix_basin_parent     ON basin_code(parent_id);
