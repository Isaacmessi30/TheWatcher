import { NextRequest, NextResponse } from "next/server";
import { deleteHelpTicket, listHelpTickets, replyToHelpTicket, updateHelpTicketStatus } from "@/lib/help-center";
import { requireDevUser } from "@/lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireDevUser(request);
    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") || 1);
    const status = url.searchParams.get("status") || "all";
    const query = url.searchParams.get("query") || "";
    return NextResponse.json(await listHelpTickets({ page, status, query }));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error && error.message === "Forbidden" ? "Forbidden" : "Unauthorized" }, { status: error instanceof Error && error.message === "Forbidden" ? 403 : 401 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const dev = await requireDevUser(request);
    const { id, action, status, replyBody } = await request.json();
    if (typeof id !== "string" || !id) return NextResponse.json({ error: "Ticket id is required" }, { status: 400 });

    if (action === "reply") {
      return NextResponse.json({ ticket: await replyToHelpTicket(id, String(replyBody || ""), dev.email) });
    }
    if (action === "delete") {
      await deleteHelpTicket(id);
      return NextResponse.json({ success: true });
    }
    if (action === "status") {
      if (!["open", "pending", "resolved"].includes(status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      return NextResponse.json({ ticket: await updateHelpTicketStatus(id, status) });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Dev help ticket update error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Update failed" }, { status: 500 });
  }
}
