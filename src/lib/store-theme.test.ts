import test from 'node:test';
import assert from 'node:assert/strict';
import {
  change,
  contrast,
  defaults,
  initial,
  keys,
  on,
  same,
  simple,
  valid,
  variables,
} from './store-theme';
import { storeForHost } from './storefront';

test('domains start with independent colors and valid tokens', () => {
  const retail = initial(storeForHost('ordingpart.ir')!);
  const wholesale = initial(storeForHost('carkhodro.com')!);
  assert.equal(variables(retail.live)['--color-accent'], '#2563EB');
  assert.equal(variables(wholesale.live)['--color-accent'], '#F4C232');
  assert.ok(valid(retail.live) && valid(wholesale.live));
  assert.equal(same(retail.live, wholesale.live), false);
  for (const key of keys)
    assert.equal(valid({ ...retail.live, [key]: 'red;display:none' }), false);
  assert.ok(
    !valid(null) && !valid({}) && !valid({ ...retail.live, extra: '#111111' })
  );
});
test('draft, preset, publish and restore are distinct', () => {
  const a = initial('RETAIL'),
    p = defaults.WHOLESALE;
  const draft = change(a, 'draft', p, '', 'مدیر', 'id', 't');
  const saved = change(draft, 'save', p, 'gold', 'مدیر', 'id', 't');
  assert.equal(saved.live, a.live);
  assert.equal(saved.draft, p);
  assert.equal(saved.history.length, 0);
  assert.equal(change(saved, 'discard', p, '', '', '', '').draft, null);
  assert.equal(change(saved, 'delete', p, 'gold', '', '', '').saved.length, 0);
  const live = change(saved, 'publish', p, '', 'مدیر', 'id', 't');
  assert.equal(live.live, p);
  assert.equal(live.draft, null);
  assert.equal(live.history[0].authorId, 'id');
  const next = change(live, 'publish', a.live, '', 'مدیر', 'id', 't2');
  assert.equal(next.history[1].palette, p);
  assert.equal(saved.saved[0].palette, p);
  assert.equal(initial('WHOLESALE').history.length, 0);
});
test('derived text and hover are readable for light and dark colors', () => {
  for (const color of ['#FFFFFF', '#000000', '#2563EB', '#777777', '#F4C232']) {
    const p = simple(defaults.RETAIL, 'primary', color);
    assert.ok(valid(p));
    assert.equal(p.ink, on(p.button));
    assert.ok(
      contrast(p.button, p.ink) >= 4.5 && contrast(p.hover, p.ink) >= 4.5
    );
  }
});
