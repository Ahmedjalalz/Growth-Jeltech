import { NextResponse } from 'next/server'
import { getPublicEnv } from '../../../../lib/env'

export async function GET(request: Request) {
  let appUrl = ''
  try {
    appUrl = getPublicEnv().APP_URL
  } catch {
    appUrl = new URL(request.url).origin
  }
  const baseUrl = appUrl.replace(/\/+$/, '')

  const script = `(function () {
  var origin = ${JSON.stringify(baseUrl)};
  var containers = document.querySelectorAll('[data-amphibya-form], #amphibya-quote-widget');
  for (var i = 0; i < containers.length; i++) {
    var el = containers[i];
    if (el.getAttribute('data-amphibya-mounted') === '1') continue;
    var slug = el.getAttribute('data-form-slug') || el.getAttribute('data-form-id');
    if (!slug) continue;
    el.setAttribute('data-amphibya-mounted', '1');
    var iframe = document.createElement('iframe');
    iframe.src = origin + '/f/' + encodeURIComponent(slug) + '?embed=1';
    iframe.style.width = '100%';
    iframe.style.minHeight = '540px';
    iframe.style.border = '0';
    iframe.style.borderRadius = '12px';
    iframe.setAttribute('title', 'Amphibya Form');
    el.appendChild(iframe);
  }
  window.addEventListener('message', function (event) {
    if (event.origin !== origin || !event.data || event.data.type !== 'amphibya:resize') return;
    var frames = document.querySelectorAll('iframe[title="Amphibya Form"]');
    for (var j = 0; j < frames.length; j++) {
      if (event.data.height) frames[j].style.height = event.data.height + 'px';
    }
  });
})();`

  return new NextResponse(script, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
