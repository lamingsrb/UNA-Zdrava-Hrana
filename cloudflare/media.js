// Static assets answer a Range request with the whole file (cloudflare/workers-sdk#13534), and Safari
// then refuses to play the video. wrangler.jsonc sends *.mp4 here first (run_worker_first). The assets
// binding does not tell the size, so the build writes it into _headers as X-Media-Size.
const BLOCK = 1024 * 1024;

export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec((header || '').trim());
  // Several or malformed ranges: the whole file is a valid answer.
  if (!match || (!match[1] && !match[2])) return null;
  const last = size - 1;
  if (!match[1]) return Number(match[2]) ? { start: Math.max(0, size - Number(match[2])), end: last } : 'unsatisfiable';
  const start = Number(match[1]), end = match[2] ? Math.min(Number(match[2]), last) : last;
  if (match[2] && Number(match[2]) < start) return null;
  return start > last ? 'unsatisfiable' : { start, end };
}

// Large blocks keep the number of JavaScript steps, and so the CPU time, small.
async function copyPart(body, writable, start, length) {
  const reader = body.getReader({ mode: 'byob' }), writer = writable.getWriter();
  let skip = start, left = length;
  try {
    while (left > 0) {
      const size = Math.min(BLOCK, skip || left), block = new Uint8Array(size);
      const { value, done } = reader.readAtLeast ? await reader.readAtLeast(size, block) : await reader.read(block);
      if (done || !value?.byteLength) throw new Error('media ended early');
      if (skip) { skip -= value.byteLength; continue; }
      left -= value.byteLength;
      await writer.write(value);
    }
    await writer.close();
  } catch (error) {
    await writer.abort(error).catch(() => {}); // also when the visitor stops the video
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// The edge cache cuts a part without JavaScript. Skipping megabytes in copyPart took up to 22 ms of CPU,
// over the 10 ms that Workers Free allows. The first bytes are cheap, so they never wait for the cache.
async function fromCache(url, assets, headers, size, { start, end }, context) {
  const cache = globalThis.caches?.default;
  if (!cache) return null;
  const key = new URL(url);
  key.search = '?media=' + encodeURIComponent(headers.get('etag') || size); // a new file never meets an old copy
  const find = async () => {
    const part = await cache.match(new Request(key, { headers: { Range: `bytes=${start}-${end}` } }));
    if (part?.status === 206 && part.headers.get('content-range') === `bytes ${start}-${end}/${size}`) return part;
    await part?.body?.cancel();
    return null;
  };
  const fill = async () => {
    const whole = await assets.fetch(new Request(url));
    if (whole.status !== 200) return whole.body?.cancel();
    const { readable, writable } = new FixedLengthStream(size); // gives the stored copy its Content-Length
    await Promise.all([whole.body.pipeTo(writable), cache.put(new Request(key), new Response(readable, {
      headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=604800' },
    }))]);
  };
  try {
    const part = await find();
    if (part) return part;
    if (start < BLOCK) {
      context.waitUntil(fill().catch(() => {}));
      return null;
    }
    await fill();
    return await find();
  } catch {
    return null; // copyPart still gives the right bytes
  }
}

export async function serveMedia(request, assets, context) {
  const wanted = request.method === 'GET' && request.headers.get('range');
  const asset = await assets.fetch(wanted ? new Request(request.url) : request);
  const headers = new Headers(asset.headers), size = Number(headers.get('x-media-size'));
  headers.delete('x-media-size');
  if (asset.status !== 200 || !size) return new Response(asset.body, { status: asset.status, headers });
  headers.set('Accept-Ranges', 'bytes');
  const same = !request.headers.has('if-range') || request.headers.get('if-range') === headers.get('etag');
  const range = wanted && same ? parseRange(wanted, size) : null;
  if (!range) {
    headers.set('Content-Length', String(size));
    return new Response(asset.body, { status: 200, headers });
  }
  if (range === 'unsatisfiable') {
    await asset.body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' } });
  }
  const { start, end } = range, length = end - start + 1;
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(length));
  if (length === size) return new Response(asset.body, { status: 206, headers });
  const stored = await fromCache(request.url, assets, headers, size, range, context);
  if (stored) {
    await asset.body?.cancel();
    return new Response(stored.body, { status: 206, headers });
  }
  const { readable, writable } = new FixedLengthStream(length);
  context.waitUntil(copyPart(asset.body, writable, start, length));
  return new Response(readable, { status: 206, headers });
}
