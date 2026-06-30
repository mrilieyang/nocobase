// Final approach: insert tree, link to parent via SQL
const http = require('http');
const token =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc4MTU5MDYwNSwic2lnbkluVGltZSI6MTc4MTU5MDYwNTE0OCwiZXhwIjoxNzgxNjc3MDA1LCJqdGkiOiI3MWMyMWM2MC1kNWYxLTQ2ZDQtOWZhYy0zMTYyNmI4MzU2ZTUifQ.N1ULdBdvJLo6QYWC9LmrlNu7exc6cI5U7BKVVyQiR7U';

function api(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 13000,
      path: path,
      method: method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Authenticator': 'basic',
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(data);
        }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function uid() {
  return Math.random().toString(36).substring(2, 10);
}

async function main() {
  // Build complete table block tree with UIDs
  const blockUid = uid();
  const tableUid = uid();
  const actionsUid = uid();
  const addBtnUid = uid();

  const tableBlock = {
    type: 'void',
    'x-uid': blockUid,
    'x-decorator': 'TableBlockProvider',
    'x-decorator-props': {
      collection: 'taobao_products',
      action: 'list',
      params: { pageSize: 20 },
      showIndex: true,
      dataSource: 'main',
    },
    'x-component': 'CardItem',
    properties: {
      actions: {
        type: 'void',
        'x-uid': actionsUid,
        'x-component': 'ActionBar',
        'x-component-props': { style: { marginBottom: 16 } },
        properties: {
          addBtn: {
            type: 'void',
            'x-uid': addBtnUid,
            title: '添加商品',
            'x-component': 'Action',
            'x-component-props': { type: 'primary', icon: 'PlusOutlined', useAction: '{{ useCreateAction }}' },
          },
        },
      },
      table: {
        type: 'void',
        'x-uid': tableUid,
        'x-component': 'TableV2',
        'x-use-component-props': 'useTableBlockProps',
        'x-component-props': { rowKey: 'auto_id' },
        properties: {},
      },
    },
  };

  console.log('Creating table block tree...');
  console.log('  block:', blockUid);
  console.log('  table:', tableUid);
  console.log('  actions:', actionsUid);
  console.log('  addBtn:', addBtnUid);

  // Insert the entire tree
  const result = await api('POST', '/api/uiSchemas:insert', tableBlock);

  if (result.errors || !result['x-uid']) {
    console.log('Insert failed:', JSON.stringify(result).substring(0, 300));
    return;
  }

  console.log('Tree inserted, root:', result['x-uid']);

  // Verify tree paths
  const paths = await api('GET', `/api/uiSchemas:getJsonSchema?resourceIndex=${result['x-uid']}&includeAsyncNode=true`);
  console.log('Root has children:', Object.keys(paths.properties || {}).length);

  // Now link block to d1h9hyo2 via SQL (since API linking is unreliable)
  // We need to add tree paths from d1h9hyo2 → block → table → actions → addBtn
  console.log('\nNow run this SQL to link the block to the Grid:');
  console.log(`INSERT INTO ui_schema_tree_path (ancestor, descendant, depth, type)`);
  console.log(`SELECT 'd1h9hyo2', descendant, depth + 1, CASE WHEN depth = 0 THEN 'properties' ELSE type END`);
  console.log(`FROM ui_schema_tree_path WHERE ancestor = '${result['x-uid']}';`);

  // Save UIDs for SQL
  console.log(`\nROOT_UID=${result['x-uid']}`);
}

main().catch((err) => console.error('Error:', err.message));
