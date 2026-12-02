export class AdobeAuth {
    http;
    env;
    cached = new Map();
    constructor(http, env = process.env) {
        this.http = http;
        this.env = env;
    }
    async headers(family) {
        const id = this.env.FIREFLY_SERVICES_CLIENT_ID, secret = this.env.FIREFLY_SERVICES_CLIENT_SECRET;
        if (!id || !secret)
            throw Error('API_CREDENTIALS_MISSING');
        let value = this.cached.get(family);
        if (!value || Date.now() >= value.until) {
            const scopes = this.env[family === 'image' ? 'FIREFLY_IMAGE_SCOPES' : 'FIREFLY_AUDIO_VIDEO_SCOPES'] ?? 'openid,AdobeID,firefly_api,ff_apis';
            const response = await this.http.request('https://ims-na1.adobelogin.com/ims/token/v3', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret, scope: scopes }) }, 'api', 65536, 30000);
            if (response.status !== 200)
                throw Error('ADOBE_AUTH_FAILED');
            let data;
            try {
                data = JSON.parse(Buffer.from(response.bytes).toString('utf8'));
            }
            catch {
                throw Error('ADOBE_AUTH_FAILED');
            }
            if (typeof data.access_token !== 'string' || data.access_token.length > 16384)
                throw Error('ADOBE_AUTH_FAILED');
            value = { token: data.access_token, until: Date.now() + Math.max(0, Math.min(Number(data.expires_in) || 3600, 86400) - 300) * 1000 };
            this.cached.set(family, value);
        }
        return { Authorization: `Bearer ${value.token}`, 'x-api-key': id };
    }
    sanitize(value) {
        const secrets = [this.env.FIREFLY_SERVICES_CLIENT_SECRET, this.env.FIREFLY_SERVICES_CLIENT_ID, this.env.FIREFLY_USER_TOKEN, ...[...this.cached.values()].map(x => x.token)].filter((s) => !!s);
        const visit = (v, depth = 0) => {
            if (depth > 25)
                return '[DEPTH_LIMIT]';
            if (typeof v === 'string') {
                let str = v;
                for (const secret of secrets)
                    str = str.split(secret).join('[REDACTED]');
                return str.replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [REDACTED]');
            }
            if (Array.isArray(v))
                return v.slice(0, 1000).map(x => visit(x, depth + 1));
            if (v && typeof v === 'object')
                return Object.fromEntries(Object.entries(v).slice(0, 1000).map(([k, x]) => [k, /^(access_token|refresh_token|client_secret|authorization|tokenPreview|cookies|password)$/i.test(k) ? '[REDACTED]' : visit(x, depth + 1)]));
            return v;
        };
        return visit(value);
    }
}
