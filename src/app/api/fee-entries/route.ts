import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";
import { createFeeSubmissionSchema } from "@/lib/validation";
import { submitFeeEntries } from "@/services/data-entry.service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("data_entry:create");
    const body = await request.json();
    const parsed = createFeeSubmissionSchema.parse(body);

    const receipt = await submitFeeEntries(parsed, actor, getClientIp(request));
    return NextResponse.json(
      {
        success: true,
        message: `Saved ${receipt.transactions.length} licence fee transaction(s) under receipt ${receipt.receiptNo}.`,
        data: receipt,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
