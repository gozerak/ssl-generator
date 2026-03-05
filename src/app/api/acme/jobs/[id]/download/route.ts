import { NextResponse } from "next/server";
import { getJob, getJobZip } from "@/lib/acme-jobs";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (job.status !== "done") {
    return NextResponse.json(
      { error: "Not ready", status: job.status },
      { status: 409 },
    );
  }

  const zip = await getJobZip(id);
  if (!zip) return NextResponse.json({ error: "Not ready" }, { status: 409 });

  const body = new Uint8Array(zip);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="certificate-${id}.zip"`,
      "cache-control": "no-store",
    },
  });
}

