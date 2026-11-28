import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { createCategory } from "@/lib/repository";
import { sanitizeText } from "@/lib/security";
import type { CategoryPricingMode } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as {
      name?: string;
      pricing_mode?: CategoryPricingMode;
    };
    const name = sanitizeText(body.name, 40);
    const pricingMode: CategoryPricingMode =
      body.pricing_mode === "single" ? "single" : "burgers";

    const categories = await createCategory({
      name,
      pricing_mode: pricingMode,
    });
    return NextResponse.json({ categories }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo crear la categoría" },
      { status: 400 }
    );
  }
}
