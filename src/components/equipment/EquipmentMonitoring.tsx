import React, { useState } from 'react';
import { EquipmentItem, UserRole, RolePermissions, ProjectInfo } from '../../types';
import { Truck, Plus, Download, Edit3, Trash2, X, Wallet } from 'lucide-react';
import { INITIAL_PROJECT_INFO } from '../../data/initialData';
import { generateEquipmentPDF } from '../../utils/exportEngine';
import { formatIDR } from '../../utils/calculations';
import { calculateEquipmentAccruedCost, calculateEquipmentUnitRate } from '../../utils/resourceCostSync';
import { showToast } from '../common/AppDialogHost';

interface EquipmentMonitoringProps {
  equipments: EquipmentItem[];
  project?: ProjectInfo;
  userRole: UserRole;
  permissions?: RolePermissions;
  pendingCostSyncCount?: number;
  pendingCostSyncAmount?: number;
  onSyncEquipmentCosts?: () => void;
  onAddEquipment: (eq: Omit<EquipmentItem, 'id'>) => void;
  onUpdateEquipment?: (eq: EquipmentItem) => void;
  onDeleteEquipment?: (id: string) => void;
}

const createEmptyEquipment = (): Omit<EquipmentItem, 'id'> => ({
  name: '',
  quantity: 1,
  condition: 'Baik',
  operator: '',
  workHoursHM: 100,
  lastMaintenance: new Date().toISOString().split('T')[0],
  notes: '',
  hourlyRate: 0,
  fuelCostPerHM: 0,
});

export const EquipmentMonitoring: React.FC<EquipmentMonitoringProps> = ({
  equipments,
  project,
  userRole,
  permissions,
  pendingCostSyncCount = 0,
  pendingCostSyncAmount = 0,
  onSyncEquipmentCosts,
  onAddEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEq, setEditingEq] = useState<EquipmentItem | null>(null);
  const [newEq, setNewEq] = useState<Omit<EquipmentItem, 'id'>>(createEmptyEquipment);

  const canEdit =
    permissions?.canManageEquipment ??
    (userRole === 'Kontraktor' ||
      userRole === 'Konsultan' ||
      userRole === 'Owner' ||
      userRole === 'Site Manager' ||
      userRole === 'Direktur' ||
      userRole === 'Admin');

  const openAddModal = () => {
    setEditingEq(null);
    setNewEq(createEmptyEquipment());
    setIsModalOpen(true);
  };

  const openEditModal = (eq: EquipmentItem) => {
    setEditingEq(eq);
    setNewEq({
      name: eq.name,
      quantity: eq.quantity,
      condition: eq.condition,
      operator: eq.operator,
      workHoursHM: eq.workHoursHM,
      lastMaintenance: eq.lastMaintenance,
      notes: eq.notes || '',
      hourlyRate: eq.hourlyRate || 0,
      fuelCostPerHM: eq.fuelCostPerHM || 0,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEq.name.trim()) return;
    if (editingEq && onUpdateEquipment) {
      onUpdateEquipment({
        ...editingEq,
        ...newEq,
      });
    } else {
      onAddEquipment(newEq);
    }
    setIsModalOpen(false);
    setEditingEq(null);
    setNewEq(createEmptyEquipment());
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
              <Truck className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Monitoring Alat Berat &amp; Fasilitas Site</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pengelolaan unit alat berat, jam kerja HM (Hour Meter), operator, dan jadwal pemeliharaan (maintenance)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => {
              generateEquipmentPDF(project || INITIAL_PROJECT_INFO, equipments);
              showToast('Laporan Alat Berat & Peralatan PDF bertanda tangan QR berhasil diunduh.', 'success');
            }}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 shrink-0 cursor-pointer transition-all"
            title="Unduh rekap alat berat, HM, operator & maintenance berformat PDF dengan barcode QR"
          >
            <Download className="w-4 h-4" /> Unduh PDF
          </button>

          {canEdit && onSyncEquipmentCosts && (
            <button
              type="button"
              onClick={onSyncEquipmentCosts}
              disabled={pendingCostSyncCount === 0}
              className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all ${
                pendingCostSyncCount > 0
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md shadow-amber-500/20 cursor-pointer'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
              title={
                pendingCostSyncCount > 0
                  ? `Catat ${pendingCostSyncCount} biaya alat (${formatIDR(pendingCostSyncAmount)}) ke Keuangan Proyek & EVM`
                  : 'Semua biaya alat ber-tarif sudah tercatat di Keuangan Proyek'
              }
            >
              <Wallet className="w-4 h-4" />
              <span>Sinkron Biaya</span>
              {pendingCostSyncCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-amber-300 text-[10px] font-black">
                  {pendingCostSyncCount}
                </span>
              )}
            </button>
          )}

          {canEdit && (
            <button
              onClick={openAddModal}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/20 shrink-0 cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" /> Tambah Unit Alat
            </button>
          )}
        </div>
      </div>

      {/* Grid of Equipment */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {equipments.map((eq) => (
          <div
            key={eq.id}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-3 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">{eq.name}</h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                    eq.condition === 'Baik'
                      ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                      : eq.condition === 'Perlu Maintenance'
                      ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                      : 'bg-red-500/10 text-red-500 border-red-500/30'
                  }`}
                >
                  {eq.condition}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Jumlah Unit:</span>
                  <strong className="text-slate-900 dark:text-white">{eq.quantity} Unit</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Operator:</span>
                  <strong className="text-slate-900 dark:text-white">{eq.operator || '-'}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Jam Kerja (HM):</span>
                  <strong className="text-orange-500">{eq.workHoursHM} Jam HM</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Servis Terakhir:</span>
                  <strong className="text-slate-900 dark:text-white">{eq.lastMaintenance}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Tarif + BBM / HM:</span>
                  <strong className="text-slate-900 dark:text-white font-mono">
                    {calculateEquipmentUnitRate(eq) > 0 ? formatIDR(calculateEquipmentUnitRate(eq)) : 'Belum diatur'}
                  </strong>
                </div>
                <div className="flex justify-between py-1">
                  <span>Akumulasi Biaya:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                    {calculateEquipmentAccruedCost(eq) > 0 ? formatIDR(calculateEquipmentAccruedCost(eq)) : '-'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {eq.notes && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400">
                  Catatan: {eq.notes}
                </div>
              )}

              {canEdit && (onUpdateEquipment || onDeleteEquipment) && (
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {onUpdateEquipment && (
                    <button
                      type="button"
                      onClick={() => openEditModal(eq)}
                      className="px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-600 text-blue-600 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  {onDeleteEquipment && (
                    <button
                      type="button"
                      onClick={() => onDeleteEquipment(eq.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingEq(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              {editingEq ? `Edit Unit Alat (${editingEq.name})` : 'Tambah Unit Alat Berat'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nama Alat Berat / Mesin</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Tower Crane 50m Boom"
                  value={newEq.name}
                  onChange={(e) => setNewEq({ ...newEq, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jumlah Unit</label>
                  <input
                    type="number"
                    min={1}
                    value={newEq.quantity}
                    onChange={(e) => setNewEq({ ...newEq, quantity: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kondisi Saat Ini</label>
                  <select
                    value={newEq.condition}
                    onChange={(e) => setNewEq({ ...newEq, condition: e.target.value as EquipmentItem['condition'] })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Perlu Maintenance">Perlu Maintenance</option>
                    <option value="Rusak">Rusak</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jam Kerja (HM)</label>
                  <input
                    type="number"
                    min={0}
                    value={newEq.workHoursHM}
                    onChange={(e) => setNewEq({ ...newEq, workHoursHM: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Servis Terakhir</label>
                  <input
                    type="date"
                    value={newEq.lastMaintenance}
                    onChange={(e) => setNewEq({ ...newEq, lastMaintenance: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tarif Sewa / HM (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    placeholder="Contoh: 350000"
                    value={newEq.hourlyRate || 0}
                    onChange={(e) => setNewEq({ ...newEq, hourlyRate: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">BBM / Solar / HM (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    placeholder="Contoh: 120000"
                    value={newEq.fuelCostPerHM || 0}
                    onChange={(e) => setNewEq({ ...newEq, fuelCostPerHM: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Nama Operator</label>
                <input
                  type="text"
                  placeholder="Contoh: Joko Santoso"
                  value={newEq.operator}
                  onChange={(e) => setNewEq({ ...newEq, operator: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan Pemeliharaan</label>
                <textarea
                  rows={2}
                  placeholder="Kondisi oli, filter, atau catatan inspeksi..."
                  value={newEq.notes || ''}
                  onChange={(e) => setNewEq({ ...newEq, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingEq(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold cursor-pointer"
                >
                  {editingEq ? 'Simpan Perubahan' : 'Simpan Alat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
