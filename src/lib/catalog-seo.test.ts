import assert from 'node:assert/strict';
import test from 'node:test';
import { productSeo, catalogPolicy } from './catalog-seo';
import { productBrowseInputFromParams } from './product-browse';

test('listing canonical and query agree on the page number', () => {
  for (const [page, expected] of [['1', 1], ['15', 15], ['2.5', 1], ['10001', 1], ['-2', 1]] as const) {
    const params = { page, brand: 'bosch', utm_source: 'x' };
    assert.equal(productBrowseInputFromParams(params).page, expected);
    assert.equal(catalogPolicy(params).path, '/products?brand=bosch' + (expected > 1 ? '&page=' + expected : ''));
  }
  assert.equal(catalogPolicy({category:'brakes'}).excluded, false);
  for (const params of [{q:'brake'}, {brand:['a','b']}, {page:'0'}, {sort:'newest'}, {brand:'a',car:'b'}, {offer:'1'}]) {
    assert.equal(catalogPolicy(params).excluded, true);
  }
});

test('missing product metadata uses the SKU and the correct store, preserving manual values', () => {
  const p = { name:'قطعه', sku:'A24', category:{name:'ترمز'}, description:'', metaDescription:null, metaTitle:null };
  const wholesale = productSeo(p,'WHOLESALE','کارخودرو');
  const retail = productSeo(p,'RETAIL','اردینگ پارت');
  assert.match(wholesale.description,/کارخودرو/);
  assert.match(retail.description,/اردینگ پارت/);
  assert.match(retail.title,/A24/);
  assert.notEqual(retail.title, wholesale.title);
  assert.deepEqual(productSeo({...p,metaTitle:'title',metaDescription:'copy'},'RETAIL','اردینگ پارت'),{title:'title',description:'copy'});
});
