import { NextResponse } from "next/server";
import { getAppState } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getAppState();
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error cargando estado" },
      { status: 500 }
    );
  }
}
