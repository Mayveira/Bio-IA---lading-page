export default {
  async fetch(request, env) {
    if (request.method !== "GET" || new URL(request.url).pathname !== "/") {
      return new Response(null, { status: 404 });
    }
    const [db, pdf] = await Promise.allSettled([
      env.DB?.prepare("SELECT 1 AS ok").first(),
      env.BOOKS?.head("BIO-IA-dedicatoria-previa.pdf"),
    ]);
    const banco = db.status === "fulfilled" && db.value?.ok === 1;
    const arquivo = pdf.status === "fulfilled" && (pdf.value?.size ?? 0) > 0;
    return Response.json({ banco, pdf: arquivo }, {
      status: banco && arquivo ? 200 : 503,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  },
};
