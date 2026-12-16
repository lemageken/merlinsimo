/**
 * Cloudflare Worker — Merlin SIMO (Static Assets + R2 Media + Supabase API)
 * Replaces Netlify hosting & netlify.toml headers with Edge performance.
 */

const SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function withSecurityHeaders(response, extraHeaders = {}) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
    },
  });
}

async function callSupabase(env, path, options = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('Supabase credentials are not configured on Worker.');
  }
  const url = `${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`;
  const authHeaders = {
    apikey: env.SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
  };
  if (env.SUPABASE_ANON_KEY.startsWith('eyJ')) {
    authHeaders.Authorization = `Bearer ${env.SUPABASE_ANON_KEY}`;
  }
  return fetch(url, {
    ...options,
    headers: {
      ...authHeaders,
      ...(options.headers || {}),
    },
  });
}

async function handleMediaR2(request, env, pathname) {
  if (!env.MEDIA_BUCKET) {
    return new Response('R2 bucket binding not configured', { status: 500 });
  }
  const key = pathname.replace(/^\/media\//, '');
  if (!key) {
    return new Response('Not Found', { status: 404 });
  }

  const object = await env.MEDIA_BUCKET.get(key);
  if (!object) {
    return new Response('Media Not Found', { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }

  return new Response(object.body, { headers });
}

async function handleApi(request, env, url) {
  const path = url.pathname;

  if (path === '/api/health' && request.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      platform: 'Cloudflare Workers',
      r2_bound: Boolean(env.MEDIA_BUCKET),
      supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
      timestamp: new Date().toISOString(),
    });
  }

  if (path === '/api/newsletter' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    }

    const email = (body.email || '').trim().toLowerCase();
    const interest = (body.interest || 'general').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Adresse email invalide.' }, 400);
    }

    const res = await callSupabase(env, 'newsletter_subscribers', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ email, interest }),
    });

    if (!res.ok) {
      return jsonResponse({ error: 'Erreur lors de l’inscription.' }, 502);
    }
    return jsonResponse({ ok: true, message: 'Inscription enregistrée avec succès.' }, 201);
  }

  if (path === '/api/contact' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    }

    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const subject = (body.subject || 'Contact site').trim();
    const message = (body.message || '').trim();

    if (!name || !email || !message) {
      return jsonResponse({ error: 'Nom, email et message sont requis.' }, 400);
    }

    const res = await callSupabase(env, 'contact_messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ name, email, subject, message }),
    });

    if (!res.ok) {
      return jsonResponse({ error: 'Erreur lors de l’envoi du message.' }, 502);
    }
    return jsonResponse({ ok: true, message: 'Message envoyé avec succès.' }, 201);
  }

  if (path === '/api/views' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    }

    const slug = (body.slug || '').trim();
    if (!slug) {
      return jsonResponse({ error: 'Slug requis.' }, 400);
    }

    const res = await callSupabase(env, 'rpc/increment_article_view', {
      method: 'POST',
      body: JSON.stringify({ p_slug: slug }),
    });

    if (!res.ok) {
      return jsonResponse({ error: 'Erreur compteur.' }, 502);
    }
    const views = await res.json();
    return jsonResponse({ ok: true, slug, views });
  }

  return jsonResponse({ error: 'Route API introuvable' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }

    if (url.pathname.startsWith('/media/')) {
      return handleMediaR2(request, env, url.pathname);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const extraHeaders = {};

    if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/')) {
      extraHeaders['Cache-Control'] = 'public, max-age=604800, stale-while-revalidate=86400';
    } else if (url.pathname.startsWith('/images/')) {
      extraHeaders['Cache-Control'] = 'public, max-age=86400, stale-while-revalidate=604800';
    }

    return withSecurityHeaders(assetResponse, extraHeaders);
  },
};
