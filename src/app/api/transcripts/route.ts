import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/server/http";
import { createTranscriptAnalysis } from "@/server/transcripts/pipeline";
import { listAnalyses, listTranscripts } from "@/server/transcripts/store";

export async function GET() {
  try {
    const [transcripts, analyses] = await Promise.all([listTranscripts(), listAnalyses()]);
    return NextResponse.json({ transcripts, analyses });
  } catch (error) {
    return jsonError(error, 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      let text = String(form.get("transcript_text") || "");
      let filename: string | null = null;
      let mime: string | null = null;
      if (file && typeof file === "object" && "text" in file) {
        const uploaded = file as File;
        filename = uploaded.name;
        mime = uploaded.type || "text/plain";
        if (!/\.(txt|md|markdown)$/i.test(uploaded.name) && !mime.startsWith("text/")) {
          return NextResponse.json(
            { error: "В MVP можно загрузить только .txt или .md. Аудио будет добавлено позже." },
            { status: 400 },
          );
        }
        text = await uploaded.text();
      }
      payload = {
        title: form.get("title"),
        notes: form.get("notes"),
        project_slug: form.get("project_slug") || null,
        workstream_slug: form.get("workstream_slug") || null,
        recipe_id: form.get("recipe_id") || "transcript_analysis",
        preview_mode: String(form.get("preview_mode") ?? "true") !== "false",
        transcript_text: text,
        source_kind: filename ? "uploaded_text" : "pasted_text",
        original_filename: filename,
        mime_type: mime,
      };
    } else {
      payload = await request.json();
    }

    const result = await createTranscriptAnalysis({
      title: payload.title ? String(payload.title) : null,
      transcript_text: payload.transcript_text ? String(payload.transcript_text) : null,
      notes: payload.notes ? String(payload.notes) : null,
      project_slug: payload.project_slug ? String(payload.project_slug) : null,
      workstream_slug: payload.workstream_slug ? String(payload.workstream_slug) : null,
      recipe_id: payload.recipe_id ? String(payload.recipe_id) : "transcript_analysis",
      preview_mode: payload.preview_mode !== false,
      source_kind: payload.source_kind === "uploaded_text" ? "uploaded_text" : "pasted_text",
      original_filename: payload.original_filename ? String(payload.original_filename) : null,
      mime_type: payload.mime_type ? String(payload.mime_type) : null,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error, 400);
  }
}
