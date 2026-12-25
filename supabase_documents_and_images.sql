-- ====================================================================
-- SKEMA SQL LENGKAP: DOKUMEN PROYEK, GAMBAR & SUPABASE STORAGE
-- APLIKASI : Pembangunan Gedung Wisma Foresyndo 2 (FORESYNDO-PROJECT-2)
-- OWNER    : PT. FORESYNDO GLOBAL INDONESIA (HASANUDIN)
-- KONTRAKTOR: PT. BUMI KARYA SARANAMAS (Ir. SUHADI)
-- KONTRAK  : 001/SPK-KONS/FGI-BKS/XII/2026 (5 Jan 2027 – 5 Jan 2028)
-- ====================================================================
-- PETUNJUK:
-- 1. Buka Supabase Dashboard -> SQL Editor -> New query
-- 2. Tempel (paste) seluruh isi file ini -> klik "Run"
-- 3. Aman dijalankan berulang kali (idempotent).
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ====================================================================
-- 1. FUNGSI TRIGGER OTOMATIS updated_at
-- ====================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = TIMEZONE('utc'::text, NOW());
  RETURN NEW;
END;
$$;

-- ====================================================================
-- 2. TABEL DOKUMEN PROYEK (DED, Shop Drawing, Kontrak, RKS, RAB, BAST)
--    Kompatibel 100% dengan upsert di src/lib/supabaseService.ts
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.project_documents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  document_number TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL, -- kontrak, rks, rab, ded, shop_drawing, as_built, bast, laporan, notulen, lainnya
  file_type TEXT DEFAULT 'pdf', -- pdf, dwg, xlsx, docx, image, png, jpg, jpeg
  file_name TEXT,
  file_size TEXT,
  file_url TEXT,
  storage_bucket TEXT DEFAULT 'project-documents',
  storage_path TEXT,
  mime_type TEXT,
  status TEXT DEFAULT 'Draft', -- Draft, Submitted, Under Review, Approved, Revision, Rejected
  version TEXT DEFAULT 'v1.0',
  upload_date TEXT,
  uploaded_by TEXT,
  uploaded_by_role TEXT, -- Owner, Konsultan, Kontraktor, Direktur, Site Manager, Admin
  description TEXT,
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  confidentiality TEXT DEFAULT 'Internal Proyek',
  signatures JSONB DEFAULT '[]'::jsonb,
  review_notes JSONB DEFAULT '[]'::jsonb,
  checksum_qr TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade aman jika tabel project_documents sudah ada dari versi lama
ALTER TABLE public.project_documents
  ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT 'project-documents',
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS checksum_qr TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW());

CREATE INDEX IF NOT EXISTS idx_project_documents_project_id ON public.project_documents(project_id);
CREATE INDEX IF NOT EXISTS idx_project_documents_category ON public.project_documents(category);
CREATE INDEX IF NOT EXISTS idx_project_documents_status ON public.project_documents(status);
CREATE INDEX IF NOT EXISTS idx_project_documents_doc_number ON public.project_documents(document_number);
CREATE INDEX IF NOT EXISTS idx_project_documents_upload_date ON public.project_documents(upload_date);

DROP TRIGGER IF EXISTS trg_project_documents_updated_at ON public.project_documents;
CREATE TRIGGER trg_project_documents_updated_at
  BEFORE UPDATE ON public.project_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ====================================================================
-- 3. TABEL RIWAYAT REVISI DOKUMEN (Versioning DED / Shop Drawing / RKS)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.document_revisions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  version TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT,
  storage_bucket TEXT DEFAULT 'project-documents',
  storage_path TEXT,
  file_size TEXT,
  change_summary TEXT,
  uploaded_by TEXT,
  uploaded_by_role TEXT,
  uploaded_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_document_revisions_doc_id ON public.document_revisions(document_id);

-- ====================================================================
-- 4. TABEL VERIFIKASI TANDA TANGAN DIGITAL BARCODE QR DOKUMEN
--    Selaras dengan payload: FORESYNDO-TTD|DOK:...|PERAN:...|NAMA:...|TGL:...|ID:QR-...
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.document_signatures (
  id TEXT PRIMARY KEY, -- Contoh: QR-1A2B3C4
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  document_id TEXT REFERENCES public.project_documents(id) ON DELETE SET NULL,
  doc_ref TEXT NOT NULL,
  role_label TEXT NOT NULL,
  signer_name TEXT NOT NULL,
  signed_at TEXT,
  qr_payload TEXT NOT NULL,
  is_valid BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_document_signatures_doc_ref ON public.document_signatures(doc_ref);
CREATE INDEX IF NOT EXISTS idx_document_signatures_document_id ON public.document_signatures(document_id);

-- ====================================================================
-- 5. TABEL GAMBAR & DOKUMENTASI FOTO PROYEK
--    (Galeri Progres, Foto Monitoring Harian, Lampiran Defect/BAST)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.project_photos (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  date TEXT NOT NULL,
  category TEXT NOT NULL, -- Struktur, Arsitektur, MEP, K3, Material, Finishing, Landscape, Lainnya
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  storage_bucket TEXT DEFAULT 'project-images',
  storage_path TEXT,
  mime_type TEXT,
  file_size TEXT,
  work_item_id TEXT, -- Opsional: relasi ke Sektor / work_items.id
  daily_log_id TEXT, -- Opsional: relasi ke daily_logs.id
  location TEXT,
  uploaded_by TEXT NOT NULL,
  uploaded_by_role TEXT,
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  notes TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Upgrade aman jika tabel project_photos sudah ada dari supabase_unintegrated_tables.sql
ALTER TABLE public.project_photos
  ADD COLUMN IF NOT EXISTS project_id TEXT NOT NULL DEFAULT 'FORESYNDO-PROJECT-2',
  ADD COLUMN IF NOT EXISTS storage_bucket TEXT DEFAULT 'project-images',
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size TEXT,
  ADD COLUMN IF NOT EXISTS work_item_id TEXT,
  ADD COLUMN IF NOT EXISTS daily_log_id TEXT,
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS uploaded_by_role TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW());

CREATE INDEX IF NOT EXISTS idx_project_photos_project_id ON public.project_photos(project_id);
CREATE INDEX IF NOT EXISTS idx_project_photos_category ON public.project_photos(category);
CREATE INDEX IF NOT EXISTS idx_project_photos_date ON public.project_photos(date);
CREATE INDEX IF NOT EXISTS idx_project_photos_work_item_id ON public.project_photos(work_item_id);
CREATE INDEX IF NOT EXISTS idx_project_photos_daily_log_id ON public.project_photos(daily_log_id);

DROP TRIGGER IF EXISTS trg_project_photos_updated_at ON public.project_photos;
CREATE TRIGGER trg_project_photos_updated_at
  BEFORE UPDATE ON public.project_photos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ====================================================================
-- 6. SUPABASE STORAGE BUCKETS (FILE DOKUMEN & GAMBAR ASLI)
-- ====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'project-documents',
  'project-documents',
  true,
  52428800, -- 50 MB
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/acad',
    'image/vnd.dwg',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'project-images',
  'project-images',
  true,
  20971520, -- 20 MB
  ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ====================================================================
-- 7. ROW LEVEL SECURITY (RLS) & POLICIES — TABEL
-- ====================================================================
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Akses publik documents" ON public.project_documents;
CREATE POLICY "Akses publik documents"
  ON public.project_documents FOR ALL
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik document_revisions" ON public.document_revisions;
CREATE POLICY "Akses publik document_revisions"
  ON public.document_revisions FOR ALL
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik document_signatures" ON public.document_signatures;
CREATE POLICY "Akses publik document_signatures"
  ON public.document_signatures FOR ALL
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Akses publik project_photos" ON public.project_photos;
CREATE POLICY "Akses publik project_photos"
  ON public.project_photos FOR ALL
  USING (true) WITH CHECK (true);

-- ====================================================================
-- 8. ROW LEVEL SECURITY (RLS) & POLICIES — STORAGE BUCKETS
-- ====================================================================
DROP POLICY IF EXISTS "Public read project-documents" ON storage.objects;
CREATE POLICY "Public read project-documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'project-documents');

DROP POLICY IF EXISTS "Public write project-documents" ON storage.objects;
CREATE POLICY "Public write project-documents"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'project-documents');

DROP POLICY IF EXISTS "Public update project-documents" ON storage.objects;
CREATE POLICY "Public update project-documents"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'project-documents')
  WITH CHECK (bucket_id = 'project-documents');

DROP POLICY IF EXISTS "Public delete project-documents" ON storage.objects;
CREATE POLICY "Public delete project-documents"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'project-documents');

DROP POLICY IF EXISTS "Public read project-images" ON storage.objects;
CREATE POLICY "Public read project-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'project-images');

DROP POLICY IF EXISTS "Public write project-images" ON storage.objects;
CREATE POLICY "Public write project-images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'project-images');

DROP POLICY IF EXISTS "Public update project-images" ON storage.objects;
CREATE POLICY "Public update project-images"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'project-images')
  WITH CHECK (bucket_id = 'project-images');

DROP POLICY IF EXISTS "Public delete project-images" ON storage.objects;
CREATE POLICY "Public delete project-images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'project-images');

-- ====================================================================
-- 9. REALTIME PUBLICATION (SINKRONISASI LANGSUNG ANTAR PERANGKAT)
-- ====================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.project_documents;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.document_revisions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.document_signatures;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.project_photos;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

-- ====================================================================
-- 10. VIEW RINGKASAN DOKUMEN & GAMBAR (OPSIONAL UNTUK QUERY CEPAT)
-- ====================================================================
CREATE OR REPLACE VIEW public.v_project_media_summary AS
SELECT
  project_id,
  'document'::TEXT AS media_type,
  category,
  COUNT(*)::BIGINT AS total_items,
  MAX(updated_at) AS last_updated
FROM public.project_documents
GROUP BY project_id, category
UNION ALL
SELECT
  project_id,
  'photo'::TEXT AS media_type,
  category,
  COUNT(*)::BIGINT AS total_items,
  MAX(updated_at) AS last_updated
FROM public.project_photos
GROUP BY project_id, category;
