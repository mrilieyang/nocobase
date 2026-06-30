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
  // Delete old broken routes
  try {
    await api('POST', '/api/desktopRoutes:destroy?filterByTk=370296289099776');
  } catch (e) {}
  try {
    await api('POST', '/api/desktopRoutes:destroy?filterByTk=370296062607360');
  } catch (e) {}
  try {
    await api('POST', '/api/desktopRoutes:destroy?filterByTk=370290632556544');
  } catch (e) {}

  // Create ERP group
  const g = await api('POST', '/api/desktopRoutes:create', {
    title: '跨境电商 ERP',
    type: 'group',
    icon: 'ShoppingOutlined',
    sort: 100,
    hideInMenu: false,
  });
  console.log('Group:', g.data.id);

  // Create page schema that uses our custom ErpProductsPage component
  const pageSchemaUid = 'erp-products-custom-' + uid();
  const tabUid = uid();

  const pageSchema = {
    type: 'void',
    'x-uid': pageSchemaUid,
    'x-component': 'ErpProductsPage', // <-- our custom React component!
  };

  await api('POST', '/api/uiSchemas:insert', pageSchema);
  console.log('Schema:', pageSchemaUid);

  // Create route
  const route = {
    type: 'page',
    title: '商品管理',
    icon: 'TagOutlined',
    parentId: g.data.id,
    schemaUid: pageSchemaUid,
    menuSchemaUid: uid(),
    enableTabs: false,
    children: [{ type: 'tabs', schemaUid: tabUid, tabSchemaName: uid(), hidden: true }],
  };

  await api('POST', '/api/desktopRoutes:create', route);
  console.log('Route created. Page URL: /admin/' + pageSchemaUid);
  console.log('\nNow restart dev server for component code to be compiled!');
}

main().catch((err) => console.error(err));
