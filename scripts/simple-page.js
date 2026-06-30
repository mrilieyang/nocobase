// Simplest possible: just create the route and empty page. User configures via UI.
const http = require('http');
const token =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsInRlbXAiOnRydWUsImlhdCI6MTc4MTU5MDYwNSwic2lnbkluVGltZSI6MTc4MTU5MDYwNTE0OCwiZXhwIjoxNzgxNjc3MDA1LCJqdGkiOiI3MWMyMWM2MC1kNWYxLTQ2ZDQtOWZhYy0zMTYyNmI4MzU2ZTUifQ.N1ULdBdvJLo6QYWC9LmrlNu7exc6cI5U7BKVVyQiR7U';

function api(m, p, b) {
  return new Promise((res, rej) => {
    const s = b ? JSON.stringify(b) : null;
    const o = {
      hostname: 'localhost',
      port: 13000,
      path: p,
      method: m,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Authenticator': 'basic',
      },
    };
    const r = http.request(o, (rs) => {
      let d = '';
      rs.on('data', (c) => (d += c));
      rs.on('end', () => {
        try {
          res(JSON.parse(d));
        } catch (e) {
          res(d);
        }
      });
    });
    r.on('error', rej);
    if (s) r.write(s);
    r.end();
  });
}

function uid() {
  return Math.random().toString(36).substring(2, 10);
}

async function main() {
  // 1. CREATE THE PAGE VIA UI-COMPATIBLE METHOD
  // Use the SAME API NocoBase UI uses: createRoute + createPageSchema

  // Create ERP group
  const g = await api('POST', '/api/desktopRoutes:create', {
    title: '跨境电商 ERP',
    type: 'group',
    icon: 'ShoppingOutlined',
    sort: 100,
    hideInMenu: false,
  });
  console.log('Group:', g.data.id);

  const pageUid = uid();
  const tabUid = uid();
  const tabName = uid();

  // This is EXACTLY what getPageMenuSchema() creates in NocoBase source
  const pageSchema = {
    type: 'void',
    'x-uid': pageUid,
    'x-component': 'Page',
    properties: {
      [tabName]: {
        type: 'void',
        'x-uid': tabUid,
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {},
        'x-async': true,
      },
    },
  };

  await api('POST', '/api/uiSchemas:insert', pageSchema);
  console.log('Page schema:', pageUid);

  // Create route with tabs - exactly matching NocoBase's PageMenuItem pattern
  const route = {
    type: 'page',
    title: '商品管理',
    icon: 'TagOutlined',
    parentId: g.data.id,
    schemaUid: pageUid,
    menuSchemaUid: uid(),
    enableTabs: false,
    children: [
      {
        type: 'tabs',
        schemaUid: tabUid,
        tabSchemaName: tabName,
        hidden: true,
      },
    ],
  };

  await api('POST', '/api/desktopRoutes:create', route);
  console.log('Route created');

  // Clean: delete old broken routes
  try {
    await api('POST', '/api/desktopRoutes:destroy?filterByTk=370296062607360');
  } catch (e) {}
  try {
    await api('POST', '/api/desktopRoutes:destroy?filterByTk=370290632556544');
  } catch (e) {}

  console.log('\n======== DONE ========');
  console.log('Page URL: http://localhost:13000/admin/' + pageUid);
  console.log('');
  console.log('NEXT STEPS (do this in the browser):');
  console.log('1. Refresh the admin page');
  console.log('2. Click "跨境电商 ERP" -> "商品管理"');
  console.log('3. Toggle UI Editor mode (top right switch)');
  console.log('4. Click "Add block" -> choose "Table"');
  console.log('5. Pick "taobao_products" collection');
  console.log('6. Table renders with ALL columns auto-configured');
  console.log('7. To show images: click the column header gear icon');
  console.log('   -> change media_urls renderer to ImageUrl');
}

main().catch((err) => console.error(err));
