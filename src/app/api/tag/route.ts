import { NextRequest, NextResponse } from "next/server";
import { setTag } from "@/lib/store";
import type { Tag } from "@/lib/types";

const VALID: Tag[] = ["untagged", "personal", "shared", "mixed"];

export async function POST(req: NextRequest) {
  let body: { id?: string; tag?: Tag };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 });
  }
  const { id, tag } = body;
  if (!id || !tag || !VALID.includes(tag)) {
    return NextResponse.json({ ok: false, error: "invalid id/tag" }, { status: 400 });
  }
  const ok = await setTag(id, tag);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
