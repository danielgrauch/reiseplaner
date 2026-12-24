'use strict';
function fromSwaHeader(headers) {
  const raw = headers.get?.('x-ms-client-principal') || headers['x-ms-client-principal'];
  if (!raw || typeof raw !== 'string' || raw.length > 16000) return null;
  try {
    const principal = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    if (!principal || typeof principal.userId !== 'string' || !principal.userId ||
        typeof principal.identityProvider !== 'string' || !principal.identityProvider ||
        !Array.isArray(principal.userRoles) || !principal.userRoles.includes('authenticated')) return null;
    const provider = principal.identityProvider.slice(0, 80);
    const subject = principal.userId.slice(0, 255);
    const name = typeof principal.userDetails === 'string' ? principal.userDetails.trim().slice(0, 180) : '';
    return { provider, subject, name: name || 'Reisende Person' };
  } catch { return null; }
}
module.exports = { fromSwaHeader };
