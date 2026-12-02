import type { NextResponse } from "next/server"
import { profileImageUploadToken } from "@/lib/blob-upload"
import { isSuperadmin } from "@/lib/club-admin"

// Upload token for event images (cover, card): superadmin only for now.
export function POST(request: Request): Promise<NextResponse> {
  return profileImageUploadToken(request, 8 * 1024 * 1024, (userId) => isSuperadmin(userId))
}
