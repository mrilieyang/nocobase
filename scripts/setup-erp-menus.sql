DELETE FROM desktop_routes WHERE id >= 370287046426624;
DELETE FROM ui_schemas WHERE `x-uid` IN ('erp-products-page', 'erp-categories-page', 'erp-suppliers-page');

-- ERP group
INSERT INTO desktop_routes (id, title, type, icon, sort, hide_in_menu, created_at, updated_at)
VALUES (370287046426624, '跨境电商 ERP', 'group', 'ShoppingOutlined', 100, 0, NOW(), NOW());

-- Products list page (minimal working schema)
INSERT INTO ui_schemas (`x-uid`, `name`, `schema`) VALUES ('erp-products-page', 'products-page', '{"type":"void","x-component":"Page","properties":{"block":{"type":"void","x-decorator":"TableBlockProvider","x-decorator-props":{"collection":"products","action":"list","params":{"pageSize":20}},"x-component":"CardItem","properties":{"table":{"type":"void","x-component":"TableV2","x-use-component-props":"useTableBlockProps","x-component-props":{"rowKey":"id"},"properties":{"actions":{"type":"void","x-component":"ActionBar","properties":{"add":{"type":"void","title":"添加商品","x-component":"Action","x-component-props":{"type":"primary","icon":"PlusOutlined","useAction":"{{ t }}{{ useCreateAction }}"}}}}}}}}}}');
INSERT INTO desktop_routes (id, parent_id, title, type, icon, sort, menu_schema_uid, created_at, updated_at)
VALUES (370287134507008, 370287046426624, '商品管理', 'page', 'TagOutlined', 1, 'erp-products-page', NOW(), NOW());

-- Categories page
INSERT INTO ui_schemas (`x-uid`, `name`, `schema`) VALUES ('erp-categories-page', 'categories-page', '{"type":"void","x-component":"Page","properties":{"block":{"type":"void","x-decorator":"TableBlockProvider","x-decorator-props":{"collection":"product_categories","action":"list","params":{"pageSize":100,"tree":true}},"x-component":"CardItem","properties":{"table":{"type":"void","x-component":"TableV2","x-use-component-props":"useTableBlockProps","x-component-props":{"rowKey":"id"},"properties":{"actions":{"type":"void","x-component":"ActionBar","properties":{"add":{"type":"void","title":"添加分类","x-component":"Action","x-component-props":{"type":"primary","icon":"PlusOutlined","useAction":"{{ useCreateAction }}"}}}}}}}}}}');
INSERT INTO desktop_routes (id, parent_id, title, type, icon, sort, menu_schema_uid, created_at, updated_at)
VALUES (370287165964288, 370287046426624, '商品分类', 'page', 'FolderOutlined', 2, 'erp-categories-page', NOW(), NOW());

-- Suppliers page
INSERT INTO ui_schemas (`x-uid`, `name`, `schema`) VALUES ('erp-suppliers-page', 'suppliers-page', '{"type":"void","x-component":"Page","properties":{"block":{"type":"void","x-decorator":"TableBlockProvider","x-decorator-props":{"collection":"suppliers","action":"list","params":{"pageSize":20}},"x-component":"CardItem","properties":{"table":{"type":"void","x-component":"TableV2","x-use-component-props":"useTableBlockProps","x-component-props":{"rowKey":"id"},"properties":{"actions":{"type":"void","x-component":"ActionBar","properties":{"add":{"type":"void","title":"添加供应商","x-component":"Action","x-component-props":{"type":"primary","icon":"PlusOutlined","useAction":"{{ useCreateAction }}"}}}}}}}}}}');
INSERT INTO desktop_routes (id, parent_id, title, type, icon, sort, menu_schema_uid, created_at, updated_at)
VALUES (370287165964289, 370287046426624, '供应商管理', 'page', 'TeamOutlined', 3, 'erp-suppliers-page', NOW(), NOW());
