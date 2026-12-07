// Frame 01 Login & Frame 02 Login - Error
// Jika sudah login, langsung ke halaman awal sesuai peran.
if (Sesi.ada()) location.replace(Sesi.halamanAwal());

const form = document.getElementById('form-login');
const inputEmail = document.getElementById('email');
const inputPassword = document.getElementById('password');
const tombol = document.getElementById('tombol-masuk');
const pesanError = document.getElementById('pesan-error');
const tombolLihat = document.getElementById('lihat-password');

tombolLihat.addEventListener('click', () => {
  const tampil = inputPassword.type === 'password';
  inputPassword.type = tampil ? 'text' : 'password';
  tombolLihat.setAttribute('aria-pressed', String(tampil));
  tombolLihat.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
});

document.getElementById('lupa-password').addEventListener('click', () => {
  const info = document.getElementById('info-lupa');
  info.hidden = !info.hidden;
});

function tampilkanError(pesan) {
  pesanError.textContent = pesan;
  pesanError.hidden = false;
}

function bersihkanError() {
  pesanError.hidden = true;
  document.querySelectorAll('.field-error').forEach((p) => (p.textContent = ''));
  [inputEmail, inputPassword].forEach((i) => i.removeAttribute('aria-invalid'));
}

function errorField(input, pesan) {
  if (!pesan) return;
  document.getElementById('err-' + input.id).textContent = pesan;
  input.setAttribute('aria-invalid', 'true');
}

function setLoading(sedang) {
  tombol.disabled = sedang;
  tombol.classList.toggle('memuat', sedang);
  tombol.textContent = sedang ? 'Memproses...' : 'Masuk';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  bersihkanError();

  const email = inputEmail.value.trim();
  const password = inputPassword.value;
  if (!email || !password) {
    if (!email) errorField(inputEmail, 'Email wajib diisi.');
    if (!password) errorField(inputPassword, 'Password wajib diisi.');
    (email ? inputPassword : inputEmail).focus();
    return;
  }

  setLoading(true);
  const r = await api('POST', '/login', { email, password });
  setLoading(false);

  if (r.ok) {
    Sesi.simpan(r.data);
    location.href = Sesi.halamanAwal();
    return;
  }

  if (r.code === 422 && r.errors) {
    errorField(inputEmail, r.errors.email && r.errors.email[0]);
    errorField(inputPassword, r.errors.password && r.errors.password[0]);
    if (!r.errors.email && !r.errors.password) tampilkanError(r.message);
  } else if (r.code === 401) {
    tampilkanError('Email atau password salah');
    inputPassword.setAttribute('aria-invalid', 'true');
    inputPassword.select();
  } else if (r.code === 429) {
    tampilkanError('Terlalu banyak percobaan masuk. Tunggu satu menit, lalu coba lagi.');
  } else {
    tampilkanError(r.message || 'Gagal masuk. Coba lagi.');
  }
});
