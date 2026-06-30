SELECT `x-uid`, name,
  JSON_EXTRACT(`schema`, '$.x-component') as comp,
  JSON_EXTRACT(`schema`, '$.x-decorator') as deco,
  JSON_KEYS(`schema`, '$.properties') as props
FROM ui_schemas
WHERE `x-uid` IN ('iuwx7ujd','85mx9wdi','239dm28i','u66avb5z','w7ozelik','hqzr1958');
