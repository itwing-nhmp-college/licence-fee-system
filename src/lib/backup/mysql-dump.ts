import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { getResolvedDbConnectionParams } from "../config-vault";

const BATCH_SIZE = 500;

async function writeChunk(stream: NodeJS.WritableStream, text: string): Promise<void> {
  if (!stream.write(text, "utf8")) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        stream.removeListener("drain", onDrain);
        stream.removeListener("error", onError);
      };
      stream.once("drain", onDrain);
      stream.once("error", onError);
    });
  }
}

async function dumpWithMysqldumpBinary(
  binaryPath: string,
  outputPath: string,
  params: { host: string; port: number; database: string; user: string; password: string }
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const args = [
      `--host=${params.host}`,
      `--port=${params.port}`,
      `--user=${params.user}`,
      "--single-transaction",
      "--routines",
      "--triggers",
      "--hex-blob",
      "--default-character-set=utf8mb4",
      params.database,
    ];

    const child = spawn(binaryPath, args, {
      env: {
        ...process.env,
        MYSQL_PWD: params.password,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const gzip = zlib.createGzip({ level: 6 });
    const out = fs.createWriteStream(outputPath);

    let stderrText = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderrText += chunk.toString("utf8");
    });

    child.on("error", (err) => reject(err));
    out.on("error", (err) => reject(err));
    gzip.on("error", (err) => reject(err));

    child.stdout.pipe(gzip).pipe(out);

    let childExitCode: number | null = null;
    let streamFinished = false;

    const maybeFinish = () => {
      if (childExitCode === null || !streamFinished) return;
      if (childExitCode !== 0) {
        reject(new Error(stderrText.trim() || `mysqldump exited with code ${childExitCode}`));
      } else {
        resolve();
      }
    };

    child.on("close", (code) => {
      childExitCode = code ?? 1;
      maybeFinish();
    });

    out.on("finish", () => {
      streamFinished = true;
      maybeFinish();
    });
  });
}

async function dumpWithNodeMysql(
  outputPath: string,
  params: { host: string; port: number; database: string; user: string; password: string }
): Promise<void> {
  const conn = await mysql.createConnection({
    host: params.host,
    port: params.port,
    user: params.user,
    password: params.password,
    database: params.database,
    charset: "utf8mb4",
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  const gzip = zlib.createGzip({ level: 6 });
  const out = fs.createWriteStream(outputPath);

  const finishPromise = new Promise<void>((resolve, reject) => {
    out.on("finish", resolve);
    out.on("error", reject);
    gzip.on("error", reject);
  });

  gzip.pipe(out);

  try {
    await writeChunk(
      gzip,
      `-- Licence Fee Collection Management System MySQL Backup\n` +
        `-- Database: \`${params.database}\`\n` +
        `-- Generated At: ${new Date().toISOString()}\n\n` +
        `SET NAMES utf8mb4;\n` +
        `SET FOREIGN_KEY_CHECKS = 0;\n` +
        `SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\n\n`
    );

    const [tableRows] = await conn.query<RowDataPacket[]>(
      `SHOW FULL TABLES FROM \`${params.database}\``
    );

    const baseTables: string[] = [];
    const views: string[] = [];

    for (const row of tableRows) {
      const values = Object.values(row);
      const tblName = String(values[0]);
      const tblType = String(values[1] || "BASE TABLE");
      if (tblType.toUpperCase() === "VIEW") {
        views.push(tblName);
      } else {
        baseTables.push(tblName);
      }
    }

    for (const tableName of baseTables) {
      const escapedTable = `\`${tableName.replace(/`/g, "``")}\``;
      const [createRows] = await conn.query<RowDataPacket[]>(
        `SHOW CREATE TABLE ${escapedTable}`
      );
      const createSql = String(createRows[0]?.["Create Table"] || "");
      await writeChunk(
        gzip,
        `-- --------------------------------------------------------\n` +
          `-- Table structure for ${escapedTable}\n` +
          `-- --------------------------------------------------------\n` +
          `DROP TABLE IF EXISTS ${escapedTable};\n` +
          `${createSql};\n\n`
      );

      let offset = 0;
      while (true) {
        const [dataRows, fields] = await conn.query<RowDataPacket[]>(
          `SELECT * FROM ${escapedTable} LIMIT ? OFFSET ?`,
          [BATCH_SIZE, offset]
        );
        if (dataRows.length === 0) break;

        const colNames = fields
          .map((f) => `\`${f.name.replace(/`/g, "``")}\``)
          .join(", ");

        const valueTuples = dataRows.map((row) => {
          const vals = fields.map((f) => conn.escape(row[f.name]));
          return `(${vals.join(", ")})`;
        });

        await writeChunk(
          gzip,
          `INSERT INTO ${escapedTable} (${colNames}) VALUES\n${valueTuples.join(",\n")};\n`
        );

        if (dataRows.length < BATCH_SIZE) break;
        offset += BATCH_SIZE;
      }

      await writeChunk(gzip, "\n");
    }

    for (const viewName of views) {
      const escapedView = `\`${viewName.replace(/`/g, "``")}\``;
      const [createRows] = await conn.query<RowDataPacket[]>(
        `SHOW CREATE VIEW ${escapedView}`
      );
      const createSql = String(createRows[0]?.["Create View"] || "");
      await writeChunk(
        gzip,
        `DROP VIEW IF EXISTS ${escapedView};\n${createSql};\n\n`
      );
    }

    await writeChunk(gzip, `SET FOREIGN_KEY_CHECKS = 1;\n`);
    gzip.end();
    await finishPromise;
  } catch (err) {
    gzip.destroy();
    out.destroy();
    throw err;
  } finally {
    await conn.end().catch(() => {});
  }
}

export async function createCompressedMysqlDump(options?: {
  mysqldumpPath?: string | null;
}): Promise<{ filePath: string; fileName: string; sizeBytes: number }> {
  const params = getResolvedDbConnectionParams();
  if (params.source === "unconfigured") {
    throw new Error("MySQL database connection is not configured.");
  }

  const tmpDir = path.join(process.cwd(), "data", "tmp-backups");
  if (!fs.existsSync(tmpDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
  }

  const now = new Date();
  const stamp =
    `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
      now.getDate()
    ).padStart(2, "0")}-` +
    `${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(
      2,
      "0"
    )}${String(now.getSeconds()).padStart(2, "0")}`;

  const fileName = `${params.database}-${stamp}.sql.gz`;
  const filePath = path.join(tmpDir, fileName);

  const customBin = options?.mysqldumpPath?.trim();
  if (customBin && fs.existsSync(customBin)) {
    await dumpWithMysqldumpBinary(customBin, filePath, params);
  } else {
    await dumpWithNodeMysql(filePath, params);
  }

  const stat = fs.statSync(filePath);
  return {
    filePath,
    fileName,
    sizeBytes: stat.size,
  };
}
