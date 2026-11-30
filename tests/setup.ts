import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Cada archivo de test usa su propia base local temporal y NUNCA toca Supabase ni los datos reales.
for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SECRET_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY",
]) {
  delete process.env[key];
}
process.env.CB_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "cb-test-"));
process.env.ADMIN_SESSION_SECRET = "test-secret";
process.env.CB_PIN_FAIL_DELAY_MS = "0";
