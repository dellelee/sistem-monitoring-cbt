import { supabase } from './supabaseClient.js';

const SARAN_MATA_PELAJARAN = [
    'Matematika',
    'Bahasa Indonesia',
    'Bahasa Inggris',
    'Bahasa Jepang',
    'Bahasa Arab',
    'IPA',
    'IPS',
    'TIK',
    'Seni Budaya',
    'PJOK',
    'PKN',
    'PAI'
];

export async function renderAbsensiModule(container, currentUser) {
    const canManage = ['admin', 'guru_mapel', 'walas'].includes(currentUser.role);

    container.innerHTML = `
        <div class="space-y-6">
            <!-- Header & Tab Kontrol -->
            <div class="bg-white p-6 rounded-xl shadow-sm border flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h3 class="text-xl font-bold text-slate-800">Modul Absensi Siswa</h3>
                    <p class="text-sm text-slate-500">
                        ${currentUser.role === 'siswa'
                            ? 'Riwayat kehadiran Anda berdasarkan mata pelajaran dan semester yang diinput guru.'
                            : 'Input dan rekap kehadiran siswa per kelas, mata pelajaran, semester, dan pertemuan.'}
                    </p>
                </div>
                ${canManage ? `
                    <div class="flex gap-2">
                        <button id="tab-input-absensi" class="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition">Input Absensi</button>
                        <button id="tab-rekap-absensi" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition">Rekap Data</button>
                    </div>
                ` : ''}
            </div>

            <!-- Workspace Konten Absensi -->
            <div id="absensi-workspace" class="bg-white p-6 rounded-xl shadow-sm border"></div>
        </div>
    `;

    if (canManage) {
        document.getElementById('tab-input-absensi').addEventListener('click', (e) => {
            setActiveTabStyle(e.target, document.getElementById('tab-rekap-absensi'));
            renderFormInputAbsensi(document.getElementById('absensi-workspace'), currentUser);
        });

        document.getElementById('tab-rekap-absensi').addEventListener('click', (e) => {
            setActiveTabStyle(e.target, document.getElementById('tab-input-absensi'));
            renderRekapAbsensi(document.getElementById('absensi-workspace'), currentUser);
        });
    }

    renderRekapAbsensi(document.getElementById('absensi-workspace'), currentUser);
}

function setActiveTabStyle(activeBtn, otherBtn) {
    activeBtn.className = "px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition";
    otherBtn.className = "px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition";
}

// Ambil daftar kelas yang dipegang Guru / Walas / Admin
async function getAccessibleClasses(currentUser) {
    if (currentUser.role === 'admin') {
        const { data } = await supabase.from('profiles').select('kelas').eq('role', 'siswa');
        const setKelas = new Set((data || []).map(d => (d.kelas || '').trim()).filter(Boolean));
        return Array.from(setKelas).sort();
    }

    const allowed = new Set();

    if (currentUser.role === 'walas' && currentUser.kelas) {
        currentUser.kelas.split(',').forEach(k => {
            if (k.trim()) allowed.add(k.trim());
        });
    }

    if (currentUser.kelas_ajar) {
        currentUser.kelas_ajar.split(',').forEach(k => {
            if (k.trim()) allowed.add(k.trim());
        });
    }

    return Array.from(allowed);
}

// --- 1. FORM INPUT ABSENSI (OLEH GURU / WALAS / ADMIN) ---
async function renderFormInputAbsensi(workspaceEl, currentUser) {
    workspaceEl.innerHTML = `<p class="text-slate-500 text-sm">Memuat daftar kelas dan siswa...</p>`;

    const accessibleClasses = await getAccessibleClasses(currentUser);

    if (accessibleClasses.length === 0) {
        workspaceEl.innerHTML = `
            <div class="p-6 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                <b>Belum ada kelas yang ditugaskan.</b> Pastikan Admin sudah mengisi <b>Kelas</b> (untuk Walas) atau <b>Kelas Mengajar</b> (untuk Guru Mapel) pada akun Anda.
            </div>
        `;
        return;
    }

    const today = new Date().toISOString().split('T')[0];
    const pertemuanOptions = Array.from({ length: 16 }, (_, i) => i + 1);
    const defaultMapel = currentUser.mata_pelajaran || '';

    workspaceEl.innerHTML = `
        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-5">
            <div>
                <h4 class="text-lg font-bold text-slate-800">Form Input Absensi Per Pertemuan</h4>
                <p class="text-xs text-slate-500">Pilih kelas, mata pelajaran, semester, dan pertemuan. Centang <b>Hadir</b> atau klik <b>Hadir Semua</b>.</p>
            </div>
            <div class="flex gap-2">
                <button type="button" id="btn-centang-semua" class="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-lg text-xs font-semibold transition">
                    ✓ Hadir Semua
                </button>
                <button type="button" id="btn-kosongkan-semua" class="px-3 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 rounded-lg text-xs font-semibold transition">
                    ✕ Kosongkan Semua
                </button>
            </div>
        </div>

        <form id="form-input-absensi" class="space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 bg-slate-50 p-4 rounded-xl border">
                <div>
                    <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Semester</label>
                    <select id="semester-absensi" class="w-full border bg-white p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        <option value="Semester 1 (Ganjil)">Semester 1 (Ganjil)</option>
                        <option value="Semester 2 (Genap)">Semester 2 (Genap)</option>
                    </select>
                </div>

                <div>
                    <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Pertemuan Ke-</label>
                    <select id="pertemuan-absensi" class="w-full border bg-white p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        ${pertemuanOptions.map(p => `<option value="${p}">Pertemuan ${p}</option>`).join('')}
                    </select>
                </div>

                <div>
                    <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Kelas</label>
                    <select id="kelas-absensi" class="w-full border bg-white p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        ${accessibleClasses.map(k => `<option value="${k}">${k}</option>`).join('')}
                    </select>
                </div>

                <div>
                    <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Mata Pelajaran</label>
                    <input type="text" id="mapel-absensi" list="saran-mapel-list" value="${defaultMapel}" placeholder="Contoh: Bahasa Jepang" required class="w-full border bg-white p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                    <datalist id="saran-mapel-list">
                        ${SARAN_MATA_PELAJARAN.map(m => `<option value="${m}">`).join('')}
                    </datalist>
                </div>

                <div>
                    <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Tanggal</label>
                    <input type="date" id="tanggal-absensi" value="${today}" required class="w-full border bg-white p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                </div>
            </div>

            <div id="daftar-siswa-absensi" class="overflow-x-auto border rounded-xl">
                <p class="p-6 text-center text-slate-400 text-sm">Memuat siswa...</p>
            </div>

            <div class="flex justify-end">
                <button type="submit" id="btn-simpan-absensi" class="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-blue-700 transition">
                    Simpan Absensi Pertemuan
                </button>
            </div>
        </form>
    `;

    let currentStudents = [];

    async function loadStudentsForSelectedClass() {
        const selectedClass = document.getElementById('kelas-absensi').value;
        const listContainer = document.getElementById('daftar-siswa-absensi');
        listContainer.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Memuat siswa kelas ${selectedClass}...</p>`;

        const { data: siswaList, error } = await supabase
            .from('profiles')
            .select('id, nama, kelas')
            .eq('role', 'siswa')
            .eq('kelas', selectedClass)
            .order('nama', { ascending: true });

        if (error) {
            listContainer.innerHTML = `<p class="p-6 text-center text-red-500 text-sm">Gagal memuat siswa: ${error.message}</p>`;
            return;
        }

        currentStudents = siswaList || [];

        if (currentStudents.length === 0) {
            listContainer.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Tidak ada siswa terdaftar di kelas <b>${selectedClass}</b>.</p>`;
            return;
        }

        listContainer.innerHTML = `
            <table class="w-full text-left border-collapse text-sm">
                <thead class="bg-slate-50 border-b">
                    <tr>
                        <th class="p-3 font-semibold text-slate-600 w-12 text-center">No</th>
                        <th class="p-3 font-semibold text-slate-600">Nama Siswa</th>
                        <th class="p-3 font-semibold text-slate-600">Kelas</th>
                        <th class="p-3 font-semibold text-slate-600 text-center">Hadir</th>
                        <th class="p-3 font-semibold text-slate-600 text-center">Keterangan Tidak Hadir</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    ${currentStudents.map((s, idx) => `
                        <tr class="hover:bg-slate-50/60">
                            <td class="p-3 text-center text-slate-500">${idx + 1}</td>
                            <td class="p-3 font-medium text-slate-800">${s.nama}</td>
                            <td class="p-3 text-slate-500">${s.kelas}</td>
                            <td class="p-3 text-center">
                                <label class="inline-flex items-center justify-center gap-2 cursor-pointer select-none">
                                    <input type="checkbox" data-siswa-id="${s.id}" class="chk-hadir w-4 h-4 accent-emerald-600 rounded cursor-pointer" checked>
                                    <span class="text-xs font-semibold text-emerald-700 label-status-chk">Hadir</span>
                                </label>
                            </td>
                            <td class="p-3 text-center">
                                <select data-siswa-id="${s.id}" class="sel-ket border rounded-lg px-2.5 py-1 text-xs bg-slate-50 text-slate-700" disabled>
                                    <option value="Alpha">Alpha</option>
                                    <option value="Izin">Izin</option>
                                    <option value="Sakit">Sakit</option>
                                </select>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;

        listContainer.querySelectorAll('.chk-hadir').forEach(chk => {
            chk.addEventListener('change', () => {
                const sid = chk.dataset.siswaId;
                const selKet = listContainer.querySelector(`.sel-ket[data-siswa-id="${sid}"]`);
                const labelTxt = chk.parentElement.querySelector('.label-status-chk');

                if (chk.checked) {
                    selKet.disabled = true;
                    labelTxt.textContent = 'Hadir';
                    labelTxt.className = 'text-xs font-semibold text-emerald-700 label-status-chk';
                } else {
                    selKet.disabled = false;
                    labelTxt.textContent = selKet.value;
                    labelTxt.className = 'text-xs font-semibold text-rose-600 label-status-chk';
                }
            });
        });

        listContainer.querySelectorAll('.sel-ket').forEach(sel => {
            sel.addEventListener('change', () => {
                const sid = sel.dataset.siswaId;
                const chk = listContainer.querySelector(`.chk-hadir[data-siswa-id="${sid}"]`);
                if (!chk.checked) {
                    const labelTxt = chk.parentElement.querySelector('.label-status-chk');
                    labelTxt.textContent = sel.value;
                }
            });
        });
    }

    document.getElementById('btn-centang-semua').addEventListener('click', () => {
        document.querySelectorAll('.chk-hadir').forEach(chk => {
            chk.checked = true;
            chk.dispatchEvent(new Event('change'));
        });
    });

    document.getElementById('btn-kosongkan-semua').addEventListener('click', () => {
        document.querySelectorAll('.chk-hadir').forEach(chk => {
            chk.checked = false;
            chk.dispatchEvent(new Event('change'));
        });
    });

    document.getElementById('kelas-absensi').addEventListener('change', loadStudentsForSelectedClass);
    await loadStudentsForSelectedClass();

    document.getElementById('form-input-absensi').addEventListener('submit', async (e) => {
        e.preventDefault();

        if (currentStudents.length === 0) {
            alert('Tidak ada siswa untuk disimpan.');
            return;
        }

        const semester = document.getElementById('semester-absensi').value;
        const pertemuan = parseInt(document.getElementById('pertemuan-absensi').value, 10);
        const kelas = document.getElementById('kelas-absensi').value;
        const mataPelajaran = (document.getElementById('mapel-absensi').value || '').trim();
        const tanggal = document.getElementById('tanggal-absensi').value;
        const btnSimpan = document.getElementById('btn-simpan-absensi');

        if (!mataPelajaran) {
            alert('Silakan isi nama mata pelajaran terlebih dahulu.');
            return;
        }

        const payload = currentStudents.map(s => {
            const chk = document.querySelector(`.chk-hadir[data-siswa-id="${s.id}"]`);
            const selKet = document.querySelector(`.sel-ket[data-siswa-id="${s.id}"]`);
            const statusFinal = chk?.checked ? 'Hadir' : (selKet?.value || 'Alpha');

            return {
                siswa_id: s.id,
                kelas: kelas,
                mata_pelajaran: mataPelajaran,
                semester: semester,
                pertemuan: pertemuan,
                tanggal: tanggal,
                status: statusFinal
            };
        });

        btnSimpan.disabled = true;
        btnSimpan.textContent = 'Menyimpan...';

        const { error: insertError } = await supabase.from('absensi').insert(payload);

        btnSimpan.disabled = false;
        btnSimpan.textContent = 'Simpan Absensi Pertemuan';

        if (insertError) {
            alert('Gagal menyimpan absensi: ' + insertError.message);
        } else {
            alert(`Absensi ${mataPelajaran} - ${kelas} (${semester} - Pertemuan ${pertemuan}) berhasil disimpan!`);
        }
    });
}

// --- 2. REKAP ABSENSI (SISWA HANYA MELIHAT MAPEL YANG DIINPUT GURU UNTUKNYA) ---
async function renderRekapAbsensi(workspaceEl, currentUser) {
    workspaceEl.innerHTML = `<p class="text-slate-500 text-sm">Memuat rekapitulasi data absensi...</p>`;

    const isSiswa = currentUser.role === 'siswa';
    const accessibleClasses = isSiswa ? [] : await getAccessibleClasses(currentUser);

    let query = supabase
        .from('absensi')
        .select(`
            id,
            tanggal,
            semester,
            pertemuan,
            kelas,
            mata_pelajaran,
            status,
            siswa_id,
            profiles (nama, kelas)
        `)
        .order('tanggal', { ascending: false });

    if (isSiswa) {
        query = query.eq('siswa_id', currentUser.id);
    } else if (currentUser.role !== 'admin') {
        if (accessibleClasses.length === 0) {
            workspaceEl.innerHTML = `<p class="text-slate-400 text-sm">Belum ada kelas yang ditugaskan untuk melihat rekap absensi.</p>`;
            return;
        }
        query = query.in('kelas', accessibleClasses);
    }

    const { data: rekapData, error } = await query;

    if (error) {
        workspaceEl.innerHTML = `<p class="text-red-500 text-sm">Gagal memuat rekap absensi: ${error.message}</p>`;
        return;
    }

    const rows = rekapData || [];

    // Khusus siswa: daftar pelajaran murni diambil dari absensi yang diinputkan guru untuk siswa tersebut
    const mapelSiswa = Array.from(
        new Set(rows.map(r => (r.mata_pelajaran || '').trim()).filter(Boolean))
    ).sort();

    workspaceEl.innerHTML = `
        <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-4">
            <div>
                <h4 class="text-lg font-bold text-slate-800">
                    ${isSiswa ? 'Rekap Absensi Saya' : 'Rekapitulasi Absensi'}
                </h4>
                <p class="text-xs text-slate-500">
                    ${isSiswa
                        ? 'Pelajaran yang tampil otomatis sesuai absensi yang sudah diinputkan oleh guru.'
                        : 'Filter data berdasarkan semester atau kelas yang diampu.'}
                </p>
            </div>

            <div class="flex flex-wrap gap-2">
                <select id="filter-rekap-semester" class="border rounded-lg px-3 py-1.5 text-xs bg-white">
                    <option value="all">Semua Semester</option>
                    <option value="Semester 1 (Ganjil)">Semester 1 (Ganjil)</option>
                    <option value="Semester 2 (Genap)">Semester 2 (Genap)</option>
                </select>

                ${isSiswa ? `
                    <select id="filter-rekap-mapel" class="border rounded-lg px-3 py-1.5 text-xs bg-white font-semibold text-blue-700">
                        <option value="all">Semua Pelajaran (${mapelSiswa.length})</option>
                        ${mapelSiswa.map(m => `<option value="${m}">${m}</option>`).join('')}
                    </select>
                ` : `
                    <select id="filter-rekap-kelas" class="border rounded-lg px-3 py-1.5 text-xs bg-white">
                        <option value="all">Semua Kelas</option>
                        ${accessibleClasses.map(k => `<option value="${k}">${k}</option>`).join('')}
                    </select>
                `}
            </div>
        </div>

        <div id="rekap-table-wrapper" class="overflow-x-auto border rounded-xl"></div>
    `;

    function drawTable() {
        const semFilter = document.getElementById('filter-rekap-semester').value;
        const mapelFilter = document.getElementById('filter-rekap-mapel')?.value || 'all';
        const klsFilter = document.getElementById('filter-rekap-kelas')?.value || 'all';
        const wrapper = document.getElementById('rekap-table-wrapper');

        const filtered = rows.filter(item => {
            const matchSem = semFilter === 'all' || (item.semester || 'Semester 1 (Ganjil)') === semFilter;
            const itemMapel = (item.mata_pelajaran || '').trim();
            const matchMapel = !isSiswa || mapelFilter === 'all' || itemMapel === mapelFilter;
            const itemKelas = item.kelas || item.profiles?.kelas || '';
            const matchKls = isSiswa || klsFilter === 'all' || itemKelas === klsFilter;
            return matchSem && matchMapel && matchKls;
        });

        if (filtered.length === 0) {
            wrapper.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Belum ada catatan absensi untuk filter ini.</p>`;
            return;
        }

        wrapper.innerHTML = `
            <table class="w-full text-left border-collapse text-sm">
                <thead class="bg-slate-50 border-b">
                    <tr>
                        <th class="p-3 font-semibold text-slate-600">Tanggal</th>
                        <th class="p-3 font-semibold text-slate-600">Semester</th>
                        <th class="p-3 font-semibold text-slate-600">Pertemuan</th>
                        <th class="p-3 font-semibold text-slate-600">Mata Pelajaran</th>
                        ${!isSiswa ? `<th class="p-3 font-semibold text-slate-600">Nama Siswa</th>` : ''}
                        <th class="p-3 font-semibold text-slate-600">Kelas</th>
                        <th class="p-3 font-semibold text-slate-600">Status</th>
                    </tr>
                </thead>
                <tbody class="divide-y">
                    ${filtered.map(item => {
                        let badgeColor = 'bg-slate-100 text-slate-700';
                        if (item.status === 'Hadir') badgeColor = 'bg-emerald-100 text-emerald-700';
                        else if (item.status === 'Izin') badgeColor = 'bg-blue-100 text-blue-700';
                        else if (item.status === 'Sakit') badgeColor = 'bg-amber-100 text-amber-700';
                        else if (item.status === 'Alpha') badgeColor = 'bg-rose-100 text-rose-700';

                        return `
                            <tr class="hover:bg-slate-50/50">
                                <td class="p-3 text-slate-600">${item.tanggal}</td>
                                <td class="p-3 text-slate-600">${item.semester || 'Semester 1 (Ganjil)'}</td>
                                <td class="p-3 font-medium text-slate-700">Ke-${item.pertemuan || 1}</td>
                                <td class="p-3 font-semibold text-blue-700">${item.mata_pelajaran || '-'}</td>
                                ${!isSiswa ? `<td class="p-3 font-medium text-slate-800">${item.profiles?.nama || 'Siswa'}</td>` : ''}
                                <td class="p-3 text-slate-500">${item.kelas || item.profiles?.kelas || '-'}</td>
                                <td class="p-3">
                                    <span class="px-2.5 py-1 rounded-full text-xs font-bold ${badgeColor}">${item.status}</span>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        `;
    }

    document.getElementById('filter-rekap-semester').addEventListener('change', drawTable);
    document.getElementById('filter-rekap-mapel')?.addEventListener('change', drawTable);
    document.getElementById('filter-rekap-kelas')?.addEventListener('change', drawTable);
    drawTable();
}