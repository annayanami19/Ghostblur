# Security Policy

Terima kasih telah membantu menjaga keamanan GhostBlur dan para penggunanya.
Dokumen ini menjelaskan cara melaporkan kerentanan secara bertanggung jawab
serta cakupan model keamanan ekstensi ini.

## Versi yang Didukung

| Versi | Didukung |
|---|---|
| `1.3.x` (terbaru) | Ya |
| `< 1.3.0` | Tidak — harap perbarui ke rilis terbaru |

## Melaporkan Kerentanan

**Jangan** melaporkan kerentanan keamanan melalui GitHub Issue publik atau Pull Request.

Gunakan salah satu jalur privat berikut:

1. **GitHub Security Advisories** (*Private vulnerability reporting*) pada repositori ini (jika diaktifkan).
2. Kontak privat maintainer repositori dengan menyertakan:
   - Deskripsi jelas mengenai kerentanan dan potensi dampaknya.
   - Langkah reproduksi (atau proof-of-concept minimal).
   - Versi GhostBlur (`manifest.json`), versi browser Chromium, dan sistem operasi.
   - Log atau cuplikan kode relevan (tanpa kredensial/cookie/token pribadi).

## Target Waktu Respons

- **Konfirmasi diterima:** dalam **3 hari kerja**.
- **Investigasi & triase awal:** dalam **7 hari kerja**.
- **Perbaikan & rilis:** diprioritaskan sesuai tingkat keparahan, dengan koordinasi bersama pelapor sebelum pengumuman publik.

## Panduan Responsible Disclosure

- Beri waktu yang wajar bagi maintainer untuk memverifikasi dan merilis perbaikan sebelum pengungkapan publik.
- Jangan mengeksploitasi kerentanan terhadap data atau akun pengguna lain.
- Jangan menyertakan data sensitif (cookie sesi, token, isi pesan asli) di laporan.

## Model Keamanan & Batasan Ruang Lingkup

- **Arsitektur MV3 & izin minimal:** GhostBlur hanya memasang `host_permissions` statis untuk 3 situs bawaan (`web.whatsapp.com`, `web.telegram.org`, `discord.com`), `optional_host_permissions` (`https://*/*`, `http://*/*`) yang diminta **opt-in per domain** lewat gestur pengguna, serta `storage`, `contextMenus`, `scripting`, dan `activeTab`. Tidak ada `<all_urls>`, tidak ada izin `tabs`, dan tidak ada permintaan jaringan/telemetri keluar.
- **Penyimpanan lokal:** seluruh konfigurasi hanya disimpan di `chrome.storage.sync` (dengan fallback `chrome.storage.local`).
- **Di luar cakupan kerentanan keamanan (batasan desain yang disengaja):**
  - Efek blur GhostBlur bersifat **kosmetik (privasi visual)** terhadap mata sekitar dan screenshot — bukan enkripsi atau penghalang terhadap pengguna yang membuka DevTools atau membaca DOM halaman secara lokal.
  - Perubahan DOM/CSS oleh situs pihak ketiga yang menyebabkan elemen tidak ter-blur (silakan laporkan sebagai bug biasa dengan contoh struktur HTML elemen yang telah disanitasi).
