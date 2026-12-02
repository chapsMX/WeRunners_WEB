import type { NextResponse } from "next/server"
import { profileImageUploadToken } from "@/lib/blob-upload"

// Upload token for event images a signed-in runner adds to an event they
// propose (no beta needed, like /my-events). The event stays pending until an
// admin approves it, so nothing uploaded here is public on its own page.
export function POST(request: Request): Promise<NextResponse> {
  return profileImageUploadToken(request, 8 * 1024 * 1024)
}
