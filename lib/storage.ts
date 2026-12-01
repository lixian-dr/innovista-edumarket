export const BUCKETS = {
  images: 'product-images',
  previews: 'product-previews',
  assets: 'digital-assets',
  documents: 'seller-documents',
} as const;

/** Public URL for files in the public buckets (images and previews only). */
export function publicUrl(bucket: typeof BUCKETS.images | typeof BUCKETS.previews, path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}

/** Upload rules, mirrored from the bucket settings in the storage migration. */
export const UPLOAD_RULES = {
  [BUCKETS.images]: { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  [BUCKETS.previews]: { maxBytes: 20 * 1024 * 1024, types: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] },
  [BUCKETS.assets]: {
    maxBytes: 50 * 1024 * 1024,
    types: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/epub+zip',
      'application/zip',
    ],
  },
  [BUCKETS.documents]: { maxBytes: 10 * 1024 * 1024, types: ['application/pdf', 'image/jpeg', 'image/png'] },
} as const;

/** The folder every file of a product must live in; RLS checks the first segment. */
export function productFolder(sellerId: string, productId: string): string {
  return `${sellerId}/${productId}`;
}

/** Server-side check that a client-reported upload path sits in the expected folder. */
export function isPathInFolder(path: string, folder: string): boolean {
  if (path.includes('..') || path.includes('\\') || path.startsWith('/')) return false;
  const prefix = folder.endsWith('/') ? folder : folder + '/';
  return path.startsWith(prefix) && path.length > prefix.length && !path.slice(prefix.length).includes('/');
}
