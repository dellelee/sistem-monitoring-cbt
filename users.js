import { supabase } from './supabaseClient.js';

let allProfiles = []; // Menyimpan data untuk fitur pencarian & edit

export async function renderUsersModule(container, currentUser) {
    if (currentUser.role !== 'admin') {
        container.innerHTML = `
            <div class="bg-white p-6 rounded-xl shadow-sm border text-center">
                <h3 class="text-lg font-bold text-red-600">Akses Ditolak</h3>
                <p class="text-slate-500 text-sm mt-1">Hanya Admin yang dapat mengelola data pengguna.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="space-y-6">
            <!-- Header & Tombol Aksi -->
            <div class="bg-white p-6 rounded-xl shadow-sm border flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h3 class="text-xl font-bold text-slate-800">Manajemen Pengguna (Guru & Siswa)</h3>
                    <p class="text-sm text-slate-500">Kelola akun, penugasan mapel, wali kelas, edit data, atau import Excel.</p>
                </div>
                <div class="flex gap-2">
                    <button id="btn-toggle-form" class="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 transition">+ Tambah Manual</button>
                    <button id="btn-toggle-excel" class="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-emerald-700 transition">📁 Import Excel</button>
                </div>
            </div>

            <!-- Form Tambah User Manual -->
            <div id="form-container" class="hidden bg-white p-6 rounded-xl shadow-sm border">
                <h4 class="text-base font-bold text-slate-800 mb-4">Form Pendaftaran Akun Manual</h4>
                <form id="form-tambah-user" class="space-y-4 max-w-xl">
                    <div id="form-error" class="hidden p-3 bg-red-100 text-red-700 text-sm rounded-lg"></div>
                    
                    <div>
                        <label class="block text-sm font-medium mb-1">Nama Lengkap & Gelar</label>
                        <input type="text" id="u-nama" required class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Contoh: Siti Rahma, S.Pd.">
                    </div>
                    <div>
                        <label class="block text-sm font-medium mb-1">Email</label>
                        <input type="email" id="u-email" required class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                    </div>
                    <div>
                        <label class="block text-sm font-medium mb-1">Password Awal</label>
                        <input type="password" id="u-password" required minlength="6" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Minimal 6 karakter">
                    </div>
                    <div>
                        <label class="block text-sm font-medium mb-1">Role / Hak Akses</label>
                        <select id="u-role" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                            <option value="siswa">Siswa</option>
                            <option value="guru_mapel">Guru Mapel</option>
                            <option value="walas">Wali Kelas (Walas)</option>
                            <option value="admin">Admin</option>
                        </select>
                    </div>

                    <div id="wrapper-guru" class="hidden space-y-4 border-l-2 border-blue-500 pl-4 py-1">
                        <div>
                            <label class="block text-sm font-medium mb-1">Mata Pelajaran yang Diampu</label>
                            <input type="text" id="u-mapel" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Contoh: Matematika / TIK">
                        </div>
                        <div>
                            <label class="block text-sm font-medium mb-1">Kelas Mengajar Mapel</label>
                            <input type="text" id="u-kelas-ajar" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Contoh: 7 Ar-Rahman, 8 Al-Jalil">
                        </div>
                    </div>

                    <div id="wrapper-kelas-wali" class="space-y-4">
                        <div>
                            <label class="block text-sm font-medium mb-1" id="label-kelas">Kelas (Siswa)</label>
                            <input type="text" id="u-kelas" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Contoh: 8 Al-Jalil">
                        </div>
                    </div>

                    <div class="flex gap-3 pt-2">
                        <button type="submit" class="bg-green-600 text-white px-5 py-2.5 rounded-lg font-semibold text-sm hover:bg-green-700 transition">Simpan Akun</button>
                        <button type="button" id="btn-batal" class="bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg font-semibold text-sm hover:bg-slate-300 transition">Tutup</button>
                    </div>
                </form>
            </div>

            <!-- Form Upload Excel -->
            <div id="excel-container" class="hidden bg-emerald-50 border border-emerald-200 p-6 rounded-xl shadow-sm space-y-4">
                <div>
                    <h4 class="text-base font-bold text-emerald-900">Upload Data via File Excel (.xlsx)</h4>
                    <p class="text-xs text-emerald-700 mt-0.5">Kolom Excel: <code class="bg-white px-1 rounded">nama</code>, <code class="bg-white px-1 rounded">email</code>, <code class="bg-white px-1 rounded">password</code>, <code class="bg-white px-1 rounded">role</code>, <code class="bg-white px-1 rounded">kelas</code>, <code class="bg-white px-1 rounded">mata_pelajaran</code>, dan <code class="bg-white px-1 rounded">kelas_ajar</code>.</p>
                </div>
                <form id="form-import" class="space-y-3">
                    <div id="import-error" class="hidden p-3 bg-red-100 text-red-700 text-sm rounded-lg"></div>
                    <div id="import-success" class="hidden p-3 bg-green-100 text-green-700 text-sm rounded-lg"></div>
                    <div class="flex flex-col md:flex-row gap-3 items-center">
                        <input type="file" id="file-excel" accept=".xlsx, .xls, .csv" required class="w-full border p-2 rounded-lg text-sm bg-white file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-100 file:text-emerald-800 hover:file:bg-emerald-200">
                        <button type="submit" id="btn-proses" class="w-full md:w-auto bg-emerald-600 text-white px-5 py-2 rounded-lg font-semibold text-sm hover:bg-emerald-700 transition whitespace-nowrap">Proses Import</button>
                    </div>
                </form>
            </div>

            <!-- Modal Edit User -->
            <div id="modal-edit" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
                <div class="bg-white rounded-2xl shadow-xl border max-w-lg w-full p-6 space-y-4">
                    <div class="flex justify-between items-center border-b pb-3">
                        <h4 class="text-lg font-bold text-slate-800">Edit Data Pengguna</h4>
                        <button id="btn-close-modal" class="text-slate-400 hover:text-slate-700 font-bold text-lg">&times;</button>
                    </div>
                    <form id="form-edit-user" class="space-y-4">
                        <input type="hidden" id="edit-id">
                        <div>
                            <label class="block text-sm font-medium mb-1">Nama Lengkap & Gelar</label>
                            <input type="text" id="edit-nama" required class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                        </div>
                        <div>
                            <label class="block text-sm font-medium mb-1">Role / Hak Akses</label>
                            <select id="edit-role" class="w-full border p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                                <option value="siswa">Siswa</option>
                                <option value="guru_mapel">Guru Mapel</option>
                                <option value="walas">Wali Kelas (Walas)</option>
                                <option value="admin">Admin</option>
                            </select>
                        </div>

                        <div id="edit-wrapper-guru" class="hidden space-y-3 border-l-2 border-blue-500 pl-4">
                            <div>
                                <label class="block text-sm font-medium mb-1">Mata Pelajaran</label>
                                <input type="text" id="edit-mapel" class="w-full border p-2.5 rounded-lg text-sm">
                            </div>
                            <div>
                                <label class="block text-sm font-medium mb-1">Kelas Mengajar Mapel</label>
                                <input type="text" id="edit-kelas-ajar" class="w-full border p-2.5 rounded-lg text-sm">
                            </div>
                        </div>

                        <div id="edit-wrapper-kelas" class="space-y-3">
                            <div>
                                <label class="block text-sm font-medium mb-1" id="edit-label-kelas">Kelas</label>
                                <input type="text" id="edit-kelas" class="w-full border p-2.5 rounded-lg text-sm">
                            </div>
                        </div>

                        <div class="flex justify-end gap-2 pt-3 border-t">
                            <button type="button" id="btn-batal-edit" class="bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-300">Batal</button>
                            <button type="submit" class="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700">Simpan Perubahan</button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- Tabel Daftar Pengguna + Filter -->
            <div class="bg-white p-6 rounded-xl shadow-sm border space-y-4">
                <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                    <h4 class="text-base font-bold text-slate-800">Daftar Pengguna Terdaftar (<span id="total-user-count">0</span>)</h4>
                    <div class="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                        <input type="text" id="search-user" placeholder="Cari nama atau kelas..." class="border px-3 py-1.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        <select id="filter-role" class="border px-3 py-1.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                            <option value="all">Semua Role</option>
                            <option value="siswa">Siswa</option>
                            <option value="guru_mapel">Guru Mapel</option>
                            <option value="walas">Wali Kelas</option>
                            <option value="admin">Admin</option>
                        </select>
                    </div>
                </div>
                <div id="tabel-user-container" class="overflow-x-auto border rounded-lg">
                    <p class="p-6 text-center text-slate-400 text-sm">Memuat data pengguna...</p>
                </div>
            </div>
        </div>
    `;

    // Load SheetJS Library
    if (!window.XLSX) {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        document.head.appendChild(script);
    }

    // Toggle Form & Excel
    const formContainer = document.getElementById('form-container');
    const excelContainer = document.getElementById('excel-container');

    document.getElementById('btn-toggle-form').addEventListener('click', () => {
        formContainer.classList.toggle('hidden');
        excelContainer.classList.add('hidden');
    });

    document.getElementById('btn-toggle-excel').addEventListener('click', () => {
        excelContainer.classList.toggle('hidden');
        formContainer.classList.add('hidden');
    });

    document.getElementById('btn-batal').addEventListener('click', () => formContainer.classList.add('hidden'));

    // Helper Toggle Role Fields
    function updateRoleVisibility(roleVal, guruEl, kelasEl, labelEl) {
        if (roleVal === 'guru_mapel') {
            guruEl.classList.remove('hidden');
            kelasEl.classList.add('hidden');
        } else if (roleVal === 'walas') {
            guruEl.classList.remove('hidden');
            kelasEl.classList.remove('hidden');
            labelEl.innerText = "Wali Kelas Binaan";
        } else if (roleVal === 'siswa') {
            guruEl.classList.add('hidden');
            kelasEl.classList.remove('hidden');
            labelEl.innerText = "Kelas Siswa";
        } else {
            guruEl.classList.add('hidden');
            kelasEl.classList.add('hidden');
        }
    }

    // Dynamic Form Tambah Manual
    const selectRole = document.getElementById('u-role');
    selectRole.addEventListener('change', (e) => {
        updateRoleVisibility(
            e.target.value,
            document.getElementById('wrapper-guru'),
            document.getElementById('wrapper-kelas-wali'),
            document.getElementById('label-kelas')
        );
    });

    // Dynamic Form Edit Modal
    const editRoleSelect = document.getElementById('edit-role');
    editRoleSelect.addEventListener('change', (e) => {
        updateRoleVisibility(
            e.target.value,
            document.getElementById('edit-wrapper-guru'),
            document.getElementById('edit-wrapper-kelas'),
            document.getElementById('edit-label-kelas')
        );
    });

    // Submit Create Manual
    document.getElementById('form-tambah-user').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errDiv = document.getElementById('form-error');
        errDiv.classList.add('hidden');

        const nama = document.getElementById('u-nama').value;
        const email = document.getElementById('u-email').value;
        const password = document.getElementById('u-password').value;
        const role = selectRole.value;
        const mataPelajaran = document.getElementById('u-mapel').value;
        const kelasAjar = document.getElementById('u-kelas-ajar').value;
        const kelas = document.getElementById('u-kelas').value;

        const { data: sessionData } = await supabase.auth.getSession();
        const adminSession = sessionData?.session;

        const { data: authData, error: authError } = await supabase.auth.signUp({ email, password });

        if (adminSession) {
            await supabase.auth.setSession({
                access_token: adminSession.access_token,
                refresh_token: adminSession.refresh_token
            });
        }

        if (authError) {
            errDiv.innerText = "Gagal membuat akun: " + authError.message;
            errDiv.classList.remove('hidden');
            return;
        }

        const { error: profileError } = await supabase.from('profiles').insert([{
            id: authData.user?.id,
            nama: nama.trim(),
            role: role,
            mata_pelajaran: (role === 'guru_mapel' || role === 'walas') ? mataPelajaran.trim() : null,
            kelas_ajar: (role === 'guru_mapel' || role === 'walas') ? kelasAjar.trim() : null,
            kelas: (role === 'siswa' || role === 'walas') ? kelas.trim() : null
        }]);

        if (profileError) {
            errDiv.innerText = "Gagal menyimpan profil: " + profileError.message;
            errDiv.classList.remove('hidden');
        } else {
            alert('Akun berhasil dibuat!');
            document.getElementById('form-tambah-user').reset();
            formContainer.classList.add('hidden');
            await loadDaftarUser(currentUser);
        }
    });

    // Submit Import Excel
    document.getElementById('form-import').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fileInput = document.getElementById('file-excel');
        const errDiv = document.getElementById('import-error');
        const succDiv = document.getElementById('import-success');
        const btnProses = document.getElementById('btn-proses');

        errDiv.classList.add('hidden');
        succDiv.classList.add('hidden');

        if (!fileInput.files || fileInput.files.length === 0) return;

        const file = fileInput.files[0];
        const reader = new FileReader();

        btnProses.innerText = "Memproses Akun...";
        btnProses.disabled = true;

        reader.onload = async function (e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

                if (!rows || rows.length === 0) throw new Error("File Excel kosong.");

                const { data: sessionData } = await supabase.auth.getSession();
                const adminSession = sessionData?.session;

                let sukses = 0, gagal = 0;
                for (let row of rows) {
                    const nama = row.nama || row.Nama;
                    const email = row.email || row.Email;
                    const password = row.password || row.Password;
                    const role = row.role || row.Role;
                    const kelas = row.kelas || row.Kelas || null;
                    const mataPelajaran = row.mata_pelajaran || row.MataPelajaran || row.mapel || null;
                    const kelasAjar = row.kelas_ajar || row.KelasAjar || null;

                    if (!email || !password || !role || !nama) { gagal++; continue; }

                    await new Promise(resolve => setTimeout(resolve, 3000));

                    const { data: authData, error: authErr } = await supabase.auth.signUp({
                        email: String(email).trim(),
                        password: String(password).trim()
                    });

                    if (adminSession) {
                        await supabase.auth.setSession({
                            access_token: adminSession.access_token,
                            refresh_token: adminSession.refresh_token
                        });
                    }

                    if (authErr || !authData.user) {
                        console.log("Gagal auth:", authErr?.message, email);
                        gagal++;
                        continue;
                    }

                    const { error: profErr } = await supabase.from('profiles').insert([{
                        id: authData.user.id,
                        nama: String(nama).trim(),
                        role: String(role).trim(),
                        kelas: kelas && kelas !== 'undefined' ? String(kelas).trim() : null,
                        mata_pelajaran: mataPelajaran && mataPelajaran !== 'undefined' ? String(mataPelajaran).trim() : null,
                        kelas_ajar: kelasAjar && kelasAjar !== 'undefined' ? String(kelasAjar).trim() : null
                    }]);

                    if (profErr) gagal++; else sukses++;
                }

                succDiv.innerHTML = `Selesai! Berhasil mengimport <b>${sukses}</b> akun. Gagal: ${gagal}.`;
                succDiv.classList.remove('hidden');
                fileInput.value = '';
                await loadDaftarUser(currentUser);
            } catch (err) {
                errDiv.innerText = "Error: " + err.message;
                errDiv.classList.remove('hidden');
            } finally {
                btnProses.innerText = "Proses Import";
                btnProses.disabled = false;
            }
        };
        reader.readAsArrayBuffer(file);
    });

    // Event Modal Edit (Close & Submit Update)
    const modalEdit = document.getElementById('modal-edit');
    document.getElementById('btn-close-modal').addEventListener('click', () => modalEdit.classList.add('hidden'));
    document.getElementById('btn-batal-edit').addEventListener('click', () => modalEdit.classList.add('hidden'));

    document.getElementById('form-edit-user').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('edit-id').value;
        const nama = document.getElementById('edit-nama').value;
        const role = document.getElementById('edit-role').value;
        const mataPelajaran = document.getElementById('edit-mapel').value;
        const kelasAjar = document.getElementById('edit-kelas-ajar').value;
        const kelas = document.getElementById('edit-kelas').value;

        const { error } = await supabase.from('profiles').update({
            nama: nama.trim(),
            role: role,
            mata_pelajaran: (role === 'guru_mapel' || role === 'walas') ? mataPelajaran.trim() : null,
            kelas_ajar: (role === 'guru_mapel' || role === 'walas') ? kelasAjar.trim() : null,
            kelas: (role === 'siswa' || role === 'walas') ? kelas.trim() : null
        }).eq('id', id);

        if (error) {
            alert("Gagal memperbarui data: " + error.message);
        } else {
            modalEdit.classList.add('hidden');
            await loadDaftarUser(currentUser);
        }
    });

    // Event Pencarian & Filter
    document.getElementById('search-user').addEventListener('input', () => renderTableRows(currentUser));
    document.getElementById('filter-role').addEventListener('change', () => renderTableRows(currentUser));

    await loadDaftarUser(currentUser);
}

async function loadDaftarUser(currentUser) {
    const container = document.getElementById('tabel-user-container');
    if (!container) return;

    const { data: profiles, error } = await supabase
        .from('profiles')
        .select('*')
        .order('role', { ascending: true })
        .order('nama', { ascending: true });

    if (error) {
        container.innerHTML = `<p class="p-6 text-center text-red-500 text-sm">Gagal memuat data: ${error.message}</p>`;
        return;
    }

    allProfiles = profiles || [];
    renderTableRows(currentUser);
}

function renderTableRows(currentUser) {
    const container = document.getElementById('tabel-user-container');
    const searchQuery = (document.getElementById('search-user')?.value || '').toLowerCase();
    const roleFilter = document.getElementById('filter-role')?.value || 'all';

    const filtered = allProfiles.filter(p => {
        const matchRole = roleFilter === 'all' || p.role === roleFilter;
        const matchText = (p.nama || '').toLowerCase().includes(searchQuery) ||
                          (p.kelas || '').toLowerCase().includes(searchQuery) ||
                          (p.mata_pelajaran || '').toLowerCase().includes(searchQuery);
        return matchRole && matchText;
    });

    const countEl = document.getElementById('total-user-count');
    if (countEl) countEl.innerText = filtered.length;

    if (filtered.length === 0) {
        container.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Tidak ada pengguna yang sesuai kriteria.</p>`;
        return;
    }

    container.innerHTML = `
        <table class="w-full text-left border-collapse text-sm">
            <thead class="bg-slate-50 border-b">
                <tr>
                    <th class="p-3 font-semibold text-slate-600">Nama Lengkap</th>
                    <th class="p-3 font-semibold text-slate-600">Role</th>
                    <th class="p-3 font-semibold text-slate-600">Detail (Kelas / Mapel Ajar)</th>
                    <th class="p-3 font-semibold text-slate-600 text-right">Aksi</th>
                </tr>
            </thead>
            <tbody class="divide-y">
                ${filtered.map(p => {
                    let infoDetail = '-';
                    if (p.role === 'guru_mapel') {
                        infoDetail = `Mapel: <b>${p.mata_pelajaran || '-'}</b> | Mengajar: <b>${p.kelas_ajar || 'Semua Kelas'}</b>`;
                    } else if (p.role === 'walas') {
                        infoDetail = `Wali Kelas: <b>${p.kelas || '-'}</b> | Mapel: <b>${p.mata_pelajaran || '-'} (${p.kelas_ajar || '-'})</b>`;
                    } else if (p.role === 'siswa') {
                        infoDetail = `Kelas: <b>${p.kelas || '-'}</b>`;
                    }

                    const isSelf = p.id === currentUser.id;

                    return `
                        <tr class="hover:bg-slate-50/50">
                            <td class="p-3 font-medium text-slate-800">${p.nama}</td>
                            <td class="p-3">
                                <span class="px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                                    p.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                                    p.role === 'walas' ? 'bg-amber-100 text-amber-700' :
                                    p.role === 'guru_mapel' ? 'bg-blue-100 text-blue-700' :
                                    'bg-emerald-100 text-emerald-700'
                                }">${p.role.replace('_', ' ')}</span>
                            </td>
                            <td class="p-3 text-slate-600">${infoDetail}</td>
                            <td class="p-3 text-right space-x-1 whitespace-nowrap">
                                <button data-id="${p.id}" class="btn-edit bg-amber-50 text-amber-700 hover:bg-amber-100 px-2.5 py-1 rounded-md text-xs font-semibold transition">Edit</button>
                                ${!isSelf ? `<button data-id="${p.id}" data-nama="${p.nama}" class="btn-delete bg-red-50 text-red-600 hover:bg-red-100 px-2.5 py-1 rounded-md text-xs font-semibold transition">Hapus</button>` : ''}
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;

    // Pasang Event Listener tombol Edit
    container.querySelectorAll('.btn-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            const user = allProfiles.find(u => u.id === btn.dataset.id);
            if (!user) return;

            document.getElementById('edit-id').value = user.id;
            document.getElementById('edit-nama').value = user.nama || '';
            document.getElementById('edit-role').value = user.role || 'siswa';
            document.getElementById('edit-mapel').value = user.mata_pelajaran || '';
            document.getElementById('edit-kelas-ajar').value = user.kelas_ajar || '';
            document.getElementById('edit-kelas').value = user.kelas || '';

            // Trigger visibility sesuai role user yang diedit
            const guruEl = document.getElementById('edit-wrapper-guru');
            const kelasEl = document.getElementById('edit-wrapper-kelas');
            const labelEl = document.getElementById('edit-label-kelas');

            if (user.role === 'guru_mapel') {
                guruEl.classList.remove('hidden');
                kelasEl.classList.add('hidden');
            } else if (user.role === 'walas') {
                guruEl.classList.remove('hidden');
                kelasEl.classList.remove('hidden');
                labelEl.innerText = "Wali Kelas Binaan";
            } else if (user.role === 'siswa') {
                guruEl.classList.add('hidden');
                kelasEl.classList.remove('hidden');
                labelEl.innerText = "Kelas Siswa";
            } else {
                guruEl.classList.add('hidden');
                kelasEl.classList.add('hidden');
            }

            document.getElementById('modal-edit').classList.remove('hidden');
        });
    });

    // Pasang Event Listener tombol Hapus
    container.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', async () => {
            const userId = btn.dataset.id;
            const userNama = btn.dataset.nama;

            if (!confirm(`Yakin ingin menghapus akun "${userNama}" secara permanen?`)) return;

            // Panggil fungsi RPC SQL agar terhapus dari auth.users dan profiles
            const { error: rpcError } = await supabase.rpc('delete_user_by_admin', {
                target_user_id: userId
            });

            if (rpcError) {
                // Fallback jika RPC belum dibuat: hapus dari tabel profiles saja
                const { error: delError } = await supabase.from('profiles').delete().eq('id', userId);
                if (delError) {
                    alert("Gagal menghapus user: " + delError.message);
                    return;
                }
            }

            await loadDaftarUser(currentUser);
        });
    });
}