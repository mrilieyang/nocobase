// Connect shop_db as external data source in NocoBase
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

async function main() {
  // Step 1: Create external data source for shop_db
  console.log('Creating external data source for shop_db...');
  const dsResult = await api('POST', '/api/dataSources:create', {
    key: 'shop_db',
    type: 'mysql',
    displayName: '淘宝商品数据库',
    options: {
      host: 'localhost',
      port: 3306,
      database: 'shop_db',
      username: 'root',
      password: 'root',
      dialect: 'mysql',
    },
  });
  console.log('Data source created:', dsResult.data?.key || dsResult);

  // Step 2: List collections from the external data source to discover taobao_products
  console.log('\nListing collections from shop_db...');
  const listResult = await api('POST', `/api/dataSources:listCollections?filterByTk=shop_db`, {});
  console.log('Collections:', JSON.stringify(listResult, null, 2).substring(0, 500));

  // Step 3: Configure the products page to use shop_db.taobao_products
  // Get the product page route
  const routes = await api('GET', '/api/desktopRoutes:listAccessible?tree=true&sort=sort');
  let productPageRoute;
  function findPage(routes) {
    for (const r of routes) {
      if (r.title === '商品管理') {
        productPageRoute = r;
        return;
      }
      if (r.children) findPage(r.children);
    }
  }
  findPage(routes.data);

  if (productPageRoute) {
    console.log('\nFound product page:', productPageRoute.title, 'schemaUid:', productPageRoute.schemaUid);

    // Get the tab schema (child of the page)
    const tabSchemaUid = productPageRoute.children?.[0]?.schemaUid;
    console.log('Tab schema UID:', tabSchemaUid);

    if (tabSchemaUid) {
      // Update the tab schema to include a table block pointing to shop_db:taobao_products
      const tableSchema = {
        type: 'void',
        'x-uid': tabSchemaUid,
        'x-component': 'Grid',
        'x-initializer': 'page:addBlock',
        properties: {
          tableBlock: {
            type: 'void',
            'x-uid': 'shopdb-products-table',
            'x-decorator': 'TableBlockProvider',
            'x-decorator-props': {
              dataSource: 'shop_db',
              collection: 'taobao_products',
              action: 'list',
              params: { pageSize: 20 },
            },
            'x-component': 'CardItem',
            properties: {
              productTable: {
                type: 'void',
                'x-uid': 'shopdb-products-table-v2',
                'x-component': 'TableV2',
                'x-use-component-props': 'useTableBlockProps',
                'x-component-props': { rowKey: 'id' },
                properties: {
                  actions: {
                    type: 'void',
                    'x-uid': 'shopdb-products-actions',
                    'x-component': 'ActionBar',
                    'x-component-props': { style: { marginBottom: 16 } },
                    properties: {
                      addBtn: {
                        type: 'void',
                        'x-uid': 'shopdb-products-add',
                        title: '添加商品',
                        'x-component': 'Action',
                        'x-component-props': {
                          type: 'primary',
                          icon: 'PlusOutlined',
                          useAction: '{{ useCreateAction }}',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        'x-async': true,
      };

      await api('POST', `/api/uiSchemas:update?filterByTk=${tabSchemaUid}`, tableSchema);
      console.log('Updated tab schema with table block for shop_db.taobao_products');
    }
  }

  console.log('\nDone! Data source shop_db is now connected.');
  console.log('The products page should show taobao_products data.');
  console.log('Refresh http://localhost:13000/admin and click 商品管理');
}

main().catch((err) => console.error('Error:', err.message));
