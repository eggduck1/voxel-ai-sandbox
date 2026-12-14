import { GoogleGenAI } from '@google/genai';
import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import net from 'node:net';

export interface SearchSource {
  title: string;
  url: string;
}

export interface WebSearchResult {
  query: string;
  summary: string;
  sources: SearchSource[];
  provider: 'gemini_google_search' | 'duckduckgo_fallback';
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80')
    );
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Access to local/internal hostnames is blocked.');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Access to private IP addresses is blocked.');
  }
  const records = await dns.lookup(hostname, { all: true });
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new Error('URL resolves to a private/internal network address.');
    }
  }
  return parsed;
}

export async function webSearch(
  query: string,
  ai: GoogleGenAI | null,
  model = 'gemini-4-hydrogen'
): Promise<WebSearchResult> {
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `Search the web and provide a concise, factual summary for this query: "${query}". Include key architectural, visual, or structural details if relevant.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const summary = response.text?.trim() || 'No summary returned.';
      const sources: SearchSource[] = [];
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title || chunk.web.uri,
            url: chunk.web.uri,
          });
        }
      }

      return {
        query,
        summary,
        sources: sources.slice(0, 6),
        provider: 'gemini_google_search',
      };
    } catch (err) {
      // Fall through to DuckDuckGo fallback if grounding fails
      console.warn('Gemini Google Search Grounding failed, falling back:', err);
    }
  }

  // Fallback: DuckDuckGo Instant Answer API
  const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const res = await fetch(ddgUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Search fallback HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    AbstractText?: string;
    AbstractURL?: string;
    Heading?: string;
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
  };

  const parts: string[] = [];
  const sources: SearchSource[] = [];
  if (data.AbstractText) {
    parts.push(data.AbstractText);
    if (data.AbstractURL) {
      sources.push({ title: data.Heading || query, url: data.AbstractURL });
    }
  }
  for (const topic of (data.RelatedTopics ?? []).slice(0, 4)) {
    if (topic.Text) parts.push(topic.Text);
    if (topic.FirstURL) sources.push({ title: topic.Text?.slice(0, 60) || 'Result', url: topic.FirstURL });
  }

  return {
    query,
    summary: parts.length > 0 ? parts.join('\n') : 'No detailed results found for query.',
    sources,
    provider: 'duckduckgo_fallback',
  };
}

export async function fetchWebpage(url: string): Promise<{
  url: string;
  title: string;
  text: string;
  truncated: boolean;
}> {
  const safeUrl = await assertSafePublicUrl(url);
  const res = await fetch(safeUrl.toString(), {
    headers: {
      'User-Agent': 'AetheriaVoxelAgent/1.0 (+https://example.local)',
      Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${safeUrl.toString()}`);
  }

  const contentType = res.headers.get('content-type') || '';
  const rawBuffer = await res.arrayBuffer();
  if (rawBuffer.byteLength > 1_200_000) {
    throw new Error('Page exceeded 1.2 MB size limit.');
  }
  const rawText = new TextDecoder('utf-8', { fatal: false }).decode(rawBuffer);

  if (contentType.includes('text/plain') || contentType.includes('application/json')) {
    const clipped = rawText.slice(0, 6000);
    return {
      url: res.url || safeUrl.toString(),
      title: safeUrl.hostname,
      text: clipped,
      truncated: rawText.length > 6000,
    };
  }

  const $ = cheerio.load(rawText);
  $('script, style, noscript, iframe, svg, nav, footer, header').remove();
  const title = $('title').text().trim() || safeUrl.hostname;
  const bodyText = $('main, article, body')
    .first()
    .text()
    .replace(/\s+/g, ' ')
    .trim();

  const maxChars = 6000;
  return {
    url: res.url || safeUrl.toString(),
    title,
    text: bodyText.slice(0, maxChars),
    truncated: bodyText.length > maxChars,
  };
}
