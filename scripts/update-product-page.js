// Update product page tab with taobao_products table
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
  // Get current product page route structure
  const routes = await api('GET', '/api/desktopRoutes:listAccessible?tree=true&sort=sort');
  let pageRoute, tabRoute;
  function find(routes) {
    for (const r of routes) {
      if (r.title === '商品管理') {
        pageRoute = r;
        tabRoute = r.children?.[0];
        return;
      }
      if (r.children) find(r.children);
    }
  }
  find(routes.data);
  console.log('Page:', pageRoute?.title, 'schemaUid:', pageRoute?.schemaUid);
  console.log('Tab:', tabRoute?.schemaUid, 'tabSchemaName:', tabRoute?.tabSchemaName);

  const oldTabUid = tabRoute?.schemaUid;

  // Create brand new tab schema with table block built in
  const newTabUid = uid();
  const tabName = uid();

  // Build the complete schema tree with ALL nodes having UIDs
  const addBtnUid = uid();
  const actionsUid = uid();
  const tableUid = uid();
  const wrapperUid = uid();

  const newTabSchema = {
    type: 'void',
    'x-uid': newTabUid,
    'x-component': 'Grid',
    'x-initializer': 'page:addBlock',
    'x-async': true,
    properties: {
      [tabName]: {
        type: 'void',
        'x-uid': wrapperUid,
        'x-decorator': 'TableBlockProvider',
        'x-decorator-props': {
          collection: 'taobao_products',
          action: 'list',
          params: { pageSize: 20 },
        },
        'x-component': 'CardItem',
        properties: {
          table: {
            type: 'void',
            'x-uid': tableUid,
            'x-component': 'TableV2',
            'x-use-component-props': 'useTableBlockProps',
            'x-component-props': { rowKey: 'auto_id' },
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
            },
          },
        },
      },
    },
  };

  // Insert the complete tree via uiSchemas:insert
  console.log('\nInserting new tab schema...');
  const insertResult = await api('POST', '/api/uiSchemas:insert', newTabSchema);
  console.log('Insert result:', insertResult.data?.['x-uid'] || JSON.stringify(insertResult).substring(0, 200));

  // Verify the new schema has properties
  const verify = await api('GET', `/api/uiSchemas:get?filterByTk=${newTabUid}`);
  const hasProps = verify.data?.properties && Object.keys(verify.data.properties).length > 0;
  console.log('New tab has properties:', hasProps);
  if (verify.data?.properties) {
    console.log('Properties:', Object.keys(verify.data.properties).join(', '));
  }

  // Delete the old tab schema
  try {
    await api('POST', `/api/uiSchemas:destroy?filterByTk=${oldTabUid}`);
  } catch (e) {}
  console.log('Old tab deleted');

  // Update the tab route to use the new schema UID
  await api('POST', `/api/desktopRoutes:update?filterByTk=${tabRoute.id}`, {
    schemaUid: newTabUid,
    tabSchemaName: tabName,
  });
  console.log('Route updated');

  // Also update the page schema to reference the new tab
  const pageUid = pageRoute.schemaUid;
  const pageSchema = {
    type: 'void',
    'x-uid': pageUid,
    'x-component': 'Page',
    properties: {
      [tabName]: {
        type: 'void',
        'x-uid': newTabUid,
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {},
        'x-async': true,
      },
    },
  };
  await api('POST', `/api/uiSchemas:update?filterByTk=${pageUid}`, pageSchema);
  console.log('Page schema updated');

  console.log('\nDone! Refresh http://localhost:13000/admin and click 商品管理');
}

main().catch((err) => console.error('Error:', err.message));
