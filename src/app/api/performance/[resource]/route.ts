import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError, AppError, guardWrite, modeOf } from "@/lib/http";
import {
  deleteMovement,
  deletePosition,
  saveMovement,
  savePosition,
} from "@/lib/performance/store";

type Context = { params: Promise<{ resource: string }> };

async function handle(request: NextRequest, context: Context) {
  try {
    guardWrite(request);
    const mode = modeOf(request);
    if (mode === "demo")
      throw new AppError(
        "O exemplo fictício de desempenho é gerado em memória e não aceita edições.",
      );
    const { resource } = await context.params;
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new AppError("Envie os campos do registro.");
    const database = db();
    const remove = request.method === "DELETE";
    if (resource === "positions")
      return NextResponse.json(
        remove
          ? deletePosition(database, mode, body)
          : savePosition(database, mode, body),
      );
    if (resource === "movements")
      return NextResponse.json(
        remove
          ? deleteMovement(database, mode, body)
          : saveMovement(database, mode, body),
      );
    throw new AppError("Recurso não encontrado.", 404);
  } catch (error) {
    return apiError(error);
  }
}

export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
