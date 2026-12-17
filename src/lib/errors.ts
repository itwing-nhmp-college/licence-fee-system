import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorResponse } from "./types";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function handleApiError(error: unknown): NextResponse<ApiErrorResponse> {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message || "Invalid input provided",
          details: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 422 }
    );
  }

  const mysqlErr = error as { code?: string; errno?: number; message?: string } | null;
  if (mysqlErr?.code === "ER_DUP_ENTRY") {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DUPLICATE_ENTRY",
          message: "A record with the same unique identifier already exists.",
        },
      },
      { status: 409 }
    );
  }

  if (
    mysqlErr?.code === "ECONNREFUSED" ||
    mysqlErr?.code === "ER_ACCESS_DENIED_ERROR" ||
    mysqlErr?.code === "ER_BAD_DB_ERROR" ||
    mysqlErr?.code === "ENOTFOUND"
  ) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DATABASE_UNAVAILABLE",
          message:
            "Database connection failed or is not configured. Please contact a developer to verify MySQL settings.",
        },
      },
      { status: 503 }
    );
  }

  console.error("[API_ERROR]", error);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 }
  );
}
