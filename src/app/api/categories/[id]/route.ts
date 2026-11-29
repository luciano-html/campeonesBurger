import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/security";
import { requireAdminPin } from "@/lib/admin-auth";
import { deleteCategory } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { id } = await params;
    const result = await deleteCategory(id);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo eliminar la categoría") },
      { status: 400 }
    );
  }
}
