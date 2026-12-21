# LogKP

Logbook Kerja Praktik mahasiswa, dibuat dengan Next.js App Router, TypeScript, Tailwind CSS, dan Lucide.

## Struktur

```text
app/
  globals.css       # Layout responsif, tema, dan print stylesheet
  layout.tsx        # Metadata aplikasi dan PWA
  manifest.ts       # Web app manifest
  page.tsx          # Dashboard, modal input/profil/template, dan export
lib/
  types.ts          # Tipe profil, entri, dan konfigurasi kolom
  entry-diff.ts     # Perbandingan field-level revisi entri logbook
  repositories/     # Adapter localStorage dan Supabase
  supabase/         # Browser client dan helper SSR
public/
  icon.svg          # Ikon aplikasi
  sw.js             # Cache app shell untuk penggunaan offline dasar
supabase/
  schema.sql        # Tabel dan kebijakan Row Level Security
  migrations/       # Migrasi auth, RLS, sinkronisasi, dan audit trail
```

## Menjalankan

```bash
npm install
npm run dev
```

Tanpa sesi login, LogKP berjalan dalam mode `LOCAL_ONLY` dan memakai `localStorage`. Logbook mulai kosong sampai pengguna menambahkan catatan. Jika URL/key Supabase belum diisi, aplikasi tetap dapat dipakai secara lokal.

Pemeriksaan TypeScript dan build produksi:

```bash
npm run typecheck
npm run build
```

## Supabase Auth dan sinkronisasi cloud

1. Salin `.env.example` menjadi `.env.local`, lalu isi:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   ```

   Gunakan **anon/publishable key**, bukan `service_role` atau secret key. Restart `npm run dev` setelah mengubah env.

2. Pada Supabase **SQL Editor**, jalankan `supabase/schema.sql`, lalu migrasi dalam urutan nama file:
   - `supabase/migrations/20261222021000_logbook_entry_revisions.sql`
   - `supabase/migrations/20261222030000_cloud_sync_auth.sql`

   Migrasi cloud melengkapi tabel `profiles`, `logbook_entries`, `logbook_entry_revisions`, dan `templates`; mengaktifkan RLS untuk operasi pemilik; membuat profil otomatis saat signup; serta menyediakan RPC atomik untuk edit entri dan audit trail.

3. Pada **Authentication → URL Configuration**, set **Site URL** ke origin aplikasi dan tambahkan origin lokal serta produksi ke **Redirect URLs**, misalnya `http://localhost:3000/**` dan `https://YOUR_VERCEL_DOMAIN/**`. Email konfirmasi signup akan kembali ke root aplikasi.

4. Tambahkan dua environment variable yang sama pada **Vercel → Project Settings → Environment Variables** untuk environment Preview/Production yang digunakan, lalu redeploy.

Login/register tersedia dari tombol `Login`; status header menunjukkan `CLOUD_SYNC` atau `LOCAL_ONLY`. Jika terdeteksi catatan lokal, tombol **Upload draft lokal** mengunggah entri dan revisi beserta profil/template yang telah diubah. Data cloud dilindungi RLS, dan edit serta revisinya disimpan secara atomik.

Proyek Supabase gratis dapat pause setelah tidak aktif. Setelah diaktifkan kembali, permintaan pertama mungkin perlu waktu lebih lama; periksa status proyek di Supabase bila koneksi cloud gagal. Data guest di browser tetap tersedia sebagai fallback.

## Fitur versi awal

- Login/register Supabase, sinkronisasi cloud per akun, dan migrasi draft lokal.
- Input catatan harian dan profil KP dengan penyimpanan lokal.
- Pengelompokan log per minggu, pencarian, dan filter kategori.
- Pengaturan label/visibilitas kolom serta salin/impor konfigurasi JSON.
- Ekspor Excel `.xlsx` dan tampilan cetak dengan ruang tanda tangan.
- Tema gelap/terang dan app shell yang dapat dicache setelah aplikasi dibuka online.
