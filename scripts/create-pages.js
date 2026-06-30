// Create working page schemas via NocoBase API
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
  // Clean up old schemas
  const oldUids = [
    'erp-products-page-v2',
    'erp-cat-page-v2',
    'erp-sup-page-v2',
    'erp-prod-table',
    'erp-prod-tablev2',
    'erp-prod-actions',
    'erp-prod-actions-ref',
    'erp-cat-table',
    'erp-cat-tablev2',
    'erp-sup-table',
    'erp-sup-tablev2',
    'a5pvb7ytqbr',
    'mg4hnwab08a',
    '6dfsmx4upp9',
  ];
  for (const uid of oldUids) {
    try {
      await api('POST', `/api/uiSchemas:destroy?filterByTk=${uid}`);
    } catch (e) {}
  }

  // Products page schema (all nested as one tree)
  const productsSchema = {
    type: 'void',
    'x-uid': 'erp-products-page',
    'x-component': 'Page',
    properties: {
      grid: {
        type: 'void',
        'x-uid': 'erp-prod-grid',
        'x-component': 'Grid',
        'x-component-props': { cols: 1 },
        properties: {
          tableBlock: {
            type: 'void',
            'x-uid': 'erp-prod-grid-item',
            'x-component': 'Grid.GridItem',
            properties: {
              table: {
                type: 'void',
                'x-uid': 'erp-prod-table-block',
                'x-decorator': 'TableBlockProvider',
                'x-decorator-props': {
                  collection: 'products',
                  action: 'list',
                  params: { pageSize: 20, appends: ['category', 'supplier'] },
                },
                'x-component': 'CardItem',
                properties: {
                  productsTable: {
                    type: 'void',
                    'x-uid': 'erp-prod-table-v2',
                    'x-component': 'TableV2',
                    'x-use-component-props': 'useTableBlockProps',
                    'x-component-props': { rowKey: 'id' },
                    properties: {
                      actions: {
                        type: 'void',
                        'x-uid': 'erp-prod-table-actions',
                        'x-component': 'ActionBar',
                        'x-component-props': { style: { marginBottom: 16 } },
                        properties: {
                          addBtn: {
                            type: 'void',
                            'x-uid': 'erp-prod-add-btn',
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
          },
        },
      },
    },
  };

  // Categories page schema
  const categoriesSchema = {
    type: 'void',
    'x-uid': 'erp-categories-page',
    'x-component': 'Page',
    properties: {
      grid: {
        type: 'void',
        'x-uid': 'erp-cat-grid',
        'x-component': 'Grid',
        'x-component-props': { cols: 1 },
        properties: {
          tableBlock: {
            type: 'void',
            'x-uid': 'erp-cat-grid-item',
            'x-component': 'Grid.GridItem',
            properties: {
              table: {
                type: 'void',
                'x-uid': 'erp-cat-table-block',
                'x-decorator': 'TableBlockProvider',
                'x-decorator-props': {
                  collection: 'product_categories',
                  action: 'list',
                  params: { pageSize: 100, tree: true },
                },
                'x-component': 'CardItem',
                properties: {
                  catTable: {
                    type: 'void',
                    'x-uid': 'erp-cat-table-v2',
                    'x-component': 'TableV2',
                    'x-use-component-props': 'useTableBlockProps',
                    'x-component-props': { rowKey: 'id' },
                    properties: {
                      actions: {
                        type: 'void',
                        'x-uid': 'erp-cat-table-actions',
                        'x-component': 'ActionBar',
                        properties: {
                          addBtn: {
                            type: 'void',
                            'x-uid': 'erp-cat-add-btn',
                            title: '添加分类',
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
          },
        },
      },
    },
  };

  // Suppliers page schema
  const suppliersSchema = {
    type: 'void',
    'x-uid': 'erp-suppliers-page',
    'x-component': 'Page',
    properties: {
      grid: {
        type: 'void',
        'x-uid': 'erp-sup-grid',
        'x-component': 'Grid',
        'x-component-props': { cols: 1 },
        properties: {
          tableBlock: {
            type: 'void',
            'x-uid': 'erp-sup-grid-item',
            'x-component': 'Grid.GridItem',
            properties: {
              table: {
                type: 'void',
                'x-uid': 'erp-sup-table-block',
                'x-decorator': 'TableBlockProvider',
                'x-decorator-props': {
                  collection: 'suppliers',
                  action: 'list',
                  params: { pageSize: 20 },
                },
                'x-component': 'CardItem',
                properties: {
                  supTable: {
                    type: 'void',
                    'x-uid': 'erp-sup-table-v2',
                    'x-component': 'TableV2',
                    'x-use-component-props': 'useTableBlockProps',
                    'x-component-props': { rowKey: 'id' },
                    properties: {
                      actions: {
                        type: 'void',
                        'x-uid': 'erp-sup-table-actions',
                        'x-component': 'ActionBar',
                        properties: {
                          addBtn: {
                            type: 'void',
                            'x-uid': 'erp-sup-add-btn',
                            title: '添加供应商',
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
          },
        },
      },
    },
  };

  // Insert schemas
  const prodResult = await api('POST', '/api/uiSchemas:insert', productsSchema);
  console.log('Products schema:', prodResult.data?.['x-uid'] || 'error');

  const catResult = await api('POST', '/api/uiSchemas:insert', categoriesSchema);
  console.log('Categories schema:', catResult.data?.['x-uid'] || 'error');

  const supResult = await api('POST', '/api/uiSchemas:insert', suppliersSchema);
  console.log('Suppliers schema:', supResult.data?.['x-uid'] || 'error');

  // Link routes to schemas
  await api('POST', '/api/desktopRoutes:update?filterByTk=370288835297281', { menuSchemaUid: 'erp-products-page' });
  await api('POST', '/api/desktopRoutes:update?filterByTk=370288835297282', { menuSchemaUid: 'erp-categories-page' });
  await api('POST', '/api/desktopRoutes:update?filterByTk=370288835297283', { menuSchemaUid: 'erp-suppliers-page' });
  console.log('Routes linked');

  // Verify
  const prodCheck = await api('GET', '/api/uiSchemas:get?filterByTk=erp-products-page');
  const hasProps = prodCheck.data && prodCheck.data.properties;
  console.log('Products has properties:', !!hasProps);
  if (hasProps) {
    console.log('Properties:', Object.keys(prodCheck.data.properties).join(', '));
  }

  console.log('\nDone! Go to http://localhost:13000/admin and click 商品管理');
}

main().catch((err) => console.error('Error:', err.message));
