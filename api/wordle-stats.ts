/**
 * Optional Vercel Serverless Function to track anonymous global Wordle line
 * distribution (how many readers solved each daily edition in 1..6 lines).
 *
 * Setup (free tier, zero extra npm packages):
 *   1. In Vercel -> Project -> Storage -> Add Upstash Redis (free tier).
 *      Vercel injects UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN automatically.
 *   2. Redeploy. The completed Wordle card will quietly show "Today’s Readers".
 *
 * Without those env vars, returns 200 `{ configured: false }` so the frontend
 * stays completely silent with zero console errors.
 */

interface ReqLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function redisCommand(
  url: string,
  token: string,
  command: (string | number)[],
): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

function parseDistribution(raw: unknown): {
  total: number;
  distribution: [number, number, number, number, number, number];
  failed: number;
} {
  const map: Record<string, number> = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i += 2) {
      map[String(raw[i])] = Number(raw[i + 1]) || 0;
    }
  }
  const distribution: [number, number, number, number, number, number] = [
    map.l1 || 0,
    map.l2 || 0,
    map.l3 || 0,
    map.l4 || 0,
    map.l5 || 0,
    map.l6 || 0,
  ];
  const failed = map.failed || 0;
  const total = distribution.reduce((a, b) => a + b, 0) + failed;
  return { total, distribution, failed };
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  res.setHeader('Cache-Control', 'no-store');

  if (!url || !token) {
    res.status(200).json({ configured: false });
    return;
  }

  try {
    if (req.method === 'GET') {
      const editionParam = req.query?.edition;
      const editionId = Array.isArray(editionParam) ? editionParam[0] : editionParam;
      if (!editionId || !DATE_RE.test(editionId)) {
        res.status(400).json({ error: 'Invalid edition date.' });
        return;
      }
      const raw = await redisCommand(url, token, ['HGETALL', `wordle:${editionId}`]);
      res.status(200).json({
        configured: true,
        editionId,
        ...parseDistribution(raw),
      });
      return;
    }

    if (req.method === 'POST') {
      const parsed =
        typeof req.body === 'string'
          ? (JSON.parse(req.body) as { editionId?: string; won?: boolean; lines?: number })
          : ((req.body || {}) as { editionId?: string; won?: boolean; lines?: number });

      const editionId = parsed.editionId;
      if (!editionId || !DATE_RE.test(editionId)) {
        res.status(400).json({ error: 'Invalid edition date.' });
        return;
      }

      const key = `wordle:${editionId}`;
      const field =
        parsed.won &&
        typeof parsed.lines === 'number' &&
        parsed.lines >= 1 &&
        parsed.lines <= 6
          ? `l${Math.floor(parsed.lines)}`
          : 'failed';

      await redisCommand(url, token, ['HINCRBY', key, field, 1]);
      // Keep daily reader counters for 180 days.
      await redisCommand(url, token, ['EXPIRE', key, 60 * 60 * 24 * 180]);

      const raw = await redisCommand(url, token, ['HGETALL', key]);
      res.status(200).json({
        configured: true,
        editionId,
        ...parseDistribution(raw),
      });
      return;
    }

    res.status(405).json({ error: 'Method not allowed.' });
  } catch {
    res.status(200).json({ configured: false });
  }
}
