import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchInvosInvoices,
  formatRocPeriodLabel,
  guessInvoiceCategory,
  listInvosTools,
  normalizeInvoiceDate,
  normalizeInvoiceId,
  parseInvosInvoicesPayload,
  previousRocPeriod,
  setNasInvosProxyAvailable,
  subscribeInvosProxyAvailability,
} from './invosMcp';
import { saveNasServerUrl, saveNasSyncPin } from './storage';

describe('invosMcp helpers', () => {
  it('computes previous ROC even-month periods including year rollover', () => {
    expect(previousRocPeriod('11512')).toBe('11510');
    expect(previousRocPeriod('11502')).toBe('11412');
    expect(formatRocPeriodLabel('11512')).toBe('115年 11-12月');
    expect(formatRocPeriodLabel('11502')).toBe('115年 1-2月');
  });

  it('normalizes invoice IDs and dates across common formats', () => {
    expect(normalizeInvoiceId('vg-44649787')).toBe('VG44649787');
    expect(normalizeInvoiceDate('2026-12-15T10:20:30+08:00')).toBe('2026-12-15');
    expect(normalizeInvoiceDate('2026/12/5')).toBe('2026-12-05');
    expect(normalizeInvoiceDate('20261205')).toBe('2026-12-05');
    expect(normalizeInvoiceDate('115/12/05')).toBe('2026-12-05');
  });

  it('parses invoice lists, skips voided invoices, and extracts items and paging', () => {
    const parsed = parseInvosInvoicesPayload({
      paging: { page: 1, total_pages: 2 },
      invoices: [
        {
          invoice_number: 'AB-12345678',
          invoice_date: '2026-12-10',
          seller_name: '統一超商股份有限公司',
          amount: 125,
          items: [{ description: '拿鐵咖啡' }, { description: '飯糰' }],
        },
        {
          invoice_number: 'AB-99999999',
          invoice_date: '2026-12-11',
          seller_name: '作廢店家',
          amount: 500,
          status: 'VOID',
        },
      ],
    });

    expect(parsed.totalPages).toBe(2);
    expect(parsed.rawCount).toBe(2);
    expect(parsed.invoices).toEqual([
      {
        invoiceId: 'AB12345678',
        date: '2026-12-10',
        storeName: '統一超商股份有限公司',
        amount: 125,
        items: ['拿鐵咖啡', '飯糰'],
      },
    ]);
    expect(guessInvoiceCategory('統一超商股份有限公司', ['拿鐵咖啡'])).toBe('餐飲');
    expect(guessInvoiceCategory('台灣中油加油站', ['95無鉛'])).toBe('交通');
  });

  it('parses real Invos MCP invoice_datetime and price/local_price schema', () => {
    const parsed = parseInvosInvoicesPayload({
      paging: { page: 1, total_pages: 1 },
      invoices: [
        {
          id: 'inv-row-1',
          invoice_number: 'XY-11223344',
          invoice_datetime: '2026-12-12T18:30:00+08:00',
          price: 260,
          local_price: 260,
          currency: 'TWD',
          seller: { name: '全聯福利中心' },
          items: [{ name: '鮮奶' }, { description: '吐司' }],
          memo: '',
        },
      ],
    });

    expect(parsed.invoices).toEqual([
      {
        invoiceId: 'XY11223344',
        date: '2026-12-12',
        storeName: '全聯福利中心',
        amount: 260,
        items: ['鮮奶', '吐司'],
      },
    ]);
  });
});

describe('invosMcp client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    setNasInvosProxyAvailable(false);
  });

  it('parses SSE streamable HTTP responses and propagates mcp-session-id', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(
        'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"invoice-mcp","version":"1.0.0"}}}\n\n',
        {
          status: 200,
          headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 'sess-123' },
        },
      ))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          result: {
            tools: [{ name: 'list_invoices', description: 'Query invoices', inputSchema: { type: 'object' } }],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ));

    vi.stubGlobal('fetch', fetchMock);

    const res = await listInvosTools('inv_test_token');

    expect(res.serverInfo).toEqual({ name: 'invoice-mcp', version: '1.0.0' });
    expect(res.tools).toEqual([{ name: 'list_invoices', description: 'Query invoices', inputSchema: { type: 'object' } }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const listCallHeaders = (fetchMock.mock.calls[2][1] as RequestInit).headers as Record<string, string>;
    expect(listCallHeaders.Authorization).toBe('Bearer inv_test_token');
    expect(listCallHeaders['mcp-session-id']).toBe('sess-123');
  });

  it('fetches current period and paginates all pages of list_invoices in one session', async () => {
    const jsonResp = (id: number, payload: unknown) => new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(payload) }] },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(
        JSON.stringify({ jsonrpc: '2.0', id: 1, result: { serverInfo: { name: 'invoice-mcp' } } }),
        { status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 'sess-abc' } },
      ))
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockResolvedValueOnce(jsonResp(2, { period: '11512', roc_year: 115, western_date: '2026-12-16', current_month: 12 }))
      .mockResolvedValueOnce(jsonResp(3, {
        paging: { page: 1, total_pages: 2 },
        invoices: [{ inv_num: 'AA-11111111', inv_date: '2026-12-01', seller_name: '全家便利商店', amount: 80 }],
      }))
      .mockResolvedValueOnce(jsonResp(4, {
        paging: { page: 2, total_pages: 2 },
        invoices: [{ inv_num: 'AA-22222222', inv_date: '2026-12-15', seller_name: '誠品生活', amount: 450 }],
      }));

    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchInvosInvoices('inv_live', 'CURRENT');

    expect(res.periods).toEqual(['11512']);
    expect(res.invoices.map((i) => i.invoiceId)).toEqual(['AA22222222', 'AA11111111']);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('surfaces a clear message on 401 unauthorized token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await expect(listInvosTools('inv_bad')).rejects.toThrow('發票存摺金鑰無效或已過期');
  });

  it('forwards remote NAS URL + X-FinTrack-Pin and distinguishes NAS PIN 401 from Invos token 401', async () => {
    saveNasServerUrl('https://nas.example.ts.net');
    saveNasSyncPin('wrong-pin');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          code: 'NAS_PIN_REQUIRED',
          error: '需要正確的 NAS 同步密碼（FINTRACK_SYNC_PIN）。',
        }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(listInvosTools('inv_valid')).rejects.toThrow('需要正確的 NAS 同步密碼');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://nas.example.ts.net/api/invos-mcp',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer inv_valid',
          'X-FinTrack-Pin': 'wrong-pin',
        }),
      })
    );
  });

  it('notifies subscribers when NAS Invos proxy availability changes', () => {
    const listener = vi.fn();
    const unsub = subscribeInvosProxyAvailability(listener);
    setNasInvosProxyAvailable(true);
    setNasInvosProxyAvailable(true);
    setNasInvosProxyAvailable(false);
    unsub();
    setNasInvosProxyAvailable(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
