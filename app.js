import { checkUserSession, handleLogin, handleLogout } from './auth.js';
import { renderAbsensiModule } from './absensi.js';
import { renderCBTSideSiswa } from './cbt.js';
import { renderNilaiModule } from './nilai.js';
import { renderUsersModule } from './users.js';
import { supabase } from './supabaseClient.js';

let currentUser = null;
let activeMenu = 'dashboard';

async function init() {
    currentUser = await checkUserSession();
    if (!currentUser) renderLoginView();
    else renderMainLayout();
}

function renderLoginView() {
    document.getElementById('app').innerHTML = `
        <div class="flex items-center justify-center min-h-screen bg-slate-100 px-4">
            <div class="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border">
                <h2 class="text-2xl font-bold text-center text-blue-600 mb-2">Portal Monitoring Siswa</h2>
                <p class="text-xs text-slate-400 text-center mb-6">Silakan masuk menggunakan akun terdaftar</p>
                <div id="login-error" class="hidden mb-4 p-3 bg-red-100 text-red-700 text-sm rounded-lg"></div>
                <form id="login-form" class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium mb-1 text-slate-700">Email</label>
                        <input type="email" id="email" required class="w-full px-4 py-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                    </div>
                    <div>
                        <label class="block text-sm font-medium mb-1 text-slate-700">Password</label>
                        <input type="password" id="password" required class="w-full px-4 py-2.5 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm">
                    </div>
                    <button type="submit" class="w-full bg-blue-600 text-white py-2.5 rounded-lg font-semibold hover:bg-blue-700 transition text-sm">Masuk Sistem</button>
                </form>
            </div>
        </div>
    `;

    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await handleLogin(document.getElementById('email').value, document.getElementById('password').value);
            init();
        } catch (error) {
            const errDiv = document.getElementById('login-error');
            errDiv.innerText = error.message;
            errDiv.classList.remove('hidden');
        }
    });
}

function renderMainLayout() {
    const isGuruOrAdmin = ['admin', 'guru_mapel', 'walas'].includes(currentUser.role);
    const isAdmin = currentUser.role === 'admin';

    document.getElementById('app').innerHTML = `
        <div class="flex h-screen overflow-hidden">
            <!-- Sidebar Navigasi -->
            <aside class="w-64 bg-slate-900 text-white flex flex-col justify-between hidden md:flex">
                <div>
                    <div class="p-5 font-bold text-lg border-b border-slate-800 flex items-center gap-2">
                        <span class="w-3 h-3 bg-blue-500 rounded-full inline-block"></span> Sistem Monitoring
                    </div>
                    <nav class="p-4 space-y-1.5">
                        <button data-menu="dashboard" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'dashboard' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">Dashboard</button>
                        <button data-menu="profil" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'profil' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">Profil Saya</button>
                        
                        ${isAdmin ? `<button data-menu="users" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'users' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">Manajemen User</button>` : ''}
                        
                        <button data-menu="absensi" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'absensi' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">Absensi Siswa</button>
                        <button data-menu="nilai" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'nilai' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">Rekap Nilai & CBT</button>
                        <button data-menu="tugas" class="nav-btn w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${activeMenu === 'tugas' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}">${isGuruOrAdmin ? 'Kelola Tugas & Ujian' : 'Tugas & Ujian CBT'}</button>
                    </nav>
                </div>
                <div class="p-4 border-t border-slate-800">
                    <p class="text-xs text-slate-400 mb-1">Login sebagai:</p>
                    <p class="text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">${currentUser.role.replace('_', ' ')}</p>
                    <p class="text-sm font-semibold truncate mb-3 text-slate-200">${currentUser.nama}</p>
                    <button id="btn-logout" class="w-full bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white py-2 rounded-lg text-xs font-semibold transition">Keluar Akun</button>
                </div>
            </aside>

            <!-- Area Konten Utama -->
            <main class="flex-1 flex flex-col overflow-y-auto bg-slate-50">
                <header class="bg-white border-b h-16 flex items-center justify-between px-6 shadow-sm">
                    <h1 class="text-base font-bold capitalize text-slate-700">${activeMenu.replace('_', ' ')}</h1>
                    <div class="flex items-center gap-3">
                        <span class="text-xs px-3 py-1 bg-slate-100 rounded-full font-medium text-slate-600 uppercase">Role: ${currentUser.role}</span>
                        <span class="text-sm font-medium text-slate-700">${currentUser.nama}</span>
                    </div>
                </header>
                <div id="content-area" class="p-6 flex-1"></div>
            </main>
        </div>
    `;

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            activeMenu = btn.dataset.menu;
            renderMainLayout();
        });
    });

    document.getElementById('btn-logout').addEventListener('click', handleLogout);
    loadMenuContent();
}

async function loadMenuContent() {
    const container = document.getElementById('content-area');
    const isGuruOrAdmin = ['admin', 'guru_mapel', 'walas'].includes(currentUser.role);

    if (activeMenu === 'dashboard') {
        if (isGuruOrAdmin) {
            container.innerHTML = `
                <div class="space-y-6">
                    <div class="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-8 rounded-2xl shadow-sm">
                        <h3 class="text-2xl font-bold mb-2">Selamat Datang, ${currentUser.nama}!</h3>
                        <p class="text-blue-100 text-sm max-w-2xl">Anda masuk sebagai pengajar / pengelola sistem. Gunakan menu di samping untuk mengelola akun pengguna, absensi harian, membuat tugas, dan memantau rekapitulasi nilai serta kecurangan CBT siswa.</p>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div class="bg-white p-6 rounded-xl shadow-sm border">
                            <h4 class="text-xs uppercase font-bold text-slate-400 mb-1">Modul Kehadiran</h4>
                            <p class="text-lg font-bold text-slate-800">Absensi Harian</p>
                            <p class="text-xs text-slate-500 mt-2">Input dan rekap status kehadiran siswa secara berkala.</p>
                        </div>
                        <div class="bg-white p-6 rounded-xl shadow-sm border">
                            <h4 class="text-xs uppercase font-bold text-slate-400 mb-1">Modul Akademik</h4>
                            <p class="text-lg font-bold text-slate-800">Nilai & CBT Log</p>
                            <p class="text-xs text-slate-500 mt-2">Pantau skor ujian dan deteksi log perpindahan tab siswa.</p>
                        </div>
                        <div class="bg-white p-6 rounded-xl shadow-sm border">
                            <h4 class="text-xs uppercase font-bold text-slate-400 mb-1">Modul Evaluasi</h4>
                            <p class="text-lg font-bold text-slate-800">Kelola Tugas</p>
                            <p class="text-xs text-slate-500 mt-2">Publikasikan tugas individu, kelompok, atau ulangan harian.</p>
                        </div>
                    </div>
                </div>
            `;
        } else {
            container.innerHTML = `
                <div class="space-y-6">
                    <div class="bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-8 rounded-2xl shadow-sm">
                        <h3 class="text-2xl font-bold mb-2">Halo, ${currentUser.nama}!</h3>
                        <p class="text-emerald-100 text-sm max-w-2xl">Selamat datang di portal siswa. Silakan cek menu tugas untuk mengerjakan ulangan harian atau tugas kelas Anda.</p>
                    </div>
                    <div class="bg-white p-6 rounded-xl shadow-sm border">
                        <h4 class="text-base font-bold text-slate-800 mb-3">Informasi Penting Ujian CBT</h4>
                        <p class="text-sm text-slate-600 leading-relaxed">Saat Anda mengerjakan ujian di menu <b>Tugas & CBT</b>, sistem keamanan akan memantau aktivitas browser Anda. Jangan berpindah tab atau membuka aplikasi lain sebanyak 3 kali, karena sistem akan mengunci ujian Anda secara otomatis.</p>
                    </div>
                </div>
            `;
        }
    } else if (activeMenu === 'profil') {
        const inisial = (currentUser.nama || 'U')
            .split(' ')
            .filter(Boolean)
            .map(kata => kata[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();

        const isSiswa = currentUser.role === 'siswa';
        const headerBg = isSiswa
            ? 'linear-gradient(135deg, #059669 0%, #0d9488 55%, #0284c7 100%)'
            : 'linear-gradient(135deg, #1d4ed8 0%, #4338ca 55%, #0f172a 100%)';

        const kelasAjarList = currentUser.kelas_ajar
            ? currentUser.kelas_ajar.split(',').map(k => k.trim()).filter(Boolean)
            : [];

        container.innerHTML = `
            <div style="max-width: 1020px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start;">
                
                <!-- Kartu Identitas Utama -->
                <div style="flex: 1.6; min-width: 320px; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);">
                    <div style="height: 100px; background: ${headerBg}; position: relative; z-index: 1;"></div>

                    <div style="padding: 0 24px 24px 24px; position: relative; z-index: 2;">
                        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 12px; margin-top: -36px; margin-bottom: 20px;">
                            <div style="display: flex; align-items: flex-end; gap: 14px;">
                                <div style="width: 76px; height: 76px; border-radius: 18px; background: #ffffff; padding: 4px; box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14); flex-shrink: 0;">
                                    <div style="width: 100%; height: 100%; border-radius: 14px; background: #0f172a; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 800; letter-spacing: 1px;">
                                        ${inisial}
                                    </div>
                                </div>
                                <div style="padding-top: 40px;">
                                    <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; background: ${isSiswa ? '#d1fae5' : '#dbeafe'}; color: ${isSiswa ? '#047857' : '#1d4ed8'};">
                                        ${currentUser.role.replace('_', ' ')}
                                    </span>
                                    <h3 style="margin: 6px 0 0 0; font-size: 20px; font-weight: 700; color: #0f172a;">
                                        ${currentUser.nama}
                                    </h3>
                                </div>
                            </div>

                            <span style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0;">
                                <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block;"></span>
                                Akun Aktif
                            </span>
                        </div>

                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; border-top: 1px solid #f1f5f9; padding-top: 18px;">
                            <div style="padding: 14px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0;">
                                <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">Alamat Email</div>
                                <div style="font-size: 14px; font-weight: 600; color: #1e293b; word-break: break-all;">${currentUser.email}</div>
                            </div>

                            <div style="padding: 14px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0;">
                                <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">ID Pengguna</div>
                                <div style="font-size: 12px; font-family: monospace; color: #475569; word-break: break-all;">${currentUser.id}</div>
                            </div>

                            ${currentUser.kelas ? `
                            <div style="padding: 14px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0;">
                                <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">
                                    ${currentUser.role === 'walas' ? 'Wali Kelas Binaan' : 'Kelas'}
                                </div>
                                <div style="font-size: 14px; font-weight: 700; color: #0f172a;">${currentUser.kelas}</div>
                            </div>
                            ` : ''}

                            ${currentUser.mata_pelajaran ? `
                            <div style="padding: 14px; border-radius: 14px; background: #eff6ff; border: 1px solid #bfdbfe;">
                                <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #2563eb; margin-bottom: 4px;">Mata Pelajaran</div>
                                <div style="font-size: 14px; font-weight: 700; color: #1e3a8a;">${currentUser.mata_pelajaran}</div>
                            </div>
                            ` : ''}
                        </div>

                        ${kelasAjarList.length > 0 ? `
                        <div style="margin-top: 12px; padding: 14px; border-radius: 14px; background: #f0f9ff; border: 1px solid #bae6fd;">
                            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #0369a1; margin-bottom: 8px;">Kelas yang Diampu</div>
                            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                                ${kelasAjarList.map(k => `
                                    <span style="padding: 5px 12px; border-radius: 10px; background: #ffffff; border: 1px solid #7dd3fc; color: #0369a1; font-size: 12px; font-weight: 600;">
                                        ${k}
                                    </span>
                                `).join('')}
                            </div>
                        </div>
                        ` : ''}
                    </div>
                </div>

                <!-- Kartu Keamanan Akun -->
                <div style="flex: 1; min-width: 280px; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; padding: 22px; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.05);">
                    <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 12px; margin-bottom: 16px;">
                        <h4 style="margin: 0; font-size: 16px; font-weight: 700; color: #0f172a;">Keamanan Akun</h4>
                        <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">Perbarui kata sandi Anda secara berkala.</p>
                    </div>

                    <form id="form-ganti-password" style="display: flex; flex-direction: column; gap: 14px;">
                        <div id="pass-msg" style="display: none; padding: 10px 12px; border-radius: 10px; font-size: 12px; font-weight: 600;"></div>

                        <div>
                            <label style="display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px;">Password Baru</label>
                            <input type="password" id="new-password" required minlength="6" placeholder="Minimal 6 karakter"
                                style="width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 14px; outline: none;">
                        </div>

                        <div>
                            <label style="display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px;">Konfirmasi Password</label>
                            <input type="password" id="confirm-password" required minlength="6" placeholder="Ulangi password baru"
                                style="width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 14px; outline: none;">
                        </div>

                        <button type="submit" id="btn-save-pass"
                            style="width: 100%; padding: 11px 16px; border: none; border-radius: 12px; background: #0f172a; color: #ffffff; font-size: 13px; font-weight: 600; cursor: pointer;">
                            Simpan Password Baru
                        </button>
                    </form>
                </div>

            </div>
        `;

        document.getElementById('form-ganti-password').addEventListener('submit', async (e) => {
            e.preventDefault();
            const newPass = document.getElementById('new-password').value;
            const confirmPass = document.getElementById('confirm-password').value;
            const msgBox = document.getElementById('pass-msg');
            const btnSave = document.getElementById('btn-save-pass');

            msgBox.style.display = 'none';

            if (newPass !== confirmPass) {
                msgBox.innerText = "Konfirmasi password tidak cocok!";
                msgBox.style.background = "#fef2f2";
                msgBox.style.color = "#dc2626";
                msgBox.style.border = "1px solid #fecaca";
                msgBox.style.display = "block";
                return;
            }

            btnSave.innerText = "Menyimpan...";
            btnSave.disabled = true;

            const { error } = await supabase.auth.updateUser({ password: newPass });

            if (error) {
                msgBox.innerText = "Gagal mengubah password: " + error.message;
                msgBox.style.background = "#fef2f2";
                msgBox.style.color = "#dc2626";
                msgBox.style.border = "1px solid #fecaca";
            } else {
                msgBox.innerText = "Password berhasil diperbarui!";
                msgBox.style.background = "#ecfdf5";
                msgBox.style.color = "#047857";
                msgBox.style.border = "1px solid #a7f3d0";
                document.getElementById('form-ganti-password').reset();
            }

            msgBox.style.display = "block";
            btnSave.innerText = "Simpan Password Baru";
            btnSave.disabled = false;
        });
    } else if (activeMenu === 'users') {
        renderUsersModule(container, currentUser);
    } else if (activeMenu === 'absensi') {
        renderAbsensiModule(container, currentUser);
    } else if (activeMenu === 'nilai') {
        renderNilaiModule(container, currentUser);
    } else if (activeMenu === 'tugas') {
        renderCBTSideSiswa(container, currentUser);
    }
}

init();