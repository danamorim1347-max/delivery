// Envia notificação push (app fechado) usando as chaves VAPID das variáveis de ambiente do Netlify
const webpush = require('web-push');

exports.handler = async (event) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: '{}' };
  try {
    const { subscriptions, titulo, corpo, url } = JSON.parse(event.body || '{}');
    if (!Array.isArray(subscriptions) || !subscriptions.length) return { statusCode: 400, headers, body: '{"erro":"sem subscriptions"}' };
    webpush.setVapidDetails('mailto:danamorim1347@gmail.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const payload = JSON.stringify({ titulo: titulo || 'MultiDelivery', corpo: corpo || '', url: url || '/' });
    const resultados = await Promise.allSettled(subscriptions.map(s => webpush.sendNotification(s, payload)));
    const enviados = resultados.filter(r => r.status === 'fulfilled').length;
    return { statusCode: 200, headers, body: JSON.stringify({ enviados }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ erro: e.message }) };
  }
};
