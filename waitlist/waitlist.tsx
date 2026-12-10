import { Analytics } from '@vercel/analytics/react';
import { ArrowUpRight, Check } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import gopherIcon from './gopher-icon.svg?no-inline';
import { KineticScene } from './kinetic-scene';
import './waitlist.css';

const updates = 'https://x.com/atharvaxdevs';

export function Waitlist({ endpoint }: { endpoint?: string }) {
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    media.addEventListener('change', change);
    return () => {
      media.removeEventListener('change', change);
      request.current?.abort();
    };
  }, []);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!endpoint || request.current) return;
    const form = event.currentTarget;
    const email = String(new FormData(form).get('email') ?? '').trim();
    if (!email || !form.reportValidity()) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setStatus('sending');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Signup was not accepted');
      setStatus('success');
      form.reset();
    } catch {
      setStatus('error');
    } finally {
      clearTimeout(timeout);
      request.current = null;
    }
  }

  return (
    <main className="landing-page waitlist-page" data-still={reduced}>
      <link rel="icon" type="image/svg+xml" sizes="any" href={gopherIcon} />
      <a className="waitlist-skip" href="#waitlist">
        Skip to launch updates
      </a>
      <section className="waitlist-hero" aria-labelledby="coming-soon">
        <KineticScene still={reduced} />
        <div className="waitlist-content">
          <h1 id="coming-soon">
            <span className="waitlist-title-line">Coming</span>
            <span className="waitlist-title-line">soon.</span>
          </h1>
          <div id="waitlist" className="waitlist-invitation">
            <h2>Be first in when the lab opens.</h2>
            {endpoint ? (
              <form className="waitlist-form" onSubmit={join} aria-busy={status === 'sending'}>
                <label className="waitlist-sr-only" htmlFor="waitlist-email">
                  Email address
                </label>
                <div className="waitlist-input-row">
                  <input
                    id="waitlist-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="Your email address"
                    required
                    maxLength={254}
                    disabled={status === 'sending' || status === 'success'}
                    aria-describedby="waitlist-status"
                  />
                  <button type="submit" disabled={status === 'sending' || status === 'success'}>
                    {status === 'success' ? (
                      <>
                        You’re on the list <Check size={16} />
                      </>
                    ) : status === 'sending' ? (
                      'Joining…'
                    ) : (
                      <>
                        Keep me in the loop <ArrowUpRight size={16} />
                      </>
                    )}
                  </button>
                </div>
                <p id="waitlist-status" className="waitlist-fineprint" role="status">
                  {status === 'success'
                    ? 'You’re in. We’ll email you when the lab opens.'
                    : status === 'error'
                      ? 'Couldn’t join just yet. Please try again.'
                      : 'Just the opening bell. No noise.'}
                </p>
              </form>
            ) : (
              <div className="waitlist-updates">
                <a className="waitlist-cta" href={updates}>
                  Follow the opening <ArrowUpRight size={17} />
                </a>
                <p className="waitlist-fineprint">Follow @atharvaxdevs for the first look.</p>
              </div>
            )}
          </div>
        </div>
      </section>
      <Analytics
        beforeSend={(event) => {
          const path = new URL(event.url).pathname;
          return path === '/wt' ||
            path === '/wt/' ||
            (path === '/' && import.meta.env.VITE_HOMEPAGE !== 'landing')
            ? event
            : null;
        }}
      />
    </main>
  );
}
