import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Plus, X } from 'lucide-react';
import { api } from '../api.js';
import { formatTimestamp } from '../utils/format.js';

export function CustomerEditSheet({ customer, nodes, onClose, onSaved, onNodeCreated }) {
  const dialogRef = useRef(null);
  const [form, setForm] = useState({
    display_name: '',
    address: '',
    phone: '',
    node_id: '',
    lat: '',
    lng: '',
    notes: '',
  });
  const [newNodeName, setNewNodeName] = useState('');
  const [showAddNode, setShowAddNode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!customer) return;
    setForm({
      display_name: customer.display_name || '',
      address: customer.address || '',
      phone: customer.phone || '',
      node_id: customer.node_id ? String(customer.node_id) : '',
      lat: customer.lat !== null && customer.lat !== undefined ? String(customer.lat) : '',
      lng: customer.lng !== null && customer.lng !== undefined ? String(customer.lng) : '',
      notes: customer.notes || '',
    });
    setError('');
    setShowAddNode(false);
    setNewNodeName('');

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [customer]);

  if (!customer) return null;

  function handleClose() {
    dialogRef.current?.close();
    onClose();
  }

  async function handleCreateNode() {
    if (!newNodeName.trim()) return;
    setError('');
    try {
      const res = await api.createNode({ name: newNodeName.trim(), type: 'ODP' });
      onNodeCreated?.(res.node);
      setForm((prev) => ({ ...prev, node_id: String(res.node.id) }));
      setNewNodeName('');
      setShowAddNode(false);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleCaptureGps() {
    if (!navigator.geolocation) {
      setError('Browser ini tidak mendukung GPS.');
      return;
    }
    setGpsLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setGpsLoading(false);
      },
      (err) => {
        setError(`Gagal mengambil lokasi GPS: ${err.message}`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.updateCustomer(customer.id, {
        display_name: form.display_name,
        address: form.address,
        phone: form.phone,
        node_id: form.node_id ? Number(form.node_id) : null,
        lat: form.lat === '' ? null : Number(form.lat),
        lng: form.lng === '' ? null : Number(form.lng),
        notes: form.notes,
      });
      onSaved(res.customer);
      handleClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Detail Pelanggan: {customer.username}
          </h3>
          <p className="text-xs text-slate-500 tabular-nums">
            IP: {customer.current_ip || '-'} · Online terakhir: {formatTimestamp(customer.last_online_at)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Tutup dialog"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nama Warga / Alias
            </label>
            <input
              type="text"
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              placeholder="Mis. Bu Tika RT 02"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              No. HP / WhatsApp
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0812..."
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Alamat / Patokan Rumah
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Mis. RT 02 RW 01 depan mushola"
            className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700">
              Titik ODP / AP (Untuk Pemetaan)
            </label>
            <button
              type="button"
              onClick={() => setShowAddNode((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah ODP
            </button>
          </div>

          {showAddNode ? (
            <div className="mb-2 flex gap-2">
              <input
                type="text"
                value={newNodeName}
                onChange={(e) => setNewNodeName(e.target.value)}
                placeholder="Nama ODP baru, mis. ODP-RT02"
                className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreateNode}
                className="rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
              >
                Buat
              </button>
            </div>
          ) : null}

          <select
            value={form.node_id}
            onChange={(e) => setForm({ ...form, node_id: e.target.value })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">-- Belum ditentukan --</option>
            {nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.name} ({node.type})
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700">
              Koordinat GPS Rumah (Opsional)
            </label>
            <button
              type="button"
              onClick={handleCaptureGps}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {gpsLoading ? 'Mengambil GPS...' : 'Ambil GPS Saat Ini'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={form.lat}
              onChange={(e) => setForm({ ...form, lat: e.target.value })}
              placeholder="Latitude"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <input
              type="text"
              value={form.lng}
              onChange={(e) => setForm({ ...form, lng: e.target.value })}
              placeholder="Longitude"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Catatan Teknis
          </label>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Mis. Modem ONT ZTE di ruang tamu, panjang kabel ~80m"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
