const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
};

// Хосты, которые разрешено проксировать (иначе /proxy — открытый прокси)
const ALLOWED_HOSTS = ['glebul.com', 'kupuvamsamo.online'];
const PUBLIC_STREAMS = {
  btv: 'http://85.11.189.178:8080/bTV/index.m3u8',
  thevoice: 'https://bss1.neterra.tv/thevoice/thevoice.m3u8',
};
const IPTV_BG_ORIGIN = 'https://iptv-bg.com';
const IPTV_BG_MEDIA = 'https://aistr.xyz:28791';
const IPTV_BG_CHANNELS = {
  bnt1: ['iptv/bnt1.php', 'bnt1'],
  novatv: ['iptv/nova.php', 'novatv'],
  kinonova: ['iptv/kinonova.php', 'kinonova'],
  diemafamily: ['iptv/diemaf.php', 'diemafamily'],
  diema: ['iptv/diema.php', 'diema'],
  btvcinema: ['iptv/btvcinema.php', 'btvcinema'],
  cartoon: ['streams/cartoonnetwork.php', 'cartoon'],
};
function isIptvBgMedia(url) {
  return url.origin === IPTV_BG_MEDIA && Object.values(IPTV_BG_CHANNELS)
    .some(([, channel]) => url.pathname.startsWith('/hls/' + channel + '/'));
}
async function getIptvBgStream(channel) {
  const matchChannel = IPTV_BG_CHANNELS[channel];
  if (!matchChannel) return null;
  const [page, slug] = matchChannel;
  try {
    const response = await fetch(IPTV_BG_ORIGIN + '/' + page, {
      headers: { Referer: IPTV_BG_ORIGIN + '/' },
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (!response.ok) return null;
    const match = (await response.text()).match(M3U8_WITH_TOKEN);
    if (!match) return null;
    const url = new URL(match[0].replaceAll('&amp;', '&'));
    return url.origin === IPTV_BG_MEDIA && url.pathname === '/hls/' + slug + '/playlist.m3u8'
      ? url.href : null;
  } catch {
    return null;
  }
}
function isAllowedHost(u) {
  try {
    const url = new URL(u);
    if (url.origin === 'https://bss1.neterra.tv' && url.pathname.startsWith('/thevoice/')) return true;
    if (url.origin === new URL(PUBLIC_STREAMS.btv).origin && url.pathname.startsWith('/bTV/')) return true;
    if (isIptvBgMedia(url) || (url.origin === 'https://cdn8.stgledai.org' && url.pathname.startsWith('/hls/'))) return true;
    const h = url.hostname;
    return ALLOWED_HOSTS.some(d => h === d || h.endsWith('.' + d));
  } catch (e) { return false; }
}

let WORKER_BASE = 'https://bulgaria-worker.dyaltd.workers.dev';

// seirsanduk.online channel slugs → glebul.com HLS path
const CHANNELS = {
  // General / News
  btv:           'hd-btv-hd',
  novatv:        'hd-nova-tv-hd',
  bnt1:          'hd-bnt-1-hd',
  bnt2:          'bnt-2',
  bnt3:          'hd-bnt-3-hd',
  bnt4:          'bnt-4',
  bulgariaonair: 'bulgaria-on-air',
  kanal3:        'kanal-3',
  novanews:      'hd-nova-news-hd',
  euronews:      'hd-euronews-bulgaria-hd',
  bloomberg:     'bloomberg-tv',
  dstv:          'dstv',
  evrokom:       'evrokom',
  skat:          'skat',
  tv78:          'hd-78-tv-hd',
  // Sport
  novasport:     'hd-nova-sport-hd',
  diemasport:    'hd-diema-sport-hd',
  diemasport2:   'hd-diema-sport-2-hd',
  diemasport3:   'hd-diema-sport-3-hd',
  maxone:        'hd-max-one-hd',
  maxsport1:     'hd-max-sport-1-hd',
  maxsport2:     'hd-max-sport-2-hd',
  maxsport3:     'hd-max-sport-3-hd',
  maxsport4:     'hd-max-sport-4-hd',
  eurosport1:    'hd-eurosport-1-hd',
  eurosport2:    'hd-eurosport-2-hd',
  // Movies / Entertainment
  kinonova:      'hd-kino-nova-hd',
  diema:         'hd-diema-hd',
  diemafamily:   'hd-diema-family-hd',
  ringbg:        'hd-ring-bg-hd',
  btvaction:     'hd-btv-action-hd',
  btvcinema:     'btv-cinema',
  btvcomedy:     'hd-btv-comedy-hd',
  btvstory:      'btv-story',
  axn:           'axn',
  axnblack:      'axn-black',
  axnwhite:      'axn-white',
  epicdrama:     'hd-epic-drama-hd',
  starcrime:     'hd-star-crime-hd',
  starchannel:   'hd-star-channel-hd',
  starlife:      'hd-star-life-hd',
  idxtra:        'hd-id-xtra-hd',
  tlc:           'tlc',
  travelchannel: 'hd-travel-channel-hd',
  discovery:     'hd-discovery-channel-hd',
  natgeo:        'hd-nat-geo-hd',
  natgeowild:    'hd-nat-geo-wild-hd',
  viasatexplore: 'hd-viasat-explore-hd',
  foodnetwork:   'hd-food-network-hd',
  kitchen24:     'hd-24-kitchen-hd',
  // Kids
  cartoon:       'cartoon-network',
  disney:        'disney-channel',
  nickjr:        'nick-jr',
  nickelodeon:   'nickelodeon',
  nicktoons:     'nicktoons',
  ekids:         'e-kids',
  // Music / Folk
  planeta:       'hd-planeta-hd',
  planetafolk:   'planeta-folk',
  thevoice:      'the-voice',
  folklortv:     'folklor-tv',
  // Regional / Other
  citytv:        'city-tv',
  fashiontv:     'hd-code-fashion-tv-hd',
  rodinatv:      'rodina-tv',
  tiankov:       'tiankov-tv',
  traveltv:      'travel-tv',
  vtk:           'vtk',
};

// v16: выбор живого узла. Узлы источника отказывают по очереди (cdn11, us, ro, mx86), поэтому перед выдачей ссылки
// воркер открывает плейлист: сначала обычный адрес, а если он не отвечает, те же путь и токен на других узлах.
// us.glebul.com в запасные не берём: из РФ без VPN он не открывается, а проверка из Cloudflare этого не увидит.
const SPARE_NODES = ['cdn1', 'cdn2', 'cdn3', 'cdn4', 'cdn5', 'uk', 'mx86', 'ro'];
const PROBE_TIMEOUT_MS = 3000;
const NODE_TTL_MS = 60000;
const nodeCache = new Map(); // slug → { key: адрес без токена, until }; живёт в памяти одного экземпляра воркера

const addrKey = u => u.split('?')[0];

async function isPlaylistAlive(u) {
  try {
    // Проверяем не тот адрес, что получит зритель: cdn1 запоминает ответ по адресу, и после запроса воркера (он просит
    // сжатие) отдавал зрителю тот же сжатый плейлист, даже когда тот сжатия не просил. Лишний параметр это разделяет.
    const r = await fetch(u + (u.includes('?') ? '&probe=1' : '?probe=1'), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.seirsanduk.online/',
        'Origin': 'https://www.seirsanduk.online',
      },
      cf: { cacheEverything: false },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!r.ok) return false;
    const text = await r.text();
    // Пустой плейлист (одни служебные строки) тоже считаем нерабочим
    return text.startsWith('#EXTM3U') && text.split('\n').some(l => l.trim() && !l.startsWith('#'));
  } catch (e) {
    return false;
  }
}

async function pickLiveUrl(slug, preferred, source) {
  if (!/:\/\/[a-z0-9-]+\.glebul\.com\//.test(preferred)) return preferred;
  const onNode = n => preferred.replace(/:\/\/[a-z0-9-]+\.glebul\.com\//, `://${n}.glebul.com/`);
  // Порядок: обычный адрес, адрес источника как есть, затем запасные узлы
  const candidates = [...new Set([preferred, source, ...SPARE_NODES.map(onNode)])]
    .filter(u => !u.includes('://us.glebul.com/'));

  const cached = nodeCache.get(slug);
  if (cached && cached.until > Date.now()) {
    const hit = candidates.find(u => addrKey(u) === cached.key);
    if (hit) return hit;
  }
  const remember = u => { nodeCache.set(slug, { key: addrKey(u), until: Date.now() + NODE_TTL_MS }); return u; };

  if (await isPlaylistAlive(candidates[0])) return remember(candidates[0]);
  const rest = candidates.slice(1);
  const alive = await Promise.all(rest.map(isPlaylistAlive));
  const i = alive.indexOf(true);
  // Не ответил никто — отдаём обычный адрес: из Cloudflare узел может быть не виден, а у зрителя открыться
  return i >= 0 ? remember(rest[i]) : preferred;
}

// v17 (02.12.2026): страница с ?player=11 стала отдавать пустое file:"" для 27 каналов из 37 (остались только спортивные).
// Страница без player (так сайт открывает канал по умолчанию, «?id=…&pass=&hash=») отдаёт ссылки для всех 37.
// Старый адрес оставлен запасным: если сайт вернёт всё обратно или изменит новый, воркер попробует второй.
const SOURCE_PAGES = [
  slug => `https://www.seirsanduk.online/?id=${slug}&pass=&hash=`,
  slug => `https://www.seirsanduk.online/?player=11&id=${slug}&pass=`,
];
async function fetchSourceHtml(pageUrl) {
  const r = await fetch(pageUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Referer': 'https://www.seirsanduk.online/',
      'Accept': 'text/html,application/xhtml+xml,*/*',
    },
    cf: { cacheEverything: false },
    redirect: 'follow',
  });
  return r.text();
}
const M3U8_WITH_TOKEN = /https?:\/\/[^"'\s\\]+\.m3u8\?[^"'\s\\]*e=[^"'\s\\]*/;
const M3U8_ANY = /https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/;

const SEIR_CATALOG = 'https://www.seir-sanduk.com';

async function catalogStreamPlays(url) {
  const signal = AbortSignal.timeout(PROBE_TIMEOUT_MS);
  let playlistUrl = url;
  try {
    for (let depth = 0; depth < 3; depth++) {
      const probe = new URL(playlistUrl);
      probe.searchParams.set('probe', '1');
      const response = await fetch(probe, { signal, redirect: 'error' });
      if (!response.ok) return false;
      const text = await response.text();
      if (!text.startsWith('#EXTM3U')) return false;
      const entries = text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));
      if (!entries.length) return false;
      if (text.includes('#EXT-X-STREAM-INF')) {
        playlistUrl = new URL(entries[0], playlistUrl).href;
        if (!isCatalogMedia(new URL(playlistUrl))) return false;
        continue;
      }
      const segmentUrl = new URL(entries.at(-2) || entries.at(-1), playlistUrl);
      if (!isCatalogMedia(segmentUrl)) return false;
      const segment = await fetch(segmentUrl, {
        signal, redirect: 'error', headers: { Range: 'bytes=0-65535' },
      });
      if (!segment.ok || !segment.body) return false;
      const length = Number(segment.headers.get('Content-Length'));
      const reader = segment.body.getReader();
      const { value } = await reader.read();
      await reader.cancel();
      return Boolean(value?.length && (length >= 50000 || (!length && value.length >= 188)));
    }
  } catch {
    return false;
  }
  return false;
}

function isCatalogMedia(url) {
  return url.protocol === 'https:' &&
    (url.hostname.endsWith('.glebul.com') || url.hostname === 'cdn8.stgledai.org');
}

async function getCatalogStream(slug) {
  try {
    const page = new URL('/' + slug + '-online', SEIR_CATALOG);
    page.searchParams.set('_', Date.now());
    const response = await fetch(page, {
      headers: { Referer: SEIR_CATALOG + '/index.php' },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const html = await response.text();
    const matches = html.match(new RegExp(M3U8_ANY.source, 'g')) || [];
    for (const match of new Set(matches)) {
      const url = new URL(match.replaceAll('&amp;', '&'));
      if (!isCatalogMedia(url) || url.pathname !== '/hls/' + slug + '/index.m3u8') continue;
      if (await catalogStreamPlays(url.href)) return url.href;
      if (url.hostname === 'cdn8.stgledai.org') continue;
      const backups = ['cdn3', 'cdn4', 'cdn5', 'cdn1', 'mx86']
        .map(node => new URL(url.href.replace(url.hostname, node + '.glebul.com')).href)
        .filter(candidate => candidate !== url.href);
      try {
        return await Promise.any(backups.map(async candidate => {
          if (await catalogStreamPlays(candidate)) return candidate;
          throw new Error('unavailable stream');
        }));
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function getStreamUrl(slug) {
  let streamUrl = null;
  for (const page of SOURCE_PAGES) {
    const html = await fetchSourceHtml(page(slug));
    const match = html.match(M3U8_WITH_TOKEN) || html.match(M3U8_ANY);
    if (!match) continue;
    const url = new URL(match[0]);
    // Seir Sanduk подставляет эфир Еврокома на страницах других каналов.
    if (slug !== CHANNELS.evrokom && /^\/evrokom(?:_hd)?\//i.test(url.pathname)) continue;
    streamUrl = match[0];
    break;
  }
  if (!streamUrl) return null;
  const sourceUrl = streamUrl;
  // ro.glebul.com заблокирован для Cloudflare IP — конвертируем в cdn1.glebul.com (v15)
  // Токены совместимы между CDN: e= и hash= работают на cdn1
  // ro.glebul.com/hls/{slug}/index.m3u8?params → cdn1.glebul.com/hlsfhd/{slug}.m3u8?params
  if (streamUrl.includes('ro.glebul.com')) {
    const roMatch = streamUrl.match(/ro\.glebul\.com\/hls\/([^/]+)\/index\.m3u8(.*)/);
    if (roMatch) {
      streamUrl = `https://cdn1.glebul.com/hlsfhd/${roMatch[1]}.m3u8${roMatch[2]}`;
    }
  }
  // v14 (25.11.2026): источник отдаёт узлы, которые бывают мертвы или недоступны из РФ без VPN. Замеры в тот день:
  // cdn11.glebul.com не отвечал ни у кого (из дома «отказ», через VPN обрыв, из Cloudflare 521), а mx86 отдаёт те же каналы
  // с теми же токенами (14 из 14, полные сегменты из дома и через VPN); us.glebul.com из дома без VPN не открывался,
  // а uk.glebul.com с теми же путями и токенами работает (13 из 14).
  // v15 (26.11.2026): mx86 стал отвечать 404 на 10 каналов (все, что приходят как ro). cdn1 отдаёт их с теми же токенами
  // (20 из 20 проверок из дома; источник сам использует cdn1 для других каналов). Замена cdn11 тоже ведёт на cdn1.
  streamUrl = streamUrl.replace('://cdn11.glebul.com/', '://cdn1.glebul.com/').replace('://us.glebul.com/', '://uk.glebul.com/');
  return pickLiveUrl(slug, streamUrl, sourceUrl);
}

// Проксирует плейлист/сегмент источника; в m3u8 переписывает адреса на воркер (нужно ТВ по AirPlay: телевизор сам ходит за потоком)
async function proxyFetch(targetUrl, opts, req) {
  opts = opts || {};
  const source = new URL(targetUrl);
  const referer = isIptvBgMedia(source) ? IPTV_BG_ORIGIN + '/' : 'https://www.seirsanduk.online/';
  try {
    const r = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer':    referer,
        'Origin':     new URL(referer).origin,
        ...(req && req.headers.get('range') ? { 'Range': req.headers.get('range') } : {}),
      },
      cf: { cacheEverything: false },
    });
    const hdrs = new Headers(CORS);
    hdrs.set('Cache-Control', 'no-store');
    const ct = r.headers.get('content-type') || '';
    const isM3u8 = targetUrl.includes('.m3u8') || ct.includes('mpegurl');
    if (isM3u8 && r.ok) {
      const m3u8 = await r.text();
      const rewritten = m3u8.split('\n').map(line => {
        const t = line.trim();
        if (!t || t.startsWith('#')) return line;
        const abs = new URL(t, targetUrl).href;
        return WORKER_BASE + '/proxy?url=' + encodeURIComponent(abs);
      }).join('\n');
      hdrs.set('Content-Type', 'application/vnd.apple.mpegurl');
      return new Response(rewritten, { status: r.status, headers: hdrs });
    }
    const body = await r.arrayBuffer();
    hdrs.set('Content-Type', ct || 'video/mp2t');
    hdrs.set('Accept-Ranges', 'bytes');
    if (/\.ts(\?|$)/.test(targetUrl)) { hdrs.set('Cache-Control', 'public, max-age=300'); if (r.headers.get('last-modified')) hdrs.set('Last-Modified', r.headers.get('last-modified')); if (r.headers.get('etag')) hdrs.set('ETag', r.headers.get('etag')); }
    if (r.headers.get('content-range')) hdrs.set('Content-Range', r.headers.get('content-range'));
    return new Response(body, { status: r.status, headers: hdrs });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    WORKER_BASE = url.origin;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    // /stream?channel=X — get signed glebul.com URL, return it directly to browser
    if (url.pathname === '/stream') {
      const ch = url.searchParams.get('channel');
      const slug = CHANNELS[ch];
      if (!slug) return new Response(JSON.stringify({ error: 'unknown channel' }), {
        status: 404, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
      try {
        const catalogUrl = ch === 'thevoice' ? null : await getCatalogStream(slug);
        const streamUrl = catalogUrl || PUBLIC_STREAMS[ch] ||
          await getIptvBgStream(ch) || await getStreamUrl(slug);
        if (!streamUrl)
          return new Response(JSON.stringify({ error: 'no_url' }), {
            status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
          });
        // ?native=1 — для нативного плеера iOS и AirPlay: воркер сам отдаёт m3u8 (и сегменты через /proxy), телевизору нужен только адрес воркера
        if (url.searchParams.get('native') === '1') return proxyFetch(streamUrl);
        // CDN источника отдаёт CORS (Access-Control-Allow-Origin: *) — отдаём прямую ссылку, плеер грузит сегменты сам.
        // ?proxy=1 — запасной путь через воркер (если прямой не открылся).
        const out = catalogUrl || url.searchParams.get('proxy') === '1' || streamUrl.startsWith('http://') || isIptvBgMedia(new URL(streamUrl))
          ? WORKER_BASE + '/proxy?url=' + encodeURIComponent(streamUrl)
          : streamUrl;
        return new Response(JSON.stringify({ url: out }), {
          headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
    }

    // /proxy?url=X — proxy m3u8/ts with CORS headers, rewrite segment URLs
    if (url.pathname === '/proxy') {
      const targetUrl = url.searchParams.get('url');
      const referer = 'https://www.seirsanduk.online/';
      if (!targetUrl) return new Response('No URL', { status: 400, headers: CORS });
      if (!isAllowedHost(targetUrl)) return new Response('Forbidden host', { status: 403, headers: CORS });
      return proxyFetch(targetUrl, {}, request);
    }

    if (url.pathname === '/version') {
      return new Response(JSON.stringify({ version: 'glebul-v23', channels: Object.keys(CHANNELS) }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    return new Response('Not found', { status: 404, headers: CORS });
  }
};
