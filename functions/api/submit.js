
function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function cleanField(value, maxLength) {
  return typeof value === 'string'
    ? value.trim().slice(0, maxLength)
    : '';
}

export async function onRequestPost({ request, env }) {
  try {
    const origin = request.headers.get('Origin');
    const requestOrigin = new URL(request.url).origin;

    if (origin && origin !== requestOrigin) {
      return jsonResponse({ success: false }, 403);
    }

    const contentType = request.headers.get('Content-Type') || '';

    if (!contentType.toLowerCase().includes('application/json')) {
      return jsonResponse({ success: false }, 415);
    }

    const length = Number(request.headers.get('Content-Length') || 0);

    if (length > 16384) {
      return jsonResponse({ success: false }, 413);
    }

    const data = await request.json();

    const name = cleanField(data.name, 100);
    const email = cleanField(data.email, 150);
    const phone = cleanField(data.phone, 30);
    const service = cleanField(data.service, 200);
    const message = cleanField(data.message, 1000);

    if (!name || !email || !phone || !service) {
      return jsonResponse({
        success: false,
        message: 'Заполните обязательные поля'
      }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ success: false }, 400);
    }

    if (phone.replace(/\D/g, '').length < 10) {
      return jsonResponse({ success: false }, 400);
    }

    if (!env.GOOGLE_SCRIPT_URL || !env.GOOGLE_FORM_SECRET) {
      return jsonResponse({
        success: false,
        message: 'Server configuration error'
      }, 503);
    }

    const scriptUrl = new URL(env.GOOGLE_SCRIPT_URL);

    if (
      scriptUrl.hostname !== 'script.google.com' ||
      !scriptUrl.pathname.startsWith('/macros/s/') ||
      !scriptUrl.pathname.endsWith('/exec')
    ) {
      return jsonResponse({ success: false }, 500);
    }

    const googleResponse = await fetch(scriptUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=UTF-8'
      },
      body: JSON.stringify({
        name,
        email,
        phone,
        service,
        message,
        secretKey: env.GOOGLE_FORM_SECRET
      })
    });

    let result;

    try {
      result = await googleResponse.json();
    } catch {
      result = null;
    }

    if (!googleResponse.ok || !result || result.success !== true) {
      return jsonResponse({
        success: false,
        message: 'Google не подтвердил сохранение заявки'
      }, 502);
    }

    return jsonResponse({ success: true });

  } catch (error) {
    console.error('Contact form error:', error);

    return jsonResponse({
      success: false,
      message: 'Не удалось отправить заявку. Попробуйте позже.'
    }, 500);
  }
}
