import { NextResponse } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, mode: "local", timestamp });
  }

  const supabase = createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, timestamp }, { status: 500 });
  }

  const { error } = await supabase.from("store_settings").select("id").eq("id", 1).maybeSingle();

  if (error) {
    console.error("[health] supabase error:", error.code, error.message);
    return NextResponse.json({ ok: false, timestamp }, { status: 500 });
  }

  return NextResponse.json({ ok: true, keepAlive: true, timestamp });
}
