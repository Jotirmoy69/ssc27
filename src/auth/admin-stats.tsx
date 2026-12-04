import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { describeDevice } from '../api/albums';
import { apiFetch } from '../api/school-memories';

type Row = { label: string; count: number };
type Stats = {
  totals: { albums: number; photos: number; uploaders: number; uniqueIps: number; photosWithUploadInfo: number };
  perDay: Array<{ day: string; count: number }>;
  topUploaders: Row[];
  topAlbums: Array<{ id: string; person: string; photos: number }>;
  devices: Row[];
};

export function AdminStats({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    apiFetch('/api/admin/stats')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((data as { error?: string }).error || 'Could not load stats');
        if (alive) setStats(data as Stats);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const max = Math.max(1, ...(stats?.perDay.map((d) => d.count) ?? [1]));

  const list = (rows: Array<{ label: string; count: number }>) => (
    <ul style={{ margin: 0, paddingLeft: 18 }}>
      {rows.length ? rows.map((r) => <li key={r.label}>{r.label} — <b>{r.count}</b></li>) : <li>No data yet</li>}
    </ul>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.7)', display: 'grid', placeItems: 'center', padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: '#111', color: '#eee', borderRadius: 16, padding: 24, width: 'min(720px,100%)', maxHeight: '90vh', overflow: 'auto', font: '14px system-ui' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Upload stats</h2>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        {error ? <p>{error}</p> : null}
        {!stats && !error ? <p>Loading…</p> : null}
        {stats ? (
          <>
            <p>
              {stats.totals.albums} albums · {stats.totals.photos} photos · {stats.totals.uploaders} uploaders ·{' '}
              {stats.totals.uniqueIps} unique IPs
            </p>
            <h3>Uploads per day (last 30 days with uploads)</h3>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 90 }}>
              {stats.perDay.map((d) => (
                <div key={d.day} title={`${d.day}: ${d.count}`} style={{ flex: 1, minWidth: 4, height: `${(d.count / max) * 100}%`, background: '#4ade80' }} />
              ))}
            </div>
            <h3>Top uploaders</h3>
            {list(stats.topUploaders)}
            <h3>Biggest albums</h3>
            {list(stats.topAlbums.map((a) => ({ label: a.person, count: a.photos })))}
            <h3>Devices</h3>
            {list(stats.devices.map((d) => ({ label: describeDevice(d.label), count: d.count })))}
          </>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
