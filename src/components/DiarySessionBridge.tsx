'use client';

import { useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/browser';
import { buildLoginPath } from '@/lib/auth/redirect';

const diaryOrigin = 'https://diario.palavrasdouniverso.com';
const exchangeUrl = 'https://vgaqwpkqrjtyumsajjsz.supabase.co/functions/v1/platform-session';

export function DiarySessionBridge() {
  const [notice, setNotice] = useState('Conectando sua conta ao Diário…');
  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) { setNotice('A conexão está temporariamente indisponível.'); return; }
    if (window.parent === window) {
      const returnPath = new URLSearchParams(window.location.search).get('return') === '/importar/' ? '/importar/' : '/';
      void client.auth.getUser().then(({ data }) => {
        window.location.replace(data.user ? `${diaryOrigin}${returnPath}` : buildLoginPath(`/auth/diario?return=${encodeURIComponent(returnPath)}`));
      });
      return;
    }
    let busy = false;
    let active = true;
    const listener = async (event: MessageEvent) => {
      if (busy || event.origin !== diaryOrigin || event.source !== window.parent) return;
      const message = event.data;
      if (message?.type !== 'du:session-request' || !/^[a-f0-9]{32}$/.test(message.nonce)) return;
      busy = true;
      const reply = (payload: object) => {
        if (active) window.parent.postMessage({ type: 'pdu:session-result', nonce: message.nonce, ...payload }, diaryOrigin);
      };
      try {
        const { data, error } = await client.auth.getUser();
        if (error && error.status && error.status >= 500) throw error;
        if (!data.user) { reply({ status: 'signed-out' }); return; }
        if (!data.user.email_confirmed_at || !data.user.email) { reply({ status: 'verification-required' }); return; }
        if (message.currentEmail === data.user.email.toLowerCase()) { reply({ status: 'current' }); return; }
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError || !sessionData.session) throw new Error('Session unavailable');
        const response = await fetch(exchangeUrl, {
          method: 'POST', headers: { Authorization: `Bearer ${sessionData.session.access_token}` },
          signal: AbortSignal.timeout(12000), cache: 'no-store',
        });
        if (!response.ok) throw new Error('Exchange unavailable');
        const result = await response.json();
        if (!/^[a-f0-9]{32,128}$/i.test(result.tokenHash) || !['magiclink', 'signup'].includes(result.tokenType)) throw new Error('Invalid exchange');
        reply({ status: 'connected', tokenHash: result.tokenHash, tokenType: result.tokenType });
      } catch { reply({ status: 'unavailable' }); }
    };
    window.addEventListener('message', listener);
    window.parent.postMessage({ type: 'pdu:session-ready' }, diaryOrigin);
    return () => { active = false; window.removeEventListener('message', listener); };
  }, []);
  return <main className="min-h-screen bg-[#171225] p-8 text-[#fff7e8]"><p role="status">{notice}</p></main>;
}
