import { PrivateGalleryView } from '@/components/gallery/PrivateGalleryView';

export default async function PrivateGalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params;
  const { t } = await searchParams;
  return <PrivateGalleryView slug={decodeURIComponent(slug)} token={t} />;
}
