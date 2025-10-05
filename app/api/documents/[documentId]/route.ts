import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> }
) {
  try {
    const { documentId } = await params;

    const result = await pool.query(
      "SELECT document_id, ydoc_state, created_at, updated_at FROM documents WHERE document_id = $1",
      [documentId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ ydocState: null }, { status: 404 });
    }

    return NextResponse.json({
      documentId: result.rows[0].document_id,
      ydocState: result.rows[0].ydoc_state,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to load document" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> }
) {
  try {
    const { documentId } = await params;
    const { ydocState } = await request.json();

    if (!ydocState) {
      return NextResponse.json(
        { error: "ydocState is required" },
        { status: 400 }
      );
    }

    await pool.query(
      `INSERT INTO documents (document_id, ydoc_state, created_at, updated_at)
       VALUES ($1, $2, NOW(), NOW())
       ON CONFLICT (document_id)
       DO UPDATE SET ydoc_state = $2, updated_at = NOW()`,
      [documentId, ydocState]
    );

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to save document" },
      { status: 500 }
    );
  }
}
