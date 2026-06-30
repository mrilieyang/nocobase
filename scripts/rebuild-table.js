// Rebuild table block to pick up updated field configs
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
  // 1. Delete old blocks from d1h9hyo2 (keep just the x-initializer grid)
  console.log('Cleaning old blocks...');
  const schema = await api('GET', '/api/uiSchemas:getJsonSchema?resourceIndex=d1h9hyo2&includeAsyncNode=true');
  const props = schema.properties || {};

  for (const [key, child] of Object.entries(props)) {
    // Delete each old block
    try {
      await api('POST', `/api/uiSchemas:remove/${child['x-uid']}`);
      console.log('  Removed:', child['x-uid']);
    } catch (e) {
      console.log('  Skip:', child['x-uid']);
    }
  }

  // 2. Wait a moment
  await new Promise((r) => setTimeout(r, 1000));

  // 3. Create fresh table block with x-initializer for column config
  // This uses the table:configureColumns initializer which auto-generates columns
  // including using field uiSchema for rendering
  const blockUid = uid();
  const tableUid = uid();
  const actionsUid = uid();
  const addUid = uid();

  const freshBlock = {
    type: 'void',
    'x-uid': blockUid,
    'x-toolbar': 'BlockSchemaToolbar',
    'x-settings': 'blockSettings:table',
    'x-decorator': 'TableBlockProvider',
    'x-acl-action': 'taobao_products:list',
    'x-decorator-props': {
      collection: 'taobao_products',
      action: 'list',
      params: { pageSize: 20 },
      showIndex: true,
      dataSource: 'main',
    },
    'x-use-decorator-props': 'useTableBlockDecoratorProps',
    'x-component': 'CardItem',
    properties: {
      actions: {
        type: 'void',
        'x-uid': actionsUid,
        'x-component': 'ActionBar',
        'x-initializer': 'table:configureActions',
        'x-component-props': { style: JSON.stringify({ marginBottom: 16 }) },
        properties: {
          add: {
            type: 'void',
            'x-uid': addUid,
            title: '添加商品',
            'x-component': 'Action',
            'x-component-props': { type: 'primary', icon: 'PlusOutlined', useAction: '{{ useCreateAction }}' },
          },
        },
      },
      table: {
        type: 'array',
        'x-uid': tableUid,
        'x-component': 'TableV2',
        'x-initializer': 'table:configureColumns',
        'x-component-props': { rowKey: 'auto_id' },
        'x-use-component-props': 'useTableBlockProps',
        properties: {},
      },
    },
  };

  // Insert as child of d1h9hyo2
  console.log('\nCreating fresh table block...');
  const result = await api('POST', `/api/uiSchemas:insertAdjacent/d1h9hyo2?position=afterEnd&wrap=void`, freshBlock);
  console.log('Result:', JSON.stringify(result).substring(0, 300));

  // 4. Verify
  const verify = await api('GET', '/api/uiSchemas:getJsonSchema?resourceIndex=d1h9hyo2&includeAsyncNode=true');
  const newProps = verify.properties || {};
  console.log('\nNew children:', Object.keys(newProps).join(', '));

  console.log('\nDone! Refresh http://localhost:13000/admin -> 商品管理');
  console.log('In UI Editor mode, you can configure columns to show images.');
}

main().catch((err) => console.error('Error:', err.message));
