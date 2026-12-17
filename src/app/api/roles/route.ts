import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { listRoles } from "@/services/users.service";

export async function GET() {
  try {
    await requireUser();
    const roles = await listRoles();
    return NextResponse.json({ success: true, data: roles });
  } catch (err) {
    return handleApiError(err);
  }
}
