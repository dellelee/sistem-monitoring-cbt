import { supabase } from './supabaseClient.js';

export async function renderNilaiModule(container, currentUser) {
    const isAuthorized = ['admin', 'guru_mapel', 'walas'].includes(currentUser.role);

    if (!isAuthorized) {
        container.innerHTML = `<div class="bg-white p-6 rounded-xl shadow-sm border text-center"><h3 class="text-lg font-bold text-red-600">Akses Ditolak</h3></div>`;
        return;
    }

    container.innerHTML = `
        <div class="space-y-6">
            <div class="bg-white p-6 rounded-xl shadow-sm border">
                <h3 class="text-xl font-bold text-slate-800">Rekap Nilai & Log Pelanggaran CBT</h3>
                <p class="text-sm text-slate-500">Pantau nilai siswa dan daftar pelanggaran perpindahan tab.</p>
            </div>
            <div class="bg-white p-6 rounded-xl shadow-sm border space-y-4">
                <div id="tabel-rekap-container" class="overflow-x-auto border rounded-lg">
                    <p class="p-6 text-center text-slate-400 text-sm">Memuat data...</p>
                </div>
            </div>
        </div>
    `;

    const { data: rekapData } = await supabase.from('nilai').select(`id, skor, pelanggaran_tab, status_pengerjaan, tugas:tugas_id (judul, kategori), siswa:siswa_id (nama, kelas)`);
    const containerTabel = document.getElementById('tabel-rekap-container');

    if (!rekapData || rekapData.length === 0) {
        containerTabel.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Belum ada data.</p>`;
        return;
    }

    containerTabel.innerHTML = `
        <table class="w-full text-left border-collapse text-sm">
            <thead class="bg-slate-50 border-b">
                <tr>
                    <th class="p-3">Nama Siswa</th>
                    <th class="p-3">Kelas</th>
                    <th class="p-3">Ujian / Tugas</th>
                    <th class="p-3 text-center">Skor</th>
                    <th class="p-3 text-center">Pelanggaran Tab</th>
                    <th class="p-3">Status</th>
                </tr>
            </thead>
            <tbody class="divide-y">
                ${rekapData.map(item => `
                    <tr>
                        <td class="p-3 font-medium">${item.siswa?.nama || '-'}</td>
                        <td class="p-3 text-slate-500">${item.siswa?.kelas || '-'}</td>
                        <td class="p-3">${item.tugas?.judul || '-'}</td>
                        <td class="p-3 text-center font-semibold">${item.skor ?? '-'}</td>
                        <td class="p-3 text-center"><span class="px-2.5 py-1 rounded text-xs ${item.pelanggaran_tab >= 3 ? 'bg-red-100 text-red-700 font-bold' : 'bg-green-100 text-green-700'}">${item.pelanggaran_tab}x</span></td>
                        <td class="p-3">${item.status_pengerjaan}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}