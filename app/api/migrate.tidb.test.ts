import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gt } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/mysql-core";
import mysql from "mysql2/promise";
import { describe, expect, it } from "vitest";
import {
  androidDevices,
  badgeHistory,
  botTriggers,
  pollAnswers,
} from "@db/schema";
import { userCustomStatuses } from "@db/advancedSchema";

const migrationsFolder = fileURLToPath(
  new URL("../db/migrations", import.meta.url),
);

/** TiDB reserved keywords from https://docs.pingcap.com/tidb/stable/keywords/ */
const TIDB_RESERVED = new Set(
  `
ADD ALL ALTER ANALYZE AND ARRAY AS ASC BETWEEN BIGINT BINARY BLOB BOTH BY CALL
CASCADE CASE CHANGE CHAR CHARACTER CHECK COLLATE COLUMN CONSTRAINT CONTINUE
CONVERT CREATE CROSS CUME_DIST CURRENT_DATE CURRENT_ROLE CURRENT_TIME
CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DATABASES DAY_HOUR
DAY_MICROSECOND DAY_MINUTE DAY_SECOND DECIMAL DEFAULT DELAYED DELETE DENSE_RANK
DESC DESCRIBE DISTINCT DISTINCTROW DIV DOUBLE DROP DUAL ELSE ELSEIF ENCLOSED
ESCAPED EXCEPT EXISTS EXIT EXPLAIN FALSE FETCH FIRST_VALUE FLOAT FLOAT4 FLOAT8
FOR FORCE FOREIGN FROM FULLTEXT GENERATED GRANT GROUP GROUPS HAVING
HIGH_PRIORITY HOUR_MICROSECOND HOUR_MINUTE HOUR_SECOND IF IGNORE ILIKE IN INDEX
INFILE INNER INOUT INSERT INT INT1 INT2 INT3 INT4 INT8 INTEGER INTERSECT
INTERVAL INTO IS ITERATE JOIN KEY KEYS KILL LAG LAST_VALUE LATERAL LEAD LEADING
LEAVE LEFT LIKE LIMIT LINEAR LINES LOAD LOCALTIME LOCALTIMESTAMP LOCK LONG
LONGBLOB LONGTEXT LOW_PRIORITY MATCH MAXVALUE MEDIUMBLOB MEDIUMINT MEDIUMTEXT
MIDDLEINT MINUTE_MICROSECOND MINUTE_SECOND MOD NATURAL NOT NO_WRITE_TO_BINLOG
NTH_VALUE NTILE NULL NUMERIC OF ON OPTIMIZE OPTION OPTIONALLY OR ORDER OUT
OUTER OUTFILE OVER PARTITION PERCENT_RANK PRECISION PRIMARY PROCEDURE RANGE
RANK READ REAL RECURSIVE REFERENCES REGEXP RELEASE RENAME REPEAT REPLACE
REQUIRE RESTRICT REVOKE RIGHT RLIKE ROW ROW_NUMBER ROWS SECOND_MICROSECOND
SELECT SET SHOW SMALLINT SPATIAL SQL SQL_BIG_RESULT SQL_CALC_FOUND_ROWS
SQL_SMALL_RESULT SQLEXCEPTION SQLSTATE SQLWARNING SSL STARTING STORED
STRAIGHT_JOIN TABLE TABLESAMPLE TERMINATED THEN TIDB_CURRENT_TSO TINYBLOB
TINYINT TINYTEXT TO TRAILING TRIGGER TRUE UNION UNIQUE UNLOCK UNSIGNED UNTIL
UPDATE USAGE USE USING UTC_DATE UTC_TIME UTC_TIMESTAMP VALUES VARBINARY VARCHAR
VARCHARACTER VARYING VIRTUAL WHEN WHERE WHILE WINDOW WITH WRITE XOR YEAR_MONTH
ZEROFILL
`
    .trim()
    .split(/\s+/),
);

const COLUMN_TYPES =
  "serial|bigint|int|integer|tinyint|smallint|mediumint|varchar|char|text|longtext|mediumtext|tinytext|json|boolean|bool|timestamp|datetime|date|time|enum|blob|longblob|float|double|decimal|numeric";

const ORPHAN_SQL_MIGRATIONS = [
  "0010_backfill_role_permissions.sql",
  "0021_advanced_communication_suite.sql",
  "0022_bots_feature.sql",
  "0023_nexora_live.sql",
  "0024_live_room_name.sql",
] as const;

function stripSqlLiterals(sql: string): string {
  let out = "";
  for (let i = 0; i < sql.length; ) {
    if (sql.startsWith("--", i)) {
      const newline = sql.indexOf("\n", i);
      i = newline < 0 ? sql.length : newline;
      continue;
    }
    if (sql.startsWith("/*", i)) {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? sql.length : end + 2;
      continue;
    }
    const quote = sql[i];
    if (quote === "'" || quote === '"') {
      i += 1;
      while (i < sql.length) {
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      out += " ";
      continue;
    }
    if (quote === "`") {
      const end = sql.indexOf("`", i + 1);
      i = end < 0 ? sql.length : end + 1;
      out += " quoted_ident ";
      continue;
    }
    out += sql[i];
    i += 1;
  }
  return out;
}

function unquotedReservedIdentifiers(sql: string): string[] {
  const stripped = stripSqlLiterals(sql);
  const hits = new Set<string>();
  const columnDef = new RegExp(
    `(?:^|[,(])\\s*([A-Za-z_][A-Za-z0-9_]*)\\s+(?:${COLUMN_TYPES})\\b`,
    "gim",
  );
  for (const match of stripped.matchAll(columnDef)) {
    if (TIDB_RESERVED.has(match[1].toUpperCase())) hits.add(match[1]);
  }

  const namedObject = [
    /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([A-Za-z_][A-Za-z0-9_]*)/gi,
    /ALTER\s+TABLE\s+([A-Za-z_][A-Za-z0-9_]*)/gi,
    /ADD(?:\s+COLUMN)?\s+([A-Za-z_][A-Za-z0-9_]*)\s+(?:serial|bigint|int|varchar|char|text|json|boolean|timestamp|enum)/gi,
  ];
  for (const pattern of namedObject) {
    for (const match of stripped.matchAll(pattern)) {
      if (TIDB_RESERVED.has(match[1].toUpperCase())) hits.add(match[1]);
    }
  }
  return [...hits].sort();
}

async function listSqlFiles() {
  return (await readdir(migrationsFolder))
    .filter(name => name.endsWith(".sql"))
    .sort();
}

describe("TiDB/MySQL migration syntax", () => {
  it("quotes the reserved until column in the Android FCM migration", async () => {
    const sql = await readFile(
      path.join(migrationsFolder, "0031_android_fcm.sql"),
      "utf8",
    );
    expect(sql).toMatch(/`until`\s+TIMESTAMP\s+NULL/i);
    expect(sql).not.toMatch(/(?<![`\w])until\s+TIMESTAMP/i);
    expect(unquotedReservedIdentifiers(sql)).toEqual([]);
  });

  it("flags the original unquoted until DDL that failed on TiDB", () => {
    const broken = `CREATE TABLE IF NOT EXISTS android_devices (
 sessionId VARCHAR(32) PRIMARY KEY, ticket CHAR(64) UNIQUE, until TIMESTAMP NULL,
 secret CHAR(64) UNIQUE, token VARCHAR(1024), answer CHAR(64), callId VARCHAR(36),
 FOREIGN KEY (sessionId) REFERENCES account_sessions(id) ON DELETE CASCADE
);`;
    expect(unquotedReservedIdentifiers(broken)).toEqual(["until"]);
  });

  it("keeps every SQL migration free of unquoted TiDB reserved identifiers", async () => {
    const files = await listSqlFiles();
    expect(files.length).toBeGreaterThan(0);
    const problems: string[] = [];
    for (const file of files) {
      const sql = await readFile(path.join(migrationsFolder, file), "utf8");
      const hits = unquotedReservedIdentifiers(sql);
      if (hits.length > 0) problems.push(`${file}: ${hits.join(", ")}`);
    }
    expect(problems).toEqual([]);
  });

  it("registers every journal tag and accounts for orphan SQL files", async () => {
    const journal = JSON.parse(
      await readFile(path.join(migrationsFolder, "meta/_journal.json"), "utf8"),
    ) as { entries: Array<{ tag: string; when: number }> };
    const files = new Set(await listSqlFiles());
    const journalFiles = journal.entries.map(entry => `${entry.tag}.sql`);

    for (const file of journalFiles) {
      expect(files.has(file), `${file} is listed in the journal`).toBe(true);
    }

    const journaled = new Set(journalFiles);
    const orphans = [...files].filter(file => !journaled.has(file)).sort();
    expect(orphans).toEqual([...ORPHAN_SQL_MIGRATIONS].sort());

    const androidPush = journal.entries.find(
      entry => entry.tag === "0030_android_push",
    );
    const androidFcm = journal.entries.find(
      entry => entry.tag === "0031_android_fcm",
    );
    expect(androidPush).toBeTruthy();
    expect(androidFcm).toBeTruthy();
    expect(androidFcm!.when).toBeGreaterThan(androidPush!.when);
  });

  it("quotes reserved Drizzle column names in generated SQL", () => {
    const qb = new QueryBuilder();
    const untilSql = qb
      .select({ until: androidDevices.until })
      .from(androidDevices)
      .where(gt(androidDevices.until, new Date()))
      .toSQL().sql;
    expect(untilSql).toContain("`until`");
    expect(untilSql).not.toMatch(/(?<![`\w])until(?![`\w])/);

    const timestampSql = qb
      .select({ timestamp: badgeHistory.timestamp })
      .from(badgeHistory)
      .toSQL().sql;
    expect(timestampSql).toContain("`timestamp`");

    const textSql = qb
      .select({ text: pollAnswers.text })
      .from(pollAnswers)
      .toSQL().sql;
    expect(textSql).toContain("`text`");

    const conditionSql = qb
      .select({ condition: botTriggers.condition })
      .from(botTriggers)
      .toSQL().sql;
    expect(conditionSql).toContain("`condition`");

    const customStatusSql = qb
      .select({ text: userCustomStatuses.text })
      .from(userCustomStatuses)
      .toSQL().sql;
    expect(customStatusSql).toContain("`text`");
  });
});

const mysqlUrl =
  process.env.MYSQL_TEST_URL ??
  "mysql://nexora:nexora@127.0.0.1:3306/nexora_migrate_test";
const tidbUrl =
  process.env.TIDB_TEST_URL ?? "mysql://root@127.0.0.1:4000/nexora_tidb_test";

async function databaseAvailable(url: string) {
  try {
    const connection = await mysql.createConnection(url);
    await connection.query("SELECT 1");
    await connection.end();
    return true;
  } catch {
    return false;
  }
}

async function applyAndroidDevicesMigration(url: string) {
  const connection = await mysql.createConnection(url);
  try {
    await connection.query("DROP TABLE IF EXISTS android_devices");
    await connection.query(`CREATE TABLE IF NOT EXISTS account_sessions (
      id varchar(32) NOT NULL,
      PRIMARY KEY(id)
    )`);
    const sql = await readFile(
      path.join(migrationsFolder, "0031_android_fcm.sql"),
      "utf8",
    );
    await connection.query(sql);
    await connection.query(sql);
    const [columns] = await connection.query(
      "SHOW COLUMNS FROM android_devices LIKE 'until'",
    );
    expect(Array.isArray(columns) && columns.length).toBe(1);
  } finally {
    await connection.end();
  }
}

describe("MySQL/TiDB execution of Android migrations", () => {
  it("creates android_devices from the quoted 0031 SQL on MySQL", async ({
    skip,
  }) => {
    if (!(await databaseAvailable(mysqlUrl))) skip();
    await applyAndroidDevicesMigration(mysqlUrl);
  });

  it("creates android_devices from the quoted 0031 SQL on TiDB", async ({
    skip,
  }) => {
    if (!(await databaseAvailable(tidbUrl))) skip();
    await applyAndroidDevicesMigration(tidbUrl);
  });
});
