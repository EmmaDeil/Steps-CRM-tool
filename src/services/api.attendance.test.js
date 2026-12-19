import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('attendance requests use a bounded load and download CSV as a blob', async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  t.after(() => server.close());
  const { default: api, apiService } = await server.ssrLoadModule('/src/services/api.js');
  const requests = [];
  const csv = new Blob(['Date,Employee\n2026-12-19,Employee']);
  api.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: config.responseType === 'blob' ? csv : { records: [] }, status: 200, statusText: 'OK', headers: {}, config };
  };

  assert.deepEqual(await apiService.attendance.getAll(), { records: [] });
  assert.equal(requests[0].url, '/api/attendance');
  assert.equal(requests[0].timeout, 12000);
  assert.equal(requests[0].noRetry, true);

  const params = { format: 'csv', startDate: '2026-12-19', endDate: '2026-12-19' };
  assert.equal(await apiService.attendance.export(params), csv);
  assert.equal(requests[1].url, '/api/attendance/export');
  assert.equal(requests[1].responseType, 'blob');
  assert.deepEqual(requests[1].params, params);
});
