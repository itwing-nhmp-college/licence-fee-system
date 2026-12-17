import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";
import { createUserSchema } from "@/lib/validation";
import { createUser, listUsers } from "@/services/users.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("users:view");
    const sp = request.nextUrl.searchParams;
    const result = await listUsers({
      search: sp.get("search") || undefined,
      status: sp.get("status") || undefined,
      roleId: sp.get("roleId") ? Number(sp.get("roleId")) : null,
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 20),
    });
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("users:manage");
    const body = await request.json();
    const parsed = createUserSchema.parse(body);

    const id = await createUser(parsed, actor.id, getClientIp(request));
    return NextResponse.json(
      { success: true, message: "User created successfully.", data: { id } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
