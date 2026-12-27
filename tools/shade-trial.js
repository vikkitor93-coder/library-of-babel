// A page to try the soft shadows with: the one-file build plus two buttons that lie over the picture (the same switches as in Menu, Picture quality).
//   node tools/shade-trial.js index.html <out.html>
const fs = require('fs'), [IN, OUT] = process.argv.slice(2), html = fs.readFileSync(IN, 'utf8'), at = html.lastIndexOf('</body>');
const add = `<style>
#shTrial{position:fixed;left:calc(var(--sl) + 8px);top:calc(var(--st) + 76px);z-index:5;display:flex;border-radius:4px;user-select:none;-webkit-user-select:none}
#shTrial button{min-height:46px;padding:4px 11px;background:none;border:0;border-radius:0;box-shadow:none;color:var(--ivory);font:400 13px/1.2 var(--cond);text-align:left;opacity:.72}#shTrial button+button{border-left:1px solid rgba(201,160,99,.28)}
#shTrial b{display:block;font-weight:500;color:#c9bfa9}#shTrial button.on{opacity:1}#shTrial button.on b{color:var(--brass2)}
body.photo #shTrial,body:has(#slowBox) #shTrial,body:has(#speedShade) #shTrial,body:has(.sheet:not(.hidden)) #shTrial{display:none}
</style>
<div id="shTrial" class="enamel" role="group" aria-label="Try the new light"></div>
<script>
(function () {
  var box = document.getElementById('shTrial'), was = '';
  function on(k) { return BabelShade.want(k); }
  function look() {
    var S = window.BabelShade, load = document.getElementById('loading'), up = S && load && load.classList.contains('hidden'); box.style.display = up ? '' : 'none'; if (!up) return;
    var key = matchMedia('(hover:hover) and (pointer:fine)').matches, t = ['soft', 'thin'].map(function (k) { var w = on(k); return '<button type="button" data-k="' + k + '"' + (w ? ' class="on"' : '') + '>' + (k === 'soft' ? 'Soft shadows' : 'Paper and cloth') + (key ? ' <kbd>' + (k === 'soft' ? 'H' : 'K') + '</kbd>' : '') + '<b>' + (!w ? 'Old' : S[k] ? 'New' : 'New, resting') + '</b></button>'; }).join('');
    if (t !== was) box.innerHTML = was = t;
  }
  function flip(k) { BabelShade.choose(k, !on(k)); look(); }
  box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) flip(b.dataset.k); });
  window.addEventListener('keydown', function (e) { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; var k = e.key.toLowerCase(); if (k === 'h') flip('soft'); else if (k === 'k') flip('thin'); });
  setInterval(look, 400);
})();
</script>
`;
fs.writeFileSync(OUT, html.slice(0, at) + add + html.slice(at)); console.log(OUT, Math.round((html.length + add.length) / 1024) + ' KB');
