import { NextResponse } from "next/server";
import { createOrderSchema } from "@/lib/validators";
import { getDirectoryUrl } from "@/lib/acme-env";
import { createJob } from "@/lib/acme-jobs";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const directoryUrl = getDirectoryUrl(parsed.data.environment);
  const job = createJob({
    email: parsed.data.email,
    domains: parsed.data.domains,
    directoryUrl,
    method: parsed.data.method,
  });

  return NextResponse.json(job, { status: 201 });
}

