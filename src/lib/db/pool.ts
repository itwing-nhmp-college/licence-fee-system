import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { getResolvedDbConnectionParams } from "../config-vault";
import { AppError } from "../errors";

const globalForMysql = globalThis as unknown as {
  __licenceFeePool?: Pool;
  __licenceFeePoolSig?: string;
};

function buildSignature(params: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}): string {
  return `${params.host}:${params.port}/${params.database}@${params.user}:${params.password.length}`;
}

export function getPool(): Pool {
  const params = getResolvedDbConnectionParams();
  if (params.source === "unconfigured") {
    throw new AppError(
      "MySQL database is not configured yet. Please configure it in the Developer Portal.",
      503,
      "DATABASE_NOT_CONFIGURED"
    );
  }

  const sig = buildSignature(params);
  if (globalForMysql.__licenceFeePool && globalForMysql.__licenceFeePoolSig === sig) {
    return globalForMysql.__licenceFeePool;
  }

  if (globalForMysql.__licenceFeePool) {
    globalForMysql.__licenceFeePool.end().catch(() => {});
  }

  const pool = mysql.createPool({
    host: params.host,
    port: params.port,
    database: params.database,
    user: params.user,
    password: params.password,
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    charset: "utf8mb4",
    dateStrings: true,
    decimalNumbers: true,
    enableKeepAlive: true,
  });

  globalForMysql.__licenceFeePool = pool;
  globalForMysql.__licenceFeePoolSig = sig;
  return pool;
}

export async function resetPool(): Promise<void> {
  if (globalForMysql.__licenceFeePool) {
    try {
      await globalForMysql.__licenceFeePool.end();
    } catch {
      // ignore close errors
    }
    globalForMysql.__licenceFeePool = undefined;
    globalForMysql.__licenceFeePoolSig = undefined;
  }
}

export async function dbQuery<T extends RowDataPacket[]>(
  sql: string,
  params: unknown[] = []
): Promise<T> {
  const pool = getPool();
  const [rows] = await pool.query<T>(sql, params as never[]);
  return rows;
}

export async function dbExecute(
  sql: string,
  params: unknown[] = []
): Promise<ResultSetHeader> {
  const pool = getPool();
  const [result] = await pool.execute<ResultSetHeader>(sql, params as never[]);
  return result;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function testMysqlConnection(params: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}): Promise<{
  connected: boolean;
  serverVersion: string | null;
  databaseExists: boolean;
  tablesInitialized: boolean;
  tableCount: number;
  message: string;
}> {
  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: params.host,
      port: params.port,
      user: params.user,
      password: params.password,
      connectTimeout: 8000,
    });

    const [versionRows] = await conn.query<RowDataPacket[]>("SELECT VERSION() AS version");
    const serverVersion = String(versionRows[0]?.version || "Unknown");

    const [dbRows] = await conn.query<RowDataPacket[]>(
      "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?",
      [params.database]
    );
    const databaseExists = dbRows.length > 0;

    let tableCount = 0;
    let tablesInitialized = false;

    if (databaseExists) {
      const [tblRows] = await conn.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?",
        [params.database]
      );
      tableCount = Number(tblRows[0]?.cnt || 0);
      tablesInitialized = tableCount >= 14;
    }

    return {
      connected: true,
      serverVersion,
      databaseExists,
      tablesInitialized,
      tableCount,
      message: databaseExists
        ? tablesInitialized
          ? `Connected to MySQL ${serverVersion}. Database '${params.database}' is initialized (${tableCount} tables).`
          : `Connected to MySQL ${serverVersion}. Database '${params.database}' exists (${tableCount} tables). Run table initialization.`
        : `Connected to MySQL ${serverVersion}. Database '${params.database}' does not exist yet and will be created during initialization.`,
    };
  } catch (err) {
    const error = err as { message?: string; code?: string };
    return {
      connected: false,
      serverVersion: null,
      databaseExists: false,
      tablesInitialized: false,
      tableCount: 0,
      message: error?.message || "Failed to connect to MySQL server.",
    };
  } finally {
    if (conn) {
      await conn.end().catch(() => {});
    }
  }
}
