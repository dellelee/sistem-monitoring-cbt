import { supabase } from './supabaseClient.js';

let daftarTugasCache = [];
let manualSoalBuffer = [];
let pendingGambarUrl = '';

export async function renderCBTSideSiswa(container, currentUser) {
    await ensureXLSXLoaded();

    const isGuruOrAdmin = ['admin', 'guru_mapel', 'walas'].includes(currentUser.role);

    if (isGuruOrAdmin) {
        await renderGuruCBTView(container, currentUser);
    } else {
        await renderSiswaCBTView(container, currentUser);
    }
}

function ensureXLSXLoaded() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((resolve) => {
        const existing = document.querySelector('script[data-xlsx-loader="true"]');
        if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => resolve(), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        script.dataset.xlsxLoader = 'true';
        script.onload = () => resolve();
        script.onerror = () => resolve();
        document.head.appendChild(script);
    });
}

function normClass(val) {
    return String(val || '')
        .toLowerCase()
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function getAccessibleClasses(currentUser) {
    if (currentUser.role === 'admin') {
        const { data } = await supabase.from('profiles').select('kelas').eq('role', 'siswa');
        const setKelas = new Set((data || []).map(d => (d.kelas || '').trim()).filter(Boolean));
        return Array.from(setKelas).sort();
    }

    const allowed = new Set();
    if (currentUser.role === 'walas' && currentUser.kelas) {
        currentUser.kelas.split(',').forEach(k => { if (k.trim()) allowed.add(k.trim()); });
    }
    if (currentUser.kelas_ajar) {
        currentUser.kelas_ajar.split(',').forEach(k => { if (k.trim()) allowed.add(k.trim()); });
    }
    return Array.from(allowed);
}

// Helper upload gambar ke Supabase Storage bucket "soal-images"
async function uploadGambarSoal(file) {
    const ext = file.name.split('.').pop() || 'png';
    const fileName = `soal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filePath = `butir/${fileName}`;

    const { error } = await supabase.storage
        .from('soal-images')
        .upload(filePath, file, { cacheControl: '3600', upsert: false });

    if (error) {
        throw new Error('Gagal upload gambar: ' + error.message);
    }

    const { data } = supabase.storage.from('soal-images').getPublicUrl(filePath);
    return data.publicUrl;
}

// ============================================================================
// 1. TAMPILAN GURU / WALAS / ADMIN (PG, CHECKBOX, ESAI + GAMBAR + EXCEL + CRUD)
// ============================================================================
async function renderGuruCBTView(container, currentUser) {
    const accessibleClasses = await getAccessibleClasses(currentUser);
    const defaultMapel = currentUser.mata_pelajaran || '';
    manualSoalBuffer = [];
    pendingGambarUrl = '';

    container.innerHTML = `
        <div class="space-y-6">
            <div class="bg-white p-6 rounded-xl shadow-sm border flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h3 class="text-xl font-bold text-slate-800">Kelola Tugas, Ulangan & Quiz (Literasi & TKA)</h3>
                    <p class="text-sm text-slate-500">Mendukung gambar stimulus/soal, Pilihan Ganda, Checkbox, Esai, dan Import Excel.</p>
                </div>
                <button id="btn-download-template-soal" class="bg-slate-100 text-slate-700 border border-slate-200 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-200 transition">
                    ⬇ Template Excel Soal TKA
                </button>
            </div>

            <div id="panel-form-tugas" class="bg-white p-6 rounded-xl shadow-sm border space-y-5">
                <div class="flex justify-between items-center border-b pb-3">
                    <h4 id="form-tugas-title" class="text-base font-bold text-slate-800">Buat Paket Soal Literasi & TKA</h4>
                    <button type="button" id="btn-reset-form-tugas" class="hidden text-xs text-rose-600 font-semibold hover:underline">Batal Edit</button>
                </div>

                <form id="form-tugas" class="space-y-4">
                    <input type="hidden" id="edit-tugas-id" value="">

                    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div class="lg:col-span-2">
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Judul Paket Soal</label>
                            <input type="text" id="t-judul" required placeholder="Contoh: TKA Literasi & Grafik Data" class="w-full border p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        </div>

                        <div>
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Kategori</label>
                            <select id="t-kategori" class="w-full border p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                                <option value="individu">Tugas Individu</option>
                                <option value="kelompok">Tugas Kelompok</option>
                                <option value="ulangan_harian">Ulangan Harian (CBT)</option>
                                <option value="quiz">Quiz / Latihan TKA</option>
                            </select>
                        </div>

                        <div>
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Target Kelas</label>
                            <select id="t-kelas" required class="w-full border p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                                ${accessibleClasses.length > 0
                                    ? accessibleClasses.map(k => `<option value="${k}">${k}</option>`).join('')
                                    : `<option value="Semua Kelas">Semua Kelas</option>`}
                                ${currentUser.role === 'admin' ? `<option value="Semua Kelas">Semua Kelas</option>` : ''}
                            </select>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Mata Pelajaran</label>
                            <input type="text" id="t-mapel" value="${defaultMapel}" required placeholder="Contoh: Bahasa Indonesia / Matematika" class="w-full border p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        </div>
                        <div>
                            <label class="block text-xs font-bold uppercase text-slate-500 mb-1">Instruksi / Petunjuk Pengerjaan</label>
                            <input type="text" id="t-deskripsi" placeholder="Contoh: Perhatikan gambar dan bacaan sebelum menjawab." class="w-full border p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500">
                        </div>
                    </div>

                    <div class="border rounded-xl p-4 bg-slate-50 space-y-4">
                        <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b pb-3">
                            <div>
                                <h5 class="text-sm font-bold text-slate-800">Daftar Butir Soal (<span id="jumlah-soal-badge">0</span> Soal)</h5>
                                <p class="text-xs text-slate-500">Bisa menyisipkan gambar per soal, pilih tipe PG / Checkbox / Esai, atau import Excel.</p>
                            </div>
                            <div class="flex gap-2">
                                <button type="button" id="btn-tab-soal-manual" class="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold">+ Input Soal Manual</button>
                                <button type="button" id="btn-tab-soal-excel" class="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold">📁 Import Soal Excel</button>
                            </div>
                        </div>

                        <div id="box-soal-manual" class="bg-white p-4 rounded-xl border space-y-3">
                            <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
                                <div>
                                    <label class="block text-xs font-semibold text-slate-600 mb-1">Tipe Soal</label>
                                    <select id="s-tipe" class="w-full border p-2 rounded-lg text-sm bg-white font-medium">
                                        <option value="pg">Pilihan Ganda (1 Jawaban)</option>
                                        <option value="checkbox">Checkbox (Multi Jawaban)</option>
                                        <option value="esai">Esai / Uraian Literasi</option>
                                    </select>
                                </div>
                                <div class="md:col-span-3">
                                    <label class="block text-xs font-semibold text-slate-600 mb-1">Teks Literasi / Stimulus (Opsional)</label>
                                    <textarea id="s-stimulus" rows="2" placeholder="Tempelkan cuplikan bacaan atau konteks kasus literasi di sini..." class="w-full border p-2 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"></textarea>
                                </div>
                            </div>

                            <div class="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 space-y-2">
                                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <label class="text-xs font-semibold text-slate-700">Gambar Soal / Grafik / Poster (Opsional, JPG/PNG/WEBP)</label>
                                    <input type="file" id="s-gambar-file" accept="image/*" class="text-xs bg-white border rounded-lg p-1.5">
                                </div>
                                <div id="s-gambar-status" class="text-xs text-slate-500"></div>
                                <div id="s-gambar-preview-box" class="hidden items-center gap-3 pt-1">
                                    <img id="s-gambar-preview-img" src="" alt="Preview Soal" class="h-24 w-auto rounded-lg border object-contain bg-white p-1">
                                    <button type="button" id="btn-hapus-gambar-soal" class="text-xs text-rose-600 font-semibold hover:underline">Hapus Gambar</button>
                                </div>
                            </div>

                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">Pertanyaan / Butir Soal</label>
                                <textarea id="s-pertanyaan" rows="2" placeholder="Tulis pertanyaan berbasis analisis/literasi/gambar..." class="w-full border p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"></textarea>
                            </div>

                            <div id="wrapper-opsi-pilihan" class="space-y-3 pt-1">
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <input type="text" id="s-opsi-a" placeholder="Pilihan A" class="border p-2 rounded-lg text-xs">
                                    <input type="text" id="s-opsi-b" placeholder="Pilihan B" class="border p-2 rounded-lg text-xs">
                                    <input type="text" id="s-opsi-c" placeholder="Pilihan C" class="border p-2 rounded-lg text-xs">
                                    <input type="text" id="s-opsi-d" placeholder="Pilihan D" class="border p-2 rounded-lg text-xs">
                                </div>

                                <div id="kunci-pg-box" class="flex flex-wrap items-center gap-3 text-xs bg-emerald-50/70 p-2.5 rounded-lg border border-emerald-200">
                                    <span class="font-bold text-emerald-800">Kunci Jawaban Benar (PG):</span>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="kunci_pg" value="A" checked> A</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="kunci_pg" value="B"> B</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="kunci_pg" value="C"> C</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="radio" name="kunci_pg" value="D"> D</label>
                                </div>

                                <div id="kunci-checkbox-box" class="hidden flex-wrap items-center gap-3 text-xs bg-amber-50/80 p-2.5 rounded-lg border border-amber-200">
                                    <span class="font-bold text-amber-800">Kunci Jawaban Benar (Bisa Lebih dari 1):</span>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" class="chk-kunci-opt" value="A"> A</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" class="chk-kunci-opt" value="B"> B</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" class="chk-kunci-opt" value="C"> C</label>
                                    <label class="inline-flex items-center gap-1 cursor-pointer"><input type="checkbox" class="chk-kunci-opt" value="D"> D</label>
                                </div>
                            </div>

                            <div class="flex justify-end">
                                <button type="button" id="btn-tambah-butir-soal" class="bg-slate-800 text-white px-4 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-900 transition">
                                    + Tambahkan ke Daftar Soal
                                </button>
                            </div>
                        </div>

                        <div id="box-soal-excel" class="hidden bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 space-y-3">
                            <p class="text-xs text-emerald-800">
                                Kolom Excel: <code class="bg-white px-1 rounded">stimulus</code>, <code class="bg-white px-1 rounded">pertanyaan</code>, <code class="bg-white px-1 rounded">tipe</code> (<code>pg</code> / <code>checkbox</code> / <code>esai</code>), <code class="bg-white px-1 rounded">opsi_a</code>, <code class="bg-white px-1 rounded">opsi_b</code>, <code class="bg-white px-1 rounded">opsi_c</code>, <code class="bg-white px-1 rounded">opsi_d</code>, <code class="bg-white px-1 rounded">kunci</code>, <code class="bg-white px-1 rounded">gambar_url</code> (opsional).
                            </p>
                            <div class="flex flex-col sm:flex-row gap-2 items-center">
                                <input type="file" id="file-excel-soal" accept=".xlsx, .xls, .csv" class="w-full border p-2 rounded-lg text-xs bg-white">
                                <button type="button" id="btn-muat-excel-soal" class="w-full sm:w-auto bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-emerald-700 whitespace-nowrap">
                                    Muat Soal dari Excel
                                </button>
                            </div>
                        </div>

                        <div id="preview-daftar-soal" class="space-y-2 max-h-80 overflow-y-auto">
                            <p class="text-xs text-slate-400 text-center py-3">Belum ada butir soal ditambahkan.</p>
                        </div>
                    </div>

                    <div class="flex justify-end gap-2 pt-2">
                        <button type="submit" id="btn-submit-tugas" class="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-blue-700 transition">
                            Publikasikan Paket Soal
                        </button>
                    </div>
                </form>
            </div>

            <div class="bg-white p-6 rounded-xl shadow-sm border space-y-4">
                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <h4 class="text-base font-bold text-slate-800">Daftar Paket Soal Terpublikasi</h4>
                    <select id="filter-kategori-guru" class="border px-3 py-1.5 rounded-lg text-xs bg-white">
                        <option value="all">Semua Kategori</option>
                        <option value="individu">Tugas Individu</option>
                        <option value="kelompok">Tugas Kelompok</option>
                        <option value="ulangan_harian">Ulangan Harian (CBT)</option>
                        <option value="quiz">Quiz / Latihan TKA</option>
                    </select>
                </div>
                <div id="tabel-tugas-guru" class="overflow-x-auto border rounded-xl">
                    <p class="p-6 text-center text-slate-400 text-sm">Memuat daftar paket...</p>
                </div>
            </div>
        </div>
    `;

    document.getElementById('s-gambar-file').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const statusEl = document.getElementById('s-gambar-status');
        const previewBox = document.getElementById('s-gambar-preview-box');
        const previewImg = document.getElementById('s-gambar-preview-img');

        if (!file) return;

        if (!file.type.startsWith('image/')) {
            alert('File harus berupa gambar (JPG, PNG, WEBP, dll).');
            e.target.value = '';
            return;
        }

        if (file.size > 3 * 1024 * 1024) {
            alert('Ukuran gambar maksimal 3 MB agar cepat dimuat siswa.');
            e.target.value = '';
            return;
        }

        statusEl.textContent = 'Mengupload gambar ke storage...';
        statusEl.className = 'text-xs text-blue-600 font-medium';

        try {
            const url = await uploadGambarSoal(file);
            pendingGambarUrl = url;
            previewImg.src = url;
            previewBox.classList.remove('hidden');
            previewBox.classList.add('flex');
            statusEl.textContent = 'Gambar berhasil diupload dan siap disematkan pada soal.';
            statusEl.className = 'text-xs text-emerald-700 font-semibold';
        } catch (err) {
            statusEl.textContent = err.message;
            statusEl.className = 'text-xs text-rose-600 font-semibold';
            e.target.value = '';
        }
    });

    document.getElementById('btn-hapus-gambar-soal').addEventListener('click', () => {
        resetGambarInput();
    });

    document.getElementById('s-tipe').addEventListener('change', (e) => {
        const tipe = e.target.value;
        const wrapperPilihan = document.getElementById('wrapper-opsi-pilihan');
        const kunciPGBox = document.getElementById('kunci-pg-box');
        const kunciCheckboxBox = document.getElementById('kunci-checkbox-box');

        if (tipe === 'esai') {
            wrapperPilihan.classList.add('hidden');
        } else {
            wrapperPilihan.classList.remove('hidden');
            if (tipe === 'pg') {
                kunciPGBox.classList.remove('hidden');
                kunciCheckboxBox.classList.add('hidden');
            } else {
                kunciPGBox.classList.add('hidden');
                kunciCheckboxBox.classList.remove('hidden');
                kunciCheckboxBox.classList.add('flex');
            }
        }
    });

    document.getElementById('btn-tab-soal-manual').addEventListener('click', () => {
        document.getElementById('box-soal-manual').classList.remove('hidden');
        document.getElementById('box-soal-excel').classList.add('hidden');
    });

    document.getElementById('btn-tab-soal-excel').addEventListener('click', () => {
        document.getElementById('box-soal-excel').classList.remove('hidden');
        document.getElementById('box-soal-manual').classList.add('hidden');
    });

    document.getElementById('btn-download-template-soal').addEventListener('click', async () => {
        await ensureXLSXLoaded();
        if (!window.XLSX) {
            alert('Gagal memuat library Excel. Periksa koneksi internet Anda.');
            return;
        }
        const sampleRows = [
            {
                stimulus: 'Perhatikan gambar grafik konsumsi air bersih selama 4 pekan berikut.',
                pertanyaan: 'Berdasarkan grafik tersebut, pada pekan keberapa pemakaian air paling tinggi?',
                tipe: 'pg',
                opsi_a: 'Pekan 1',
                opsi_b: 'Pekan 2',
                opsi_c: 'Pekan 3',
                opsi_d: 'Pekan 4',
                kunci: 'C',
                gambar_url: ''
            },
            {
                stimulus: 'Teks informasi mengenai penghematan energi listrik di sekolah.',
                pertanyaan: 'Centang tindakan yang tepat untuk menghemat energi listrik! (Bisa lebih dari satu)',
                tipe: 'checkbox',
                opsi_a: 'Mematikan lampu saat ruang kelas kosong',
                opsi_b: 'Menyalakan AC sepanjang malam tanpa penghuni',
                opsi_c: 'Mencabut charger setelah baterai penuh',
                opsi_d: 'Membuka pintu ruangan ber-AC terus-menerus',
                kunci: 'A,C',
                gambar_url: ''
            },
            {
                stimulus: 'Perhatikan poster kampanye anti-perundungan di sekolah.',
                pertanyaan: 'Jelaskan pesan utama dari poster tersebut dan langkah nyata yang dapat dilakukan siswa!',
                tipe: 'esai',
                opsi_a: '',
                opsi_b: '',
                opsi_c: '',
                opsi_d: '',
                kunci: '',
                gambar_url: ''
            }
        ];
        const ws = XLSX.utils.json_to_sheet(sampleRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Soal_TKA');
        XLSX.writeFile(wb, 'template_soal_literasi_tka.xlsx');
    });

    document.getElementById('btn-tambah-butir-soal').addEventListener('click', () => {
        const tipe = document.getElementById('s-tipe').value;
        const stimulus = document.getElementById('s-stimulus').value.trim();
        const pertanyaan = document.getElementById('s-pertanyaan').value.trim();

        if (!pertanyaan && !pendingGambarUrl) {
            alert('Tulis pertanyaan soal atau lampirkan gambar soal terlebih dahulu.');
            return;
        }

        const opsiA = document.getElementById('s-opsi-a').value.trim();
        const opsiB = document.getElementById('s-opsi-b').value.trim();
        const opsiC = document.getElementById('s-opsi-c').value.trim();
        const opsiD = document.getElementById('s-opsi-d').value.trim();

        let kunciVal = '';
        if (tipe === 'pg') {
            if (!opsiA || !opsiB) {
                alert('Minimal isi Pilihan A dan Pilihan B.');
                return;
            }
            kunciVal = document.querySelector('input[name="kunci_pg"]:checked')?.value || 'A';
        } else if (tipe === 'checkbox') {
            if (!opsiA || !opsiB) {
                alert('Minimal isi Pilihan A dan Pilihan B.');
                return;
            }
            const checkedKeys = Array.from(document.querySelectorAll('.chk-kunci-opt:checked')).map(c => c.value);
            if (checkedKeys.length === 0) {
                alert('Pilih minimal 1 kunci jawaban untuk soal Checkbox.');
                return;
            }
            kunciVal = checkedKeys.join(',');
        }

        manualSoalBuffer.push({
            stimulus,
            gambar_url: pendingGambarUrl,
            pertanyaan: pertanyaan || 'Perhatikan gambar soal di atas dan jawab dengan tepat.',
            tipe,
            opsi_a: tipe !== 'esai' ? opsiA : '',
            opsi_b: tipe !== 'esai' ? opsiB : '',
            opsi_c: tipe !== 'esai' ? opsiC : '',
            opsi_d: tipe !== 'esai' ? opsiD : '',
            kunci: kunciVal
        });

        document.getElementById('s-stimulus').value = '';
        document.getElementById('s-pertanyaan').value = '';
        document.getElementById('s-opsi-a').value = '';
        document.getElementById('s-opsi-b').value = '';
        document.getElementById('s-opsi-c').value = '';
        document.getElementById('s-opsi-d').value = '';
        document.querySelectorAll('.chk-kunci-opt').forEach(c => { c.checked = false; });
        resetGambarInput();

        renderPreviewBufferSoal();
    });

    document.getElementById('btn-muat-excel-soal').addEventListener('click', async () => {
        await ensureXLSXLoaded();
        if (!window.XLSX) {
            alert('Gagal memuat library Excel.');
            return;
        }
        const fileInput = document.getElementById('file-excel-soal');
        if (!fileInput.files || fileInput.files.length === 0) {
            alert('Pilih file Excel soal terlebih dahulu.');
            return;
        }

        const reader = new FileReader();
        reader.onload = function (ev) {
            try {
                const data = new Uint8Array(ev.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

                if (!rows || rows.length === 0) {
                    alert('File Excel kosong.');
                    return;
                }

                let added = 0;
                rows.forEach(r => {
                    const p = String(r.pertanyaan || r.Pertanyaan || '').trim();
                    const imgUrl = String(r.gambar_url || r.GambarUrl || '').trim();
                    if (!p && !imgUrl) return;

                    let rawTipe = String(r.tipe || r.Tipe || 'pg').toLowerCase().trim();
                    if (!['pg', 'checkbox', 'esai'].includes(rawTipe)) rawTipe = 'pg';

                    const kunciClean = String(r.kunci || r.Kunci || '')
                        .toUpperCase()
                        .replace(/\s+/g, '');

                    manualSoalBuffer.push({
                        stimulus: String(r.stimulus || r.Stimulus || '').trim(),
                        gambar_url: imgUrl,
                        pertanyaan: p || 'Perhatikan gambar soal dan jawab dengan tepat.',
                        tipe: rawTipe,
                        opsi_a: rawTipe !== 'esai' ? String(r.opsi_a || r.OpsiA || '').trim() : '',
                        opsi_b: rawTipe !== 'esai' ? String(r.opsi_b || r.OpsiB || '').trim() : '',
                        opsi_c: rawTipe !== 'esai' ? String(r.opsi_c || r.OpsiC || '').trim() : '',
                        opsi_d: rawTipe !== 'esai' ? String(r.opsi_d || r.OpsiD || '').trim() : '',
                        kunci: rawTipe !== 'esai' ? kunciClean : ''
                    });
                    added++;
                });

                fileInput.value = '';
                renderPreviewBufferSoal();
                alert(`Berhasil memuat ${added} butir soal dari Excel!`);
            } catch (err) {
                alert('Gagal membaca file Excel: ' + err.message);
            }
        };
        reader.readAsArrayBuffer(fileInput.files[0]);
    });

    document.getElementById('btn-reset-form-tugas').addEventListener('click', () => {
        resetFormTugas(defaultMapel);
    });

    document.getElementById('form-tugas').addEventListener('submit', async (e) => {
        e.preventDefault();
        const editId = document.getElementById('edit-tugas-id').value;
        const btnSubmit = document.getElementById('btn-submit-tugas');

        const payload = {
            judul: document.getElementById('t-judul').value.trim(),
            kategori: document.getElementById('t-kategori').value,
            kelas: document.getElementById('t-kelas').value,
            mata_pelajaran: document.getElementById('t-mapel').value.trim(),
            deskripsi: document.getElementById('t-deskripsi').value.trim(),
            soal_list: manualSoalBuffer,
            pembuat_id: currentUser.id
        };

        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Menyimpan...';

        const { error } = editId
            ? await supabase.from('tugas').update(payload).eq('id', editId)
            : await supabase.from('tugas').insert([payload]);

        btnSubmit.disabled = false;
        btnSubmit.textContent = editId ? 'Simpan Perubahan' : 'Publikasikan Paket Soal';

        if (error) {
            alert('Gagal menyimpan: ' + error.message);
        } else {
            alert(editId ? 'Paket soal berhasil diperbarui!' : 'Paket soal berhasil dipublikasikan!');
            resetFormTugas(defaultMapel);
            await loadDaftarTugasGuru(currentUser);
        }
    });

    document.getElementById('filter-kategori-guru').addEventListener('change', () => {
        renderTabelTugasGuru(currentUser);
    });

    await loadDaftarTugasGuru(currentUser);
}

function resetGambarInput() {
    pendingGambarUrl = '';
    const fileInput = document.getElementById('s-gambar-file');
    const previewBox = document.getElementById('s-gambar-preview-box');
    const previewImg = document.getElementById('s-gambar-preview-img');
    const statusEl = document.getElementById('s-gambar-status');

    if (fileInput) fileInput.value = '';
    if (previewImg) previewImg.src = '';
    if (previewBox) {
        previewBox.classList.add('hidden');
        previewBox.classList.remove('flex');
    }
    if (statusEl) {
        statusEl.textContent = '';
    }
}

function resetFormTugas(defaultMapel) {
    document.getElementById('edit-tugas-id').value = '';
    document.getElementById('form-tugas').reset();
    document.getElementById('t-mapel').value = defaultMapel;
    document.getElementById('form-tugas-title').textContent = 'Buat Paket Soal Literasi & TKA';
    document.getElementById('btn-submit-tugas').textContent = 'Publikasikan Paket Soal';
    document.getElementById('btn-reset-form-tugas').classList.add('hidden');
    manualSoalBuffer = [];
    resetGambarInput();
    renderPreviewBufferSoal();
}

function renderPreviewBufferSoal() {
    const badge = document.getElementById('jumlah-soal-badge');
    const container = document.getElementById('preview-daftar-soal');
    if (badge) badge.textContent = manualSoalBuffer.length;
    if (!container) return;

    if (manualSoalBuffer.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">Belum ada butir soal ditambahkan.</p>`;
        return;
    }

    const tipeLabel = {
        pg: 'Pilihan Ganda',
        checkbox: 'Checkbox',
        esai: 'Esai'
    };

    container.innerHTML = manualSoalBuffer.map((s, idx) => `
        <div class="bg-white p-3 rounded-lg border flex justify-between items-start gap-3 text-xs">
            <div class="space-y-1.5">
                <div class="font-bold text-slate-800">
                    ${idx + 1}. ${s.pertanyaan}
                    <span class="ml-1.5 px-2 py-0.5 rounded bg-blue-50 text-blue-700 uppercase text-[10px]">${tipeLabel[s.tipe] || s.tipe}</span>
                </div>
                ${s.gambar_url ? `
                    <div>
                        <img src="${s.gambar_url}" alt="Gambar Soal ${idx + 1}" class="h-24 w-auto rounded-lg border object-contain bg-slate-50 p-1">
                    </div>
                ` : ''}
                ${s.stimulus ? `<div class="text-slate-500 italic bg-slate-50 p-2 rounded border-l-2 border-slate-300">Stimulus: "${s.stimulus}"</div>` : ''}
                ${s.tipe !== 'esai' ? `
                    <div class="text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        <span>A. ${s.opsi_a}</span>
                        <span>B. ${s.opsi_b}</span>
                        ${s.opsi_c ? `<span>C. ${s.opsi_c}</span>` : ''}
                        ${s.opsi_d ? `<span>D. ${s.opsi_d}</span>` : ''}
                        <span class="font-bold text-emerald-700">Kunci: ${s.kunci}</span>
                    </div>
                ` : ''}
            </div>
            <button type="button" data-idx="${idx}" class="btn-hapus-butir text-rose-600 hover:underline font-semibold shrink-0">Hapus</button>
        </div>
    `).join('');

    container.querySelectorAll('.btn-hapus-butir').forEach(btn => {
        btn.addEventListener('click', () => {
            manualSoalBuffer.splice(parseInt(btn.dataset.idx, 10), 1);
            renderPreviewBufferSoal();
        });
    });
}

async function loadDaftarTugasGuru(currentUser) {
    const tabelEl = document.getElementById('tabel-tugas-guru');
    if (!tabelEl) return;

    let query = supabase.from('tugas').select('*').order('id', { ascending: false });
    if (currentUser.role !== 'admin' && currentUser.id) {
        query = query.eq('pembuat_id', currentUser.id);
    }

    const { data, error } = await query;
    if (error) {
        tabelEl.innerHTML = `<p class="p-6 text-center text-red-500 text-sm">Gagal memuat data: ${error.message}</p>`;
        return;
    }

    daftarTugasCache = data || [];
    renderTabelTugasGuru(currentUser);
}

function renderTabelTugasGuru(currentUser) {
    const tabelEl = document.getElementById('tabel-tugas-guru');
    const katFilter = document.getElementById('filter-kategori-guru')?.value || 'all';
    const filtered = daftarTugasCache.filter(t => katFilter === 'all' || t.kategori === katFilter);

    if (filtered.length === 0) {
        tabelEl.innerHTML = `<p class="p-6 text-center text-slate-400 text-sm">Belum ada paket soal yang dibuat.</p>`;
        return;
    }

    tabelEl.innerHTML = `
        <table class="w-full text-left border-collapse text-sm">
            <thead class="bg-slate-50 border-b">
                <tr>
                    <th class="p-3 font-semibold text-slate-600">Judul Paket</th>
                    <th class="p-3 font-semibold text-slate-600">Kategori</th>
                    <th class="p-3 font-semibold text-slate-600">Mapel & Kelas</th>
                    <th class="p-3 font-semibold text-slate-600 text-center">Jumlah Soal</th>
                    <th class="p-3 font-semibold text-slate-600 text-right">Aksi</th>
                </tr>
            </thead>
            <tbody class="divide-y">
                ${filtered.map(t => {
                    const jmlSoal = Array.isArray(t.soal_list) ? t.soal_list.length : 0;
                    return `
                        <tr class="hover:bg-slate-50/60">
                            <td class="p-3">
                                <div class="font-bold text-slate-800">${t.judul}</div>
                                <div class="text-xs text-slate-400 truncate max-w-xs">${t.deskripsi || '-'}</div>
                            </td>
                            <td class="p-3">
                                <span class="px-2.5 py-1 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">${t.kategori.replace('_', ' ')}</span>
                            </td>
                            <td class="p-3 text-xs">
                                <div class="font-semibold text-slate-700">${t.mata_pelajaran || 'Umum'}</div>
                                <div class="text-slate-500">Target: ${t.kelas || 'Semua Kelas'}</div>
                            </td>
                            <td class="p-3 text-center font-semibold text-slate-700">${jmlSoal} Butir</td>
                            <td class="p-3 text-right space-x-1 whitespace-nowrap">
                                <button data-id="${t.id}" class="btn-edit-tugas bg-amber-50 text-amber-700 hover:bg-amber-100 px-2.5 py-1 rounded-md text-xs font-semibold">Edit</button>
                                <button data-id="${t.id}" data-judul="${t.judul}" class="btn-hapus-tugas bg-rose-50 text-rose-600 hover:bg-rose-100 px-2.5 py-1 rounded-md text-xs font-semibold">Hapus</button>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;

    tabelEl.querySelectorAll('.btn-edit-tugas').forEach(btn => {
        btn.addEventListener('click', () => {
            const item = daftarTugasCache.find(x => String(x.id) === String(btn.dataset.id));
            if (!item) return;

            document.getElementById('edit-tugas-id').value = item.id;
            document.getElementById('t-judul').value = item.judul || '';
            document.getElementById('t-kategori').value = item.kategori || 'individu';
            if (item.kelas) document.getElementById('t-kelas').value = item.kelas;
            document.getElementById('t-mapel').value = item.mata_pelajaran || '';
            document.getElementById('t-deskripsi').value = item.deskripsi || '';

            manualSoalBuffer = Array.isArray(item.soal_list) ? JSON.parse(JSON.stringify(item.soal_list)) : [];
            renderPreviewBufferSoal();

            document.getElementById('form-tugas-title').textContent = `Edit Paket: ${item.judul}`;
            document.getElementById('btn-submit-tugas').textContent = 'Simpan Perubahan';
            document.getElementById('btn-reset-form-tugas').classList.remove('hidden');
            document.getElementById('panel-form-tugas').scrollIntoView({ behavior: 'smooth' });
        });
    });

    tabelEl.querySelectorAll('.btn-hapus-tugas').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirm(`Hapus paket "${btn.dataset.judul}"?`)) return;
            const { error } = await supabase.from('tugas').delete().eq('id', btn.dataset.id);
            if (error) alert('Gagal menghapus: ' + error.message);
            else await loadDaftarTugasGuru(currentUser);
        });
    });
}

// ============================================================================
// 2. TAMPILAN SISWA: DAFTAR TUGAS & RUANG UJIAN CBT (PER HALAMAN / NEXT-PREV)
// ============================================================================
async function renderSiswaCBTView(container, currentUser) {
    container.innerHTML = `
        <div class="bg-white p-6 rounded-xl shadow-sm border">
            <p class="text-sm text-slate-500">Memuat daftar tugas, ulangan harian, dan quiz untuk kelas Anda...</p>
        </div>
    `;

    const { data: semuaTugas, error } = await supabase
        .from('tugas')
        .select('*')
        .order('id', { ascending: false });

    if (error) {
        container.innerHTML = `
            <div class="bg-white p-6 rounded-xl shadow-sm border border-rose-200 text-rose-600 text-sm">
                Gagal memuat soal dari server: ${error.message}
            </div>
        `;
        return;
    }

    const siswaKelasNorm = normClass(currentUser.kelas);
    const daftarTugas = (semuaTugas || []).filter(t => {
        const targetNorm = normClass(t.kelas);
        if (!targetNorm || targetNorm === 'semua kelas') return true;
        if (!siswaKelasNorm) return true;
        return targetNorm === siswaKelasNorm;
    });

    const { data: nilaiSiswa } = await supabase
        .from('nilai')
        .select('tugas_id, skor, status_pengerjaan, pelanggaran_tab')
        .eq('siswa_id', currentUser.id);

    const nilaiMap = new Map((nilaiSiswa || []).map(n => [String(n.tugas_id), n]));

    container.innerHTML = `
        <div class="space-y-6">
            <div id="panel-list-tugas-siswa" class="bg-white p-6 rounded-xl shadow-sm border">
                <h3 class="text-lg font-bold mb-1 text-slate-800">Daftar Tugas, Ulangan Harian & Quiz (TKA)</h3>
                <p class="text-sm text-slate-500 mb-4">Kelas: <b>${currentUser.kelas || '-'}</b>. Soal ditampilkan satu per satu per halaman dengan sistem anti-cheat.</p>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4" id="list-tugas-siswa"></div>
            </div>
            <div id="cbt-workspace" class="hidden bg-white p-6 rounded-xl shadow-sm border border-amber-300"></div>
        </div>
    `;

    const listDiv = document.getElementById('list-tugas-siswa');
    if (daftarTugas.length === 0) {
        listDiv.innerHTML = `<p class="text-slate-400 text-sm">Belum ada paket soal untuk kelas <b>${currentUser.kelas || '-'}</b> saat ini.</p>`;
        return;
    }

    daftarTugas.forEach(tugas => {
        let badgeColor = 'bg-blue-100 text-blue-700';
        if (tugas.kategori === 'ulangan_harian') badgeColor = 'bg-rose-100 text-rose-700';
        else if (tugas.kategori === 'kelompok') badgeColor = 'bg-purple-100 text-purple-700';
        else if (tugas.kategori === 'quiz') badgeColor = 'bg-amber-100 text-amber-700';

        const jumlahButir = Array.isArray(tugas.soal_list) ? tugas.soal_list.length : 0;
        const riwayat = nilaiMap.get(String(tugas.id));
        const sudahSelesai = riwayat?.status_pengerjaan === 'Selesai';
        const sedangDikerjakan = riwayat?.status_pengerjaan === 'Sedang Mengerjakan';
        const terblokir = riwayat?.status_pengerjaan === 'Diskors/Diblokir';

        listDiv.innerHTML += `
            <div class="border p-4 rounded-xl flex flex-col justify-between gap-4 hover:border-blue-400 transition">
                <div>
                    <div class="flex justify-between items-center gap-2">
                        <span class="text-xs uppercase font-bold px-2.5 py-1 rounded-full ${badgeColor}">${tugas.kategori.replace('_', ' ')}</span>
                        <span class="text-xs font-semibold text-slate-500">${tugas.mata_pelajaran || 'Umum'} • ${jumlahButir} Soal</span>
                    </div>
                    <h4 class="font-bold text-base mt-2 text-slate-800">${tugas.judul}</h4>
                    <p class="text-sm text-slate-500 mt-1">${tugas.deskripsi || 'Kerjakan soal dengan teliti.'}</p>
                    ${riwayat ? `
                        <div class="mt-2 text-xs font-semibold ${terblokir ? 'text-rose-600' : 'text-emerald-700'}">
                            Status: ${riwayat.status_pengerjaan || 'Sedang Mengerjakan'}${riwayat.skor !== null && riwayat.skor !== undefined ? ` • Skor: ${riwayat.skor}` : ''}
                        </div>
                    ` : ''}
                </div>
                ${(sudahSelesai || terblokir) ? `
                    <button disabled class="${terblokir ? 'bg-rose-100 text-rose-600' : 'bg-slate-200 text-slate-600'} px-4 py-2 rounded-lg text-sm font-semibold cursor-not-allowed text-center">
                        ${terblokir ? 'Akses Ujian Diblokir' : 'Sudah Dikerjakan (Selesai)'}
                    </button>
                ` : `
                    <button data-id="${tugas.id}" class="btn-mulai bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition text-center">
                        ${sedangDikerjakan ? 'Lanjutkan Mengerjakan' : 'Kerjakan Sekarang'}
                    </button>
                `}
            </div>
        `;
    });

    listDiv.querySelectorAll('.btn-mulai').forEach(btn => {
        btn.addEventListener('click', () => {
            const tugasObj = daftarTugas.find(x => String(x.id) === String(btn.dataset.id));
            if (tugasObj) mulaiCBT(tugasObj, currentUser, container);
        });
    });
}

async function mulaiCBT(tugas, currentUser, rootContainer) {
    const listPanel = document.getElementById('panel-list-tugas-siswa');
    const workspace = document.getElementById('cbt-workspace');
    if (listPanel) listPanel.classList.add('hidden');
    workspace.classList.remove('hidden');
    workspace.scrollIntoView({ behavior: 'smooth' });

    const soalList = Array.isArray(tugas.soal_list) ? tugas.soal_list : [];
    const totalPages = soalList.length > 0 ? soalList.length : 1;
    let currentPage = 0;

    // Menyimpan jawaban sementara per indeks soal selama navigasi antar halaman
    const draftJawaban = {};
    let jawabanBebasText = '';

    let { data: existingNilai } = await supabase
        .from('nilai')
        .select('*')
        .eq('tugas_id', tugas.id)
        .eq('siswa_id', currentUser.id)
        .maybeSingle();

    // Muat draf jawaban sebelumnya jika siswa keluar dari web lalu membuka kembali
    if (existingNilai?.jawaban_siswa && typeof existingNilai.jawaban_siswa === 'object') {
        if (soalList.length > 0) {
            soalList.forEach((s, idx) => {
                const rawVal = existingNilai.jawaban_siswa[`soal_${idx + 1}`];
                if (rawVal !== undefined && rawVal !== null && String(rawVal) !== '') {
                    if (s.tipe === 'checkbox') {
                        draftJawaban[idx] = String(rawVal)
                            .split(',')
                            .map(v => v.trim().toUpperCase())
                            .filter(Boolean)
                            .sort();
                    } else {
                        draftJawaban[idx] = String(rawVal);
                    }
                }
            });
        } else if (existingNilai.jawaban_siswa.jawaban_bebas) {
            jawabanBebasText = String(existingNilai.jawaban_siswa.jawaban_bebas);
        }
    }

    let tabViolations = existingNilai ? (existingNilai.pelanggaran_tab || 0) : 0;
    let isFinishedOrExited = false;

    function saveCurrentPageAnswer() {
        if (soalList.length === 0) {
            const bebasEl = document.getElementById('jawab_bebas');
            if (bebasEl) jawabanBebasText = bebasEl.value;
            return;
        }

        const s = soalList[currentPage];
        if (!s) return;

        if (s.tipe === 'pg') {
            const checkedOpt = document.querySelector(`input[name="jawab_soal_active"]:checked`)?.value || '';
            draftJawaban[currentPage] = checkedOpt;
        } else if (s.tipe === 'checkbox') {
            const dipilih = Array.from(document.querySelectorAll(`input[name="jawab_chk_active"]:checked`))
                .map(el => el.value.toUpperCase())
                .sort();
            draftJawaban[currentPage] = dipilih;
        } else {
            const esaiEl = document.getElementById('jawab_esai_active');
            draftJawaban[currentPage] = esaiEl ? esaiEl.value : '';
        }
    }

    function buildJawabanDanSkor() {
        let totalObjektif = 0;
        let skorObjektif = 0;
        const jawabanRecord = {};

        if (soalList.length > 0) {
            soalList.forEach((itemSoal, idx) => {
                const ans = draftJawaban[idx];
                if (itemSoal.tipe === 'pg') {
                    totalObjektif++;
                    const pilihan = String(ans || '').trim().toUpperCase();
                    jawabanRecord[`soal_${idx + 1}`] = pilihan;
                    if (pilihan && pilihan === (itemSoal.kunci || '').trim().toUpperCase()) {
                        skorObjektif += 1;
                    }
                } else if (itemSoal.tipe === 'checkbox') {
                    totalObjektif++;
                    const dipilih = Array.isArray(ans)
                        ? ans.map(x => String(x).trim().toUpperCase()).sort()
                        : [];
                    const kunciArr = (itemSoal.kunci || '')
                        .split(',')
                        .map(k => k.trim().toUpperCase())
                        .filter(Boolean)
                        .sort();

                    jawabanRecord[`soal_${idx + 1}`] = dipilih.join(',');

                    if (dipilih.length === kunciArr.length && dipilih.every((val, i) => val === kunciArr[i])) {
                        skorObjektif += 1;
                    }
                } else {
                    jawabanRecord[`soal_${idx + 1}`] = String(ans || '');
                }
            });
        } else {
            jawabanRecord.jawaban_bebas = jawabanBebasText;
        }

        const skorAkhir = totalObjektif > 0 ? Math.round((skorObjektif / totalObjektif) * 100) : null;
        return { jawabanRecord, skorAkhir };
    }

    async function persistNilai(statusTarget, options = {}) {
        const { useKeepalive = false, calculateScore = true } = options;
        saveCurrentPageAnswer();

        const { jawabanRecord, skorAkhir } = buildJawabanDanSkor();
        const finalStatus = tabViolations >= 3
            ? 'Diskors/Diblokir'
            : (statusTarget || existingNilai?.status_pengerjaan || 'Sedang Mengerjakan');

        const nilaiPayload = {
            tugas_id: tugas.id,
            siswa_id: currentUser.id,
            jawaban_siswa: jawabanRecord,
            pelanggaran_tab: tabViolations,
            status_pengerjaan: finalStatus
        };

        if (calculateScore && finalStatus === 'Selesai') {
            nilaiPayload.skor = skorAkhir;
        } else if (existingNilai?.skor !== undefined && existingNilai?.skor !== null) {
            nilaiPayload.skor = existingNilai.skor;
        }

        // Mode keepalive saat menutup/meninggalkan halaman web agar request tidak mudah terputus
        if (useKeepalive && supabase?.supabaseUrl && supabase?.supabaseKey) {
            const headers = {
                'Content-Type': 'application/json',
                'apikey': supabase.supabaseKey,
                'Authorization': `Bearer ${supabase.supabaseKey}`,
                'Prefer': 'return=representation'
            };

            try {
                if (existingNilai?.id) {
                    const url = `${supabase.supabaseUrl}/rest/v1/nilai?id=eq.${encodeURIComponent(existingNilai.id)}`;
                    await fetch(url, {
                        method: 'PATCH',
                        headers,
                        body: JSON.stringify(nilaiPayload),
                        keepalive: true
                    });
                } else {
                    const url = `${supabase.supabaseUrl}/rest/v1/nilai`;
                    await fetch(url, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify([nilaiPayload]),
                        keepalive: true
                    });
                }
                return { error: null, skorAkhir };
            } catch (err) {
                return { error: err, skorAkhir };
            }
        }

        if (existingNilai?.id) {
            const { data, error } = await supabase
                .from('nilai')
                .update(nilaiPayload)
                .eq('id', existingNilai.id)
                .select('*')
                .maybeSingle();
            if (data) existingNilai = data;
            return { error, skorAkhir };
        }

        const { data: cekAda, error: cekErr } = await supabase
            .from('nilai')
            .select('*')
            .eq('tugas_id', tugas.id)
            .eq('siswa_id', currentUser.id)
            .maybeSingle();

        if (cekErr) return { error: cekErr, skorAkhir };

        if (cekAda?.id) {
            const { data, error } = await supabase
                .from('nilai')
                .update(nilaiPayload)
                .eq('id', cekAda.id)
                .select('*')
                .maybeSingle();
            if (data) existingNilai = data;
            return { error, skorAkhir };
        }

        const { data: inserted, error } = await supabase
            .from('nilai')
            .insert([nilaiPayload])
            .select('*')
            .maybeSingle();
        if (inserted) existingNilai = inserted;
        return { error, skorAkhir };
    }

    // Catat otomatis bahwa siswa sudah mulai mengerjakan saat klik "Kerjakan"
    if (!existingNilai) {
        await persistNilai('Sedang Mengerjakan', { calculateScore: false });
    }

    const cleanupListeners = () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageExit);
        window.removeEventListener('beforeunload', handlePageExit);
        workspace.onclick = null;
    };

    // Simpan otomatis jika siswa keluar dari web (sengaja tutup tab/browser atau tidak sengaja keluar)
    const handlePageExit = () => {
        if (isFinishedOrExited) return;
        persistNilai(existingNilai?.status_pengerjaan || 'Sedang Mengerjakan', {
            useKeepalive: true,
            calculateScore: false
        });
    };

    const handleVisibilityChange = async () => {
        if (isFinishedOrExited) return;
        if (document.hidden) {
            tabViolations++;
            const counterEl = document.getElementById('count-val');
            if (counterEl) counterEl.innerText = tabViolations;

            const statusBaru = tabViolations >= 3 ? 'Diskors/Diblokir' : 'Sedang Mengerjakan';
            await persistNilai(statusBaru, { calculateScore: false });

            if (tabViolations >= 3) {
                isFinishedOrExited = true;
                cleanupListeners();
                workspace.innerHTML = `
                    <div class="p-8 text-center space-y-4">
                        <h3 class="text-xl font-bold text-red-600">Ujian Telah Dikunci Otomatis</h3>
                        <p class="text-slate-600 text-sm">Sistem mendeteksi perpindahan tab melebihi batas toleransi (3 kali). Jawaban Anda sudah tersimpan.</p>
                        <button id="btn-kembali-terblokir" class="bg-slate-800 text-white px-5 py-2 rounded-lg text-sm font-semibold">Kembali ke Daftar Tugas</button>
                    </div>
                `;
                document.getElementById('btn-kembali-terblokir')?.addEventListener('click', () => {
                    renderSiswaCBTView(rootContainer, currentUser);
                });
            }
        }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    function isSoalAnswered(idx) {
        const val = draftJawaban[idx];
        if (Array.isArray(val)) return val.length > 0;
        return Boolean(val && String(val).trim().length > 0);
    }

    function renderCurrentPage() {
        const isLastPage = currentPage === totalPages - 1;
        const isFirstPage = currentPage === 0;
        const s = soalList[currentPage] || {};

        workspace.innerHTML = `
            <!-- Header Ujian -->
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4 mb-5">
                <div>
                    <span class="text-xs font-bold uppercase text-blue-600">${tugas.mata_pelajaran || 'Umum'}</span>
                    <h2 class="text-xl font-bold text-slate-800">${tugas.judul}</h2>
                    <p class="text-xs text-slate-500">Dilarang berpindah tab! Maksimal 3 kali peringatan. Progres otomatis tersimpan.</p>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg">
                        Halaman ${currentPage + 1} / ${totalPages}
                    </span>
                    <div id="warning-counter" class="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                        Tab: <span id="count-val">${tabViolations}</span> / 3
                    </div>
                </div>
            </div>

            <!-- Navigasi Nomor Soal Cepat (Simpel & Elegan) -->
            ${soalList.length > 1 ? `
                <div class="mb-5 pb-4 border-b">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <span class="text-xs font-bold uppercase tracking-wider text-slate-500">Nomor Soal</span>
                        <div class="flex items-center gap-3 text-[11px] text-slate-500">
                            <span class="inline-flex items-center gap-1"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#2563eb;"></i> Aktif</span>
                            <span class="inline-flex items-center gap-1"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#dcfce7;border:1px solid #4ade80;"></i> Terjawab</span>
                            <span class="inline-flex items-center gap-1"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#f8fafc;border:1px solid #cbd5e1;"></i> Belum</span>
                        </div>
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 6px; max-height: 116px; overflow-y: auto; padding: 2px;">
                        ${soalList.map((_, i) => {
                            const active = i === currentPage;
                            const answered = isSoalAnswered(i);

                            let inlineStyle = 'width: 34px; height: 34px; flex: 0 0 34px; border-radius: 8px; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all .15s ease;';
                            if (active) {
                                inlineStyle += 'background: #2563eb; color: #ffffff; border: 1px solid #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.2);';
                            } else if (answered) {
                                inlineStyle += 'background: #dcfce7; color: #166534; border: 1px solid #4ade80;';
                            } else {
                                inlineStyle += 'background: #f8fafc; color: #334155; border: 1px solid #cbd5e1;';
                            }

                            return `
                                <button type="button" class="btn-goto-soal" data-goto="${i}" style="${inlineStyle}" title="Soal ${i + 1}">
                                    ${i + 1}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            ` : ''}

            <!-- Konten Soal Halaman Ini -->
            <div id="area-butir-soal" class="space-y-4">
                ${soalList.length > 0 ? (() => {
                    const savedVal = draftJawaban[currentPage];
                    return `
                        <div class="p-5 rounded-xl border bg-slate-50/70 space-y-4">
                            ${s.stimulus ? `
                                <div class="p-3.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                                    <span class="font-bold uppercase text-[10px] text-amber-800 block mb-1">Teks / Stimulus Literasi</span>
                                    ${s.stimulus}
                                </div>
                            ` : ''}

                            ${s.gambar_url ? `
                                <div class="my-2">
                                    <img src="${s.gambar_url}" alt="Gambar Soal ${currentPage + 1}" class="max-h-80 w-auto rounded-xl border bg-white p-2 object-contain shadow-sm">
                                </div>
                            ` : ''}

                            <div class="flex items-start justify-between gap-2">
                                <p class="font-semibold text-slate-800 text-base leading-relaxed">${currentPage + 1}. ${s.pertanyaan || ''}</p>
                                <span class="text-[10px] font-bold uppercase px-2.5 py-1 rounded bg-slate-200 text-slate-700 shrink-0">
                                    ${s.tipe === 'checkbox' ? 'Pilih >1 (Checkbox)' : s.tipe === 'esai' ? 'Esai' : 'Pilihan Ganda'}
                                </span>
                            </div>

                            ${s.tipe === 'pg' ? `
                                <div class="space-y-2.5 text-sm">
                                    ${['A', 'B', 'C', 'D'].map(opt => {
                                        const teksOpsi = s[`opsi_${opt.toLowerCase()}`];
                                        if (!teksOpsi) return '';
                                        const isChecked = savedVal === opt ? 'checked' : '';
                                        return `
                                            <label class="flex items-center gap-3 p-3 rounded-lg bg-white border hover:border-blue-400 cursor-pointer transition">
                                                <input type="radio" name="jawab_soal_active" value="${opt}" ${isChecked} class="w-4 h-4 accent-blue-600">
                                                <span><b>${opt}.</b> ${teksOpsi}</span>
                                            </label>
                                        `;
                                    }).join('')}
                                </div>
                            ` : s.tipe === 'checkbox' ? `
                                <div class="space-y-2.5 text-sm">
                                    ${['A', 'B', 'C', 'D'].map(opt => {
                                        const teksOpsi = s[`opsi_${opt.toLowerCase()}`];
                                        if (!teksOpsi) return '';
                                        const isChecked = Array.isArray(savedVal) && savedVal.includes(opt) ? 'checked' : '';
                                        return `
                                            <label class="flex items-center gap-3 p-3 rounded-lg bg-white border hover:border-amber-500 cursor-pointer transition">
                                                <input type="checkbox" name="jawab_chk_active" value="${opt}" ${isChecked} class="w-4 h-4 accent-amber-600 rounded">
                                                <span><b>${opt}.</b> ${teksOpsi}</span>
                                            </label>
                                        `;
                                    }).join('')}
                                </div>
                            ` : `
                                <textarea id="jawab_esai_active" rows="4" class="w-full border bg-white p-3 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" placeholder="Tulis jawaban esai Anda di sini...">${savedVal || ''}</textarea>
                            `}
                        </div>
                    `;
                })() : `
                    <div class="space-y-3">
                        <p class="font-medium text-slate-700 text-sm">${tugas.deskripsi || 'Tulis jawaban tugas Anda pada kolom di bawah ini:'}</p>
                        <textarea id="jawab_bebas" rows="5" class="w-full border p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="Tulis jawaban lengkap Anda di sini...">${jawabanBebasText}</textarea>
                    </div>
                `}
            </div>

            <!-- Footer Navigasi Halaman -->
            <div class="mt-6 pt-4 border-t flex flex-wrap justify-between items-center gap-3">
                <div class="flex gap-2">
                    <button type="button" id="btn-batal-cbt" class="bg-slate-100 text-slate-600 px-4 py-2.5 rounded-lg font-semibold text-sm hover:bg-slate-200 transition">
                        Keluar
                    </button>
                    ${!isFirstPage ? `
                        <button type="button" id="btn-prev-soal" class="bg-white border border-slate-300 text-slate-700 px-4 py-2.5 rounded-lg font-semibold text-sm hover:bg-slate-50 transition">
                            ← Sebelumnya
                        </button>
                    ` : ''}
                </div>

                <div>
                    ${!isLastPage ? `
                        <button type="button" id="btn-next-soal" class="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-blue-700 transition">
                            Selanjutnya (Next) →
                        </button>
                    ` : `
                        <button type="button" id="btn-kirim-cbt" class="bg-emerald-600 text-white px-6 py-2.5 rounded-lg font-semibold text-sm hover:bg-emerald-700 transition shadow-sm">
                            ✓ Kirim Jawaban
                        </button>
                    `}
                </div>
            </div>
        `;

        // Auto-save draf setiap kali jawaban berubah
        workspace.querySelectorAll('input[name="jawab_soal_active"], input[name="jawab_chk_active"], #jawab_esai_active, #jawab_bebas').forEach(el => {
            el.addEventListener('change', () => {
                saveCurrentPageAnswer();
                persistNilai(existingNilai?.status_pengerjaan || 'Sedang Mengerjakan', { calculateScore: false });
            });
            el.addEventListener('input', () => {
                saveCurrentPageAnswer();
            });
        });

        // Tombol Sebelumnya
        document.getElementById('btn-prev-soal')?.addEventListener('click', () => {
            saveCurrentPageAnswer();
            if (currentPage > 0) {
                currentPage--;
                renderCurrentPage();
                persistNilai(existingNilai?.status_pengerjaan || 'Sedang Mengerjakan', { calculateScore: false });
            }
        });

        // Tombol Selanjutnya (Next)
        document.getElementById('btn-next-soal')?.addEventListener('click', () => {
            saveCurrentPageAnswer();
            if (currentPage < totalPages - 1) {
                currentPage++;
                renderCurrentPage();
                persistNilai(existingNilai?.status_pengerjaan || 'Sedang Mengerjakan', { calculateScore: false });
            }
        });

        // Tombol Keluar: simpan jawaban & tandai otomatis sudah mengerjakan ('Selesai')
        document.getElementById('btn-batal-cbt')?.addEventListener('click', async () => {
            if (!confirm('Keluar sekarang? Jawaban yang sudah terisi akan disimpan dan Anda dianggap telah mengerjakan soal ini.')) return;

            isFinishedOrExited = true;
            cleanupListeners();

            const btnKeluar = document.getElementById('btn-batal-cbt');
            if (btnKeluar) {
                btnKeluar.disabled = true;
                btnKeluar.textContent = 'Menyimpan...';
            }

            const { error: exitErr, skorAkhir } = await persistNilai('Selesai', { calculateScore: true });
            if (exitErr) {
                alert('Gagal menyimpan data saat keluar: ' + exitErr.message);
                if (btnKeluar) {
                    btnKeluar.disabled = false;
                    btnKeluar.textContent = 'Keluar';
                }
                isFinishedOrExited = false;
                return;
            }

            alert(skorAkhir !== null
                ? `Jawaban tersimpan dan status ditandai Selesai. Skor Objektif: ${skorAkhir}`
                : 'Jawaban tersimpan dan status ditandai telah dikerjakan (Selesai).');
            await renderSiswaCBTView(rootContainer, currentUser);
        });

        // Tombol Kirim Jawaban di Halaman Akhir
        document.getElementById('btn-kirim-cbt')?.addEventListener('click', async () => {
            saveCurrentPageAnswer();

            if (soalList.length > 0) {
                const belumDijawab = soalList.filter((_, idx) => !isSoalAnswered(idx)).length;
                const pesanKonfirmasi = belumDijawab > 0
                    ? `Masih ada ${belumDijawab} soal yang belum dijawab. Tetap kirim jawaban sekarang?`
                    : 'Apakah Anda yakin ingin mengirim semua jawaban sekarang?';

                if (!confirm(pesanKonfirmasi)) return;
            }

            const btnKirim = document.getElementById('btn-kirim-cbt');
            if (btnKirim) {
                btnKirim.disabled = true;
                btnKirim.textContent = 'Mengirim...';
            }

            const { error: saveErr, skorAkhir } = await persistNilai('Selesai', { calculateScore: true });

            if (saveErr) {
                alert('Gagal mengirim jawaban: ' + saveErr.message);
                if (btnKirim) {
                    btnKirim.disabled = false;
                    btnKirim.textContent = '✓ Kirim Jawaban';
                }
                return;
            }

            isFinishedOrExited = true;
            cleanupListeners();

            alert(skorAkhir !== null
                ? `Jawaban berhasil dikirim! Skor Objektif (PG & Checkbox) Anda: ${skorAkhir}`
                : 'Jawaban berhasil dikirim! Menunggu penilaian guru.');
            await renderSiswaCBTView(rootContainer, currentUser);
        });
    }

    renderCurrentPage();

    // Gunakan workspace.onclick agar selalu hanya ada 1 handler aktif untuk paket ujian yang sedang dibuka
    workspace.onclick = (e) => {
        const btn = e.target.closest('.btn-goto-soal');
        if (!btn) return;

        const rawGoto = btn.getAttribute('data-goto');
        const targetIdx = Number.parseInt(rawGoto ?? '', 10);

        if (Number.isNaN(targetIdx) || targetIdx < 0 || targetIdx >= totalPages) return;
        if (targetIdx === currentPage) return;

        saveCurrentPageAnswer();
        currentPage = targetIdx;
        renderCurrentPage();

        persistNilai(existingNilai?.status_pengerjaan || 'Sedang Mengerjakan', {
            calculateScore: false
        }).catch((err) => {
            console.warn('Simpan draf nomor soal tertunda:', err);
        });
    };
}