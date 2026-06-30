// Fix ERP pages - schema_uid and tabs structure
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

async function createPageWithTabs(title, icon, parentId, collectionName, addBtnTitle) {
  const tabSchemaUid = uid();
  const tabSchemaName = uid();
  const pageSchemaUid = uid();
  const menuSchemaUid = uid();

  // Create page schema (matching NocoBase's getPageMenuSchema format)
  const pageSchema = {
    type: 'void',
    'x-component': 'Page',
    properties: {
      [tabSchemaName]: {
        type: 'void',
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {},
        'x-uid': tabSchemaUid,
        'x-async': true,
      },
    },
    'x-uid': pageSchemaUid,
  };

  // Create menu schema (with table block)
  const menuSchema = {
    type: 'void',
    'x-uid': menuSchemaUid,
    'x-component': 'Menu.Item',
    'x-designer': 'Menu.Item.Designer',
    properties: {
      page: {
        type: 'void',
        'x-uid': pageSchemaUid,
        'x-component': 'Page',
      },
    },
  };

  // Insert both schemas
  await api('POST', '/api/uiSchemas:insert', pageSchema);
  await api('POST', '/api/uiSchemas:insert', menuSchema);
  console.log(`  Schemas created: page=${pageSchemaUid}, menu=${menuSchemaUid}`);

  // Create route with tabs structure matching NocoBase's createRoute
  const route = {
    type: 'page',
    title: title,
    icon: icon,
    parentId: parentId,
    schemaUid: pageSchemaUid, // KEY: this generates the URL path
    menuSchemaUid: menuSchemaUid, // This renders the menu item
    enableTabs: false,
    children: [
      {
        type: 'tabs',
        schemaUid: tabSchemaUid,
        tabSchemaName: tabSchemaName,
        hidden: true,
      },
    ],
  };

  const result = await api('POST', '/api/desktopRoutes:create', route);
  console.log(`  Route created: id=${result.data?.id}, schemaUid=${pageSchemaUid}`);
  return result;
}

async function main() {
  // Delete old routes
  const oldIds = [370288835297280, 370288835297281, 370288835297282, 370288835297283];
  for (const id of oldIds) {
    try {
      await api('POST', `/api/desktopRoutes:destroy?filterByTk=${id}`);
    } catch (e) {}
  }
  console.log('Old routes deleted');

  // Create ERP group
  const group = await api('POST', '/api/desktopRoutes:create', {
    title: '跨境电商 ERP',
    type: 'group',
    icon: 'ShoppingOutlined',
    sort: 100,
    hideInMenu: false,
  });
  const groupId = group.data.id;
  console.log(`ERP group: ${groupId}`);

  // Create product page with tabs
  console.log('\nCreating 商品管理...');
  await createPageWithTabs('商品管理', 'TagOutlined', groupId, 'products', '添加商品');

  // Create categories page
  console.log('Creating 商品分类...');
  await createPageWithTabs('商品分类', 'FolderOutlined', groupId, 'product_categories', '添加分类');

  // Create suppliers page
  console.log('Creating 供应商管理...');
  await createPageWithTabs('供应商管理', 'TeamOutlined', groupId, 'suppliers', '添加供应商');

  // Verify
  console.log('\n=== Final verification ===');
  const routes = await api('GET', '/api/desktopRoutes:listAccessible?tree=true&sort=sort');
  function show(routes, indent) {
    for (const r of routes) {
      const pfx = '  '.repeat(indent);
      console.log(`${pfx}[${r.type}] ${r.title} schemaUid=${r.schemaUid} menuSchemaUid=${r.menuSchemaUid}`);
      if (r.children) show(r.children, indent + 1);
    }
  }
  show(routes.data, 0);

  console.log('\nDone! Go to http://localhost:13000/admin and click 商品管理');
}

main().catch((err) => console.error('Error:', err.message, err.stack));
