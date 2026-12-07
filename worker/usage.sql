CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  event TEXT NOT NULL,
  lang TEXT NOT NULL,
  country TEXT NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (day, tool, event, lang, country)
) WITHOUT ROWID;
