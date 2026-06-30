// Add table block to product page using insertAdjacent API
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
  // Target: the tab Grid node (iuwx7ujd)
  const tabUid = 'iuwx7ujd';

  // Step 1: Insert TableBlockProvider as child of Grid using insertAdjacent
  const blockUid = uid();
  console.log('Creating TableBlockProvider...');

  const blockProvider = {
    type: 'void',
    'x-uid': blockUid,
    'x-decorator': 'TableBlockProvider',
    'x-decorator-props': {
      collection: 'taobao_products',
      action: 'list',
      params: { pageSize: 20 },
    },
    'x-component': 'CardItem',
    properties: {},
  };

  // insertAdjacent: position=afterEnd inserts as last child of target
  await api('POST', `/api/uiSchemas:insertAdjacent/${tabUid}?position=afterEnd&wrap=void`, blockProvider);
  console.log('Block provider created:', blockUid);

  // Step 2: Insert TableV2 inside the block
  const tableUid = uid();
  const tableComp = {
    type: 'void',
    'x-uid': tableUid,
    'x-component': 'TableV2',
    'x-use-component-props': 'useTableBlockProps',
    'x-component-props': { rowKey: 'id' },
    properties: {},
  };

  await api('POST', `/api/uiSchemas:insertAdjacent/${blockUid}?position=afterEnd&wrap=void`, tableComp);
  console.log('Table created:', tableUid);

  // Step 3: Insert ActionBar inside the table
  const actionsUid = uid();
  const actionBar = {
    type: 'void',
    'x-uid': actionsUid,
    'x-component': 'ActionBar',
    'x-component-props': { style: { marginBottom: 16 } },
    properties: {},
  };

  await api('POST', `/api/uiSchemas:insertAdjacent/${tableUid}?position=afterEnd&wrap=void`, actionBar);
  console.log('Actions created:', actionsUid);

  // Step 4: Insert Add button inside ActionBar
  const btnUid = uid();
  const addBtn = {
    type: 'void',
    'x-uid': btnUid,
    title: '添加商品',
    'x-component': 'Action',
    'x-component-props': { type: 'primary', icon: 'PlusOutlined', useAction: '{{ useCreateAction }}' },
  };

  await api('POST', `/api/uiSchemas:insertAdjacent/${actionsUid}?position=afterEnd&wrap=void`, addBtn);
  console.log('Add button created:', btnUid);

  // Verify the structure
  console.log('\n=== Verifying structure ===');
  const tab = await api('GET', `/api/uiSchemas:get?filterByTk=${tabUid}&appends[]=children`);
  console.log('Tab type:', tab.data?.type, 'component:', tab.data?.['x-component']);
  if (tab.data?.properties) {
    console.log('Tab properties:', Object.keys(tab.data.properties).join(', '));
  } else {
    console.log('Tab properties: NONE');
  }

  // Check block has children
  const block = await api('GET', `/api/uiSchemas:get?filterByTk=${blockUid}&appends[]=children`);
  console.log('Block children count:', block.data?.children?.length || 0);

  console.log('\nDone! Refresh the page.');
}

main().catch((err) => console.error('Error:', err.message));
