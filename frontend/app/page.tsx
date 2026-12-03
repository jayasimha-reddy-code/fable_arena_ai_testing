import { Suspense } from 'react';
import { HomeFallback, HomeRoute } from '@/components/arena/HomeRoute';

export default function HomePage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeRoute />
    </Suspense>
  );
}
