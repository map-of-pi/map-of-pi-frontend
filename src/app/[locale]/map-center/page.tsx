import { Suspense } from 'react';
import MapCentres, { MapCentreTabId } from '@/components/shared/map/MapCentres';

interface MapCenterPageProps {
  searchParams: { entryType?: string };
  params: { locale: string };
}

// Live Tab: "sell" (from Seller Admin) opens Sell Centre; anything else opens Search Centre
const liveTabFor = (entryType?: string): MapCentreTabId =>
  entryType === 'sell' ? 'SellCentre' : 'SearchCentre';

// Must wrap in a Suspense boundary to avoid 500 error on page load
const MapCenterPage = ({ searchParams, params }: MapCenterPageProps) => {
  const { entryType } = searchParams;
  const { locale } = params;

  return (
    <Suspense>
      <MapCentres liveTab={liveTabFor(entryType)} locale={locale} />
    </Suspense>
  );
};

export default MapCenterPage;
