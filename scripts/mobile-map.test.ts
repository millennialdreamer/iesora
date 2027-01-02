import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { isMapCredit, mapDocument, mapSender } from '../apps/mobile/src/mapSource'

const apk = 'file:///android_asset/iesora-atlas.html'
const ios = 'file:///private/var/containers/Bundle/Application/xyz/Iesora.app/iesora-atlas.html'
const hosted = 'https://example.test/map/atlas'

test('Android accepts a file origin only after the embedded document loads', () => {
  assert.ok(mapDocument('file:/android_asset/iesora-atlas.html', apk))
  for (const origin of ['null', 'file://', 'file:', 'file:///']) {
    assert.ok(mapSender(origin, apk, true, true))
    assert.ok(!mapSender(origin, apk, false, true))
    assert.ok(!mapSender(origin, ios, true, false))
    assert.ok(!mapSender(origin, hosted, true, true))
  }
  assert.ok(mapSender('https://example.test', hosted, true, true))
  assert.ok(!mapSender('https://example.test/path', hosted, true, true))
})

test('WKWebView aliases for the same bundle are allowed, unrelated documents are denied', () => {
  assert.ok(mapDocument(ios.replace('/private', ''), ios))
  for (const other of [
    apk + '?redirect=true',
    'file:///tmp/iesora-atlas.html',
    'about:blank',
    'https://example.test/',
    'data:text/html,untrusted',
  ]) {
    assert.ok(!mapSender(other, apk, true, true))
    assert.ok(!mapSender(other, ios, true, false))
  }
})

test('only map attribution links can leave the app', () => {
  assert.ok(isMapCredit('https://www.openstreetmap.org/copyright'))
  assert.ok(isMapCredit('https://openfreemap.org/'))
  assert.ok(!isMapCredit('https://openfreemap.org.example.test/'))
  assert.ok(!isMapCredit('javascript:alert(1)'))
})
