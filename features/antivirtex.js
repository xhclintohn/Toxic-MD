import { enforceAntiIdentity } from './antihidetag.js';

export default async (client, m) => {
    try {
        if (!m?.chat?.endsWith('@g.us') || m.key?.fromMe) return;
        const body = m.body || m.text || '';
        let nativeFlowSize = 0;
        try {
            const params = m.message?.interactiveMessage?.nativeFlowMessage?.buttons || m.msg?.nativeFlowMessage?.buttons || [];
            nativeFlowSize = JSON.stringify(params).length;
        } catch {}
        if (body.length <= 4500 && nativeFlowSize <= 3500) return;
        await enforceAntiIdentity(client, m, 'antivirtex', 'ANTIVIRTEX', 'virtex / crash text is not allowed here');
    } catch {}
};
