import { createRoom, roomStorageAvailable, type Lang } from "@/lib/room";

/** Create a room. Body (optional): { lang: "es" | "en" }. */
export async function POST(request: Request) {
  if (!roomStorageAvailable()) {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  let lang: Lang = "es";
  if (request.body != null) {
    try {
      const body = (await request.json()) as { lang?: unknown };
      if (body?.lang === "en" || body?.lang === "es") lang = body.lang;
    } catch {
      return Response.json({ error: "invalidBody" }, { status: 400 });
    }
  }
  const record = await createRoom(lang);
  return Response.json({ code: record.code, lang }, { status: 201 });
}
