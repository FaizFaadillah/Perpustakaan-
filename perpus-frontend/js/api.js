// Pengaturan dasar + fungsi pemanggil API. Dipakai SEMUA halaman.
// Ganti API_URL jika backend berjalan di alamat/port lain.
const API_URL = 'http://127.0.0.1:8000/api';

const Sesi = {
  simpan(data) {
    localStorage.setItem('token', data.token);
    localStorage.setItem('peran', data.pengguna.peran);
    localStorage.setItem('nama', data.pengguna.nama);
  },
  hapus() {
    ['token', 'peran', 'nama', 'keranjang'].forEach((k) => localStorage.removeItem(k));
  },
  ada() { return !!localStorage.getItem('token'); },
  nama() { return localStorage.getItem('nama') || ''; },
  peran() { return localStorage.getItem('peran') || ''; },
  anggota() { return this.peran() === 'anggota'; },
  admin() { return this.peran() === 'admin'; },
  pustakawan() { return this.peran() === 'pustakawan'; },
  // Storyboard: anggota masuk ke Beranda, admin & pustakawan ke Dashboard
  halamanAwal() { return this.anggota() ? 'beranda.html' : 'dashboard.html'; },
};

// Contoh: const r = await api('GET', '/katalog?q=laskar');
// Hasil selalu berbentuk { ok, code, status, message, data, errors }
async function api(method, path, body) {
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  const token = localStorage.getItem('token');
  if (token) headers.Authorization = 'Bearer ' + token;

  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    return { ok: false, code: 0, message: 'Tidak dapat terhubung ke server. Pastikan backend sudah berjalan.' };
  }

  let json = {};
  try { json = await res.json(); } catch (e) { /* respons bukan JSON */ }

  // Token tidak berlaku -> kembali ke login (kecuali saat memang sedang login)
  if (res.status === 401 && path !== '/login') {
    Sesi.hapus();
    location.href = 'login.html';
  }
  if (!json.message && !res.ok) json.message = 'Terjadi kesalahan (kode ' + res.status + ').';
  return { ok: res.ok, code: res.status, ...json };
}

// Ubah objek filter menjadi query string, mengabaikan nilai kosong.
// qs({ q: 'a', status: '' }) -> '?q=a'
function qs(obj) {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => { if (v !== '' && v != null && v !== false) p.set(k, v); });
  const s = p.toString();
  return s ? '?' + s : '';
}
