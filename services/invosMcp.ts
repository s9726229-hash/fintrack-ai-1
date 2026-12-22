import { APP_VERSION } from './appVersion';
import { getNasServerUrl, getNasSyncPin } from './storage';

export const INVOS_MCP_PROXY_PATH = '/api/invos-mcp';

export interface InvosMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface InvosMcpInspectResult {
  serverInfo?: { name?: string; version?: string };
  tools: InvosMcpTool[];
}

export interface ParsedInvosInvoice {
  invoiceId: string;
  date: string; // YYYY-MM-DD
  storeName: string;
  amount: number;
  items: string[];
}

export type InvosSyncScope = 'CURRENT' | 'PREVIOUS' | 'RECENT_TWO';

export interface InvosFetchResult {
  periods: string[];
  invoices: ParsedInvosInvoice[];
  rawCount: number;
  sampleKeys: string[];
}

interface JsonRpcResponse<T = unknown> {
  jsonrpc?: string;
  id?: number | string | null;
  result?: T;
  error?: { code?: number; message?: string; data?: unknown };
}

interface McpToolCallResult {
  isError?: boolean;
  structuredContent?: unknown;
  content?: Array<{ type?: string; text?: string }>;
}

let nasInvosProxyAvailable = false;
const invosProxyListeners = new Set<() => void>();

export const setNasInvosProxyAvailable = (available: boolean): void => {
  if (nasInvosProxyAvailable === available) return;
  nasInvosProxyAvailable = available;
  invosProxyListeners.forEach((listener) => listener());
};

export const subscribeInvosProxyAvailability = (listener: () => void): (() => void) => {
  invosProxyListeners.add(listener);
  return () => {
    invosProxyListeners.delete(listener);
  };
};

export const isNasInvosProxyAvailable = (): boolean => nasInvosProxyAvailable;

export const isInvosLocalProxyAvailable = (): boolean =>
  Boolean(import.meta.env?.DEV) || nasInvosProxyAvailable;

export function resolveInvosProxyTarget(): { url: string; pin: string; isRemoteNas: boolean } {
  const rawNasUrl = typeof localStorage !== 'undefined' ? getNasServerUrl().trim() : '';
  const cleanNasUrl = rawNasUrl
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/health)?$/i, '')
    .replace(/\/+$/, '');
  const pin = typeof localStorage !== 'undefined' ? getNasSyncPin().trim() : '';

  if (cleanNasUrl) {
    return {
      url: `${cleanNasUrl}${INVOS_MCP_PROXY_PATH}`,
      pin,
      isRemoteNas: true,
    };
  }
  return {
    url: INVOS_MCP_PROXY_PATH,
    pin: nasInvosProxyAvailable ? pin : '',
    isRemoteNas: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 5-digit ROC even-month period -> previous period (e.g. '11502' -> '11412', '11512' -> '11510') */
export function previousRocPeriod(period: string): string {
  const match = /^(\d{3})(02|04|06|08|10|12)$/.exec(period.trim());
  if (!match) return period;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month === 2) {
    return `${String(year - 1).padStart(3, '0')}12`;
  }
  return `${String(year).padStart(3, '0')}${String(month - 2).padStart(2, '0')}`;
}

export function formatRocPeriodLabel(period: string): string {
  const match = /^(\d{3})(02|04|06|08|10|12)$/.exec(period.trim());
  if (!match) return period;
  const year = parseInt(match[1], 10);
  const evenMonth = parseInt(match[2], 10);
  return `${year}年 ${evenMonth - 1}-${evenMonth}月`;
}

export function normalizeInvoiceId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function normalizeInvoiceDate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(d);
    return /^\d{4}-\d{2}-\d{2}$/.test(parts) ? parts : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD (optionally followed by time)
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Compact YYYYMMDD
  const compactMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }

  // ROC date: 115/12/01 or 115-12-01 or 1151201
  const rocSlashMatch = /^(\d{2,3})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (rocSlashMatch) {
    const year = parseInt(rocSlashMatch[1], 10) + 1911;
    return `${year}-${rocSlashMatch[2].padStart(2, '0')}-${rocSlashMatch[3].padStart(2, '0')}`;
  }
  const rocCompactMatch = /^(\d{3})(\d{2})(\d{2})$/.exec(trimmed);
  if (rocCompactMatch) {
    const year = parseInt(rocCompactMatch[1], 10) + 1911;
    return `${year}-${rocCompactMatch[2]}-${rocCompactMatch[3]}`;
  }

  return null;
}

const INVOICE_CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: '餐飲',
    keywords: ['統一超商', '7-eleven', '全家便利', '萊爾富', '來來超商', 'ok超商', '星巴克', '路易莎', '麥當勞', '肯德基', '摩斯', '漢堡王', '必勝客', '達美樂', '爭鮮', '壽司', '餐飲', '餐廳', '美食', '咖啡', '茶飲', '飲料', '早餐', '便當', '小吃', '火鍋', '燒肉', '拉麵', '麵包', '烘焙', '全聯', '家樂福', '大潤發', '美廉社', '食品'],
  },
  {
    category: '交通',
    keywords: ['中油', '台灣中油', '台亞', '全國加油', '加油站', '速邁樂', '高鐵', '台鐵', '捷運', '悠遊卡', '一卡通', 'uber', '計程車', '停車', '停車場', '嘟嘟房', '台灣聯通', 'etage', '遠通', '客運', '航空'],
  },
  {
    category: '醫療',
    keywords: ['醫院', '診所', '藥局', '藥妝', '大樹', '丁丁', '杏一', '屈臣氏', '康是美', '牙醫', '眼科', '中醫', '檢驗'],
  },
  {
    category: '娛樂',
    keywords: ['威秀', '秀泰', '國賓影城', '影城', '電影', '錢櫃', '好樂迪', 'ktv', '遊戲', 'steam', 'nintendo', 'playstation', '博客來', '誠品'],
  },
  {
    category: '帳單',
    keywords: ['中華電信', '台灣大哥大', '遠傳電信', '電力', '自來水', '瓦斯', '寬頻', '第四台', '有線電視'],
  },
];

export function guessInvoiceCategory(storeName: string, items: string[] = []): string {
  const haystack = `${storeName} ${items.join(' ')}`.toLowerCase();
  for (const rule of INVOICE_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw.toLowerCase()))) {
      return rule.category;
    }
  }
  return '購物';
}

function extractMcpToolPayload(toolResult: unknown): unknown {
  if (!isRecord(toolResult)) return toolResult;
  const mcpRes = toolResult as McpToolCallResult;
  const textParts = Array.isArray(mcpRes.content)
    ? mcpRes.content.filter((c) => typeof c?.text === 'string').map((c) => c.text!)
    : [];

  if (mcpRes.isError) {
    throw new Error(textParts.join(' ') || '發票存摺 MCP 工具執行失敗。');
  }
  if (mcpRes.structuredContent !== undefined && mcpRes.structuredContent !== null) {
    return mcpRes.structuredContent;
  }
  if (textParts.length > 0) {
    const joined = textParts.join('\n').trim();
    try {
      return JSON.parse(joined);
    } catch {
      return joined;
    }
  }
  return toolResult;
}

function firstString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function parseAmount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw === 'string') {
    const num = Number(raw.replace(/,/g, '').trim());
    if (Number.isFinite(num)) return Math.round(num);
  }
  return 0;
}

function extractItems(obj: Record<string, unknown>): string[] {
  const rawList = obj.items ?? obj.details ?? obj.products ?? obj.line_items ?? obj.lineItems;
  if (!Array.isArray(rawList)) return [];
  const items: string[] = [];
  for (const entry of rawList) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push(entry.trim());
    } else if (isRecord(entry)) {
      const name = firstString(entry, ['description', 'name', 'item_name', 'itemName', 'product_name', 'productName', 'title', 'label']);
      if (name) items.push(name);
    }
  }
  return items;
}

function parseSingleInvoice(raw: Record<string, unknown>): ParsedInvosInvoice | null {
  const statusText = firstString(raw, ['status', 'invoice_status', 'invoiceStatus', 'state']).toLowerCase();
  if (raw.is_void === true || raw.voided === true || statusText.includes('void') || statusText.includes('cancel') || statusText.includes('作廢')) {
    return null;
  }

  const invoiceId = normalizeInvoiceId(
    raw.inv_num ?? raw.invoice_number ?? raw.invoiceNumber ?? raw.invNum ?? raw.inv_no ?? raw.invoice_no ?? raw.number ?? raw.invoice_id ?? raw.id,
  );
  const date = normalizeInvoiceDate(
    raw.invoice_datetime ?? raw.invoiceDatetime ?? raw.inv_date ?? raw.invoice_date ?? raw.invoiceDate ?? raw.date ?? raw.invDate ?? raw.created_at ?? raw.time ?? raw.timestamp,
  );
  const amount = parseAmount(
    raw.local_price ?? raw.price ?? raw.amount ?? raw.total_amount ?? raw.totalAmount ?? raw.inv_amount ?? raw.total ?? raw.sales_amount,
  );

  let storeName = firstString(raw, ['seller_name', 'sellerName', 'store_name', 'storeName', 'merchant_name', 'merchantName', 'seller_title']);
  if (!storeName && isRecord(raw.seller)) {
    storeName = firstString(raw.seller, ['name', 'display_name', 'company_name', 'brand_name', 'alias', 'title', 'store_name', 'seller_name']);
  }
  if (!storeName && typeof raw.seller === 'string') {
    storeName = raw.seller.trim();
  }
  if (!storeName && typeof raw.merchant === 'string') {
    storeName = raw.merchant.trim();
  }

  if (!invoiceId || !date || amount <= 0) return null;

  const items = extractItems(raw);
  const memo = firstString(raw, ['memo', 'note']);
  if (items.length === 0 && memo) {
    items.push(memo);
  }

  return {
    invoiceId,
    date,
    storeName: storeName || '未知店家',
    amount,
    items,
  };
}

export function parseInvosInvoicesPayload(payload: unknown): {
  invoices: ParsedInvosInvoice[];
  totalPages: number;
  rawCount: number;
  sampleKeys: string[];
} {
  let list: unknown[] = [];
  let totalPages = 1;

  if (Array.isArray(payload)) {
    list = payload;
  } else if (isRecord(payload)) {
    const candidate = payload.invoices ?? payload.data ?? payload.items ?? payload.records ?? payload.results;
    if (Array.isArray(candidate)) {
      list = candidate;
    } else if (isRecord(candidate) && Array.isArray(candidate.invoices)) {
      list = candidate.invoices;
    }
    const paging = isRecord(payload.paging) ? payload.paging : isRecord(payload.pagination) ? payload.pagination : null;
    if (paging) {
      const tp = Number(paging.total_pages ?? paging.totalPages ?? paging.pages ?? 1);
      if (Number.isFinite(tp) && tp >= 1) totalPages = Math.floor(tp);
    }
  }

  const sampleKeys = list.length > 0 && isRecord(list[0]) ? Object.keys(list[0]) : isRecord(payload) ? Object.keys(payload) : [];
  const invoices: ParsedInvosInvoice[] = [];
  for (const row of list) {
    if (!isRecord(row)) continue;
    const parsed = parseSingleInvoice(row);
    if (parsed) invoices.push(parsed);
  }

  return { invoices, totalPages, rawCount: list.length, sampleKeys };
}

function extractJsonRpcMessages(contentType: string, bodyText: string): JsonRpcResponse[] {
  const trimmed = bodyText.trim();
  if (!trimmed) return [];

  if (contentType.includes('text/event-stream') || trimmed.startsWith('event:') || trimmed.startsWith('data:')) {
    const messages: JsonRpcResponse[] = [];
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        messages.push(JSON.parse(payload) as JsonRpcResponse);
      } catch {
        // Ignore non-JSON SSE keepalive/comment frames
      }
    }
    return messages;
  }

  return [JSON.parse(trimmed) as JsonRpcResponse];
}

async function sendMcpRequest<T>(
  token: string,
  method: string,
  params: Record<string, unknown> | undefined,
  options: { id?: number; sessionId?: string | null; notification?: boolean } = {},
): Promise<{ result: T; sessionId: string | null }> {
  const proxyTarget = resolveInvosProxyTarget();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${token.trim()}`,
  };
  if (proxyTarget.pin) {
    headers['X-FinTrack-Pin'] = proxyTarget.pin;
  }
  if (options.sessionId) {
    headers['mcp-session-id'] = options.sessionId;
  }

  const body: Record<string, unknown> = {
    jsonrpc: '2.0',
    method,
  };
  if (!options.notification) {
    body.id = options.id ?? 1;
  }
  if (params !== undefined) {
    body.params = params;
  }

  const res = await fetch(proxyTarget.url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (res.status === 401 || res.status === 403) {
    const errText = await res.text().catch(() => '');
    let nasError: string | null = null;
    try {
      const parsedErr = JSON.parse(errText) as { code?: string; error?: string };
      if (
        parsedErr?.error &&
        (parsedErr.code === 'NAS_PIN_REQUIRED' ||
          parsedErr.code === 'NAS_PIN_NOT_CONFIGURED' ||
          parsedErr.code === 'NAS_CORS_FORBIDDEN')
      ) {
        nasError = parsedErr.error;
      }
    } catch {
      // Upstream 401/403 may be plain text or empty
    }
    if (nasError) {
      throw new Error(nasError);
    }
    throw new Error('發票存摺金鑰無效或已過期，請確認是否為 inv_ 開頭的唯讀金鑰。');
  }
  if (res.status === 404) {
    throw new Error('找不到發票代理端點 /api/invos-mcp，請確認已於本機 dev、綠聯 NAS 執行，或於系統設定填寫遠端 NAS 網址。');
  }
  if (res.status === 429) {
    const errText = await res.text().catch(() => '');
    try {
      const parsedErr = JSON.parse(errText) as { error?: string };
      if (parsedErr?.error) {
        throw new Error(parsedErr.error);
      }
    } catch (innerErr) {
      if (innerErr instanceof Error && !(innerErr instanceof SyntaxError)) {
        throw innerErr;
      }
    }
    throw new Error('請求過於頻繁或密碼錯誤次數過多，請稍後再試。');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`發票存摺 MCP 回應錯誤（HTTP ${res.status}）${errText ? `：${errText.slice(0, 120)}` : ''}`);
  }

  const nextSessionId = res.headers.get('mcp-session-id') || options.sessionId || null;
  if (options.notification || res.status === 202 || res.status === 204) {
    return { result: undefined as T, sessionId: nextSessionId };
  }

  const contentType = res.headers.get('content-type') || '';
  const bodyText = await res.text();
  if (contentType.includes('text/html') || bodyText.trimStart().startsWith('<!DOCTYPE') || bodyText.trimStart().startsWith('<html')) {
    throw new Error('目前環境未啟用發票代理（請透過本機 npm run dev、綠聯 NAS，或在系統設定填寫遠端 NAS 代理網址）。');
  }

  const messages = extractJsonRpcMessages(contentType, bodyText);
  const matched = messages.find((msg) => msg.id === body.id) || messages[messages.length - 1];
  if (!matched) {
    throw new Error('發票存摺 MCP 回傳空內容，無法解析回應。');
  }
  if (matched.error) {
    throw new Error(matched.error.message || `MCP 錯誤（code ${matched.error.code ?? 'unknown'}）`);
  }

  return { result: matched.result as T, sessionId: nextSessionId };
}

async function openInvosSession(token: string): Promise<{ sessionId: string | null; serverInfo?: { name?: string; version?: string } }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('請先輸入發票存摺 MCP 金鑰。');
  }

  const init = await sendMcpRequest<{ serverInfo?: { name?: string; version?: string } }>(
    cleanToken,
    'initialize',
    {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'FinTrackAI', version: APP_VERSION },
    },
    { id: 1 },
  );

  try {
    await sendMcpRequest(cleanToken, 'notifications/initialized', undefined, {
      sessionId: init.sessionId,
      notification: true,
    });
  } catch {
    // Some stateless MCP endpoints do not require notifications/initialized
  }

  return { sessionId: init.sessionId, serverInfo: init.result?.serverInfo };
}

/** 連線發票存摺 MCP 並取得可用工具清單（僅含工具名稱與參數規格，不含個人發票資料） */
export async function listInvosTools(token: string): Promise<InvosMcpInspectResult> {
  const { sessionId, serverInfo } = await openInvosSession(token);
  const { result } = await sendMcpRequest<{ tools?: InvosMcpTool[] }>(
    token,
    'tools/list',
    {},
    { id: 2, sessionId },
  );
  return {
    serverInfo,
    tools: Array.isArray(result?.tools) ? result.tools : [],
  };
}

/** 呼叫指定發票存摺 MCP 工具 */
export async function callInvosTool<T = unknown>(
  token: string,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { sessionId } = await openInvosSession(token);
  const { result } = await sendMcpRequest<T>(
    token,
    'tools/call',
    { name, arguments: args },
    { id: 2, sessionId },
  );
  return result;
}

/** 依指定期別範圍（本期／上期／近兩期）完整分頁抓取發票存摺電子發票 */
export async function fetchInvosInvoices(
  token: string,
  scope: InvosSyncScope = 'CURRENT',
  onProgress?: (message: string) => void,
): Promise<InvosFetchResult> {
  onProgress?.('正在連線發票存摺並取得目前期別...');
  const { sessionId } = await openInvosSession(token);
  let reqId = 2;

  const periodCall = await sendMcpRequest<McpToolCallResult>(
    token,
    'tools/call',
    { name: 'get_current_invoice_period', arguments: {} },
    { id: reqId++, sessionId },
  );
  const periodPayload = extractMcpToolPayload(periodCall.result);
  const currentPeriod = isRecord(periodPayload) && typeof periodPayload.period === 'string'
    ? periodPayload.period.trim()
    : '';
  if (!/^\d{3}(02|04|06|08|10|12)$/.test(currentPeriod)) {
    throw new Error('無法取得有效的發票期別，請稍後重試。');
  }

  const prevPeriod = previousRocPeriod(currentPeriod);
  const periods = scope === 'CURRENT'
    ? [currentPeriod]
    : scope === 'PREVIOUS'
      ? [prevPeriod]
      : [currentPeriod, prevPeriod];

  const byId = new Map<string, ParsedInvosInvoice>();
  let totalRawCount = 0;
  let sampleKeys: string[] = [];
  const MAX_PAGES_PER_PERIOD = 20;

  for (const period of periods) {
    const periodLabel = formatRocPeriodLabel(period);
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= MAX_PAGES_PER_PERIOD) {
      onProgress?.(`正在讀取 ${periodLabel}（第 ${page}${totalPages > 1 ? ` / ${totalPages}` : ''} 頁）...`);
      const listCall = await sendMcpRequest<McpToolCallResult>(
        token,
        'tools/call',
        { name: 'list_invoices', arguments: { period, page } },
        { id: reqId++, sessionId },
      );
      const payload = extractMcpToolPayload(listCall.result);
      const parsed = parseInvosInvoicesPayload(payload);
      totalPages = parsed.totalPages;
      totalRawCount += parsed.rawCount;
      if (sampleKeys.length === 0 && parsed.sampleKeys.length > 0) {
        sampleKeys = parsed.sampleKeys;
      }
      for (const inv of parsed.invoices) {
        if (!byId.has(inv.invoiceId)) {
          byId.set(inv.invoiceId, inv);
        }
      }
      if (parsed.rawCount === 0) break;
      page += 1;
    }
  }

  const invoices = Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
  return { periods, invoices, rawCount: totalRawCount, sampleKeys };
}
