/**
 * Cloudflare Worker — Merlin SIMO (Static Assets + HTTPS Enforcement + Security Headers + Anti-Spam API)
 */

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-XSS-Protection': '1; mode=block',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://fonts.googleapis.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://zyklozvpzxknlosuhxdi.supabase.co; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' https://selar.com;",
};

// Anti-spam sliding-window rate limiter per IP (in-memory per isolate)
const ipHits = new Map();
function isRateLimited(ip, bucket, maxPerMinute) {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const entry = ipHits.get(key);
  if (!entry || now > entry.resetAt) {
    ipHits.set(key, { count: 1, resetAt: now + 60_000 });
    if (ipHits.size > 5000) ipHits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > maxPerMinute;
}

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

async function handleMediaR2(env, pathname) {
  if (!env.MEDIA_BUCKET) {
    return new Response('R2 bucket binding not configured', { status: 404, headers: SECURITY_HEADERS });
  }
  const key = pathname.replace(/^\/media\//, '');
  if (!key) {
    return new Response('Not Found', { status: 404, headers: SECURITY_HEADERS });
  }

  const object = await env.MEDIA_BUCKET.get(key);
  if (!object) {
    return new Response('Media Not Found', { status: 404, headers: SECURITY_HEADERS });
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
  const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';

  if (path === '/api/health' && request.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      platform: 'Cloudflare Workers',
      https_enforced: true,
      r2_bound: Boolean(env.MEDIA_BUCKET),
      supabase_configured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
      timestamp: new Date().toISOString(),
    });
  }

  if (path === '/api/newsletter' && request.method === 'POST') {
    if (isRateLimited(clientIp, 'newsletter', 6)) {
      return jsonResponse({ error: 'Trop de tentatives. Réessayez dans une minute.' }, 429);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Format JSON invalide.' }, 400);
    }

    // Honeypot anti-spam : les robots remplissent ce champ caché
    if (body.website_url && String(body.website_url).trim() !== '') {
      return jsonResponse({ ok: true, message: 'Inscription enregistrée.' }, 201);
    }

    const email = String(body.email || '').trim().toLowerCase();
    const interest = String(body.interest || 'general').trim().slice(0, 50);
    if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return jsonResponse({ error: 'Veuillez saisir une adresse e-mail valide.' }, 400);
    }

    const res = await callSupabase(env, 'newsletter_subscribers', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ email, interest }),
    });

    if (!res.ok) {
      return jsonResponse({ error: 'Erreur lors de l’inscription.' }, 502);
    }
    return jsonResponse({ ok: true, message: 'Merci ! Votre inscription est confirmée.' }, 201);
  }

  if (path === '/api/contact' && request.method === 'POST') {
    if (isRateLimited(clientIp, 'contact', 5)) {
      return jsonResponse({ error: 'Trop de messages envoyés. Patientez une minute.' }, 429);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Format JSON invalide.' }, 400);
    }

    // Honeypot anti-spam
    if (body.website_url && String(body.website_url).trim() !== '') {
      return jsonResponse({ ok: true, message: 'Message envoyé.' }, 201);
    }

    const name = String(body.name || '').trim().slice(0, 100);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 180);
    const subject = String(body.subject || 'Contact site').trim().slice(0, 140);
    const message = String(body.message || '').trim().slice(0, 3000);

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || message.length < 10) {
      return jsonResponse(
        { error: 'Veuillez renseigner un nom (2+ car.), un e-mail valide et un message (10+ car.).' },
        400
      );
    }

    const res = await callSupabase(env, 'contact_messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ name, email, subject, message }),
    });

    if (!res.ok) {
      return jsonResponse({ error: 'Erreur lors de l’envoi du message.' }, 502);
    }
    return jsonResponse({ ok: true, message: 'Votre message a bien été transmis à Merlin SIMO.' }, 201);
  }

  if (path === '/api/views' && request.method === 'POST') {
    if (isRateLimited(clientIp, 'views', 60)) {
      return jsonResponse({ error: 'Limite atteinte.' }, 429);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON payload' }, 400);
    }

    const slug = String(body.slug || '').trim().slice(0, 160);
    if (!slug || !/^[a-zA-Z0-9/_-]+$/.test(slug)) {
      return jsonResponse({ error: 'Slug invalide.' }, 400);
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

    // 1. Forcer HTTPS (Redirection permanente 301)
    const forwardedProto = request.headers.get('x-forwarded-proto');
    if (url.protocol === 'http:' || forwardedProto === 'http') {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    // 2. Bloquer tout accès résiduel à des dossiers techniques
    if (url.pathname.startsWith('/scripts/')) {
      const notFoundReq = new Request(new URL('/404.html', url.origin), request);
      const nfRes = await env.ASSETS.fetch(notFoundReq);
      return withSecurityHeaders(new Response(nfRes.body, { status: 404, headers: nfRes.headers }));
    }

    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }

    if (url.pathname.startsWith('/media/')) {
      return handleMediaR2(env, url.pathname);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const extraHeaders = {};

    if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/')) {
      extraHeaders['Cache-Control'] = 'public, max-age=604800, stale-while-revalidate=86400';
    } else if (url.pathname.startsWith('/images/')) {
      extraHeaders['Cache-Control'] = 'public, max-age=604800, stale-while-revalidate=86400';
    }

    if (assetResponse.status === 404) {
      const notFoundReq = new Request(new URL('/404.html', url.origin), request);
      const nfRes = await env.ASSETS.fetch(notFoundReq);
      if (nfRes.ok) {
        return withSecurityHeaders(new Response(nfRes.body, { status: 404, headers: nfRes.headers }));
      }
    }

    return withSecurityHeaders(assetResponse, extraHeaders);
  },
};
