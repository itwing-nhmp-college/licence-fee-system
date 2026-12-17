import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";
import { categorySchema } from "@/lib/validation";
import { createCategory, listCategories } from "@/services/categories.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("categories:view");
    const sp = request.nextUrl.searchParams;
    const rows = await listCategories({
      search: sp.get("search") || undefined,
      status: sp.get("status") || undefined,
      activeOnly: sp.get("activeOnly") === "true",
    });
    return NextResponse.json({ success: true, data: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("categories:manage");
    const body = await request.json();
    const parsed = categorySchema.parse(body);

    const id = await createCategory(parsed, actor.id, getClientIp(request));
    return NextResponse.json(
      { success: true, message: "Licence category created successfully.", data: { id } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
