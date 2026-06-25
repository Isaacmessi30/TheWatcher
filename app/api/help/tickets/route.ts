import { NextRequest, NextResponse } from "next/server";
import { createHelpTicket, listUserHelpTickets } from "@/lib/help-center";
import { requireRequestUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await requireRequestUser(request);
    return NextResponse.json({ tickets: await listUserHelpTickets(user.id) });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRequestUser(request);
    const { title, description, imageUrl } = await request.json();
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanDescription = typeof description === "string" ? description.trim() : "";
    const cleanImageUrl = typeof imageUrl === "string" ? imageUrl.trim() : "";

    if (cleanTitle.length < 5) {
      return NextResponse.json({ error: "Title must be at least 5 characters" }, { status: 400 });
    }
    if (cleanDescription.length < 15) {
      return NextResponse.json({ error: "Description must be at least 15 characters" }, { status: 400 });
    }
    if (cleanImageUrl) {
      try {
        const url = new URL(cleanImageUrl);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid protocol");
      } catch {
        return NextResponse.json({ error: "Image must be a valid http or https link" }, { status: 400 });
      }
    }

    const ticket = await createHelpTicket({
      userId: user.id,
      accountEmail: user.email,
      accountName: user.name,
      title: cleanTitle,
      description: cleanDescription,
      imageUrl: cleanImageUrl || null,
    });

    return NextResponse.json({ ticket }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Create help ticket error:", error);
    return NextResponse.json({ error: "Could not send your help request" }, { status: 500 });
  }
}
