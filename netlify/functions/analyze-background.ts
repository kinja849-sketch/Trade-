import { runBackgroundKnowledgeAnalysisJob } from '../../server';

export const config = {
  background: true,
};

/**
 * Netlify Background Function (up to 15-minute execution ceiling).
 * Invoked asynchronously by /api/knowledge/analyze/stream when running on Netlify
 * so long-running PDF, DOCX, Book, and YouTube strategy analyses never hit
 * synchronous 30s-60s serverless timeouts or leave interrupted restart errors.
 */
export default async function handler(req: Request): Promise<Response> {
  if (req.method.toUpperCase() !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      jobId?: string;
      executionToken?: string;
    };
    const jobId = String(body.jobId || '').trim();
    const executionToken = String(body.executionToken || '').trim();
    if (!jobId || !executionToken) {
      return new Response(JSON.stringify({ ok: false, error: 'Missing jobId or executionToken.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const result = await runBackgroundKnowledgeAnalysisJob(jobId, executionToken);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error(
      '[analyze-background] Unexpected error:',
      err instanceof Error ? err.message : err,
    );
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Background analysis failed.',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }
}
