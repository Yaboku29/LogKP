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
public/
  icon.svg          # Ikon aplikasi
  sw.js             # Cache app shell untuk penggunaan offline dasar
supabase/
  schema.sql        # Tabel dan kebijakan Row Level Security
  migrations/       # Migrasi audit trail dan RPC edit atomik
```

## Menjalankan

```bash
npm install
npm run dev
```

Dashboard saat ini langsung berjalan dalam mode guest dengan penyimpanan `localStorage`. Data contoh akan ditampilkan jika belum ada data tersimpan di browser. Profil, entri, revisi, preferensi kolom, dan tema tidak keluar dari perangkat.

Pemeriksaan TypeScript dan build produksi:

```bash
npm run typecheck
npm run build
```

## Supabase

Jalankan `supabase/schema.sql` lalu file migrasi dalam `supabase/migrations/` pada SQL Editor proyek Supabase. Migrasi menambahkan tabel revisi ber-RLS dan RPC `update_logbook_entry_with_revision` untuk menyimpan perubahan entri serta audit trail dalam satu transaksi. Autentikasi dan sinkronisasi cloud belum dihubungkan pada UI guest saat ini. `.env.example` mencantumkan variabel proyek untuk integrasi berikutnya.

## Fitur versi awal

- Input catatan harian dan profil KP dengan penyimpanan lokal.
- Pengelompokan log per minggu, pencarian, dan filter kategori.
- Pengaturan label/visibilitas kolom serta salin/impor konfigurasi JSON.
- Ekspor Excel `.xlsx` dan tampilan cetak dengan ruang tanda tangan.
- Tema gelap/terang dan app shell yang dapat dicache setelah aplikasi dibuka online.
