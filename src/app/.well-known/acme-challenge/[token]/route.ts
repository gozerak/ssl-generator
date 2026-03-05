import { NextResponse } from "next/server";
import { getHttpChallenge } from "@/lib/acme-jobs";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const content = getHttpChallenge(token);
  if (!content) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(content, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

