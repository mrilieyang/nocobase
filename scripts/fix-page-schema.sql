UPDATE ui_schemas
SET `schema` = '{"type":"void","x-component":"Page","properties":{"tab":{"type":"void","x-uid":"tab-clean"}},"x-uid":"hqzr1958"}'
WHERE `x-uid` = 'hqzr1958';

SELECT JSON_EXTRACT(`schema`, '$.properties.tab.x-uid') as tab_ref
FROM ui_schemas WHERE `x-uid` = 'hqzr1958';
