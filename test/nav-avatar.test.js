const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/style.css', 'utf8');
const nav = html.slice(html.indexOf('class="mobile-nav-avatar"'), html.indexOf('<span>Profilo</span>'));

test('la foto in barra si nasconde da un contenitore: :style sull\'img cancellerebbe x-show', () => {
  assert.match(nav, /<i class="mobile-nav-avatar-foto" x-show="isAdmin \|\| \(profilo\.avatar_url && !avatarErrore\)">\s*<img/);
  assert.doesNotMatch(nav.match(/<img[^>]*>/)[0], /x-show/);
  assert.match(css, /\.mobile-nav-avatar-foto\{display:contents\}/);
});
