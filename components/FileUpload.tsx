'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { safeFileName } from '@/lib/text';
import type { FormState } from '@/lib/forms';
import { buttonClass } from './ui';

export type UploadInput = { path: string; fileName: string; mime: string; size: number; extra: Record<string, string> };

/**
 * Uploads straight from the browser to Supabase Storage (storage RLS limits each user to
 * their own folder), then asks the server to record the file. Large files never pass
 * through the Next.js server.
 */
export function FileUpload({
  bucket,
  folder,
  accept,
  maxBytes,
  register,
  extra = {},
  labels,
}: {
  bucket: string;
  folder: string;
  accept: readonly string[];
  maxBytes: number;
  register: (input: UploadInput) => Promise<FormState>;
  extra?: Record<string, string>;
  labels: { choose: string; uploading: string; uploaded: string; failed: string; tooBig: string; badType: string };
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    if (!accept.includes(file.type)) return setMessage({ tone: 'error', text: labels.badType });
    if (file.size > maxBytes) return setMessage({ tone: 'error', text: labels.tooBig });

    setBusy(true);
    try {
      const path = `${folder}/${crypto.randomUUID().slice(0, 8)}-${safeFileName(file.name)}`;
      const supabase = createBrowserSupabase();
      const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      const res = await register({ path, fileName: file.name.slice(0, 200), mime: file.type, size: file.size, extra });
      if (res?.error) {
        await supabase.storage.from(bucket).remove([path]);
        setMessage({ tone: 'error', text: res.error });
      } else {
        setMessage({ tone: 'ok', text: labels.uploaded });
        router.refresh();
      }
    } catch {
      setMessage({ tone: 'error', text: labels.failed });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className={`${buttonClass('secondary', { small: true })} cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
        {busy ? labels.uploading : labels.choose}
        <input ref={input} type="file" accept={accept.join(',')} onChange={onChange} disabled={busy} className="sr-only" />
      </label>
      <p aria-live="polite" className={`text-sm font-bold ${message?.tone === 'error' ? 'text-danger' : 'text-success'}`}>
        {message?.text}
      </p>
    </div>
  );
}
